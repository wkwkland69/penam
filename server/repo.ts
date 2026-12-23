import crypto from 'node:crypto';
import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { cleanPortions, computeSplit, deriveBillType } from '../shared/split';
import type {
  ActivityEntry,
  BillDetail,
  BillItemDetail,
  BillSummary,
  Bootstrap,
  CreateBillPayload,
  ItemInput,
  MyStatus,
  ParticipantDetail,
  PayoutAccount,
  ParticipantShare,
  User,
  UserRef,
  BillLocation,
  LocationSource,
} from '../shared/types';

type Row = Record<string, any>;

export class RepoError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function nameKey(name: string): string {
  return cleanName(name).toLocaleLowerCase('id-ID');
}

export function rupiah(value: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID').format(value)}`;
}

export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h && m) return `${h} jam ${m} menit`;
  if (h) return `${h} jam`;
  return `${m} menit`;
}

function one<T>(db: DatabaseSync, sql: string, ...params: any[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

function many<T>(db: DatabaseSync, sql: string, ...params: any[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}

function userRef(db: DatabaseSync, id: string): UserRef | null {
  const row = one<{ id: string; name: string }>(db, 'SELECT id, name FROM users WHERE id = ?', id);
  return row ? { id: row.id, name: row.name } : null;
}

interface UserRow {
  id: string;
  name: string;
  created_at: string;
  payout_bank: string | null;
  payout_number: string | null;
  payout_holder: string | null;
  last_seen_at: string | null;
}

function mapUser(row: UserRow): User {
  const payout =
    row.payout_bank && row.payout_number
      ? { bank: row.payout_bank, number: row.payout_number, holder: row.payout_holder }
      : null;
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at ?? null,
    payout,
  };
}

export function ensureUser(
  db: DatabaseSync,
  name: string,
  actorId: string | null = null,
): { user: User; created: boolean } {
  const cleaned = cleanName(name);
  if (!cleaned) throw new RepoError('Nama ga boleh kosong.');
  if (cleaned.length > 40) throw new RepoError('Nama maksimal 40 karakter.');
  const key = nameKey(cleaned);
  const existing = one<UserRow>(
    db,
    'SELECT * FROM users WHERE name_key = ?',
    key,
  );
  if (existing) return { user: mapUser(existing), created: false };

  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    'INSERT INTO users (id, name, name_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
  ).run(id, cleaned, key, now, now);
  const user: User = { id, name: cleaned, createdAt: now, lastSeenAt: null, payout: null };
  if (actorId) {
    writeAudit(db, {
      actorId,
      entityType: 'user',
      entityId: id,
      action: 'create',
      summary: `Member baru: ${cleaned}`,
      after: user,
    });
  }
  return { user, created: true };
}

export function getUser(db: DatabaseSync, id: string): User | null {
  const row = one<UserRow>(
    db,
    'SELECT * FROM users WHERE id = ?',
    id,
  );
  return row ? mapUser(row) : null;
}

/** Jeda minimal antar tulis last_seen_at biar ga nulis DB di tiap request. */
export const LAST_SEEN_THROTTLE_MS = 60 * 1000;

/** Catat member lagi aktif. Cuma nulis kalau nilai lama udah lewat throttle. */
export function touchLastSeen(db: DatabaseSync, userId: string, now = new Date()): string {
  const iso = now.toISOString();
  const cutoff = new Date(now.getTime() - LAST_SEEN_THROTTLE_MS).toISOString();
  db.prepare(
    'UPDATE users SET last_seen_at = ? WHERE id = ? AND (last_seen_at IS NULL OR last_seen_at < ?)',
  ).run(iso, userId, cutoff);
  return iso;
}

/**
 * Isi mundur last_seen_at dari aktivitas terakhir tiap member di audit log.
 * Cuma nimpa kalau kosong atau lebih lama; member tanpa aktivitas tetap null.
 * Aman dijalanin berkali-kali. Balikin jumlah user yang berubah.
 */
export function backfillLastSeenFromAudit(db: DatabaseSync): number {
  const result = db
    .prepare(
      `UPDATE users SET last_seen_at = (
         SELECT MAX(a.created_at) FROM audit_log a WHERE a.actor_id = users.id
       )
       WHERE EXISTS (SELECT 1 FROM audit_log a WHERE a.actor_id = users.id)
         AND (last_seen_at IS NULL OR last_seen_at < (
           SELECT MAX(a.created_at) FROM audit_log a WHERE a.actor_id = users.id
         ))`,
    )
    .run();
  return Number(result.changes);
}

export function listUsers(db: DatabaseSync): User[] {
  return many<UserRow>(
    db,
    'SELECT * FROM users ORDER BY name COLLATE NOCASE ASC',
  ).map(mapUser);
}

export function renameUser(
  db: DatabaseSync,
  actorId: string,
  userId: string,
  name: string,
): User {
  const before = getUser(db, userId);
  if (!before) throw new RepoError('User ga ketemu.', 404);
  const cleaned = cleanName(name);
  if (!cleaned) throw new RepoError('Nama ga boleh kosong.');
  if (cleaned.length > 40) throw new RepoError('Nama maksimal 40 karakter.');
  const key = nameKey(cleaned);
  const conflict = one<{ id: string }>(
    db,
    'SELECT id FROM users WHERE name_key = ? AND id <> ?',
    key,
    userId,
  );
  if (conflict) throw new RepoError('Nama itu udah dipakai.', 409);
  if (cleaned === before.name) return before;
  const now = nowIso();
  db.prepare('UPDATE users SET name = ?, name_key = ?, updated_at = ? WHERE id = ?').run(
    cleaned,
    key,
    now,
    userId,
  );
  const after = { ...before, name: cleaned };
  writeAudit(db, {
    actorId,
    entityType: 'user',
    entityId: userId,
    action: 'update',
    summary: `Ganti nama: "${before.name}" jadi "${cleaned}"`,
    before,
    after,
  });
  return after;
}

export function setPayout(
  db: DatabaseSync,
  actorId: string,
  userId: string,
  payout: PayoutAccount | null,
): User {
  const before = getUser(db, userId);
  if (!before) throw new RepoError('User ga ketemu.', 404);
  if (JSON.stringify(before.payout) === JSON.stringify(payout)) return before;
  db.prepare(
    `UPDATE users SET payout_bank = ?, payout_number = ?, payout_holder = ?, updated_at = ?
     WHERE id = ?`,
  ).run(payout?.bank ?? null, payout?.number ?? null, payout?.holder ?? null, nowIso(), userId);
  const after = { ...before, payout };
  writeAudit(db, {
    actorId,
    entityType: 'user',
    entityId: userId,
    action: 'update',
    summary: payout
      ? `Rekening ${before.name}: ${payout.bank} ${payout.number}`
      : `Rekening ${before.name} dihapus`,
    before,
    after,
  });
  return after;
}

export interface AuditInput {
  actorId: string;
  billId?: string | null;
  entityType: string;
  entityId: string;
  action: 'create' | 'update' | 'delete' | 'pay' | 'unpay';
  summary: string;
  before?: unknown;
  after?: unknown;
}

export function writeAudit(db: DatabaseSync, input: AuditInput): void {
  db.prepare(
    `INSERT INTO audit_log
      (id, actor_id, bill_id, entity_type, entity_id, action, summary, before_json, after_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    input.actorId,
    input.billId ?? null,
    input.entityType,
    input.entityId,
    input.action,
    input.summary,
    input.before === undefined ? null : JSON.stringify(input.before),
    input.after === undefined ? null : JSON.stringify(input.after),
    nowIso(),
  );
}

export function getActivity(
  db: DatabaseSync,
  options: { billId?: string; limit?: number } = {},
): ActivityEntry[] {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const rows = options.billId
    ? many<Row>(
        db,
        `SELECT a.*, u.name AS actor_name
         FROM audit_log a JOIN users u ON u.id = a.actor_id
         WHERE a.bill_id = ? ORDER BY a.created_at DESC LIMIT ?`,
        options.billId,
        limit,
      )
    : many<Row>(
        db,
        `SELECT a.*, u.name AS actor_name
         FROM audit_log a JOIN users u ON u.id = a.actor_id
         ORDER BY a.created_at DESC LIMIT ?`,
        limit,
      );
  return rows.map((row) => ({
    id: row.id,
    actor: { id: row.actor_id, name: row.actor_name },
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    billId: row.bill_id,
    summary: row.summary,
    createdAt: row.created_at,
    before: row.before_json ? JSON.parse(row.before_json) : null,
    after: row.after_json ? JSON.parse(row.after_json) : null,
  }));
}

interface BillRow {
  id: string;
  title: string;
  type: BillDetail['type'];
  venue: string | null;
  bill_date: string;
  payer_id: string;
  payer_name: string;
  table_minutes: number;
  subtotal: number;
  tax_amount: number;
  service_amount: number;
  discount_amount: number;
  total: number;
  status: BillDetail['status'];
  notes: string | null;
  photo_path: string | null;
  ai_meta: string | null;
  location_lat: number | null;
  location_lng: number | null;
  location_label: string | null;
  location_source: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface ParticipantRow {
  id: string;
  bill_id: string;
  user_id: string;
  user_name: string;
  play_minutes: number;
  paid_at: string | null;
  paid_by: string | null;
  paid_by_name: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface ItemRow {
  id: string;
  bill_id: string;
  name: string;
  category: BillItemDetail['category'];
  qty: number;
  unit_price: number;
  total: number;
  split_mode: BillItemDetail['splitMode'];
  assigned_user_id: string | null;
  shared_user_ids: string | null;
  portions_json: string | null;
  no_tax: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

function billRow(db: DatabaseSync, billId: string): BillRow | undefined {
  return one<BillRow>(
    db,
    `SELECT b.*, u.name AS payer_name
     FROM bills b JOIN users u ON u.id = b.payer_id
     WHERE b.id = ? AND b.deleted_at IS NULL`,
    billId,
  );
}

function participantRows(db: DatabaseSync, billId: string): ParticipantRow[] {
  return many<ParticipantRow>(
    db,
    `SELECT p.*, u.name AS user_name, pu.name AS paid_by_name
     FROM bill_participants p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN users pu ON pu.id = p.paid_by
     WHERE p.bill_id = ? AND p.deleted_at IS NULL
     ORDER BY p.created_at ASC`,
    billId,
  );
}

function itemRows(db: DatabaseSync, billId: string): ItemRow[] {
  return many<ItemRow>(
    db,
    `SELECT * FROM bill_items
     WHERE bill_id = ? AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    billId,
  );
}

function mapItem(row: ItemRow): BillItemDetail {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    qty: row.qty,
    unitPrice: row.unit_price,
    total: row.total,
    splitMode: row.split_mode,
    assignedUserId: row.assigned_user_id,
    sharedUserIds: row.shared_user_ids ? JSON.parse(row.shared_user_ids) : [],
    portions: row.portions_json ? JSON.parse(row.portions_json) : {},
    noTax: row.no_tax === 1,
    sortOrder: row.sort_order,
  };
}

