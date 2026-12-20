import { z } from 'zod';
import type { ItemCategory, ScanAttempt, ScanData, ScanItem, ScanOutput } from '../shared/types';

const CATEGORIES = [
  'table',
  'package',
  'drink',
  'food',
  'tax',
  'service',
  'discount',
  'other',
] as const;

const rawItemSchema = z.object({
  name: z.string().catch(''),
  category: z.string().catch('other'),
  qty: z.number().catch(1),
  unitPrice: z.number().catch(0),
  total: z.number().catch(0),
});

const rawScanSchema = z.object({
  merchant: z.string().nullable().catch(null),
  address: z.string().nullable().optional().catch(null),
  billDate: z.string().nullable().catch(null),
  tableMinutes: z.number().nullable().catch(null),
  items: z.array(rawItemSchema).catch([]),
  tax: z.number().catch(0),
  service: z.number().catch(0),
  discount: z.number().catch(0),
  total: z.number().catch(0),
});

export type ScanBillFn = (imageDataUrl: string) => Promise<ScanOutput>;

export class ScanFailedError extends Error {
  attempts: ScanAttempt[];
  constructor(message: string, attempts: ScanAttempt[] = []) {
    super(message);
    this.attempts = attempts;
  }
}

const PROMPT = `Baca foto struk ini dan balas HANYA JSON valid, tanpa markdown.

Skema:
{
  "merchant": string | null,
  "address": string | null,
  "billDate": "YYYY-MM-DD" | null,
  "tableMinutes": number | null,
  "items": [
    { "name": string, "category": "table" | "package" | "drink" | "food" | "tax" | "service" | "discount" | "other", "qty": number, "unitPrice": number, "total": number }
  ],
  "tax": number,
  "service": number,
  "discount": number,
  "total": number
}

Aturan:
- Semua harga rupiah integer, tanpa titik/koma.
- "address" = alamat tempat yang tercetak di struk (jalan, nomor, kota), satu baris dipisah koma, tanpa nomor telepon. Rapikan kata yang kepotong ganti baris ("Jawa Teng ah" -> "Jawa Tengah"). null kalau tidak ada.
- Angka rupiah di ujung kanan baris item hampir selalu SUDAH total baris (qty × harga satuan). Contoh "Selat Daging x3 Rp72.000" artinya qty 3, total 72000, unitPrice 24000. JANGAN dikali qty lagi.
- Kalau struk mencetak harga satuan DAN total baris, pakai keduanya apa adanya.
- Baris keterangan/varian tanpa harga (misal "Kerupuk Sala" di bawah "Kerupuk", atau catatan pesanan) BUKAN item baru; gabungkan ke nama item di atasnya.
- "Meja billiard 6 jam" masuk category "table", total harga mejanya, dan tableMinutes = 360.
- Paket billiard masuk category "package"; kalau paketnya menyebut durasi (2 jam, 3 jam), isi tableMinutes.
- tableMinutes = TOTAL menit main billiard sepanjang struk, bukan durasi per baris. Hitung dari: durasi di baris meja/paket, jam mulai dan selesai kalau tertulis (contoh 19:00-21:30 = 150), atau penjumlahan baris tambahan jam.
- Wajib isi tableMinutes kalau struk jelas menyebut durasi atau jam main. Kalau struk sama sekali gak nyebut durasi/jam, tableMinutes = null. Jangan menebak.
- Jam cetak struk biasa (waktu receipt/pre-settlement) BUKAN durasi main. Pakai jam mulai-selesai cuma kalau struk menuliskannya sebagai jam masuk dan jam keluar meja.
- Minuman masuk "drink", makanan masuk "food".
- PPN/pajak/tax masuk "tax"; service charge masuk "service"; diskon/potongan masuk "discount".
- Singkatan di struk: "PB1", "PB 1", "PPN", "Pajak", "Tax", "Resto Tax" = tax. "SC", "Svc", "Srv Charge", "Service" = service. Contoh "SC FnB 3.850", "SC Pool 5.500", "PB1 FnB 7.385", "PB1 Pool 10.550": dua baris service dan dua baris tax.
- Kalau pajak/service dicetak per kelompok (FnB, Pool, dst), tulis tiap baris sebagai item sendiri dengan category "tax" atau "service" persis seperti tercetak. JANGAN membagi atau menambahkannya ke harga item/paket. Harga item = angka yang tercetak di baris item itu.
- Baris "SUBTOTAL", "TOTAL", "Total item", "Total Qty" BUKAN item.
- Jangan mengarang item yang tidak ada di struk.
- Kalau tulisan tidak kebaca, pakai null atau 0, jangan menebak harga.
- "total" = angka TOTAL akhir yang TERCETAK di struk (baris Total / Grand Total / Jumlah Bayar). BACA dari struk, jangan hitung sendiri. Kalau tidak ada, isi 0.
- Sebelum menjawab, cek: jumlah semua "total" item + tax + service - discount harus sama dengan "total" tercetak. Kalau beda, kemungkinan kamu salah mengalikan qty; baca ulang.`;

