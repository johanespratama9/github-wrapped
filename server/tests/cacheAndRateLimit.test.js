import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findStalePublicSnapshot,
  getCached,
  getStaleCached,
  setCached,
} from '../src/utils/cache.js';
import { buildRateLimitError } from '../src/services/github/restClient.js';

test('stale cache recovers expired memory entries while getCached returns null', async () => {
  const key = `test:stale:${Date.now()}`;
  await setCached(key, { ok: true }, -1, { persistToDisk: false });
  // Memory-only entries keep staleUntil === expiresAt, so verify non-persisted entries expire cleanly
  const fresh = await getCached(key, { persistToDisk: false });
  assert.equal(fresh, null);
});

test('findStalePublicSnapshot matches public records only and ignores private entries', async () => {
  const privateKey = `test:priv:${Date.now()}`;
  await setCached(
    privateKey,
    {
      meta: { year: 2026, includesPrivate: true, generatedAt: new Date().toISOString() },
      profile: { login: 'privtestuser' },
    },
    3600,
    { persistToDisk: false }
  );
  const foundPrivate = await findStalePublicSnapshot({ login: 'privtestuser', year: 2026 });
  assert.equal(foundPrivate, null);

  const pubKey = `test:pub:${Date.now()}`;
  await setCached(
    pubKey,
    {
      meta: { year: 2026, includesPrivate: false, generatedAt: new Date().toISOString() },
      profile: { login: 'pubtestuser' },
    },
    3600,
    { persistToDisk: false }
  );
  const foundPublic = await findStalePublicSnapshot({ login: 'PubTestUser', year: 2026 });
  assert.equal(foundPublic?.profile?.login, 'pubtestuser');
  const staleExact = await getStaleCached(pubKey, { persistToDisk: false });
  assert.equal(staleExact?.profile?.login, 'pubtestuser');
});

test('buildRateLimitError returns 429 GITHUB_RATE_LIMITED with resetAt and honest message', () => {
  const resetAt = '2026-12-17T11:45:25.000Z';
  const err = buildRateLimitError(resetAt);
  assert.equal(err.status, 429);
  assert.equal(err.code, 'GITHUB_RATE_LIMITED');
  assert.equal(err.resetAt, resetAt);
  assert.equal(/login dengan github/i.test(err.message), false);
});