function splitForBill(db: DatabaseSync, bill: BillRow) {
  const participants = participantRows(db, bill.id).map((p) => ({
    userId: p.user_id,
    name: p.user_name,
    playMinutes: p.play_minutes,
  }));
  const items = itemRows(db, bill.id).map((row) => {
    const item = mapItem(row);
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      total: item.total,
      splitMode: item.splitMode,
      assignedUserId: item.assignedUserId,
      sharedUserIds: item.sharedUserIds,
      portions: item.portions,
      noTax: item.noTax,
    };
  });
  return {
    split: computeSplit({
      items,
      participants,
      payerId: bill.payer_id,
      tableMinutesFromBill: bill.table_minutes,
    }),
    participants,
    items,
  };
}

function detailFromRows(
  db: DatabaseSync,
  bill: BillRow,
  viewerId: string,
  includeActivity: boolean,
): BillDetail {
  const { split } = splitForBill(db, bill);
  const shareById = new Map(split.participants.map((p) => [p.userId, p]));
  const participantRowsList = participantRows(db, bill.id);
  const items = itemRows(db, bill.id).map(mapItem);

  const participants: ParticipantDetail[] = participantRowsList.map((row) => {
    const share =
      shareById.get(row.user_id) ??
      ({
        userId: row.user_id,
        name: row.user_name,
        playMinutes: row.play_minutes,
        lines: [],
        ratio: 0,
        tableShare: 0,
        itemShare: 0,
        baseShare: 0,
        taxShare: 0,
        serviceShare: 0,
        discountShare: 0,
        total: 0,
      } satisfies ParticipantShare);
    return {
      id: row.id,
      user: { id: row.user_id, name: row.user_name },
      playMinutes: row.play_minutes,
      paidAt: row.paid_at,
      paidBy: row.paid_by ? { id: row.paid_by, name: row.paid_by_name ?? '' } : null,
      isPayer: row.user_id === bill.payer_id,
      share,
    };
  });

  const billable = participants.filter((p) => !p.isPayer);
  const paidCount = billable.filter((p) => p.paidAt).length;
  const viewerParticipant = participants.find((p) => p.user.id === viewerId);
  const isPayer = bill.payer_id === viewerId;
  const paid = isPayer || Boolean(viewerParticipant?.paidAt);
  let myStatus: MyStatus = 'none';
  if (isPayer) myStatus = 'payer';
  else if (viewerParticipant) myStatus = viewerParticipant.paidAt ? 'paid' : 'unpaid';

  return {
    id: bill.id,
    title: bill.title,
    type: deriveBillType(items, bill.table_minutes),
    venue: bill.venue,
    location: locationFromRow(bill),
    billDate: bill.bill_date,
    notes: bill.notes,
    payer: { id: bill.payer_id, name: bill.payer_name },
    tableMinutes: bill.table_minutes,
    subtotal: split.totals.base,
    tax: split.totals.tax,
    service: split.totals.service,
    discount: split.totals.discount,
    total: split.totals.total,
    status: bill.status,
    photoUrl: bill.photo_path ? `/api/bills/${bill.id}/photo` : null,
    createdAt: bill.created_at,
    updatedAt: bill.updated_at,
    items,
    participants,
    participantCount: billable.length,
    paidCount,
    warnings: split.warnings,
    payerAdjustment: split.payerAdjustment,
    activity: includeActivity ? getActivity(db, { billId: bill.id, limit: 100 }) : [],
    viewer: {
      isPayer,
      share: viewerParticipant?.share ?? null,
      paid,
      status: myStatus,
    },
  };
}

