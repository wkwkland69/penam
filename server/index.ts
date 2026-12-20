import crypto from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import qrcode from 'qrcode-terminal';
import { createApp } from './app';
import { scanBillImage } from './ai';
import { withScanCache } from './scanCache';
import { createNominatimGeocoder } from './geocode';

const root = process.cwd();
for (const file of ['.env', '.env.local']) {
  const path = resolve(root, file);
  if (!existsSync(path)) continue;
  try {
    process.loadEnvFile(path);
  } catch (error) {
    console.warn(`Gagal baca ${file}: ${(error as Error).message}`);
  }
}

const dataDir = resolve(root, 'data');
mkdirSync(dataDir, { recursive: true });

const sessionSecretFile = join(dataDir, 'session.secret');
function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (existsSync(sessionSecretFile)) {
    return readFileSync(sessionSecretFile, 'utf8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  writeFileSync(sessionSecretFile, secret, { mode: 0o600 });
  return secret;
}

/** Password circle cuma dari env (APP_PASSWORD), ga pernah ditulis di kode. */
function requireAppPassword(): string {
  const value = process.env.APP_PASSWORD?.trim();
  if (!value) {
    console.error('APP_PASSWORD belum diisi. Set di file .env (lihat .env.example).');
    process.exit(1);
  }
  return value;
}

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';
const webPort = isProd ? port : 5173;

const { app, db } = createApp({
  dbPath: process.env.DB_PATH ?? join(dataDir, 'p6.db'),
  uploadDir: process.env.UPLOAD_DIR ?? join(dataDir, 'uploads'),
  sessionSecret: resolveSessionSecret(),
  appPassword: requireAppPassword(),
  scanBill: withScanCache(scanBillImage),
  geocode: process.env.GEOCODE === 'off' ? undefined : createNominatimGeocoder(),
});

const server = app.listen(port, host, () => {
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .filter((entry) => entry.family === 'IPv4' && !entry.internal)
    .map((entry) => entry.address);

  const lanUrls = addresses.map((address) => `http://${address}:${webPort}`);
  const lines = [
    '',
    '  P6 — split bill buat circle penam',
    `  API    : http://localhost:${port}`,
    isProd ? `  Aplikasi: http://localhost:${port}` : `  Dev    : http://localhost:${webPort} (Vite)`,
  ];
  if (!process.env.LLM_API_KEY) {
    lines.push('  AI scan: OFF — LLM_API_KEY belum diisi, input manual tetap jalan.');
  }
  if (lanUrls.length > 0) {
    lines.push('', '  Buka dari HP (satu WiFi):');
    for (const url of lanUrls) lines.push(`   → ${url}`);
  } else {
    lines.push('', '  Ga nemu IP LAN. Cek koneksi WiFi ya.');
  }
  console.log(lines.join('\n'));
  for (const url of lanUrls.slice(0, 1)) {
    qrcode.generate(url, { small: true });
  }
});

function shutdown(): void {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
