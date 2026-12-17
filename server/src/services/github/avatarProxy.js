import axios from 'axios';

const ALLOWED_AVATAR_HOSTS = new Set(['avatars.githubusercontent.com']);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export function isAllowedAvatarUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && ALLOWED_AVATAR_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export async function fetchGitHubAvatarBuffer(login) {
  const candidateUrl = `https://avatars.githubusercontent.com/${encodeURIComponent(login)}?s=256`;
  if (!isAllowedAvatarUrl(candidateUrl)) {
    return null;
  }

  const resp = await axios.get(candidateUrl, {
    responseType: 'arraybuffer',
    maxContentLength: MAX_AVATAR_BYTES,
    maxBodyLength: MAX_AVATAR_BYTES,
    maxRedirects: 2,
    timeout: 8000,
    validateStatus: (s) => s >= 200 && s < 400,
    headers: {
      'User-Agent': 'gitwrap-senahoj/1.0',
      Accept: 'image/png,image/jpeg,image/webp,image/*;q=0.8',
    },
  });

  const finalUrl = resp.request?.res?.responseUrl || candidateUrl;
  if (!isAllowedAvatarUrl(finalUrl)) {
    return null;
  }

  const contentType = String(resp.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!contentType.startsWith('image/')) {
    return null;
  }

  return {
    buffer: Buffer.from(resp.data),
    contentType,
  };
}
