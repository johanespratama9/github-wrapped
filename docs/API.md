# Referensi REST API

Semua endpoint berada di bawah `/api`.

- `GET /api/health`: Status server, uptime, `oauthEnabled`, `githubTokenConfigured`.
- `GET /api/auth/github?includePrivate=0|1`: Mengarahkan ke halaman otorisasi GitHub OAuth (bila aktif).
- `GET /api/auth/github/callback`: Memverifikasi HMAC `state`, menukar `code`, menyimpan cookie `gw_session`.
- `GET /api/auth/me`: Mengembalikan status autentikasi dan profil ringkas (tanpa token).
- `POST /api/auth/logout`: Menghapus cookie `gw_session` dan cache privat di memori.
- `GET /api/wrapped/:username?year=2026&tz=420&refresh=0`: Payload laporan tahunan lengkap.
- `GET /api/card/:username.svg?year=2026&theme=moss|paper`: Kartu ringkasan SVG publik untuk README GitHub.
- `GET /api/avatar/:username`: Proxy avatar same-origin dari `avatars.githubusercontent.com`.
