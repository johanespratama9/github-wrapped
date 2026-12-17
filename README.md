# GitHub Wrapped (`gitwrap.senahoj.my.id`)

Platform rekap tahunan aktivitas GitHub untuk `https://gitwrap.senahoj.my.id`.

## Fitur

- **Lookup publik langsung**: Cukup masukkan username GitHub dan pilih tahun. Mendukung GraphQL penuh lewat `GITHUB_TOKEN` server maupun mode Ringkasan Publik (REST API + kalender kontribusi publik) tanpa token.
- **GitHub OAuth opsional**: Scope minimal `read:user` (dengan opsi centang `repo` untuk repositori privat). Token dienkripsi AES-256-GCM di dalam cookie HTTP-only `gw_session`.
- **Dashboard & Almanac**: Peta kontribusi 52 minggu, grafik bulanan, distribusi hari dan jam aktif (sampel commit dengan cakupan transparan), bahasa pemrograman, tabel repositori teratas, dan arketipe deterministik.
- **10 Slide cerita interaktif**: Navigasi klik, keyboard (panah/Spasi), dan swipe. Slide otomatis disembunyikan bila datanya tidak tersedia.
- **Ekspor media sosial**: PNG satuan atau bundel ZIP dalam format Story `1080x1920` (9:16), Feed `1080x1350` (4:5), dan Square `1080x1080` (1:1).
- **Kartu SVG README**: Endpoint `/api/card/:username.svg?year=2026&theme=moss|paper` siap disematkan di `README.md` profil GitHub.
- **Dwibahasa ID/EN** dengan pilihan tahun dinamis sesuai usia akun.

## Dokumentasi

- [Arsitektur](docs/ARCHITECTURE.md)
- [Referensi API](docs/API.md)
- [Panduan Deployment](docs/DEPLOYMENT.md)

## Menjalankan Secara Lokal

```bash
npm install
npm --prefix server install
npm --prefix client install
cp .env.example server/.env
npm test
npm run dev
```
