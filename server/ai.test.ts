import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeScan } from './ai.ts';

function scan(overrides: Record<string, unknown>) {
  return normalizeScan({
    merchant: 'OUTBREAK POOL & BAR',
    billDate: '2026-11-21',
    tableMinutes: null,
    items: [],
    tax: 0,
    service: 0,
    discount: 0,
    total: 0,
    ...overrides,
  });
}

test('durasi meja dari model dipakai apa adanya', () => {
  const result = scan({ tableMinutes: 150 });
  assert.equal(result.tableMinutes, 150);
});

test('durasi meja ditebak dari nama item meja kalau model kosong', () => {
  const result = scan({
    items: [{ name: 'Meja billiard 2 jam', category: 'table', qty: 1, unitPrice: 100_000, total: 100_000 }],
  });
  assert.equal(result.tableMinutes, 120);
});

test('jam + menit di satu baris dijumlah benar', () => {
  const result = scan({
    items: [{ name: 'Billiard 1 jam 30 menit', category: 'table', qty: 1, unitPrice: 90_000, total: 90_000 }],
  });
  assert.equal(result.tableMinutes, 90);
});

test('baris tambahan jam ikut ditambahkan', () => {
  const result = scan({
    items: [
      { name: 'Meja billiard 2 jam', category: 'table', qty: 1, unitPrice: 100_000, total: 100_000 },
      { name: 'Tambah 1 jam', category: 'table', qty: 1, unitPrice: 50_000, total: 50_000 },
    ],
  });
  assert.equal(result.tableMinutes, 180);
});

test('dua meja paralel tidak dijumlah dua kali', () => {
  const result = scan({
    items: [
      { name: 'Billiard 1 jam meja 1', category: 'table', qty: 1, unitPrice: 50_000, total: 50_000 },
      { name: 'Billiard 1 jam meja 2', category: 'table', qty: 1, unitPrice: 50_000, total: 50_000 },
    ],
  });
  assert.equal(result.tableMinutes, 60);
});

test('tanpa durasi sama sekali hasilnya null supaya UI kasih warning', () => {
  const result = scan({
    items: [
      { name: 'Es teh manis', category: 'drink', qty: 2, unitPrice: 10_000, total: 20_000 },
      { name: 'Meja billiard', category: 'table', qty: 1, unitPrice: 100_000, total: 100_000 },
    ],
  });
  assert.equal(result.tableMinutes, null);
});

test('model mengirim 0 tetap dianggap kosong dan ditebak dari item', () => {
  const result = scan({
    tableMinutes: 0,
    items: [{ name: 'Paket 3 jam', category: 'package', qty: 1, unitPrice: 150_000, total: 150_000 }],
  });
  assert.equal(result.tableMinutes, 180);
});

// Jawaban asli qwen untuk struk Selat Solo Tenda Biru (28 Nov 2026):
// angka kanan (total baris) dibaca sebagai harga satuan lalu dikali qty lagi.
const SELAT_SOLO_QWEN = [
  { name: 'N.Gudeg Suwir', category: 'food', qty: 2, unitPrice: 50_000, total: 100_000 },
  { name: 'Ceker (5 pcs)', category: 'food', qty: 1, unitPrice: 15_000, total: 15_000 },
  { name: 'Selat Daging', category: 'food', qty: 3, unitPrice: 72_000, total: 216_000 },
  { name: 'Sop Matahari', category: 'food', qty: 1, unitPrice: 17_000, total: 17_000 },
  { name: 'Mendoan', category: 'food', qty: 1, unitPrice: 8_000, total: 8_000 },
  { name: 'Es Teh', category: 'drink', qty: 1, unitPrice: 5_000, total: 5_000 },
  { name: 'Es Teh Tawar', category: 'drink', qty: 2, unitPrice: 8_000, total: 16_000 },
  { name: 'Es Lemon Tea Tawar', category: 'drink', qty: 1, unitPrice: 6_000, total: 6_000 },
  { name: 'Le Minerale (600 ml)', category: 'drink', qty: 2, unitPrice: 10_000, total: 20_000 },
  { name: 'Selat Daging', category: 'food', qty: 2, unitPrice: 48_000, total: 96_000 },
  { name: 'Es Jeruk', category: 'drink', qty: 1, unitPrice: 10_000, total: 10_000 },
  { name: 'Es Lemon Tea', category: 'drink', qty: 1, unitPrice: 7_000, total: 7_000 },
  { name: 'Es Coklat', category: 'drink', qty: 1, unitPrice: 8_000, total: 8_000 },
  { name: 'Kerupuk', category: 'food', qty: 2, unitPrice: 2_000, total: 4_000 },
  { name: 'Kerupuk Sala', category: 'food', qty: 1, unitPrice: 0, total: 0 },
];

