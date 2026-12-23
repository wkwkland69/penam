import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { lastSeenLabel } from '../shared/lastSeen.ts';
import { openDb } from './db.ts';
import {
  backfillLastSeenFromAudit,
  ensureUser,
  getUser,
  LAST_SEEN_THROTTLE_MS,
  touchLastSeen,
} from './repo.ts';

const NOW = Date.parse('2026-12-23T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

test('label last seen relatif, lewat 2 minggu jadi long ago', () => {
  assert.equal(lastSeenLabel(null, NOW), 'long ago');
  assert.equal(lastSeenLabel('ngaco', NOW), 'long ago');
  assert.equal(lastSeenLabel(ago(10_000), NOW), 'baru aja');
  assert.equal(lastSeenLabel(ago(5 * MIN), NOW), '5 menit lalu');
  assert.equal(lastSeenLabel(ago(3 * 60 * MIN), NOW), '3 jam lalu');
  assert.equal(lastSeenLabel(ago(1 * DAY + MIN), NOW), 'kemarin');
  assert.equal(lastSeenLabel(ago(3 * DAY), NOW), '3 hari lalu');
  assert.equal(lastSeenLabel(ago(10 * DAY), NOW), '1 minggu lalu');
  assert.equal(lastSeenLabel(ago(14 * DAY), NOW), '2 minggu lalu');
  assert.equal(lastSeenLabel(ago(14 * DAY + MIN), NOW), 'long ago');
  assert.equal(lastSeenLabel(ago(90 * DAY), NOW), 'long ago');
});

test('touchLastSeen nulis last_seen_at dengan throttle', () => {
  const db = openDb(':memory:');
  const { user } = ensureUser(db, 'Tes');
  assert.equal(user.lastSeenAt, null);
  const t0 = new Date(NOW);
  touchLastSeen(db, user.id, t0);
  assert.equal(getUser(db, user.id)?.lastSeenAt, t0.toISOString());
  touchLastSeen(db, user.id, new Date(NOW + 10_000));
  assert.equal(getUser(db, user.id)?.lastSeenAt, t0.toISOString(), 'masih dalam throttle');
  const t1 = new Date(NOW + LAST_SEEN_THROTTLE_MS + 1);
  touchLastSeen(db, user.id, t1);
  assert.equal(getUser(db, user.id)?.lastSeenAt, t1.toISOString());
});

test('migrasi nambah kolom last_seen_at ke DB lama tanpa ngilangin data', () => {
  const dir = mkdtempSync(join(tmpdir(), 'p6-lastseen-'));
  const file = join(dir, 'old.db');
  try {
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
    old.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?)').run('u1', 'Lama', 'lama', 'x', 'x');
    old.close();
    const db = openDb(file);
    const cols = (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((r) => r.name);
    assert.ok(cols.includes('last_seen_at'));
    assert.equal(getUser(db, 'u1')?.name, 'Lama');
    assert.equal(getUser(db, 'u1')?.lastSeenAt, null);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('backfill last_seen_at dari audit log: cuma isi yang kosong/lebih lama', () => {
  const db = openDb(':memory:');
  const a = ensureUser(db, 'A').user;
  const b = ensureUser(db, 'B').user;
  const c = ensureUser(db, 'C').user;
  const audit = db.prepare(
    `INSERT INTO audit_log (id, actor_id, entity_type, entity_id, action, summary, created_at)
     VALUES (?, ?, 'bill', 'x', 'create', 's', ?)`,
  );
  audit.run('1', a.id, '2026-12-01T00:00:00.000Z');
  audit.run('2', a.id, '2026-12-10T00:00:00.000Z');
  audit.run('3', b.id, '2026-12-05T00:00:00.000Z');
  // B udah punya last seen yang lebih baru: ga boleh ketimpa
  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run('2026-12-20T00:00:00.000Z', b.id);
  assert.equal(backfillLastSeenFromAudit(db), 1);
  assert.equal(getUser(db, a.id)?.lastSeenAt, '2026-12-10T00:00:00.000Z');
  assert.equal(getUser(db, b.id)?.lastSeenAt, '2026-12-20T00:00:00.000Z');
  assert.equal(getUser(db, c.id)?.lastSeenAt, null);
  assert.equal(backfillLastSeenFromAudit(db), 0, 'idempoten');
});
