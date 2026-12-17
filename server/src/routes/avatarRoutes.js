import { Router } from 'express';
import { buildUsernameSchema } from '../utils/validation.js';
import { fetchGitHubAvatarBuffer } from '../services/github/avatarProxy.js';

const router = Router();

router.get('/:username', async (req, res) => {
  let login;
  try {
    login = buildUsernameSchema().parse(req.params.username);
  } catch {
    return res.status(400).json({ error: { code: 'INVALID_USERNAME', message: 'Username tidak valid.' } });
  }

  try {
    const result = await fetchGitHubAvatarBuffer(login);
    if (!result) {
      return res.status(404).end();
    }
    res
      .status(200)
      .set('Content-Type', result.contentType)
      .set('Cache-Control', 'public, max-age=3600')
      .set('Cross-Origin-Resource-Policy', 'same-origin')
      .send(result.buffer);
  } catch {
    return res.status(404).end();
  }
});

export default router;