const LOCATION_SOURCES: readonly LocationSource[] = ['photo', 'receipt', 'device', 'manual'];

function locationFromRow(bill: BillRow): BillLocation | null {
  if (bill.location_lat == null || bill.location_lng == null) return null;
  const source = LOCATION_SOURCES.includes(bill.location_source as LocationSource)
    ? (bill.location_source as LocationSource)
    : 'manual';
  return { lat: bill.location_lat, lng: bill.location_lng, label: bill.location_label, source };
}

function locationFields(location: BillLocation | null): Record<string, unknown> {
  return {
    location_lat: location ? location.lat : null,
    location_lng: location ? location.lng : null,
    location_label: location ? location.label?.trim().slice(0, 200) || null : null,
    location_source: location ? location.source : null,
  };
}

function sameLocation(a: BillLocation | null, b: BillLocation | null): boolean {
  if (!a || !b) return a === b;
  return a.lat === b.lat && a.lng === b.lng && (a.label ?? null) === (b.label ?? null);
}

export function getBillDetail(
  db: DatabaseSync,
  billId: string,
  viewerId: string,
  includeActivity = true,
): BillDetail | null {
  const bill = billRow(db, billId);
  if (!bill) return null;
  return detailFromRows(db, bill, viewerId, includeActivity);
}

function summaryFromDetail(detail: BillDetail): BillSummary {
  return {
    id: detail.id,
    title: detail.title,
    type: detail.type,
    venue: detail.venue,
    location: detail.location,
    billDate: detail.billDate,
    notes: detail.notes,
    total: detail.total,
    status: detail.status,
    payer: detail.payer,
    participantCount: detail.participantCount,
    paidCount: detail.paidCount,
    myShare: detail.viewer.share?.total ?? 0,
    myPaid: detail.viewer.paid,
    myStatus: detail.viewer.status,
    isPayer: detail.viewer.isPayer,
    photoUrl: detail.photoUrl,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
  };
}

