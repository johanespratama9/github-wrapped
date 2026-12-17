import { Router } from 'express';
import { env } from '../config/env.js';

const router = Router();
const startedAt = Date.now();

router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'github-wrapped',
    version: '1.0.0',
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    oauthEnabled: env.github.oauthEnabled,
    githubTokenConfigured: Boolean(env.github.token),
  });
});

export default router;
