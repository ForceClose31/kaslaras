# KasLaras

Aplikasi web pengelolaan keuangan pribadi berbahasa Indonesia dengan pencatatan buku kas, amplop anggaran, analisis pengeluaran, target dana, simulasi pelunasan utang (Avalanche vs Snowball), catatan keuangan, dan penasihat berbasis data aktual.

## Arsitektur & Stack

- **Runtime**: Node.js 24 (TypeScript, proses tunggal untuk API dan berkas statis)
- **Backend**: Hono + `node:sqlite` (`DatabaseSync` dengan mode WAL dan foreign key aktif) + Zod
- **Frontend**: React 19 + Vite 6 + Tailwind CSS v4 + Motion
- **Desain**: Editorial Private Ledger dengan dukungan tema terang (Alabaster) dan gelap (Charcoal)

## Keamanan

- Kata sandi di-hash dengan `scrypt` (`N=16384, r=8, p=1`) dan salt acak 16-byte serta perbandingan `timingSafeEqual`.
- Sesi menggunakan cookie `HttpOnly`, `SameSite=Lax` dengan token SHA-256 tersimpan di SQLite dan pencabutan sesi perangkat lain otomatis saat ganti kata sandi.
- Proteksi CSRF memeriksa kecocokan `Origin`/`Host` serta header permintaan pada metode mutasi.
- Rate limiter sliding-window pada rute autentikasi dan percakapan penasihat.
- API key penyedia LLM eksternal (opsional) dienkripsi di SQLite menggunakan `AES-256-GCM`.
- Ekspor CSV menetralkan awalan formula spreadsheet (`=`, `+`, `-`, `@`).

## Menjalankan Secara Lokal

Prasyarat: Node.js >= 24.

```bash
npm install
cp .env.example .env
npm run dev
```

Frontend Vite berjalan di `http://localhost:5173` dan memproksi `/api` ke server Hono di `http://localhost:3000`.

## Build Produksi & Deploy Ringan

```bash
npm run build
npm start
```

Atau jalankan dengan Docker:

```bash
APP_SECRET="ganti-dengan-string-acak-panjang" docker compose up -d --build
```

## Pengujian

```bash
npm test
npm run typecheck
```