export function listBills(db: DatabaseSync, viewerId: string): BillSummary[] {
  const rows = many<BillRow>(
    db,
    `SELECT b.*, u.name AS payer_name
     FROM bills b JOIN users u ON u.id = b.payer_id
     WHERE b.deleted_at IS NULL
     ORDER BY b.bill_date DESC, b.created_at DESC`,
  );
  return rows
    .map((row) => summaryFromDetail(detailFromRows(db, row, viewerId, false)))
    .sort((a, b) =>
      a.billDate === b.billDate ? b.createdAt.localeCompare(a.createdAt) : b.billDate.localeCompare(a.billDate),
    );
}

function validateParticipantUser(db: DatabaseSync, billId: string, userId: string): void {
  const row = one<{ id: string }>(
    db,
    `SELECT id FROM bill_participants
     WHERE bill_id = ? AND user_id = ? AND deleted_at IS NULL`,
    billId,
    userId,
  );
  if (!row) throw new RepoError('Orang itu belum jadi peserta tagihan ini.', 400);
}

function listBillParticipantIds(db: DatabaseSync, billId: string): string[] {
  return many<{ user_id: string }>(
    db,
    'SELECT user_id FROM bill_participants WHERE bill_id = ? AND deleted_at IS NULL',
    billId,
  ).map((row) => row.user_id);
}

function normalizeItem(
  db: DatabaseSync,
  billId: string,
  raw: ItemInput,
  sortOrder: number,
) {
  const name = raw.name.trim();
  if (!name) throw new RepoError('Nama item ga boleh kosong.');
  const qty = Math.max(0.01, Number(raw.qty ?? 1));
  const unitPrice = Math.round(Number(raw.unitPrice ?? raw.total ?? 0));
  const total = Math.round(Number(raw.total ?? unitPrice * qty));
  if (!Number.isFinite(total) || total < 0) throw new RepoError('Nominal item ga valid.');
  if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new RepoError('Harga satuan ga valid.');

  let splitMode = raw.splitMode;
  if (!splitMode) {
    if (raw.category === 'table' || raw.category === 'package') splitMode = 'table_minutes';
    else if (raw.category === 'drink' || raw.category === 'food') splitMode = raw.assignedUserId ? 'assigned' : 'equal';
    else splitMode = 'equal';
  }
  if (raw.category === 'tax' || raw.category === 'service' || raw.category === 'discount') {
    splitMode = 'shared';
  }

  let assignedUserId = raw.assignedUserId ?? null;
  if (assignedUserId) {
    validateParticipantUser(db, billId, assignedUserId);
  }
  let sharedUserIds = raw.sharedUserIds?.filter(Boolean) ?? null;
  if (sharedUserIds && sharedUserIds.length > 0) {
    for (const userId of sharedUserIds) validateParticipantUser(db, billId, userId);
    sharedUserIds = [...new Set(sharedUserIds)];
  } else {
    sharedUserIds = null;
  }
  if (splitMode === 'assigned' && !assignedUserId) {
    throw new RepoError('Item assigned harus punya pemesan.');
  }
  if (splitMode !== 'assigned') assignedUserId = null;
  if (splitMode !== 'shared') sharedUserIds = null;
  let portions: Record<string, number> | null = null;
  if (splitMode === 'portions') {
    portions = cleanPortions(raw.portions, listBillParticipantIds(db, billId));
    if (Object.keys(portions).length === 0) {
      throw new RepoError(`Item "${name}": isi jatah minimal satu orang.`);
    }
  }

  return {
    name,
    category: raw.category,
    qty,
    unitPrice,
    total,
    splitMode,
    assignedUserId,
    sharedUserIds,
    portions,
    // Pajak/service/diskon itu sendiri ga bisa "bebas pajak".
    noTax: Boolean(raw.noTax) && !['tax', 'service', 'discount'].includes(raw.category),
    sortOrder,
  };
}

function insertItem(
  db: DatabaseSync,
  billId: string,
  raw: ItemInput,
  sortOrder: number,
): string {
  const item = normalizeItem(db, billId, raw, sortOrder);
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO bill_items
      (id, bill_id, name, category, qty, unit_price, total, split_mode, assigned_user_id, shared_user_ids, portions_json, no_tax, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    billId,
    item.name,
    item.category,
    item.qty,
    item.unitPrice,
    item.total,
    item.splitMode,
    item.assignedUserId,
    item.sharedUserIds ? JSON.stringify(item.sharedUserIds) : null,
    item.portions ? JSON.stringify(item.portions) : null,
    item.noTax ? 1 : 0,
    item.sortOrder,
    now,
    now,
  );
  return id;
}

export function saveBillPhoto(uploadDir: string, billId: string, dataUrl: string): string {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) throw new RepoError('Format foto ga valid.');
  const mime = match[1]!.toLowerCase();
  const buffer = Buffer.from(match[2]!, 'base64');
  if (buffer.length > 8 * 1024 * 1024) throw new RepoError('Foto maksimal 8MB.');
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const filename = `${billId}.${ext}`;
  for (const oldExt of ['jpg', 'png', 'webp']) {
    const oldPath = join(uploadDir, `${billId}.${oldExt}`);
    if (oldExt !== ext && existsSync(oldPath)) unlinkSync(oldPath);
  }
  writeFileSync(join(uploadDir, filename), buffer);
  return filename;
}

function clearPaidFlags(db: DatabaseSync, billId: string): boolean {
  const row = one<{ total: number }>(
    db,
    `SELECT COUNT(*) AS total FROM bill_participants
     WHERE bill_id = ? AND deleted_at IS NULL AND paid_at IS NOT NULL`,
    billId,
  );
  if (!row || row.total === 0) return false;
  db.prepare(
    `UPDATE bill_participants SET paid_at = NULL, paid_by = NULL, updated_at = ?
     WHERE bill_id = ? AND deleted_at IS NULL AND paid_at IS NOT NULL`,
  ).run(nowIso(), billId);
  return true;
}

