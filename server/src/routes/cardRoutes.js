import { Router } from 'express';
import { buildCardQuerySchema, buildUsernameSchema } from '../utils/validation.js';
import { getWrappedData } from '../services/wrapped/wrappedService.js';
import { buildErrorSvg, buildSummarySvg } from '../services/card/svgCardBuilder.js';

const router = Router();

router.get('/:usernameSvg', async (req, res) => {
  const rawParam = String(req.params.usernameSvg || '');
  const rawUsername = rawParam.endsWith('.svg') ? rawParam.slice(0, -4) : rawParam;

  const usernameSchema = buildUsernameSchema();
  const querySchema = buildCardQuerySchema();

  let login;
  let query;
  try {
    login = usernameSchema.parse(rawUsername);
    query = querySchema.parse(req.query);
  } catch {
    res
      .status(400)
      .set('Content-Type', 'image/svg+xml; charset=utf-8')
      .set('X-Content-Type-Options', 'nosniff')
      .send(buildErrorSvg('Invalid GitHub username or query parameter.'));
    return;
  }

  try {
    const wrapped = await getWrappedData({
      login,
      year: query.year,
      tzOffsetMinutes: 420,
      refresh: false,
      session: null, // Public README cards never leak private OAuth sessions
    });

    const svg = buildSummarySvg(wrapped, { theme: query.theme });
    res
      .status(200)
      .set('Content-Type', 'image/svg+xml; charset=utf-8')
      .set('X-Content-Type-Options', 'nosniff')
      .set('Cache-Control', 'public, max-age=1800, s-maxage=3600')
      .send(svg);
  } catch (err) {
    const status = err?.status === 404 ? 404 : err?.status === 429 ? 429 : 502;
    res
      .status(status)
      .set('Content-Type', 'image/svg+xml; charset=utf-8')
      .set('X-Content-Type-Options', 'nosniff')
      .set('Cache-Control', 'public, max-age=120')
      .send(buildErrorSvg(err?.message || 'Unable to load GitHub Wrapped card.', { theme: query.theme }));
  }
});

export default router;
