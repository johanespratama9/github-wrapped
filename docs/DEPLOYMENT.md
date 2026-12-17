# Panduan Deployment (`gitwrap.senahoj.my.id`)

## Konfigurasi Server

- Direktori proyek: `/path/to/github-wrapped`
- Proses PM2: `github-wrapped` pada `http://127.0.0.1:3020`
- Reverse proxy Apache/Nginx: mengarahkan trafik non-`.well-known` ke `http://127.0.0.1:3020`
- DNS: Record `A gitwrap.senahoj.my.id -> <SERVER_IP>` (Proxied via Cloudflare)

## Langkah Deployment

1. Pastikan subdomain `gitwrap.senahoj.my.id` terdaftar pada web server / panel hosting Anda dengan SSL aktif.
2. Konfigurasi `server/.env` (lihat `.env.example`), isi `SESSION_SECRET` dan `TOKEN_ENCRYPTION_KEY` minimal 32 karakter acak, dan opsional isi `GITHUB_TOKEN` (token read-only tanpa scope) atau kredensial OAuth App.
3. Build frontend dan jalankan test:
   ```bash
   cd /path/to/github-wrapped
   npm test
   npm run build
   ```
4. Start dengan PM2:
   ```bash
   pm2 start ecosystem.config.cjs
   pm2 save
   ```
5. Verifikasi lokal dan publik:
   ```bash
   curl -sf http://127.0.0.1:3020/api/health
   curl -sfI https://gitwrap.senahoj.my.id/api/health
   ```