function safeInt(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(n);
}

function safeCategory(value: string): ItemCategory {
  return (CATEGORIES as readonly string[]).includes(value)
    ? (value as ItemCategory)
    : 'other';
}

function inferMinutesFromText(text: string): number | null {
  const combined = /(\d+)\s*(?:jam|hour|hr)\s*(\d+)\s*(?:menit|minute|min)\b/i.exec(text);
  if (combined) return Number(combined[1]) * 60 + Number(combined[2]);
  const jam = /(\d+(?:[.,]\d+)?)\s*(?:jam|hour|hr)\b/i.exec(text);
  if (jam) return Math.round(Number(jam[1]!.replace(',', '.')) * 60);
  const menit = /(\d+)\s*(?:menit|minute|min)\b/i.exec(text);
  if (menit) return Math.round(Number(menit[1]));
  return null;
}

function totalMinutesFromItems(items: ScanItem[]): number | null {
  let longest = 0;
  let additive = 0;
  let found = false;
  for (const item of items) {
    if (item.category !== 'table' && item.category !== 'package') continue;
    const minutes = inferMinutesFromText(item.name);
    if (!minutes) continue;
    found = true;
    if (/(tambah|extra|perpanjang|additional)/i.test(item.name)) {
      additive += minutes;
    } else {
      longest = Math.max(longest, minutes);
    }
  }
  if (!found) return null;
  return Math.min(24 * 60, longest + additive);
}

function extractJson(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Jawaban model bukan JSON.');
  }
}

function readContent(payload: any): string {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : ''))
      .join('');
  }
  throw new Error('Model ga ngasih jawaban.');
}

const ADJUSTMENTS: readonly ItemCategory[] = ['tax', 'service', 'discount'];

function computeTotal(items: ScanItem[]): number {
  return items.reduce((sum, item) => {
    if (item.category === 'discount') return sum - item.total;
    return sum + item.total;
  }, 0);
}

function withinTolerance(actual: number, expected: number): boolean {
  return Math.abs(actual - expected) <= Math.max(100, Math.round(expected * 0.002));
}

/**
 * Model vision sering salah baca kolom kanan struk: angka total baris dianggap
 * harga satuan lalu dikali qty lagi (x3 Rp72.000 jadi 216.000). Kalau total
 * tercetak di struk cocok dengan versi "angka kanan = total baris", pakai itu.
 */
export function reconcileLineTotals(items: ScanItem[], printedTotal: number): ScanItem[] {
  if (printedTotal <= 0) return items;
  if (withinTolerance(computeTotal(items), printedTotal)) return items;
  const multiplied = (item: ScanItem) =>
    !ADJUSTMENTS.includes(item.category) &&
    item.qty > 1 &&
    item.unitPrice > 0 &&
    item.total === Math.round(item.unitPrice * item.qty);
  if (!items.some(multiplied)) return items;
  const fixed = items.map((item) =>
    multiplied(item)
      ? { ...item, total: item.unitPrice, unitPrice: Math.round(item.unitPrice / item.qty) }
      : item,
  );
  return withinTolerance(computeTotal(fixed), printedTotal) ? fixed : items;
}

const TOTAL_ROW = /^\s*(sub\s?-?total|grand\s?total|total(\s+(item|qty|bayar|tagihan))?|jumlah(\s+bayar)?)\s*:?\s*$/i;
const TAX_NAME = /^\s*(pb\s?-?1|pb\b|ppn|pajak|pjk|tax|resto(ran)?\s*tax)(?![a-z])/i;
const SERVICE_NAME = /^\s*(sc|svc|srv|service|serv\.?\s*charge|biaya\s*layanan)(?![a-z])/i;
const DISCOUNT_NAME = /^\s*(disc|diskon|discount|potongan)(?![a-z])/i;

/**
 * Model kadang salah kategori baris pajak/service (atau ga kenal singkatan
 * "SC"/"PB1"). Nama baris yang jelas menang atas kategori dari model.
 */
export function categoryFromName(name: string, category: ItemCategory): ItemCategory {
  if (TAX_NAME.test(name)) return 'tax';
  if (SERVICE_NAME.test(name)) return 'service';
  if (DISCOUNT_NAME.test(name)) return 'discount';
  return category;
}

