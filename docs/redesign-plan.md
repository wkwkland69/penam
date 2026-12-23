# Rencana implementasi redesign P6

Branch: `redesign/beui`. Acuan desain: prototype interaktif di canvas "P6 redesign" (board `P-Proto`). Murni tampilan: `shared/`, `server/`, dan `data/` ga disentuh.

## Keputusan yang udah disetujui

| Hal | Keputusan |
|---|---|
| Gaya | Monokrom ala beUI, aksen biru tua `#1d4ed8`. Gaya struk cuma dipakai buat struk di detail tagihan dan cap LUNAS |
| Tema | Terang dan gelap, ngikutin sistem (`.dark` di `<html>`, dipasang `index.html`) |
| Library | beUI (MIT, `github.com/starc007/ui-components`, commit `9a5ab82`) buat semua tombol dan kontrol. Liquid Glass `GlassSlideToConfirm` (MIT) cuma buat geser bayar |
| Font | Plus Jakarta Sans (judul), Inter (isi), JetBrains Mono (angka, kelas `.num`), lewat `@fontsource-variable` supaya jalan offline |
| Warna status | Hijau = sukses/lunas, amber = peringatan/belum, biru = info/nalangin, merah = error/hapus, abu = netral |
| Bentuk | Semua kontrol pil (`rounded-full`), wadah `rounded-2xl`, tinggi kontrol 36/40/48. Kartu pakai garis, tanpa bayangan. Satu bayangan buat panel ngambang |

## Fase 1 — fondasi (selesai)

| Langkah | Hasil |
|---|---|
| Alias `@/` → `src/` | `tsconfig.json`, `vite.config.ts` |
| Dependency | `clsx`, `tailwind-merge`, `@floating-ui/dom`, tiga `@fontsource-variable/*` |
| Komponen beUI | Disalin apa adanya ke `src/components/motion/**` dan `src/lib/**` (75 file). Jangan diedit; kalau perlu beda, bungkus |
| Liquid Glass | `src/components/liquid-glass/**` (8 file), disalin apa adanya. `glass-sweep`, `glass-gather`, `glass-wave-model`, `glass-wave-renderer` dari commit `eb79ea7` buat efek layar pas lunas |
| Token | `src/index.css`: token beUI + warna prototype + warna status. Nama token lama (`paper`, `ink`, `soft`, `line`, `ok`) dipetakan ke yang baru sampai semua halaman pindah |
| Mode gelap | Skrip kecil di `index.html` |

Cara pasangnya salin manual dari repo beUI (README-nya ngebolehin), bukan `shadcn add`, jadi `components.json` ga dibutuhin.

## Pemetaan komponen

| Di desain | Komponen | Import |
|---|---|---|
| Semua tombol | `Button` | `@/components/motion/button` |
| Kolom isian, pilihan | `Input`, `Select` | `@/components/motion/input`, `.../select` |
| Filter dan tab | `Tabs` | `.../tabs` |
| Centang, saklar | `Checkbox`, `Switch` | `.../checkbox`, `.../switch` |
| Jumlah jam / porsi | `AdaptiveStepper` | `.../adaptive-stepper` |
| Sheet dari bawah | `BottomSheet` | `.../bottom-sheet` |
| Menu titik tiga | `DropdownMenu` | `.../dropdown-menu` |
| Konfirmasi hapus / keluarin | `MorphingModal` | `.../morphing-modal` |
| Toast | `AnimatedToastStack` + store-nya | `.../animated-toast-stack` |
| Badge status | `AnimatedBadge` | `.../animated-badge` |
| Nominal yang berubah | `AnimatedNumber` | `.../animated-number` |
| Lipatan di Gue | `BouncyAccordion` | `.../bouncy-accordion` |
| Salin, bagikan | `CopyButton`, `ShareButton` | `.../copy-button`, `.../share-button` |
| Nav bawah + tombol Catat | `Dock` + `BloomMenu` | `.../dock`, `.../bloom-menu` |
| Geser bayar | `GlassSlideToConfirm` | `@/components/liquid-glass/glass-slide-to-confirm` |
| Efek layar pas lunas | `pullPage` + `sweepPage` (halaman condong pas ditarik, gelombang warna pas lunas) | `@/components/liquid-glass/glass-sweep` |

