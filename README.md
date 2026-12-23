<div align="center">

# 🎱 P6 — Split Bill

**Foto struknya, biar JARVIS yang ngitung. Bagi sesuai jam main, bukan bagi rata.**

Aplikasi split bill buat circle nongkrong & billiard. Satu orang nalangin, sisanya tinggal setor.
Ga ada admin, ga ada drama, semua perubahan kecatat.

![Node](https://img.shields.io/badge/Node-24-339933?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)
![SQLite](https://img.shields.io/badge/node%3Asqlite-built--in-003B57?logo=sqlite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)

<img src="docs/screenshots/beranda.png" width="230" alt="Beranda dengan rekap akhir tahun dan Mode Natal" />
<img src="docs/screenshots/tagihan.png" width="230" alt="Detail tagihan: bagian tiap orang dihitung per menit main" />
<img src="docs/screenshots/pesta.jpg" width="230" alt="Tombol musik: lagu, laser DJ, dan hujan konfeti" />

<sub>Screenshot pakai data contoh. Nama dan angkanya karangan.</sub>

</div>

---

## Kenapa ada P6?

Abis main billiard, struknya satu tapi yang main beda-beda jamnya. Ada yang dateng telat, ada yang cuma minum, ada yang pesen kentang berdua doang. Bagi rata itu ga adil, ngitung manual itu ribet.

P6 beresin itu: foto struk → item kebaca sendiri → tiap orang dapet bagian yang pas → yang nalangin tinggal nunggu transferan.

## ✨ Fitur

| | |
|---|---|
| 📸 **Scan struk pakai AI** | Foto struk, JARVIS (model vision via API yang kompatibel OpenAI) baca item, harga, pajak, tanggal, sampai alamat tempatnya. Hasil scan di-cache, jadi struk yang sama ga dibaca dua kali. |
| ⏱️ **Bagi per menit main** | Harga meja dibagi sebanding lama main tiap orang. Kalau total jam peserta ga cocok sama durasi di struk, porsinya dinormalisasi otomatis. |
| 🍟 **Banyak cara bagi** | Per item bisa: bagi rata, punya satu orang, dibagi beberapa orang, atau per porsi (misal jumlah botol). Pajak & service ikut kebagi proporsional, item tanpa pajak (ongkir, Gocar) bisa dikecualikan. |
| 💸 **Yang nalangin & setoran** | Jelas siapa yang bayar duluan, siapa yang udah setor, siapa yang belum. Nomor rekening yang nalangin muncul di tagihan, tinggal salin. |
| 🔗 **Link pendek** | Bagiin tagihan ke grup pakai link pendek plus preview gambar struk. |
| 🗺️ **Lokasi tagihan** | Lokasi diambil dari GPS foto atau alamat di struk, ditampilin di peta. |
| 📜 **Log semua perubahan** | Ga ada admin. Semua orang bisa ubah, tapi semuanya kecatat: siapa ngubah apa, kapan. |
| ⚡ **Live update** | Ada yang nandain lunas? Layar temen lo ikut update sendiri (Server-Sent Events). |
| 🎄 **Mode Natal & akhir tahun** | Aktif otomatis 1 Des – 6 Jan: salju, Santa ngintip, lampu kelap-kelip di tombol, rekap "struk akhir tahun", dan tombol musik yang nyalain laser DJ + konfeti. Bisa dimatiin di halaman profil. |

## 🧱 Tech stack

- **Frontend:** React 19, React Router 7, Vite 8, Tailwind CSS 4, Motion, MapLibre GL, Lucide icons
- **Backend:** Express 5 jalan di Node 24 pakai `tsx` (TypeScript langsung, tanpa build step server)
- **Database:** `node:sqlite` bawaan Node, satu file, ga perlu install database apa-apa
- **Validasi:** Zod · **Gambar:** sharp · **Test:** `node --test`

## 🚀 Jalanin di laptop

Butuh **Node 24** (lihat `.nvmrc`). Kalau pakai nvm: `nvm use`.

```bash
git clone https://github.com/wkwkland69/penam.git
cd penam
npm install
cp .env.example .env    # terus isi APP_PASSWORD dan lainnya
npm run dev
```

Buka **http://localhost:5173**. Vite jalan di port 5173 dan nerusin `/api` ke server Express di port 3000. Database dan foto struk kesimpen di folder `data/` (udah di-`.gitignore`).

Login pakai nama siapa aja + password yang lo isi di `APP_PASSWORD`. Nama baru otomatis jadi akun baru.

### Isi `.env`

| Variabel | Wajib | Buat apa |
|---|---|---|
| `APP_PASSWORD` | ✅ | Password bareng satu circle. Server nolak jalan kalau kosong. |
| `SESSION_SECRET` | | Kunci tanda tangan cookie login (min. 16 karakter). Kosongin aja, nanti dibikin otomatis di `data/session.secret`. |
| `PORT`, `HOST` | | Default `3000` dan `0.0.0.0`. |
| `LLM_BASE_URL` | | URL API yang kompatibel OpenAI (yang punya endpoint `/chat/completions`). |
| `LLM_API_KEY` | | API key buat URL di atas. |
| `LLM_VISION_MODELS` | | Daftar model vision dipisah koma. Dipakai gantian, kalau satu gagal lanjut ke berikutnya. |
| `GEOCODE` | | Isi `off` buat matiin pencarian alamat (OpenStreetMap Nominatim). |
| `DB_PATH`, `UPLOAD_DIR` | | Ganti lokasi database / folder foto kalau perlu. |

> Ga punya API key LLM? Gapapa. Scan struk bakal nolak dengan sopan, tapi semua fitur lain tetap jalan dan tagihan bisa diisi manual.

### Perintah

```bash
npm run dev         # server + web bareng, auto-reload
npm test            # semua test (split, auth, API, scan, geocode)
npm run typecheck   # cek TypeScript
npm run build       # build frontend ke dist/
npm start           # jalanin mode production (server sekalian nyajiin dist/)
```

## 🗂️ Isi repo

```
penam/
├── server/            # Express API
│   ├── app.ts         # semua route /api
│   ├── repo.ts        # query ke SQLite
│   ├── db.ts          # skema & migrasi
│   ├── ai.ts          # scan struk pakai LLM vision
│   ├── scanJobs.ts    # scan jalan di background, HP boleh dikunci
│   ├── geocode.ts     # alamat struk → koordinat
│   └── *.test.ts      # test-nya di sini
├── shared/
│   ├── split.ts       # ⭐ logika pembagian tagihan (dipakai server & web)
│   └── types.ts       # tipe data bareng
├── src/               # React app
│   ├── pages/         # Beranda, Catat tagihan, Detail, Log, Profil
│   ├── components/    # kartu, peta, form rekening, dll
│   ├── festive/       # 🎄 Mode Natal: salju, Santa, laser, konfeti, musik
│   └── lib/           # API client, format rupiah, kompres gambar, EXIF
└── public/            # file statis (lagu Mode Natal)
```

Mau ngerti cara ngitungnya? Mulai dari **`shared/split.ts`** dan test-nya di **`server/split.test.ts`**. Semua aturan pembagian ada di situ.

## 🤖 Buat yang vibe coding / pakai AI agent

Repo ini udah siap diajak ngoding bareng AI. Arahin agent lo (Claude Code, Codex, Cursor, Copilot, dll) ke **[`AGENTS.md`](AGENTS.md)**. Isinya peta arsitektur, file kunci, konvensi, dan aturan yang ga boleh dilanggar, ditulis biar enak dibaca agent maupun manusia. Claude Code ngebacanya otomatis lewat `CLAUDE.md`.

Contoh prompt buat mulai:

> Baca AGENTS.md. Tambahin opsi "bagi ongkir per jarak" di shared/split.ts, lengkap sama test-nya, terus pastiin `npm test && npm run typecheck && npm run build` lolos.

## 🤝 Mau ikut ngoprek?

Seneng banget! Alurnya:

1. **Fork** repo ini, terus clone fork lo.
2. Bikin branch: `git checkout -b fitur/nama-fiturnya`.
3. Ngoding. Pastiin ini lolos sebelum commit:
   ```bash
   npm test && npm run typecheck && npm run build
   ```
4. Commit yang jelas, misal `feat: bagi ongkir per jarak` atau `fix: pajak ga kebagi dua kali`.
5. Push ke fork lo, terus buka **Pull Request** ke `main`. Ceritain apa yang berubah dan kenapa. Kalau ngubah tampilan, lampirin screenshot.

Beberapa pegangan biar konsisten:

- **Gaya tampilan:** minimalis ala struk belanja. Kertas krem, tinta gelap, angka pakai font monospace.
- **Bahasa di UI:** Indonesia santai, gue/lo. Pendek, jelas, ga kaku.
- **Uang selalu integer rupiah.** Jangan pakai desimal, biar ga ada selisih receh.
- **Ubah logika bagi tagihan?** Tambahin test di `server/split.test.ts`.
- **Jangan commit** `.env`, isi folder `data/`, password, API key, atau data asli orang.

Nemu bug atau punya ide? Buka **Issue** aja, ceritain sesantai mungkin.

## Terima kasih

- **Alex ([@shalexandeer](https://github.com/shalexandeer))**: redesign di [PR #1](https://github.com/wkwkland69/penam/pull/1) jadi inspirasi slider "geser kalau udah transfer" yang proses dan getarnya kerasa, tab Item / Log perubahan, sama mode malam. Makasih banyak, Lex! 🙌

---

<div align="center">
<sub>Dibikin buat circle penam 🎱 · dari yang males ngitung, untuk yang males ngitung</sub>
</div>
