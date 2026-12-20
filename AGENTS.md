# AGENTS.md

> Panduan buat AI agent (Claude Code, Codex, Cursor, Copilot, dkk.) **dan** manusia yang ngoding di repo ini.
> Baca ini dulu sebelum ngubah apa pun. Singkat, padat, dan bener-bener dipakai.

## TL;DR buat agent

- Ini **P6**, split bill PWA buat circle billiard/nongkrong. Express 5 + React 19 + Vite + `node:sqlite`, semua TypeScript strict.
- Inti bisnisnya ada di **`shared/split.ts`**. Ngubah cara bagi tagihan = wajib nambah test di `server/split.test.ts`.
- Sebelum bilang "selesai", jalanin: `npm test && npm run typecheck && npm run build`. Semua harus hijau.
- Uang = **integer rupiah**. Jangan pernah pakai float/desimal buat nominal.
- Teks UI = **bahasa Indonesia santai, gue/lo**. Error message juga.
- Jangan sentuh/hapus/reset **`data/`** (database + foto). Jangan commit `.env` atau data asli orang.

## Arsitektur sekilas

```
HP (React PWA) ──fetch /api──▶ Express 5 (server/app.ts) ──▶ node:sqlite (data/p6.db)
      ▲                              │
      └──── SSE /api/events ◀────────┘   (perubahan apa pun → semua layar refresh)

Scan struk: foto → POST /api/scan/jobs → server/scanJobs.ts → server/ai.ts
            → LLM vision (API kompatibel OpenAI, /chat/completions) → item terisi di form
```

