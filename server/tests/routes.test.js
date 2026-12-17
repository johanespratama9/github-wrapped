import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { isAllowedAvatarUrl } from '../src/services/github/avatarProxy.js';

test('avatar proxy allowlist strictly restricts host and protocol', () => {
  assert.equal(isAllowedAvatarUrl('https://avatars.githubusercontent.com/u/1?v=4'), true);
  assert.equal(isAllowedAvatarUrl('http://avatars.githubusercontent.com/u/1?v=4'), false);
  assert.equal(isAllowedAvatarUrl('https://evil.example/avatars.githubusercontent.com/a.png'), false);
  assert.equal(isAllowedAvatarUrl('http://127.0.0.1:3005/secret'), false);
});

test('HTTP routes validate inputs and expose health endpoint', async () => {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const healthResp = await fetch(`${base}/api/health`);
    assert.equal(healthResp.status, 200);
    const health = await healthResp.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.service, 'github-wrapped');

    const meResp = await fetch(`${base}/api/auth/me`);
    assert.equal(meResp.status, 200);
    const me = await meResp.json();
    assert.equal(me.authenticated, false);
    assert.equal('accessToken' in me, false);

    const badUserResp = await fetch(`${base}/api/wrapped/invalid--username!`);
    assert.equal(badUserResp.status, 400);

    const badYearResp = await fetch(`${base}/api/wrapped/octocat?year=1999`);
    assert.equal(badYearResp.status, 400);

    const badCardResp = await fetch(`${base}/api/card/bad_user!.svg`);
    assert.equal(badCardResp.status, 400);
    assert.match(badCardResp.headers.get('content-type') || '', /image\/svg\+xml/);
    assert.equal(badCardResp.headers.get('x-content-type-options'), 'nosniff');

    const badAvatarResp = await fetch(`${base}/api/avatar/bad_user!`);
    assert.equal(badAvatarResp.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
