/**
 * Sekali jalan: isi last_seen_at dari audit log.
 * Pakai: node --import tsx scripts/backfill-last-seen.ts [path/ke/p6.db]
 * Backup DB dulu sebelum dijalanin di DB live.
 */
import { existsSync } from 'node:fs';
import { openDb } from '../server/db';
import { backfillLastSeenFromAudit } from '../server/repo';

const path = process.argv[2] ?? process.env.DB_PATH ?? 'data/p6.db';
if (!existsSync(path)) {
  console.error(`DB ga ketemu: ${path}`);
  process.exit(1);
}
const db = openDb(path);
const changed = backfillLastSeenFromAudit(db);
const filled = (db.prepare('SELECT COUNT(*) AS n FROM users WHERE last_seen_at IS NOT NULL').get() as { n: number }).n;
const total = (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
console.log(`diubah: ${changed}, punya last seen: ${filled}/${total}`);
db.close();
