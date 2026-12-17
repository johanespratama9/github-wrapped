import crypto from 'crypto';
import { env } from '../config/env.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

function getEncryptionKey(secretOverride) {
  const raw = secretOverride ?? env.tokenEncryptionKey;
  if (raw && /^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(String(raw)).digest();
}

export function encryptPayload(plaintext, secretOverride) {
  if (!plaintext) return '';
  const key = getEncryptionKey(secretOverride);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptPayload(encoded, secretOverride) {
  if (!encoded || typeof encoded !== 'string') return '';
  const parts = encoded.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  const [ivHex, authTagHex, encryptedHex] = parts;
  if (
    !/^[0-9a-fA-F]{24}$/.test(ivHex) ||
    !/^[0-9a-fA-F]{32}$/.test(authTagHex) ||
    !/^[0-9a-fA-F]+$/.test(encryptedHex)
  ) {
    throw new Error('Invalid encrypted payload encoding');
  }
  const key = getEncryptionKey(secretOverride);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function signOAuthState(data = {}, secretOverride) {
  const secret = secretOverride ?? env.sessionSecret;
  const payload = Buffer.from(
    JSON.stringify({ ...data, nonce: crypto.randomBytes(16).toString('hex'), iat: Date.now() })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOAuthState(state, maxAgeMs = 10 * 60 * 1000, secretOverride) {
  if (!state || typeof state !== 'string') return null;
  const dotIndex = state.indexOf('.');
  if (dotIndex <= 0) return null;
  const payload = state.slice(0, dotIndex);
  const sig = state.slice(dotIndex + 1);
  if (!payload || !sig || sig.includes('.')) return null;

  const secret = secretOverride ?? env.sessionSecret;
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.iat !== 'number') return null;
    if (Date.now() - parsed.iat > maxAgeMs || Date.now() < parsed.iat - 5000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function sha256Short(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex').slice(0, 24);
}
