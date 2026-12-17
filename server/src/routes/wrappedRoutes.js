import { Router } from 'express';
import { buildUsernameSchema, buildWrappedQuerySchema } from '../utils/validation.js';
import { getWrappedData } from '../services/wrapped/wrappedService.js';

const router = Router();

router.get('/:username', async (req, res, next) => {
  try {
    const usernameSchema = buildUsernameSchema();
    const querySchema = buildWrappedQuerySchema();

    const login = usernameSchema.parse(req.params.username);
    const { year, tz, refresh } = querySchema.parse(req.query);

    const payload = await getWrappedData({
      login,
      year,
      tzOffsetMinutes: tz,
      refresh,
      session: req.session,
    });

    if (payload.meta.includesPrivate) {
      res.set('Cache-Control', 'private, no-store');
    } else {
      res.set('Cache-Control', 'public, max-age=300');
    }

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

export default router;
