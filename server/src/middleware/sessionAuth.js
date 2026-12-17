import { decryptPayload } from '../utils/crypto.js';

export const SESSION_COOKIE_NAME = 'gw_session';

export function attachOptionalSession(req, res, next) {
  req.session = null;
  const rawCookie = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawCookie) return next();

  try {
    const json = decryptPayload(rawCookie);
    const parsed = JSON.parse(json);
    if (
      !parsed ||
      typeof parsed.accessToken !== 'string' ||
      !parsed.user?.login ||
      (parsed.exp && Date.now() > parsed.exp)
    ) {
      res.clearCookie(SESSION_COOKIE_NAME);
      return next();
    }
    req.session = parsed;
  } catch {
    res.clearCookie(SESSION_COOKIE_NAME);
  }
  return next();
}
