import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.resolve(__dirname, '../../cache');

const DEFAULT_MAX_STALE_SECONDS = 7 * 24 * 60 * 60; // Keep public disk entries up to 7 days as fallback only
const memoryCache = new Map();

function keyToFilename(key) {
  const hash = crypto.createHash('sha256').update(String(key)).digest('hex');
  return path.join(CACHE_DIR, `${hash}.json`);
}

function pruneMemory() {
  const now = Date.now();
  for (const [k, entry] of memoryCache.entries()) {
    const staleUntil = entry.staleUntil || entry.expiresAt;
    if (staleUntil <= now) {
      memoryCache.delete(k);
    }
  }
  while (memoryCache.size > env.cache.maxMemoryEntries) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryCache.delete(oldestKey);
  }
}

export async function getCached(key, { persistToDisk = true, allowStale = false } = {}) {
  const now = Date.now();
  const memEntry = memoryCache.get(key);
  if (memEntry) {
    const staleUntil = memEntry.staleUntil || memEntry.expiresAt;
    if (memEntry.expiresAt > now) {
      memoryCache.delete(key);
      memoryCache.set(key, memEntry);
      return memEntry.value;
    }
    if (allowStale && staleUntil > now) {
      return memEntry.value;
    }
    if (staleUntil <= now) {
      memoryCache.delete(key);
    }
  }

  if (!persistToDisk) return null;

  try {
    const filePath = keyToFilename(key);
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.expiresAt !== 'number') {
      return null;
    }
    const staleUntil =
      typeof parsed.staleUntil === 'number'
        ? parsed.staleUntil
        : parsed.expiresAt + DEFAULT_MAX_STALE_SECONDS * 1000;

    if (parsed.expiresAt > now) {
      memoryCache.set(key, { value: parsed.value, expiresAt: parsed.expiresAt, staleUntil });
      pruneMemory();
      return parsed.value;
    }
    if (allowStale && staleUntil > now) {
      memoryCache.set(key, { value: parsed.value, expiresAt: parsed.expiresAt, staleUntil });
      pruneMemory();
      return parsed.value;
    }
    if (staleUntil <= now) {
      await fs.unlink(filePath).catch(() => {});
    }
  } catch {
    // Cache miss or unreadable file
  }
  return null;
}

export async function getStaleCached(key, { persistToDisk = true } = {}) {
  return getCached(key, { persistToDisk, allowStale: true });
}

export async function setCached(
  key,
  value,
  ttlSeconds = env.cache.ttlSeconds,
  { persistToDisk = true, maxStaleSeconds = DEFAULT_MAX_STALE_SECONDS } = {}
) {
  const now = Date.now();
  const expiresAt = now + ttlSeconds * 1000;
  const staleUntil = persistToDisk
    ? now + Math.max(ttlSeconds, maxStaleSeconds) * 1000
    : expiresAt;

  memoryCache.set(key, { value, expiresAt, staleUntil });
  pruneMemory();

  if (!persistToDisk) return;

  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
    const filePath = keyToFilename(key);
    const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify({ expiresAt, staleUntil, value }), 'utf8');
    await fs.rename(tmpPath, filePath);
  } catch {
    // Disk cache failure should never break live responses
  }
}

// Recover any existing public disk wrapped snapshot for (login, year) or latest public profile metadata
// when upstream REST API is rate-limited. Private OAuth payloads are never persisted or matched.
export async function findStalePublicSnapshot({ login, year = null } = {}) {
  const targetLogin = String(login || '').toLowerCase();
  if (!targetLogin) return null;
  const now = Date.now();
  let best = null;
  let bestTime = -1;

  const consider = (value, fallbackExpiresAt) => {
    if (!value || typeof value !== 'object') return;
    if (!value.profile?.login || !value.meta) return;
    if (value.meta.includesPrivate) return;
    if (String(value.profile.login).toLowerCase() !== targetLogin) return;
    if (year !== null && Number(value.meta.year) !== Number(year)) return;
    const generatedMs = Date.parse(value.meta.generatedAt || '') || fallbackExpiresAt || 0;
    if (generatedMs > bestTime) {
      bestTime = generatedMs;
      best = value;
    }
  };

  for (const entry of memoryCache.values()) {
    const staleUntil = entry.staleUntil || entry.expiresAt;
    if (staleUntil <= now) continue;
    consider(entry.value, entry.expiresAt);
  }

  try {
    const files = await fs.readdir(CACHE_DIR);
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      try {
        const raw = await fs.readFile(path.join(CACHE_DIR, file), 'utf8');
        const parsed = JSON.parse(raw);
        const staleUntil =
          typeof parsed?.staleUntil === 'number'
            ? parsed.staleUntil
            : (parsed?.expiresAt || 0) + DEFAULT_MAX_STALE_SECONDS * 1000;
        if (staleUntil <= now) continue;
        consider(parsed?.value, parsed?.expiresAt);
      } catch {
        // Ignore corrupt cache files
      }
    }
  } catch {
    // Cache directory missing or unreadable
  }

  return best;
}

export function deleteMemoryByPrefix(prefix) {
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
}
