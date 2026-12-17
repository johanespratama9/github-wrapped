import { Router } from 'express';
import axios from 'axios';
import { env } from '../config/env.js';
import { encryptPayload, sha256Short, signOAuthState, verifyOAuthState } from '../utils/crypto.js';
import { deleteMemoryByPrefix } from '../utils/cache.js';
import { SESSION_COOKIE_NAME } from '../middleware/sessionAuth.js';

const router = Router();
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    maxAge: SESSION_MAX_AGE_MS,
    path: '/',
  };
}

router.get('/github', (req, res) => {
  if (!env.github.oauthEnabled) {
    return res.status(503).json({
      error: {
        code: 'OAUTH_DISABLED',
        message: 'Login GitHub OAuth belum dikonfigurasi pada server ini.',
      },
    });
  }

  const includePrivate = req.query.includePrivate === '1' || req.query.includePrivate === 'true';
  const scope = includePrivate ? 'read:user repo' : 'read:user';
  const state = signOAuthState({ includePrivate });

  const authorizeUrl = new URL('https://github.com/login/oauth/authorize');
  authorizeUrl.searchParams.set('client_id', env.github.clientId);
  authorizeUrl.searchParams.set('redirect_uri', env.github.redirectUri);
  authorizeUrl.searchParams.set('scope', scope);
  authorizeUrl.searchParams.set('state', state);

  return res.redirect(authorizeUrl.toString());
});

router.get('/github/callback', async (req, res) => {
  const redirectBase = `${env.clientUrl}/auth/callback`;
  if (!env.github.oauthEnabled) {
    return res.redirect(`${redirectBase}?status=error&reason=oauth_disabled`);
  }

  const { code, state, error } = req.query;
  if (error) {
    return res.redirect(`${redirectBase}?status=error&reason=access_denied`);
  }
  const verifiedState = verifyOAuthState(String(state || ''));
  if (!code || !verifiedState) {
    return res.redirect(`${redirectBase}?status=error&reason=invalid_state`);
  }

  try {
    const tokenResp = await axios.post(
      'https://github.com/login/oauth/access_token',
      {
        client_id: env.github.clientId,
        client_secret: env.github.clientSecret,
        code: String(code),
        redirect_uri: env.github.redirectUri,
      },
      {
        headers: { Accept: 'application/json' },
        timeout: 12000,
      }
    );

    const accessToken = tokenResp.data?.access_token;
    if (!accessToken) {
      return res.redirect(`${redirectBase}?status=error&reason=token_exchange_failed`);
    }

    const userResp = await axios.get('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'gitwrap-senahoj/1.0',
      },
      timeout: 10000,
    });

    const ghUser = userResp.data;
    const sessionPayload = {
      accessToken,
      includePrivate: Boolean(verifiedState.includePrivate),
      exp: Date.now() + SESSION_MAX_AGE_MS,
      user: {
        id: ghUser.id,
        login: ghUser.login,
        name: ghUser.name || ghUser.login,
        avatarUrl: `/api/avatar/${encodeURIComponent(ghUser.login)}`,
      },
    };

    res.cookie(SESSION_COOKIE_NAME, encryptPayload(JSON.stringify(sessionPayload)), cookieOptions());
    return res.redirect(
      `${redirectBase}?status=ok&login=${encodeURIComponent(ghUser.login)}`
    );
  } catch {
    return res.redirect(`${redirectBase}?status=error&reason=oauth_failed`);
  }
});

router.get('/me', (req, res) => {
  res.json({
    authenticated: Boolean(req.session?.user),
    oauthEnabled: env.github.oauthEnabled,
    githubTokenConfigured: Boolean(env.github.token),
    includePrivate: Boolean(req.session?.includePrivate),
    user: req.session?.user || null,
  });
});

router.post('/logout', (req, res) => {
  if (req.session?.accessToken) {
    deleteMemoryByPrefix(`priv:${sha256Short(req.session.accessToken)}:`);
  }
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

export default router;