test('total baris yang dikali qty dua kali dikoreksi pakai total tercetak', () => {
  const result = scan({ merchant: 'Selat Solo Tenda Biru', items: SELAT_SOLO_QWEN, total: 266_000 });
  assert.equal(result.total, 266_000);
  assert.equal(result.totalMatches, true);
  assert.equal(result.items.length, 14);
  const selat = result.items.find((item) => item.name === 'Selat Daging' && item.qty === 3)!;
  assert.equal(selat.total, 72_000);
  assert.equal(selat.unitPrice, 24_000);
});

test('tanpa total tercetak, hasil model ga diutak-atik', () => {
  const result = scan({ items: SELAT_SOLO_QWEN, total: 0 });
  assert.equal(result.total, 528_000);
  assert.equal(result.totalMatches, null);
});

test('hasil model yang sudah cocok dengan total tercetak dibiarkan', () => {
  const result = scan({
    items: [
      { name: 'Es teh', category: 'drink', qty: 2, unitPrice: 5_000, total: 10_000 },
      { name: 'Nasi goreng', category: 'food', qty: 1, unitPrice: 20_000, total: 20_000 },
    ],
    total: 30_000,
  });
  assert.equal(result.total, 30_000);
  assert.equal(result.items[0]!.total, 10_000);
  assert.equal(result.totalMatches, true);
});

test('koreksi ga dipaksa kalau tetap ga cocok, ditandai totalMatches false', () => {
  const result = scan({
    items: [{ name: 'Es teh', category: 'drink', qty: 2, unitPrice: 5_000, total: 10_000 }],
    total: 99_000,
  });
  assert.equal(result.total, 10_000);
  assert.equal(result.totalMatches, false);
});

test('pajak & diskon ikut dihitung saat cocokkan total tercetak', () => {
  const result = scan({
    items: [
      { name: 'Ayam', category: 'food', qty: 2, unitPrice: 30_000, total: 60_000 },
      { name: 'PB1 10%', category: 'tax', qty: 1, unitPrice: 3_000, total: 3_000 },
      { name: 'Diskon', category: 'discount', qty: 1, unitPrice: 5_000, total: 5_000 },
    ],
    total: 28_000,
  });
  assert.equal(result.items[0]!.total, 30_000);
  assert.equal(result.total, 28_000);
});

test('struk PBC: SC dan PB1 per kelompok dikenali sebagai service dan pajak', () => {
  const result = scan({
    items: [
      { name: 'Ice Long Black', category: 'drink', qty: 1, unitPrice: 30_000, total: 30_000 },
      { name: 'Nasi Goreng Ayam', category: 'food', qty: 1, unitPrice: 40_000, total: 40_000 },
      { name: 'Pool 4 /3Jam 19:23 - 22:23(3 hrs)', category: 'package', qty: 1, unitPrice: 100_000, total: 100_000 },
      { name: 'SUBTOTAL', category: 'other', qty: 1, unitPrice: 170_000, total: 170_000 },
      // model salah kategori: harus dibetulkan dari namanya
      { name: 'SC FnB', category: 'other', qty: 1, unitPrice: 3_850, total: 3_850 },
      { name: 'SC Pool', category: 'table', qty: 1, unitPrice: 5_500, total: 5_500 },
      { name: 'PB1 FnB', category: 'food', qty: 1, unitPrice: 7_385, total: 7_385 },
      { name: 'PB1 Pool', category: 'other', qty: 1, unitPrice: 10_550, total: 10_550 },
    ],
    total: 197_285,
  });
  assert.equal(result.items.some((item) => /subtotal/i.test(item.name)), false);
  assert.equal(result.service, 9_350);
  assert.equal(result.tax, 17_935);
  assert.equal(result.total, 197_285);
  assert.equal(result.totalMatches, true);
});

test('nama baris yang mirip tapi bukan pajak tidak ikut diubah', () => {
  const result = scan({
    items: [
      { name: 'Scotch Egg', category: 'food', qty: 1, unitPrice: 30_000, total: 30_000 },
      { name: 'Taxi Mocktail', category: 'drink', qty: 1, unitPrice: 25_000, total: 25_000 },
      { name: 'Service Pool Stick', category: 'other', qty: 1, unitPrice: 10_000, total: 10_000 },
      { name: 'PB SC nasgor', category: 'other', qty: 1, unitPrice: 6_420, total: 6_420 },
    ],
  });
  const byName = Object.fromEntries(result.items.map((item) => [item.name, item.category]));
  assert.equal(byName['Scotch Egg'], 'food');
  assert.equal(byName['Taxi Mocktail'], 'drink');
  assert.equal(byName['PB SC nasgor'], 'tax'); // gabungan pajak+service: tetap ikut dibagi proporsional
});