export function normalizeScan(raw: unknown): ScanData {
  const parsed = rawScanSchema.parse(raw);
  let items: ScanItem[] = parsed.items
    .filter((row) => !TOTAL_ROW.test(row.name ?? ''))
    .map((row) => {
      const qty = row.qty > 0 ? row.qty : 1;
      const unitPrice = Math.max(0, safeInt(row.unitPrice));
      let total = Math.max(0, safeInt(row.total));
      if (total === 0 && unitPrice > 0) total = Math.round(unitPrice * qty);
      return {
        name: row.name.trim(),
        category: categoryFromName(row.name.trim(), safeCategory(row.category)),
        qty,
        unitPrice,
        total,
      };
    })
    .filter((item) => item.name.length > 0 || item.total > 0);

  const hasCategory = (category: ItemCategory) => items.some((item) => item.category === category);
  const tax = Math.max(0, safeInt(parsed.tax));
  const service = Math.max(0, safeInt(parsed.service));
  const discount = Math.max(0, safeInt(parsed.discount));
  if (tax > 0 && !hasCategory('tax')) {
    items.push({ name: 'Pajak', category: 'tax', qty: 1, unitPrice: tax, total: tax });
  }
  if (service > 0 && !hasCategory('service')) {
    items.push({ name: 'Service', category: 'service', qty: 1, unitPrice: service, total: service });
  }
  if (discount > 0 && !hasCategory('discount')) {
    items.push({ name: 'Diskon', category: 'discount', qty: 1, unitPrice: discount, total: discount });
  }
  if (items.length === 0 && safeInt(parsed.total) > 0) {
    const total = Math.max(0, safeInt(parsed.total));
    items.push({ name: 'Total struk', category: 'other', qty: 1, unitPrice: total, total });
  }
  items = items.filter((item) => item.total > 0);

  const printedTotal = Math.max(0, safeInt(parsed.total));
  items = reconcileLineTotals(items, printedTotal);

  const base = items
    .filter((item) => !['tax', 'service', 'discount'].includes(item.category))
    .reduce((sum, item) => sum + item.total, 0);
  const taxSum = items.filter((item) => item.category === 'tax').reduce((sum, item) => sum + item.total, 0);
  const serviceSum = items
    .filter((item) => item.category === 'service')
    .reduce((sum, item) => sum + item.total, 0);
  const discountSum = items
    .filter((item) => item.category === 'discount')
    .reduce((sum, item) => sum + item.total, 0);

  let tableMinutes = parsed.tableMinutes === null ? null : Math.max(0, safeInt(parsed.tableMinutes));
  if (!tableMinutes) tableMinutes = totalMinutesFromItems(items);

  const billDate =
    typeof parsed.billDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.billDate)
      ? parsed.billDate
      : null;

  const total = base + taxSum + serviceSum - discountSum;
  return {
    merchant: parsed.merchant?.trim() || null,
    address: parsed.address?.replace(/\s+/g, ' ').trim().slice(0, 200) || null,
    billDate,
    tableMinutes,
    items,
    tax: taxSum,
    service: serviceSum,
    discount: discountSum,
    total,
    printedTotal: printedTotal > 0 ? printedTotal : null,
    totalMatches: printedTotal > 0 ? withinTolerance(total, printedTotal) : null,
  };
}

let cursor = 0;

export async function scanBillImage(imageDataUrl: string): Promise<ScanOutput> {
  const baseUrl = process.env.LLM_BASE_URL?.replace(/\/$/, '');
  const apiKey = process.env.LLM_API_KEY;
  if (!baseUrl || !apiKey) {
    throw new ScanFailedError('AI belum diset. Isi manual dulu ya.');
  }
  const models = (process.env.LLM_VISION_MODELS ?? '')
    .split(',')
    .map((model) => model.trim())
    .filter(Boolean);
  if (models.length === 0) {
    throw new ScanFailedError('Belum ada model vision yang diset.');
  }

  const start = cursor % models.length;
  cursor = (cursor + 1) % models.length;
  const attempts: ScanAttempt[] = [];
  let fallback: { data: ScanData; model: string } | null = null;

  for (let offset = 0; offset < models.length; offset += 1) {
    const model = models[(start + offset) % models.length]!;
    const started = Date.now();
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          // Model "thinking" (gemini 3) makan ~1.5k token buat mikir dulu;
          // 1600 bikin JSON-nya kepotong (finish_reason=length).
          max_tokens: 8192,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: PROMPT },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) {
        const body = await response.text();
        throw new Error(`HTTP ${response.status}: ${body.slice(0, 160)}`);
      }
      const payload = await response.json();
      if (payload?.choices?.[0]?.finish_reason === 'length') {
        throw new Error('Jawaban model kepotong (max_tokens).');
      }
      const data = normalizeScan(extractJson(readContent(payload)));
      if (data.items.length === 0) throw new Error('Model ga nemu item.');
      attempts.push({ model, ok: true, ms: Date.now() - started });
      if (data.totalMatches !== false) return { data, model, attempts };
      // Total item ga cocok sama total tercetak: simpan sebagai cadangan,
      // coba model lain dulu siapa tau bacanya lebih bener.
      console.warn(`[scan] ${model}: total ${data.total} != tercetak ${data.printedTotal}, coba model lain`);
      fallback ??= { data, model };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      attempts.push({ model, ok: false, ms: Date.now() - started, error: message.slice(0, 200) });
      console.warn(`[scan] ${model} gagal: ${message.slice(0, 200)}`);
    }
  }

  if (fallback) return { ...fallback, attempts };

  throw new ScanFailedError(
    'AI lagi ga bisa baca struk. Isi manual dulu ya.',
    attempts,
  );
}