Yang dibikin sendiri karena ga ada di library: cahaya hero di kartu Beranda (`HeroLight`, shader WebGL dari prototype), tumpukan kartu tagihan, struk + cap LUNAS, avatar (beUI cuma punya grup), kolom tanggal, peta lokasi.

## Fase 2 — halaman (selesai, nunggu review lokal)

Urutan: 2a dulu sendirian (dia bikin komponen bareng), lalu 2b–2d bareng. Tiap bagian satu commit.

| Bagian | File | Isi |
|---|---|---|
| 2a Kerangka + Beranda + Masuk | `App.tsx`, `BottomNav`, `PageHeader`, `Avatar`, `StatusStamp`, `BillCard`, `Home`, `Login`, `NamePicker`, baru: `HeroLight`, `StatusBadge`, `lib/toast` | Header, nav 3 item dengan tombol Catat yang mekar jadi Scan/Manual, tumpukan kartu + cahaya, daftar tagihan, filter, keadaan kosong, masuk + pilih nama, toast global |
| 2b Detail tagihan | `BillDetail`, `MyShareCard`, `PayoutCard`, `ShareLink`, `LocationMap` (gaya aja) | Struk + cap, tab, geser bayar, menu, edit, hapus, peserta, item, riwayat, foto struk, lokasi |
| 2c Catat | `NewBill`, `PortionPicker`, `DateField` | Alur scan/manual, peserta, item, cek. Logika scan dan itungan ga diubah |
| 2d Log + Gue | `ActivityPage`, `ActivityList`, `Profile`, `PayoutForm` | Log dengan filter dan ikon berwarna, profil, rekening, Mode Natal |

## Aturan buat yang ngerjain

- Jangan ubah perilaku: semua `fetch`, state, validasi, dan teks error tetap. Yang berubah cuma markup dan kelas.
- Teks UI tetap bahasa Indonesia santai (gue/lo). Kalau prototype dan app beda teks, pakai teks app, kecuali label yang memang didesain ulang (mis. tombol tengah "Catat").
- Uang tetap integer rupiah, tampil lewat `rupiah()` dan kelas `.num`.
- Jangan edit `src/components/motion/**`, `src/lib/**` bawaan beUI, `src/components/liquid-glass/**`, dan bagian token di `src/index.css`. Kelas baru yang khusus satu halaman taruh di file komponennya (Tailwind), bukan di `index.css`.
- Fitur app yang ga ada di prototype tetap harus ada dan jalan, digayain ngikutin halaman sekitarnya.
- Mode Natal (`src/festive/**`) jangan dirombak. Cukup pastiin masih muncul dan ga nabrak tata letak baru.
- Selesai = `npm test && npm run typecheck && npm run build` hijau, dan halamannya dilihat di lebar 390px, terang dan gelap.

## Fase 3 — bersih-bersih

- Buang kelas lama di `index.css` yang udah ga dipakai (`.sheet`, `.btn`, `.field`, `.stamp` lama) dan pemetaan nama token lama.
- Update `AGENTS.md` (bagian gaya) dan screenshot di `README.md`.

## Yang belum pasti

- `package-lock.json` berubah lebih banyak dari enam paket baru, karena npm nulis ulang sebagian entri. Alamat mirror di lockfile dibiarin sama kayak aslinya.
- Adegan langit malam Mode Natal di Beranda: belum diputusin tetap ada atau dibuang. Sekarang masih ada, di bawah daftar tagihan.
- Peta lokasi belum pernah kelihatan di tampilan baru (server petanya keblokir di tempat ngerjain). Foto ber-GPS dan scan struk beneran (butuh LLM) juga belum dicoba.
- Catat: pratinjau "Bagian tiap orang" di langkah Cek belum ada, karena app lama ga ngitungnya di halaman itu. Tombol back browser keluar halaman, bukan mundur selangkah.
- Yang berubah perilakunya (bukan cuma tampilan), semuanya ngikutin prototype: baris Log bisa ditap, tombol "Hapus rekening", foto struk kebuka di penampil layar penuh, "Tambah item" di detail jadi sheet, baris "Jam main" di langkah Item/Cek.
