import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { serialize } from 'cookie';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import { openDb } from './db';
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  parseCookies,
  signSession,
  verifySession,
} from './auth';
import { ScanFailedError } from './ai';
import type { ScanBillFn } from './ai';
import type { GeocodeFn } from './geocode';
import { createScanJobs } from './scanJobs';
import { billIdForCode, ensureShareCode, renderPreview, sharePage } from './share';
import {
  RepoError,
  addItem,
  addParticipant,
  createBill,
  deleteBill,
  deleteItem,
  ensureUser,
  getActivity,
  getBillDetail,
  getBootstrap,
  getUser,
  touchLastSeen,
  listBills,
  listUsers,
  markPaid,
  removeParticipant,
  renameUser,
  setPayout,
  updateBill,
  updateItem,
  updateParticipant,
} from './repo';
import type { User } from '../shared/types';

export interface AppOptions {
  dbPath: string;
  uploadDir: string;
  sessionSecret: string;
  appPassword: string;
  scanBill: ScanBillFn;
  /** Opsional: cari koordinat dari alamat struk. Tanpa ini /api/geocode balas 503. */
  geocode?: GeocodeFn;
}

interface AuthedRequest extends Request {
  user?: User;
}

const itemCategory = z.enum([
  'table',
  'package',
  'drink',
  'food',
  'tax',
  'service',
  'discount',
  'other',
]);
const splitMode = z.enum(['table_minutes', 'assigned', 'shared', 'equal', 'portions']);
const money = z.number().finite().nonnegative();
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus YYYY-MM-DD.');
const nameString = z.string().trim().min(1, 'Nama ga boleh kosong.').max(40, 'Nama maksimal 40 karakter.');

const payoutSchema = z.object({
  payout: z
    .object({
      bank: z.string().trim().min(1, 'Pilih bank dulu.').max(30),
      // Spasi/strip/titik dibuang; disimpan sebagai teks biar nol di depan ga ilang.
      number: z
        .string()
        .transform((value) => value.replace(/[\s.-]/g, ''))
        .pipe(z.string().regex(/^\d{5,20}$/, 'Nomor rekening harus 5–20 angka.')),
      holder: z
        .string()
        .trim()
        .max(60)
        .nullable()
        .default(null)
        .transform((value) => value || null),
    })
    .nullable(),
});

const loginSchema = z.object({
  name: nameString,
  password: z.string().min(1, 'Password wajib diisi.'),
});

const participantInput = z.object({
  userId: z.string().min(1),
  playMinutes: z.number().finite().nonnegative().default(0),
});

const itemInput = z.object({
  name: z.string().trim().min(1, 'Nama item ga boleh kosong.'),
  category: itemCategory,
  total: money,
  qty: z.number().finite().positive().optional(),
  unitPrice: money.optional(),
  splitMode: splitMode.optional(),
  assignedUserId: z.string().nullable().optional(),
  sharedUserIds: z.array(z.string()).nullable().optional(),
  portions: z.record(z.string(), z.number().finite().min(0).max(99)).nullable().optional(),
  noTax: z.boolean().optional(),
});

const locationSchema = z
  .object({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    label: z.string().trim().max(200).nullable().default(null),
    source: z.enum(['photo', 'receipt', 'device', 'manual']).default('manual'),
  })
  .nullable()
  .optional();

const createBillSchema = z.object({
  title: z.string().trim().min(1, 'Judul ga boleh kosong.'),
  venue: z.string().nullable().optional(),
  location: locationSchema,
  billDate: dateString,
  payerId: z.string().min(1),
  tableMinutes: z.number().finite().nonnegative().optional(),
  notes: z.string().nullable().optional(),
  items: z.array(itemInput).default([]),
  participants: z.array(participantInput).default([]),
  photoDataUrl: z.string().nullable().optional(),
  aiMeta: z.unknown().optional(),
});

const updateBillSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  venue: z.string().nullable().optional(),
  location: locationSchema,
  billDate: dateString.optional(),
  payerId: z.string().min(1).optional(),
  tableMinutes: z.number().finite().nonnegative().optional(),
  notes: z.string().nullable().optional(),
});

const paidSchema = z.object({
  participantId: z.string().min(1),
  paid: z.boolean().default(true),
});

const scanSchema = z.object({
  imageDataUrl: z.string().startsWith('data:image/', 'Format gambar ga valid.'),
});