- **Satu proses Node.** Dev: `tsx watch` buat API + Vite dev server (port 5173, proxy `/api` ke 3000). Production: `npm start` → Express nyajiin `dist/` juga.
- **Auth:** satu password bareng (`APP_PASSWORD` dari env) + nama. Nama baru = akun baru. Sesi = cookie bertanda tangan (`server/auth.ts`), kuncinya dari `SESSION_SECRET` atau `data/session.secret`.
- **Ga ada admin.** Semua member bisa ubah apa pun, makanya setiap perubahan **wajib** masuk `audit_log` (lihat `server/repo.ts`).
- **Logika bagi tagihan dipakai dua sisi:** server ngitung buat disimpan, web ngitung buat preview. Dua-duanya import dari `shared/split.ts`.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm install` | Install dependency (Node 24, lihat `.nvmrc`) |
| `cp .env.example .env` | Bikin config lokal. **`APP_PASSWORD` wajib diisi**, server nolak jalan kalau kosong |
| `npm run dev` | API + web bareng, auto-reload → http://localhost:5173 |
| `npm test` | Semua test (`node --test` via `tsx`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Build frontend ke `dist/` |
| `npm start` | Mode production di port `PORT` (default 3000) |

Tanpa `LLM_BASE_URL`/`LLM_API_KEY`, scan struk ngembaliin error yang rapi dan semua fitur lain tetap jalan. Pakai `GEOCODE=off` biar ga manggil OpenStreetMap waktu develop/test.

## Peta file penting

| File | Isinya | Kapan disentuh |
|---|---|---|
| `shared/split.ts` | Algoritma bagi tagihan: per menit main, rata, assigned, shared, porsi, pajak/service proporsional, pembulatan | Ngubah cara ngitung |
| `shared/types.ts` | Tipe data bareng server ↔ web | Nambah field |
| `server/app.ts` | Semua route `/api`, validasi Zod, SSE | Nambah/ubah endpoint |
| `server/repo.ts` | Query SQLite + nulis `audit_log` | Nambah query |
| `server/db.ts` | Skema tabel + `migrate()` | Nambah kolom/tabel |
| `server/ai.ts` | Prompt + parsing hasil scan struk, rotasi model | Ningkatin akurasi scan |
| `server/scanJobs.ts`, `server/scanCache.ts` | Scan di background + cache per gambar | Alur scan |
| `src/pages/*.tsx` | Halaman: Beranda, Catat tagihan (`NewBill`), Detail, Log, Profil | Ubah tampilan |
| `src/components/*` | Komponen UI kecil | Ubah tampilan |
| `src/festive/*` | Mode Natal (aktif 1 Des – 6 Jan) | Cuma kalau ngurusin efek musiman |
| `src/lib/api.ts` | Client API typed | Nambah endpoint di web |
| `src/index.css` | Token warna + kelas dasar (`.sheet`, `.btn`, `.field`, `.num`, `.stamp`) | Ubah gaya global |

## Konvensi kode

- **TypeScript strict**, ESM, tanpa `any` kalau bisa dihindari.
- **Validasi input di server pakai Zod** (lihat skema di atas `server/app.ts`). Jangan percaya data dari client.
- **Error ke user:** `res.status(4xx).json({ error: 'kalimat santai yang jelas' })`. Bilang apa yang salah dan harus ngapain, contoh: `'Password salah. Tanya yang ngajak main ya.'`
- **Skema DB berubah?** Tambahin `CREATE TABLE IF NOT EXISTS` buat tabel baru, atau `ALTER TABLE ... ADD COLUMN` di `migrate()` buat kolom baru. Harus aman dijalanin berkali-kali di DB lama. **Jangan pernah drop tabel/kolom atau bikin migrasi yang ngehapus data.**
- **Setiap mutasi data** (bikin, ubah, hapus, bayar) catat ke `audit_log` lewat helper di `server/repo.ts`.
- **Test baru?** Taruh di `server/*.test.ts` **dan daftarin di script `test` di `package.json`** (file-nya disebut satu-satu).
- Komentar kode boleh bahasa Indonesia, jelasin *kenapa*, bukan *apa*.

## Gaya UI

- **Estetika struk belanja:** kertas krem (`--color-paper`), kartu (`.sheet`), tinta gelap, aksen kuning. Angka pakai `.num` (monospace, tabular).
- **Mobile-first.** Target utama HP. Cek di lebar 390px. Hormati `safe-area-inset`.
- **Copy:** bahasa Indonesia santai, gue/lo, kalimat pendek, sentence case. Tombol bilang persis apa yang terjadi ("Scan struk", "Udah gue bayar").
- **Format uang:** pakai `rupiah()` dari `src/lib/format.ts`. Jangan format manual.
- Animasi seperlunya dan hormati `prefers-reduced-motion`.

## Aturan yang ga boleh dilanggar

1. **Jangan hapus, reset, atau overwrite `data/`** (berisi `p6.db`, foto struk, `session.secret`). Itu data asli circle.
2. **Jangan commit:** `.env`, isi `data/`, `dist/`, password, API key, nomor rekening, atau data asli orang. Data contoh pakai nama karangan.
3. **Password cuma dari env (`APP_PASSWORD`).** Jangan pernah tulis password di kode, test, atau UI.
4. **Nominal selalu integer rupiah.** Pembulatan diurus `shared/split.ts`, total bagian harus pas sama total tagihan (ga boleh selisih receh).
5. **Jangan ganti format cookie sesi atau cara nanda tangannya** tanpa alasan kuat. Itu bikin semua orang ke-logout.
6. **Test, typecheck, dan build harus lolos** sebelum commit/PR.

## Cara verifikasi perubahan

1. `npm test && npm run typecheck && npm run build`, semua harus lolos.
2. Ngubah perhitungan? Pastiin ada test yang ngecek angka persisnya, termasuk kasus pembulatan.
3. Ngubah tampilan? `npm run dev`, buka di lebar HP (390px), cek alurnya beneran jalan, bukan cuma compile. Screenshot buat PR.
4. Ngubah API? Tambahin kasus di `server/api.test.ts` (pakai DB sementara, bukan `data/p6.db`).
5. Ngubah skema DB? Jalanin di DB lama (copy-an) dan pastiin `migrate()` ga ngerusak data yang ada.

## Alur kontribusi

Fork → branch `fitur/...` atau `fix/...` → commit kecil dengan pesan jelas (`feat: ...`, `fix: ...`, `docs: ...`) → PR ke `main` dengan penjelasan apa yang berubah, kenapa, dan cara ngetesnya.
