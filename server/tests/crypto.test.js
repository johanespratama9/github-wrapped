import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptPayload,
  encryptPayload,
  signOAuthState,
  verifyOAuthState,
} from '../src/utils/crypto.js';

const TEST_KEY = 'a'.repeat(64);
const TEST_STATE_SECRET = 'b'.repeat(64);

test('AES-256-GCM encrypts and decrypts round-trip', () => {
  const input = JSON.stringify({ accessToken: 'gho_example_token_123', login: 'octocat' });
  const encrypted = encryptPayload(input, TEST_KEY);
  assert.notEqual(encrypted, input);
  assert.equal(encrypted.split(':').length, 3);
  const decrypted = decryptPayload(encrypted, TEST_KEY);
  assert.equal(decrypted, input);
});

test('AES-256-GCM rejects tampered ciphertext', () => {
  const encrypted = encryptPayload('secret-data', TEST_KEY);
  const parts = encrypted.split(':');
  const flippedChar = parts[2][0] === '0' ? '1' : '0';
  const tampered = `${parts[0]}:${parts[1]}:${flippedChar}${parts[2].slice(1)}`;
  assert.throws(() => decryptPayload(tampered, TEST_KEY));
});

test('OAuth state HMAC verifies valid state and rejects tampered or expired state', () => {
  const state = signOAuthState({ includePrivate: true }, TEST_STATE_SECRET);
  const verified = verifyOAuthState(state, 60_000, TEST_STATE_SECRET);
  assert.equal(verified?.includePrivate, true);

  const [payload, sig] = state.split('.');
  const badSig = `${payload}.${sig.slice(0, -1)}${sig.endsWith('a') ? 'b' : 'a'}`;
  assert.equal(verifyOAuthState(badSig, 60_000, TEST_STATE_SECRET), null);

  assert.equal(verifyOAuthState(state, -1000, TEST_STATE_SECRET), null);
  assert.equal(verifyOAuthState('malformed', 60_000, TEST_STATE_SECRET), null);
});