const participantCreateSchema = z
  .object({
    userId: z.string().optional(),
    name: nameString.optional(),
    playMinutes: z.number().finite().nonnegative().default(0),
  })
  .refine((value) => Boolean(value.userId || value.name), {
    message: 'Isi userId atau nama peserta.',
  });

const participantPatchSchema = z.object({
  playMinutes: z.number().finite().nonnegative(),
});

const itemPatchSchema = itemInput.partial();

export function createApp(options: AppOptions): { app: express.Express; db: DatabaseSync } {
  if (options.uploadDir !== ':memory:') mkdirSync(options.uploadDir, { recursive: true });
  const db = openDb(options.dbPath);
  const app = express();
  const sseClients = new Set<Response>();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  function broadcast(payload: Record<string, unknown>): void {
    const frame = `data: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  function actor(req: Request): User {
    const user = (req as AuthedRequest).user;
    if (!user) throw new RepoError('Login dulu ya.', 401);
    return user;
  }

  function requireAuth(req: Request, res: Response, next: NextFunction): void {
    const cookies = parseCookies(req.headers.cookie);
    const session = verifySession(cookies[SESSION_COOKIE], options.sessionSecret);
    if (!session) {
      res.status(401).json({ error: 'Login dulu ya.' });
      return;
    }
    const user = getUser(db, session.uid);
    if (!user) {
      res.status(401).json({ error: 'Sesi udah ga valid. Login ulang.' });
      return;
    }
    touchLastSeen(db, user.id);
    (req as AuthedRequest).user = user;
    next();
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, at: new Date().toISOString() });
  });

  app.post('/api/login', (req, res) => {
    const input = loginSchema.parse(req.body ?? {});
    if (input.password !== options.appPassword) {
      res.status(401).json({ error: 'Password salah. Tanya yang ngajak main ya.' });
      return;
    }
    const { user } = ensureUser(db, input.name);
    user.lastSeenAt = touchLastSeen(db, user.id);
    const token = signSession({ uid: user.id }, options.sessionSecret);
    res.setHeader(
      'Set-Cookie',
      serialize(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: Math.floor(SESSION_TTL_MS / 1000),
      }),
    );
    res.json({ user });
  });

  app.post('/api/logout', (_req, res) => {
    res.setHeader(
      'Set-Cookie',
      serialize(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 }),
    );
    res.json({ ok: true });
  });

  // Publik (sebelum login) buat pemilih nama: sengaja cuma kirim nama, tanpa id/tanggal.
  app.get('/api/login/names', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.json({ names: listUsers(db).map((user) => user.name) });
  });

  // Link pendek + gambar preview sengaja publik: crawler WhatsApp dkk ga bisa login.
  // Yang kebuka cuma ringkasan tagihan yang link-nya emang dibikin lewat tombol bagikan.
  function sharedBill(code: string) {
    const billId = billIdForCode(db, code);
    return billId ? getBillDetail(db, billId, '', false) : null;
  }

  app.get('/b/:code', (req, res) => {
    const bill = sharedBill(req.params.code!);
    const proto = req.get('x-forwarded-proto') ?? req.protocol;
    const host = req.get('x-forwarded-host') ?? req.get('host');
    res.setHeader('Cache-Control', 'no-store');
    res.status(bill ? 200 : 404).type('html').send(sharePage(bill, `${proto}://${host}`, req.params.code!));
  });

  app.get('/b/:code/preview.jpg', async (req, res) => {
    const bill = sharedBill(req.params.code!);
    if (!bill) {
      res.status(404).end();
      return;
    }
    const row = db.prepare('SELECT photo_path FROM bills WHERE id = ?').get(bill.id) as {
      photo_path: string | null;
    };
    const photo = row.photo_path ? join(options.uploadDir, basename(row.photo_path)) : null;
    const image = await renderPreview(bill, photo);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('jpg').send(image);
  });

  app.use('/api', requireAuth);

  app.post('/api/bills/:id/share', (req, res) => {
    const me = actor(req);
    if (!getBillDetail(db, req.params.id!, me.id, false)) {
      res.status(404).json({ error: 'Tagihan ga ketemu.' });
      return;
    }
    res.json({ path: `/b/${ensureShareCode(db, req.params.id!, me.id)}` });
  });

  app.get('/api/me', (req, res) => {
    res.json({ user: actor(req) });
  });

  app.get('/api/users', (_req, res) => {
    res.json({ users: listUsers(db) });
  });

  app.post('/api/users', (req, res) => {
    const me = actor(req);
    const input = z.object({ name: nameString }).parse(req.body ?? {});
    const { user, created } = ensureUser(db, input.name, me.id);
    broadcast({ type: 'users' });
    res.status(created ? 201 : 200).json({ user });
  });

  app.patch('/api/users/:id', (req, res) => {
    const me = actor(req);
    const input = z.object({ name: nameString }).parse(req.body ?? {});
    const user = renameUser(db, me.id, req.params.id!, input.name);
    broadcast({ type: 'users' });
    res.json({ user });
  });

  // Beda sama data lain: rekening cuma boleh diubah dari akun yang punya.
  app.put('/api/users/:id/payout', (req, res) => {
    const me = actor(req);
    if (req.params.id !== me.id) {
      res.status(403).json({ error: 'Cuma bisa ubah rekening sendiri.' });
      return;
    }
    const input = payoutSchema.parse(req.body ?? {});
    const user = setPayout(db, me.id, me.id, input.payout);
    broadcast({ type: 'users' });
    res.json({ user });
  });

  app.get('/api/bills', (req, res) => {
    res.json({ bills: listBills(db, actor(req).id) });
  });

  app.post('/api/bills', (req, res) => {
    const me = actor(req);
    const input = createBillSchema.parse(req.body ?? {});
    const billId = createBill(db, options.uploadDir, me.id, input);
    const bill = getBillDetail(db, billId, me.id, true)!;
    broadcast({ type: 'bills', billId });
    res.status(201).json({ bill });
  });

  app.get('/api/bootstrap', (req, res) => {
    res.json(getBootstrap(db, actor(req).id));
  });

  app.get('/api/activity', (req, res) => {
    const billId = typeof req.query.billId === 'string' ? req.query.billId : undefined;
    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const limit = Number.isFinite(limitRaw) ? limitRaw : undefined;
    res.json({ activity: getActivity(db, { billId, limit }) });
  });

  app.get('/api/bills/:id/photo', (req, res) => {
    const row = db
      .prepare('SELECT photo_path FROM bills WHERE id = ? AND deleted_at IS NULL')
      .get(req.params.id!) as { photo_path: string | null } | undefined;
    if (!row?.photo_path) {
      res.status(404).json({ error: 'Foto ga ada.' });
      return;
    }
    const filename = basename(row.photo_path);
    const filePath = join(options.uploadDir, filename);
    if (!existsSync(filePath)) {
      res.status(404).json({ error: 'Foto ga ada.' });
      return;
    }
    const ext = extname(filename).toLowerCase();
    const type = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.type(type).send(readFileSync(filePath));
  });

  app.get('/api/bills/:id', (req, res) => {
    const me = actor(req);
    const bill = getBillDetail(db, req.params.id!, me.id, true);
    if (!bill) {
      res.status(404).json({ error: 'Tagihan ga ketemu.' });
      return;
    }
    res.json({ bill });
  });

  app.patch('/api/bills/:id', (req, res) => {
    const me = actor(req);
    const input = updateBillSchema.parse(req.body ?? {});
    const bill = updateBill(db, me.id, req.params.id!, input);
    broadcast({ type: 'bills', billId: bill.id });
    res.json({ bill });
  });

  app.delete('/api/bills/:id', (req, res) => {
    const me = actor(req);
    deleteBill(db, me.id, req.params.id!);
    broadcast({ type: 'bills', billId: req.params.id });
    res.json({ ok: true });
  });

  app.post('/api/bills/:id/paid', (req, res) => {
    const me = actor(req);
    const input = paidSchema.parse(req.body ?? {});
    const bill = markPaid(db, me.id, req.params.id!, input.participantId, input.paid);
    broadcast({ type: 'bills', billId: bill.id });
    res.json({ bill });
  });

  app.post('/api/bills/:id/participants', (req, res) => {
    const me = actor(req);
    const input = participantCreateSchema.parse(req.body ?? {});
    const bill = addParticipant(db, me.id, req.params.id!, input);
    broadcast({ type: 'bills', billId: bill.id });
    res.status(201).json({ bill });
  });

  app.patch('/api/participants/:id', (req, res) => {
    const me = actor(req);
    const input = participantPatchSchema.parse(req.body ?? {});
    const bill = updateParticipant(db, me.id, req.params.id!, input);
    broadcast({ type: 'bills', billId: bill.id });
    res.json({ bill });
  });

  app.delete('/api/participants/:id', (req, res) => {
    const me = actor(req);
    const bill = removeParticipant(db, me.id, req.params.id!);
    broadcast({ type: 'bills', billId: bill.id });
    res.json({ bill });
  });

  app.post('/api/bills/:id/items', (req, res) => {
    const me = actor(req);
    const input = itemInput.parse(req.body ?? {});
    const bill = addItem(db, me.id, req.params.id!, input);
    broadcast({ type: 'bills', billId: bill.id });
    res.status(201).json({ bill });
  });

  app.patch('/api/items/:id', (req, res) => {
    const me = actor(req);
    const input = itemPatchSchema.parse(req.body ?? {});
    const bill = updateItem(db, me.id, req.params.id!, input);
    broadcast({ type: 'bills', billId: bill.id });
    res.json({ bill });
  });

  app.delete('/api/items/:id', (req, res) => {
    const me = actor(req);
    const bill = deleteItem(db, me.id, req.params.id!);
    broadcast({ type: 'bills', billId: bill.id });
    res.json({ bill });
  });

  app.post('/api/scan', async (req, res) => {
    actor(req);
    const input = scanSchema.parse(req.body ?? {});
    try {
      const output = await options.scanBill(input.imageDataUrl);
      const raw = output as unknown as Record<string, unknown>;
      const data = raw.data ?? raw;
      res.json({ data, model: raw.model ?? null, attempts: raw.attempts ?? [] });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      const attempts = error instanceof ScanFailedError ? error.attempts : [];
      console.warn(`[scan] semua model gagal: ${detail}`);
      res.status(502).json({
        error: 'AI lagi ga bisa baca struk. Coba lagi atau isi manual ya.',
        detail,
        attempts,
      });
    }
  });

  // Scan sebagai job: HP kirim foto, dapat jobId, lalu nanya status berkala.
  // Kalau HP dikunci di tengah jalan, scan tetap jalan di server.
  const scanJobs = createScanJobs(options.scanBill);

  app.post('/api/scan/jobs', (req, res) => {
    const me = actor(req);
    const input = scanSchema.parse(req.body ?? {});
    const job = scanJobs.start(input.imageDataUrl, me.id);
    res.status(202).json({ jobId: job.id, status: job.status });
  });

  app.get('/api/scan/jobs/:id', (req, res) => {
    actor(req);
    const job = scanJobs.get(req.params.id!);
    if (!job) {
      res.status(404).json({ error: 'Scan-nya udah kadaluarsa. Baca ulang ya.' });
      return;
    }
    if (job.status === 'pending') {
      res.json({ status: 'pending' });
    } else if (job.status === 'done') {
      res.json({ status: 'done', data: job.data, model: job.model ?? null, attempts: job.attempts ?? [] });
    } else {
      res.json({ status: 'failed', error: job.error, detail: job.detail, attempts: job.attempts ?? [] });
    }
  });

  app.get('/api/geocode', async (req, res) => {
    actor(req);
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 300) : '';
    if (!q) {
      res.status(400).json({ error: 'Alamatnya kosong.' });
      return;
    }
    if (!options.geocode) {
      res.status(503).json({ error: 'Pencarian lokasi lagi ga aktif.' });
      return;
    }
    try {
      res.json({ result: await options.geocode(q) });
    } catch (error) {
      console.warn(`[geocode] gagal: ${error instanceof Error ? error.message : String(error)}`);
      res.status(502).json({ error: 'Lokasi ga bisa dicari sekarang.' });
    }
  });

  app.get('/api/events', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    sseClients.add(res);
    const timer = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(timer);
        sseClients.delete(res);
      }
    }, 25_000);
    timer.unref();
    req.on('close', () => {
      clearInterval(timer);
      sseClients.delete(res);
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint ga ada.' });
  });

  if (process.env.NODE_ENV === 'production') {
    const dist = resolve(process.cwd(), 'dist');
    if (existsSync(dist)) {
      app.use(express.static(dist, { index: false, maxAge: '1h' }));
      app.use((req, res, next) => {
        if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
        res.sendFile(join(dist, 'index.html'));
      });
    }
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        error: error.issues[0]?.message ?? 'Data ga valid.',
        details: error.issues.map((issue) => issue.message),
      });
      return;
    }
    if (error instanceof RepoError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('[api]', error);
    res.status(500).json({ error: 'Ada error di server. Coba lagi ya.' });
  });

  return { app, db };
}