export function recomputeBillTotals(db: DatabaseSync, billId: string) {
  const bill = billRow(db, billId);
  if (!bill) return null;
  const { split, items } = splitForBill(db, bill);
  const participants = participantRows(db, billId);
  const billable = participants.filter((p) => p.user_id !== bill.payer_id);
  const settled = billable.length === 0 || billable.every((p) => Boolean(p.paid_at));
  const now = nowIso();
  db.prepare(
    `UPDATE bills SET type = ?, subtotal = ?, tax_amount = ?, service_amount = ?, discount_amount = ?,
      total = ?, status = ?, updated_at = ? WHERE id = ?`,
  ).run(
    deriveBillType(items, bill.table_minutes),
    split.totals.base,
    split.totals.tax,
    split.totals.service,
    split.totals.discount,
    split.totals.total,
    settled ? 'settled' : 'open',
    now,
    billId,
  );
  return split;
}

export function createBill(
  db: DatabaseSync,
  uploadDir: string,
  actorId: string,
  input: CreateBillPayload,
): string {
  const payer = getUser(db, input.payerId);
  if (!payer) throw new RepoError('Yang nalangin ga ketemu.', 400);
  const uniqueParticipants = new Map<string, number>();
  for (const participant of input.participants) {
    const user = getUser(db, participant.userId);
    if (!user) throw new RepoError('Peserta ga ketemu.', 400);
    uniqueParticipants.set(participant.userId, Math.max(0, Math.round(participant.playMinutes || 0)));
  }
  if (!uniqueParticipants.has(input.payerId)) uniqueParticipants.set(input.payerId, 0);

  const tableMinutes = Math.max(0, Math.round(input.tableMinutes ?? 0));
  const derivedType = deriveBillType(
    input.items.map((raw) => ({
      category: raw.category,
      splitMode:
        raw.splitMode ??
        (raw.category === 'table' || raw.category === 'package' ? 'table_minutes' : 'equal'),
      total: raw.total,
    })),
    tableMinutes,
  );

  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO bills
      (id, title, type, venue, bill_date, payer_id, table_minutes, subtotal, tax_amount, service_amount, discount_amount,
       total, status, notes, ai_meta, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 'open', ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.title.trim(),
    derivedType,
    input.venue?.trim() || null,
    input.billDate,
    input.payerId,
    tableMinutes,
    input.notes?.trim() || null,
    input.aiMeta ? JSON.stringify(input.aiMeta) : null,
    actorId,
    now,
    now,
  );

  const insertParticipant = db.prepare(
    `INSERT INTO bill_participants
      (id, bill_id, user_id, play_minutes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const [userId, minutes] of uniqueParticipants) {
    insertParticipant.run(crypto.randomUUID(), id, userId, minutes, now, now);
  }

  input.items.forEach((rawItem, index) => {
    insertItem(db, id, rawItem, index);
  });

  if (input.location) {
    updateBillFields(db, id, locationFields(input.location));
  }

  if (input.photoDataUrl) {
    const filename = saveBillPhoto(uploadDir, id, input.photoDataUrl);
    db.prepare('UPDATE bills SET photo_path = ? WHERE id = ?').run(filename, id);
  }

  recomputeBillTotals(db, id);
  const detail = getBillDetail(db, id, actorId, false)!;
  writeAudit(db, {
    actorId,
    billId: id,
    entityType: 'bill',
    entityId: id,
    action: 'create',
    summary: `Bikin tagihan "${detail.title}" (${rupiah(detail.total)})`,
    after: detail,
  });
  return id;
}

function updateBillFields(
  db: DatabaseSync,
  id: string,
  fields: Record<string, unknown>,
): void {
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const assignments = keys.map((key) => `${key} = ?`).join(', ');
  const values = keys.map((key) => fields[key] as any);
  db.prepare(`UPDATE bills SET ${assignments}, updated_at = ? WHERE id = ?`).run(
    ...values,
    nowIso(),
    id,
  );
}

export function updateBill(
  db: DatabaseSync,
  actorId: string,
  billId: string,
  patch: {
    title?: string;
    venue?: string | null;
    billDate?: string;
    payerId?: string;
    tableMinutes?: number;
    notes?: string | null;
    location?: BillLocation | null;
  },
): BillDetail {
  const before = getBillDetail(db, billId, actorId, false);
  if (!before) throw new RepoError('Tagihan ga ketemu.', 404);

  const fields: Record<string, unknown> = {};
  const changes: string[] = [];
  if (patch.title !== undefined && patch.title.trim() !== before.title) {
    if (!patch.title.trim()) throw new RepoError('Judul ga boleh kosong.');
    fields.title = patch.title.trim();
    changes.push(`Judul "${before.title}" → "${patch.title.trim()}"`);
  }
  if (patch.venue !== undefined) {
    const value = patch.venue?.trim() || null;
    if (value !== before.venue) {
      fields.venue = value;
      changes.push(`Tempat "${before.venue ?? '-'}" → "${value ?? '-'}"`);
    }
  }
  if (patch.location !== undefined && !sameLocation(patch.location, before.location)) {
    Object.assign(fields, locationFields(patch.location));
    changes.push(
      patch.location
        ? `Lokasi → ${patch.location.label ?? `${patch.location.lat.toFixed(5)}, ${patch.location.lng.toFixed(5)}`}`
        : 'Lokasi dihapus',
    );
  }
  if (patch.billDate !== undefined && patch.billDate !== before.billDate) {
    fields.bill_date = patch.billDate;
    changes.push(`Tanggal ${before.billDate} → ${patch.billDate}`);
  }
  if (patch.tableMinutes !== undefined) {
    const value = Math.max(0, Math.round(patch.tableMinutes));
    if (value !== before.tableMinutes) {
      fields.table_minutes = value;
      changes.push(`Durasi meja ${formatMinutes(before.tableMinutes)} → ${formatMinutes(value)}`);
    }
  }
  if (patch.notes !== undefined) {
    const value = patch.notes?.trim() || null;
    if (value !== before.notes) {
      fields.notes = value;
      changes.push('Catatan diubah');
    }
  }
  if (patch.payerId !== undefined && patch.payerId !== before.payer.id) {
    const payer = getUser(db, patch.payerId);
    if (!payer) throw new RepoError('Yang nalangin ga ketemu.', 400);
    const participant = one<{ id: string }>(
      db,
      `SELECT id FROM bill_participants WHERE bill_id = ? AND user_id = ? AND deleted_at IS NULL`,
      billId,
      patch.payerId,
    );
    if (!participant) {
      const now = nowIso();
      db.prepare(
        `INSERT INTO bill_participants (id, bill_id, user_id, play_minutes, created_at, updated_at)
         VALUES (?, ?, ?, 0, ?, ?)`,
      ).run(crypto.randomUUID(), billId, patch.payerId, now, now);
    }
    db.prepare(
      `UPDATE bill_participants SET paid_at = NULL, paid_by = NULL, updated_at = ?
       WHERE bill_id = ? AND user_id = ? AND deleted_at IS NULL`,
    ).run(nowIso(), billId, patch.payerId);
    db.prepare(
      `UPDATE bill_participants SET paid_at = NULL, paid_by = NULL, updated_at = ?
       WHERE bill_id = ? AND user_id = ? AND deleted_at IS NULL`,
    ).run(nowIso(), billId, before.payer.id);
    fields.payer_id = patch.payerId;
    changes.push(`Yang nalangin ${before.payer.name} → ${payer.name}`);
  }

  if (Object.keys(fields).length > 0) {
    updateBillFields(db, billId, fields);
    recomputeBillTotals(db, billId);
    const after = getBillDetail(db, billId, actorId, false)!;
    writeAudit(db, {
      actorId,
      billId,
      entityType: 'bill',
      entityId: billId,
      action: 'update',
      summary: `Ubah tagihan: ${changes.join('; ')}`,
      before,
      after,
    });
    return after;
  }
  return before;
}

export function deleteBill(db: DatabaseSync, actorId: string, billId: string): void {
  const before = getBillDetail(db, billId, actorId, false);
  if (!before) throw new RepoError('Tagihan ga ketemu.', 404);
  const now = nowIso();
  db.prepare('UPDATE bills SET deleted_at = ?, updated_at = ? WHERE id = ?').run(now, now, billId);
  writeAudit(db, {
    actorId,
    billId,
    entityType: 'bill',
    entityId: billId,
    action: 'delete',
    summary: `Hapus tagihan "${before.title}" (${rupiah(before.total)})`,
    before,
    after: null,
  });
}

export function addParticipant(
  db: DatabaseSync,
  actorId: string,
  billId: string,
  input: { userId?: string; name?: string; playMinutes?: number },
): BillDetail {
  const bill = billRow(db, billId);
  if (!bill) throw new RepoError('Tagihan ga ketemu.', 404);
  let userId = input.userId;
  if (!userId && input.name) {
    const { user } = ensureUser(db, input.name, actorId);
    userId = user.id;
  }
  if (!userId) throw new RepoError('Peserta ga valid.');
  const user = getUser(db, userId);
  if (!user) throw new RepoError('Peserta ga ketemu.', 404);
  const existing = one<{ id: string }>(
    db,
    `SELECT id FROM bill_participants WHERE bill_id = ? AND user_id = ? AND deleted_at IS NULL`,
    billId,
    userId,
  );
  if (existing) throw new RepoError('Orang itu udah jadi peserta.', 409);
  const deleted = one<{ id: string }>(
    db,
    `SELECT id FROM bill_participants WHERE bill_id = ? AND user_id = ? AND deleted_at IS NOT NULL`,
    billId,
    userId,
  );
  const now = nowIso();
  const minutes = Math.max(0, Math.round(input.playMinutes ?? 0));
  if (deleted) {
    db.prepare(
      `UPDATE bill_participants SET deleted_at = NULL, play_minutes = ?, paid_at = NULL,
        paid_by = NULL, updated_at = ? WHERE id = ?`,
    ).run(minutes, now, deleted.id);
  } else {
    db.prepare(
      `INSERT INTO bill_participants (id, bill_id, user_id, play_minutes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(crypto.randomUUID(), billId, userId, minutes, now, now);
  }
  const resetPaid = clearPaidFlags(db, billId);
  recomputeBillTotals(db, billId);
  const detail = getBillDetail(db, billId, actorId, false)!;
  writeAudit(db, {
    actorId,
    billId,
    entityType: 'participant',
    entityId: userId,
    action: 'create',
    summary: `Tambah peserta ${user.name}${minutes > 0 ? ` (${formatMinutes(minutes)})` : ''}${resetPaid ? ' — lunas di-reset' : ''}`,
    after: detail.participants.find((p) => p.user.id === userId) ?? null,
  });
  return detail;
}

export function updateParticipant(
  db: DatabaseSync,
  actorId: string,
  participantId: string,
  patch: { playMinutes?: number },
): BillDetail {
  const row = one<ParticipantRow & { bill_deleted: string | null }>(
    db,
    `SELECT p.*, u.name AS user_name, pu.name AS paid_by_name, b.deleted_at AS bill_deleted
     FROM bill_participants p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN users pu ON pu.id = p.paid_by
     JOIN bills b ON b.id = p.bill_id
     WHERE p.id = ? AND p.deleted_at IS NULL`,
    participantId,
  );
  if (!row || row.bill_deleted) throw new RepoError('Peserta ga ketemu.', 404);
  if (patch.playMinutes === undefined) {
    return getBillDetail(db, row.bill_id, actorId)!;
  }
  const minutes = Math.max(0, Math.round(patch.playMinutes));
  if (minutes === row.play_minutes) return getBillDetail(db, row.bill_id, actorId)!;
  const now = nowIso();
  db.prepare('UPDATE bill_participants SET play_minutes = ?, updated_at = ? WHERE id = ?').run(
    minutes,
    now,
    participantId,
  );
  const resetPaid = clearPaidFlags(db, row.bill_id);
  recomputeBillTotals(db, row.bill_id);
  const detail = getBillDetail(db, row.bill_id, actorId, false)!;
  writeAudit(db, {
    actorId,
    billId: row.bill_id,
    entityType: 'participant',
    entityId: participantId,
    action: 'update',
    summary: `Ubah jam main ${row.user_name}: ${formatMinutes(row.play_minutes)} → ${formatMinutes(minutes)}${resetPaid ? ' — lunas di-reset' : ''}`,
    before: { playMinutes: row.play_minutes },
    after: { playMinutes: minutes },
  });
  return detail;
}

export function removeParticipant(
  db: DatabaseSync,
  actorId: string,
  participantId: string,
): BillDetail {
  const row = one<ParticipantRow & { bill_deleted: string | null; payer_id: string }>(
    db,
    `SELECT p.*, u.name AS user_name, pu.name AS paid_by_name, b.deleted_at AS bill_deleted, b.payer_id
     FROM bill_participants p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN users pu ON pu.id = p.paid_by
     JOIN bills b ON b.id = p.bill_id
     WHERE p.id = ? AND p.deleted_at IS NULL`,
    participantId,
  );
  if (!row || row.bill_deleted) throw new RepoError('Peserta ga ketemu.', 404);
  if (row.user_id === row.payer_id) {
    throw new RepoError('Yang nalangin ga bisa dihapus dari peserta.', 400);
  }
  const now = nowIso();
  db.prepare('UPDATE bill_participants SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
    now,
    now,
    participantId,
  );
  const resetPaid = clearPaidFlags(db, row.bill_id);
  recomputeBillTotals(db, row.bill_id);
  const detail = getBillDetail(db, row.bill_id, actorId, false)!;
  writeAudit(db, {
    actorId,
    billId: row.bill_id,
    entityType: 'participant',
    entityId: participantId,
    action: 'delete',
    summary: `Hapus peserta ${row.user_name}${resetPaid ? ' — lunas di-reset' : ''}`,
    before: { user: row.user_name, playMinutes: row.play_minutes },
    after: null,
  });
  return detail;
}

export function addItem(
  db: DatabaseSync,
  actorId: string,
  billId: string,
  input: ItemInput,
): BillDetail {
  const bill = billRow(db, billId);
  if (!bill) throw new RepoError('Tagihan ga ketemu.', 404);
  const maxOrder = one<{ max_order: number | null }>(
    db,
    'SELECT MAX(sort_order) AS max_order FROM bill_items WHERE bill_id = ?',
    billId,
  );
  const id = insertItem(db, billId, input, (maxOrder?.max_order ?? -1) + 1);
  const resetPaid = clearPaidFlags(db, billId);
  recomputeBillTotals(db, billId);
  const detail = getBillDetail(db, billId, actorId, false)!;
  const item = detail.items.find((i) => i.id === id);
  writeAudit(db, {
    actorId,
    billId,
    entityType: 'item',
    entityId: id,
    action: 'create',
    summary: `Tambah item "${input.name}" (${rupiah(input.total)})${resetPaid ? ' — lunas di-reset' : ''}`,
    after: item ?? null,
  });
  return detail;
}

export function updateItem(
  db: DatabaseSync,
  actorId: string,
  itemId: string,
  patch: Partial<ItemInput>,
): BillDetail {
  const row = one<ItemRow & { bill_deleted: string | null }>(
    db,
    `SELECT i.*, b.deleted_at AS bill_deleted
     FROM bill_items i JOIN bills b ON b.id = i.bill_id
     WHERE i.id = ? AND i.deleted_at IS NULL`,
    itemId,
  );
  if (!row || row.bill_deleted) throw new RepoError('Item ga ketemu.', 404);
  const before = mapItem(row);
  const merged: ItemInput = {
    name: patch.name ?? before.name,
    category: patch.category ?? before.category,
    total: patch.total ?? before.total,
    qty: patch.qty ?? before.qty,
    unitPrice: patch.unitPrice ?? before.unitPrice,
    splitMode: patch.splitMode ?? before.splitMode,
    assignedUserId: patch.assignedUserId !== undefined ? patch.assignedUserId : before.assignedUserId,
    sharedUserIds: patch.sharedUserIds !== undefined ? patch.sharedUserIds : before.sharedUserIds,
    portions: patch.portions !== undefined ? patch.portions : before.portions,
    noTax: patch.noTax !== undefined ? patch.noTax : before.noTax,
  };
  const normalized = normalizeItem(db, row.bill_id, merged, before.sortOrder);
  const now = nowIso();
  db.prepare(
    `UPDATE bill_items SET name = ?, category = ?, qty = ?, unit_price = ?, total = ?,
      split_mode = ?, assigned_user_id = ?, shared_user_ids = ?, portions_json = ?, no_tax = ?, updated_at = ? WHERE id = ?`,
  ).run(
    normalized.name,
    normalized.category,
    normalized.qty,
    normalized.unitPrice,
    normalized.total,
    normalized.splitMode,
    normalized.assignedUserId,
    normalized.sharedUserIds ? JSON.stringify(normalized.sharedUserIds) : null,
    normalized.portions ? JSON.stringify(normalized.portions) : null,
    normalized.noTax ? 1 : 0,
    now,
    itemId,
  );
  const resetPaid = clearPaidFlags(db, row.bill_id);
  recomputeBillTotals(db, row.bill_id);
  const detail = getBillDetail(db, row.bill_id, actorId, false)!;
  const after = detail.items.find((i) => i.id === itemId) ?? null;
  writeAudit(db, {
    actorId,
    billId: row.bill_id,
    entityType: 'item',
    entityId: itemId,
    action: 'update',
    summary: `Ubah item "${before.name}" → "${normalized.name}" (${rupiah(before.total)} → ${rupiah(normalized.total)})${resetPaid ? ' — lunas di-reset' : ''}`,
    before,
    after,
  });
  return detail;
}

export function deleteItem(db: DatabaseSync, actorId: string, itemId: string): BillDetail {
  const row = one<ItemRow & { bill_deleted: string | null }>(
    db,
    `SELECT i.*, b.deleted_at AS bill_deleted
     FROM bill_items i JOIN bills b ON b.id = i.bill_id
     WHERE i.id = ? AND i.deleted_at IS NULL`,
    itemId,
  );
  if (!row || row.bill_deleted) throw new RepoError('Item ga ketemu.', 404);
  const before = mapItem(row);
  const now = nowIso();
  db.prepare('UPDATE bill_items SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
    now,
    now,
    itemId,
  );
  const resetPaid = clearPaidFlags(db, row.bill_id);
  recomputeBillTotals(db, row.bill_id);
  const detail = getBillDetail(db, row.bill_id, actorId, false)!;
  writeAudit(db, {
    actorId,
    billId: row.bill_id,
    entityType: 'item',
    entityId: itemId,
    action: 'delete',
    summary: `Hapus item "${before.name}" (${rupiah(before.total)})${resetPaid ? ' — lunas di-reset' : ''}`,
    before,
    after: null,
  });
  return detail;
}

export function markPaid(
  db: DatabaseSync,
  actorId: string,
  billId: string,
  participantId: string,
  paid: boolean,
): BillDetail {
  const bill = billRow(db, billId);
  if (!bill) throw new RepoError('Tagihan ga ketemu.', 404);
  const row = one<ParticipantRow>(
    db,
    `SELECT p.*, u.name AS user_name, pu.name AS paid_by_name
     FROM bill_participants p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN users pu ON pu.id = p.paid_by
     WHERE p.id = ? AND p.bill_id = ? AND p.deleted_at IS NULL`,
    participantId,
    billId,
  );
  if (!row) throw new RepoError('Peserta ga ketemu.', 404);
  if (row.user_id === bill.payer_id) {
    throw new RepoError('Yang nalangin ga perlu bayar ke dirinya sendiri.', 400);
  }
  const already = Boolean(row.paid_at);
  if (paid === already) return detailFromRows(db, bill, actorId, true);
  const now = nowIso();
  db.prepare(
    'UPDATE bill_participants SET paid_at = ?, paid_by = ?, updated_at = ? WHERE id = ?',
  ).run(paid ? now : null, paid ? actorId : null, now, participantId);
  recomputeBillTotals(db, billId);
  const refreshedBill = billRow(db, billId)!;
  const detail = detailFromRows(db, refreshedBill, actorId, true);
  const share = detail.participants.find((p) => p.id === participantId)?.share.total ?? 0;
  writeAudit(db, {
    actorId,
    billId,
    entityType: 'payment',
    entityId: participantId,
    action: paid ? 'pay' : 'unpay',
    summary: `${paid ? 'Nandain lunas' : 'Batalin lunas'} share ${row.user_name} (${rupiah(share)})`,
    before: { paidAt: row.paid_at, paidBy: row.paid_by },
    after: { paidAt: paid ? now : null, paidBy: paid ? actorId : null },
  });
  return detailFromRows(db, billRow(db, billId)!, actorId, true);
}

export function getBootstrap(db: DatabaseSync, viewerId: string): Bootstrap {
  const me = getUser(db, viewerId);
  if (!me) throw new RepoError('User ga ketemu.', 401);
  const users = listUsers(db);
  const bills = listBills(db, viewerId);
  const first = bills[0] ?? null;
  const latestPayer = first
    ? {
        billId: first.id,
        title: first.title,
        payer: first.payer,
        amount: first.total,
        createdAt: first.createdAt,
      }
    : null;
  const unpaidTotal = bills
    .filter((bill) => bill.myStatus === 'unpaid')
    .reduce((sum, bill) => sum + bill.myShare, 0);
  let owedToMe = 0;
  for (const bill of bills) {
    if (!bill.isPayer || bill.status === 'settled') continue;
    const detail = getBillDetail(db, bill.id, viewerId, false);
    if (!detail) continue;
    for (const participant of detail.participants) {
      if (!participant.isPayer && !participant.paidAt) owedToMe += participant.share.total;
    }
  }
  return {
    me,
    users,
    bills,
    latestPayer,
    unpaidTotal,
    owedToMe,
    activity: getActivity(db, { limit: 30 }),
  };
}
