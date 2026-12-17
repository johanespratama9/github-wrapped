# Arsitektur GitHub Wrapped

## Monorepo

- `client/`: React 18, Vite 6, Tailwind CSS v4, React Router 7, Recharts, Framer Motion, `html-to-image`, `jszip`.
- `server/`: Node.js 20 ESM, Express 4, Axios, Cheerio, Zod, Helmet, cookie-parser, express-rate-limit.

## Pipeline Sumber Data

1. **OAuth Login (`oauth-private` / `oauth-public`)**: Menggunakan token milik pengguna melalui GitHub GraphQL API. Cache disimpan hanya di memori server selama 10 menit dan dikunci ke hash SHA-256 token pengguna.
2. **Server `GITHUB_TOKEN` (`server-graphql`)**: Menggunakan token read-only pada `server/.env` untuk mengambil GraphQL penuh bagi lookup username publik. Cache disimpan di memori dan file JSON lokal `server/cache/` selama `CACHE_TTL_SECONDS`.
3. **Fallback Tanpa Token (`public-fallback`)**: Menggunakan GitHub REST API publik ditambah parser HTML kalender `https://github.com/users/:login/contributions`.

## Batas Keamanan

- `GITHUB_CLIENT_SECRET` dan `GITHUB_TOKEN` hanya berada di server.
- Token OAuth dienkripsi AES-256-GCM di dalam cookie HTTP-only `gw_session`.
- CSRF `state` OAuth ditandatangani HMAC-SHA256 dan diverifikasi dengan `crypto.timingSafeEqual`.
- Proxy `/api/avatar/:username` membatasi allowlist ke `https://avatars.githubusercontent.com/`.
- Endpoint `/api/card/:username.svg` melakukan XML-escaping penuh dan tidak pernah memakai sesi privat.
