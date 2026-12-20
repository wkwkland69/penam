import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import type { BillDetail } from '../shared/types';
import { nowIso, rupiah } from './repo';

// Tanpa 0/o/1/l/i biar gampang dibaca. 31^8 kombinasi: ga bisa ditebak-tebak.
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

export function ensureShareCode(db: DatabaseSync, billId: string, userId: string): string {
  const existing = db.prepare('SELECT code FROM share_links WHERE bill_id = ?').get(billId) as
    | { code: string }
    | undefined;
  if (existing) return existing.code;
  const code = Array.from({ length: 8 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  db.prepare('INSERT INTO share_links (code, bill_id, created_by, created_at) VALUES (?, ?, ?, ?)').run(
    code,
    billId,
    userId,
    nowIso(),
  );
  return code;
}

export function billIdForCode(db: DatabaseSync, code: string): string | null {
  const row = db
    .prepare(
      `SELECT s.bill_id FROM share_links s JOIN bills b ON b.id = s.bill_id
       WHERE s.code = ? AND b.deleted_at IS NULL`,
    )
    .get(code) as { bill_id: string } | undefined;
  return row?.bill_id ?? null;
}

function escape(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function clip(value: string, max: number): string {
  const chars = [...value];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : value;
}

function dateText(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

function paidText(bill: BillDetail): string {
  if (bill.participantCount > 0 && bill.paidCount >= bill.participantCount) return 'LUNAS';
  return `${bill.paidCount}/${bill.participantCount} SETOR`;
}

/** Halaman kecil buat link pendek: isinya meta preview, orang langsung dilempar ke tagihannya. */
export function sharePage(bill: BillDetail | null, origin: string, code: string): string {
  const target = bill ? `/bills/${bill.id}` : '/';
  const title = bill ? `${bill.title} · ${rupiah(bill.total)}` : 'P6 — Split Bill';
  const description = bill
    ? `${bill.payer.name} yang nalangin · ${bill.participants.length} orang · tap buat lihat bagian lo`
    : 'Link ini udah ga berlaku.';
  const version = bill ? encodeURIComponent(`${bill.updatedAt}-${bill.paidCount}`) : '';
  const image = bill
    ? `<meta property="og:image" content="${escape(`${origin}/b/${code}/preview.jpg?v=${version}`)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`
    : '';
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escape(title)}</title>
<meta property="og:type" content="website">
<meta property="og:site_name" content="P6 Split Bill">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${escape(`${origin}/b/${code}`)}">
${image}
</head>
<body style="font-family:system-ui;background:#f6f2e7;padding:24px">
<p><a href="${escape(target)}">${bill ? 'Buka tagihan' : 'Link ga berlaku. Ke beranda'}</a></p>
${bill ? `<script>location.replace(${JSON.stringify(target)})</script>` : ''}
</body>
</html>`;
}

const WIDTH = 1200;
const HEIGHT = 630;
const PHOTO = { width: 440, height: 566, left: 728, top: 32 };

function text(x: number, y: number, size: number, value: string, extra = ''): string {
  return `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${escape(value)}</text>`;
}

/** Gambar preview 1200×630: ringkasan tagihan di kiri, foto struk di kanan. */
export async function renderPreview(bill: BillDetail, photoPath: string | null): Promise<Buffer> {
  let photo: Buffer | null = null;
  if (photoPath && existsSync(photoPath)) {
    const mask = Buffer.from(
      `<svg width="${PHOTO.width}" height="${PHOTO.height}"><rect width="100%" height="100%" rx="22"/></svg>`,
    );
    photo = await sharp(photoPath)
      .rotate()
      .resize(PHOTO.width, PHOTO.height, { fit: 'cover' })
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();
  }

  const right = photo ? 690 : 1136;
  const mono = 'font-family="DejaVu Sans Mono, monospace"';
  const soft = 'fill="#6f6757"';
  const bold = 'font-weight="bold"';
  const line = (y: number) => `<path d="M64 ${y}H${right}" stroke="#ded5c1" stroke-width="2"/>`;
  const rows: [string, string][] = [['Subtotal', rupiah(bill.subtotal)]];
  if (bill.tax > 0) rows.push(['Pajak', rupiah(bill.tax)]);
  if (bill.service > 0) rows.push(['Service', rupiah(bill.service)]);
  if (bill.discount > 0) rows.push(['Diskon', `− ${rupiah(bill.discount)}`]);

  const stamp = paidText(bill);
  const stampWidth = stamp.length * 15 + 28;
  const settled = stamp === 'LUNAS';
  const stampColor = settled ? '#1c7c54' : '#b23a2b';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" font-family="DejaVu Sans, sans-serif" fill="#15140f">
<rect width="100%" height="100%" fill="#f6f2e7"/>
<rect x="20" y="20" width="1160" height="590" rx="28" fill="#fffcf4" stroke="#ded5c1" stroke-width="2"/>
${text(64, 84, 34, clip(bill.title, photo ? 25 : 46), bold)}
${text(64, 122, 22, `${dateText(bill.billDate)} · ${bill.type === 'billiard' ? 'Billiard' : 'Nongkrong'}`, soft)}
${text(64, 180, 22, 'Total tagihan', soft)}
<rect x="${right - stampWidth}" y="154" width="${stampWidth}" height="44" rx="8" fill="none" stroke="${stampColor}" stroke-width="2.5"/>
${text(right - stampWidth / 2, 184, 22, stamp, `${bold} text-anchor="middle" fill="${stampColor}"`)}
${text(64, 256, 68, rupiah(bill.total), `${mono} ${bold}`)}
${line(286)}
${rows
  .map(
    ([label, value], index) =>
      text(64, 334 + index * 46, 28, label, soft) +
      text(right, 334 + index * 46, 28, value, `${mono} text-anchor="end"`),
  )
  .join('')}
${line(500)}
<circle cx="92" cy="550" r="28" fill="#f6f2e7" stroke="#ded5c1" stroke-width="2"/>
${text(92, 560, 28, [...bill.payer.name][0]?.toUpperCase() ?? '?', `${bold} text-anchor="middle" ${soft}`)}
<text x="138" y="560" font-size="28"><tspan font-weight="bold">${escape(clip(bill.payer.name, 22))}</tspan><tspan fill="#6f6757">&#160;yang nalangin</tspan></text>
</svg>`;

  const image = sharp(Buffer.from(svg));
  if (photo) image.composite([{ input: photo, left: PHOTO.left, top: PHOTO.top }]);
  // JPEG kecil: WhatsApp suka nolak preview yang kegedean.
  return image.jpeg({ quality: 82 }).toBuffer();
}
