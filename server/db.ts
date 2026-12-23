import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bills (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  venue TEXT,
  bill_date TEXT NOT NULL,
  payer_id TEXT NOT NULL REFERENCES users(id),
  table_minutes INTEGER NOT NULL DEFAULT 0,
  subtotal INTEGER NOT NULL DEFAULT 0,
  tax_amount INTEGER NOT NULL DEFAULT 0,
  service_amount INTEGER NOT NULL DEFAULT 0,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  notes TEXT,
  photo_path TEXT,
  ai_meta TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS bill_participants (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  play_minutes INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT,
  paid_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_participants_active
  ON bill_participants(bill_id, user_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_participants_bill ON bill_participants(bill_id);

CREATE TABLE IF NOT EXISTS bill_items (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  qty REAL NOT NULL DEFAULT 1,
  unit_price INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  split_mode TEXT NOT NULL DEFAULT 'equal',
  assigned_user_id TEXT REFERENCES users(id),
  shared_user_ids TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_items_bill ON bill_items(bill_id);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL REFERENCES users(id),
  bill_id TEXT,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_bill ON audit_log(bill_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);

CREATE TABLE IF NOT EXISTS share_links (
  code TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL UNIQUE REFERENCES bills(id),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
`;

/** Kolom tambahan untuk DB lama (CREATE TABLE IF NOT EXISTS ga nambah kolom). */
function migrate(db: DatabaseSync): void {
  const columns = new Set(
    (db.prepare('PRAGMA table_info(bills)').all() as { name: string }[]).map((row) => row.name),
  );
  const wanted: [string, string][] = [
    ['location_lat', 'REAL'],
    ['location_lng', 'REAL'],
    ['location_label', 'TEXT'],
    ['location_source', 'TEXT'],
  ];
  for (const [name, type] of wanted) {
    if (!columns.has(name)) db.exec(`ALTER TABLE bills ADD COLUMN ${name} ${type}`);
  }
  const itemColumns = new Set(
    (db.prepare('PRAGMA table_info(bill_items)').all() as { name: string }[]).map((row) => row.name),
  );
  if (!itemColumns.has('portions_json')) db.exec('ALTER TABLE bill_items ADD COLUMN portions_json TEXT');
  if (!itemColumns.has('no_tax')) db.exec('ALTER TABLE bill_items ADD COLUMN no_tax INTEGER NOT NULL DEFAULT 0');
  const userColumns = new Set(
    (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((row) => row.name),
  );
  for (const name of ['payout_bank', 'payout_number', 'payout_holder']) {
    if (!userColumns.has(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} TEXT`);
  }
  // Kapan terakhir member buka app (diupdate tiap login / request yang terautentikasi).
  if (!userColumns.has('last_seen_at')) db.exec('ALTER TABLE users ADD COLUMN last_seen_at TEXT');
}

export function openDb(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}
