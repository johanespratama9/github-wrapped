import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

function resolveSecret(name) {
  const value = process.env[name]?.trim();
  const isPlaceholder = !value || value.startsWith('change_this_');
  if (isProd && (isPlaceholder || value.length < 32)) {
    throw new Error(`${name} must be configured with at least 32 characters in production.`);
  }
  return !isPlaceholder ? value : crypto.randomBytes(32).toString('hex');
}

function parseBoolean(value, defaultValue) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return defaultValue;
  }
  const normalized = String(value).trim().toLowerCase();
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  return defaultValue;
}

function parseBoundedInt(value, defaultValue, min, max) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return defaultValue;
  return Math.max(min, Math.min(max, parsed));
}

const githubClientId = process.env.GITHUB_CLIENT_ID?.trim() || '';
const githubClientSecret = process.env.GITHUB_CLIENT_SECRET?.trim() || '';
const oauthRequested = parseBoolean(process.env.GITHUB_OAUTH_ENABLED, false);

export const env = {
  port: parseBoundedInt(process.env.PORT, 3020, 1024, 65535),
  nodeEnv,
  isProd,
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, ''),
  apiUrl: (process.env.API_URL || 'http://localhost:3020/api').replace(/\/$/, ''),
  github: {
    token: process.env.GITHUB_TOKEN?.trim() || '',
    clientId: githubClientId,
    clientSecret: githubClientSecret,
    redirectUri:
      process.env.GITHUB_REDIRECT_URI?.trim() || 'http://localhost:3020/api/auth/github/callback',
    oauthEnabled: oauthRequested && Boolean(githubClientId && githubClientSecret),
  },
  cache: {
    ttlSeconds: parseBoundedInt(process.env.CACHE_TTL_SECONDS, 3600, 60, 86400),
    privateTtlSeconds: 600,
    maxMemoryEntries: 500,
  },
  sampling: {
    maxRepos: parseBoundedInt(process.env.COMMIT_SAMPLE_REPOS, 8, 1, 15),
    perRepo: parseBoundedInt(process.env.COMMIT_SAMPLE_PER_REPO, 100, 20, 100),
  },
  sessionSecret: resolveSecret('SESSION_SECRET'),
  tokenEncryptionKey: resolveSecret('TOKEN_ENCRYPTION_KEY'),
};
