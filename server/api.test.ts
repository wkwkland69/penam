import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from './app.ts';

let server: any;
let db: any;
let base = '';
let dir = '';
let cookieA = '';
let cookieB = '';
let userA: any;
let userB: any;

async function call(
  path: string,
  options: { method?: string; body?: unknown; cookie?: string } = {},
) {
  const res = await fetch(`${base}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(options.cookie ? { cookie: options.cookie } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { res, json, cookie: res.headers.getSetCookie?.()[0] ?? '' };
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'p6-api-'));
  const created = createApp({
    dbPath: join(dir, 'test.db'),
    uploadDir: join(dir, 'uploads'),
    sessionSecret: 'test-secret',
    appPassword: 'test-pass-123',
    geocode: async (q: string) =>
      q.includes('Wahidin')
        ? { lat: -7.567, lng: 110.8057, label: 'Jalan Dokter Wahidin, Surakarta', approximate: false }
        : null,
    scanBill: async (imageDataUrl: string) => {
      if (imageDataUrl.includes('SLOW')) await new Promise((r) => setTimeout(r, 150));
      if (imageDataUrl.includes('FAIL')) throw new Error('semua model mati');
      return {
        data: {
          merchant: 'Penam Billiard',
          billDate: '2026-11-23',
          tableMinutes: 360,
          items: [
            { name: 'Meja 6 jam', category: 'table' as const, total: 360000, qty: 1, unitPrice: 360000 },
            { name: 'Es teh', category: 'drink' as const, total: 15000, qty: 1, unitPrice: 15000 },
            { name: 'PPN', category: 'tax' as const, total: 37500, qty: 1, unitPrice: 37500 },
          ],
          tax: 37500,
          service: 0,
          discount: 0,
          total: 412500,
        },
        model: 'fake-vision',
        attempts: [{ model: 'fake-vision', ok: true, ms: 12 }],
      };
    },
  });
  db = created.db;
  server = created.app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const address = server.address();
  base = `http://127.0.0.1:${address.port}`;

  const loginA = await call('/api/login', {
    method: 'POST',
    body: { name: 'Juanda', password: 'test-pass-123' },
  });
  assert.equal(loginA.res.status, 200);
  cookieA = loginA.cookie;
  userA = loginA.json.user;

  const loginB = await call('/api/login', {
    method: 'POST',
    body: { name: 'Budi', password: 'test-pass-123' },
  });
  assert.equal(loginB.res.status, 200);
  cookieB = loginB.cookie;
  userB = loginB.json.user;
});

after(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (db) db.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test('login pakai password test-pass-123, password salah ditolak', async () => {
  const bad = await call('/api/login', {
    method: 'POST',
    body: { name: 'Juanda', password: 'salah' },
  });
  assert.equal(bad.res.status, 401);

  const me = await call('/api/me', { cookie: cookieA });
  assert.equal(me.res.status, 200);
  assert.equal(me.json.user.name, 'Juanda');
});

test('tanpa login ga bisa baca bills', async () => {
  const res = await call('/api/bills');
  assert.equal(res.res.status, 401);
});

test('bikin bill billiard, split sesuai jam, pajak, dan minuman', async () => {
  const created = await call('/api/bills', {
    method: 'POST',
    cookie: cookieA,
    body: {
      title: 'Billiard P6',
      type: 'billiard',
      venue: 'Penam Billiard',
      billDate: '2026-11-23',
      payerId: userA.id,
      tableMinutes: 360,
      notes: 'main santai',
      items: [
        { name: 'Meja 6 jam', category: 'table', total: 360000, splitMode: 'table_minutes' },
        {
          name: 'Es teh',
          category: 'drink',
          total: 15000,
          splitMode: 'assigned',
          assignedUserId: userB.id,
        },
        { name: 'PPN', category: 'tax', total: 37500, splitMode: 'shared' },
      ],
      participants: [
        { userId: userA.id, playMinutes: 120 },
        { userId: userB.id, playMinutes: 240 },
      ],
    },
  });

  assert.equal(created.res.status, 201);
  const bill = created.json.bill;
  assert.equal(bill.total, 412500);
  assert.equal(bill.payer.name, 'Juanda');
  assert.equal(bill.status, 'open');

  const juanda = bill.participants.find((p: any) => p.user.id === userA.id);
  const budi = bill.participants.find((p: any) => p.user.id === userB.id);
  assert.equal(juanda.share.tableShare, 120000);
  assert.equal(budi.share.tableShare, 240000);
  assert.equal(budi.share.itemShare, 15000);
  assert.equal(juanda.share.total, 132000);
  assert.equal(budi.share.total, 280500);
});

test('tandai lunas, bill auto settle, dan masuk audit log', async () => {
  const list = await call('/api/bills', { cookie: cookieA });
  const billId = list.json.bills[0].id;
  const detail = await call(`/api/bills/${billId}`, { cookie: cookieB });
  const budi = detail.json.bill.participants.find((p: any) => p.user.id === userB.id);

  const paid = await call(`/api/bills/${billId}/paid`, {
    method: 'POST',
    cookie: cookieB,
    body: { participantId: budi.id, paid: true },
  });
  assert.equal(paid.res.status, 200);
  assert.equal(paid.json.bill.status, 'settled');
  assert.ok(paid.json.bill.participants.find((p: any) => p.id === budi.id).paidAt);

  const activity = await call(`/api/activity?billId=${billId}`, { cookie: cookieA });
  assert.equal(activity.res.status, 200);
  const summaries = activity.json.activity.map((a: any) => a.summary).join(' | ');
  assert.match(summaries, /Budi/);
  assert.match(summaries, /lunas/i);
});

test('ubah item setelah ada yang lunas bikin status lunas di-reset', async () => {
  const created = await call('/api/bills', {
    method: 'POST',
    cookie: cookieA,
    body: {
      title: 'Test reset lunas',
      type: 'nongkrong',
      billDate: '2026-11-23',
      payerId: userA.id,
      tableMinutes: 0,
      items: [{ name: 'Nasi goreng', category: 'food', total: 60000, splitMode: 'equal' }],
      participants: [
        { userId: userA.id, playMinutes: 0 },
        { userId: userB.id, playMinutes: 0 },
      ],
    },
  });
  assert.equal(created.res.status, 201);
  const billId = created.json.bill.id;
  const budi = created.json.bill.participants.find((p: any) => p.user.id === userB.id);

  const paid = await call(`/api/bills/${billId}/paid`, {
    method: 'POST',
    cookie: cookieB,
    body: { participantId: budi.id, paid: true },
  });
  assert.equal(paid.json.bill.status, 'settled');

  const item = created.json.bill.items[0];
  const patched = await call(`/api/items/${item.id}`, {
    method: 'PATCH',
    cookie: cookieA,
    body: { total: 90000 },
  });
  assert.equal(patched.res.status, 200);
  assert.equal(patched.json.bill.status, 'open');
  assert.equal(
    patched.json.bill.participants.find((p: any) => p.user.id === userB.id).paidAt,
    null,
  );

  const activity = await call(`/api/activity?billId=${billId}`, { cookie: cookieA });
  const summaries = activity.json.activity.map((a: any) => a.summary).join(' | ');
  assert.match(summaries, /reset/i);
});

test('scan struk pakai scanner yang diinject dan normalisasi hasil', async () => {
  const scan = await call('/api/scan', {
    method: 'POST',
    cookie: cookieA,
    body: { imageDataUrl: 'data:image/jpeg;base64,AAAA' },
  });
  assert.equal(scan.res.status, 200);
  assert.equal(scan.json.data.merchant, 'Penam Billiard');
  assert.equal(scan.json.data.items.length, 3);
});

test('semua provider AI gagal kasih 502 yang jelas', async () => {
  const scan = await call('/api/scan', {
    method: 'POST',
    cookie: cookieA,
    body: { imageDataUrl: 'data:image/jpeg;base64,FAIL' },
  });
  assert.equal(scan.res.status, 502);
  assert.match(scan.json.error, /AI/i);
});

test('semua user bisa CRUD dan delete bill tetap kelihatan di log', async () => {
  const created = await call('/api/bills', {
    method: 'POST',
    cookie: cookieB,
    body: {
      title: 'Nongkrong',
      type: 'nongkrong',
      venue: 'Kopi',
      billDate: '2026-11-22',
      payerId: userB.id,
      tableMinutes: 0,
      items: [{ name: 'Kopi susu', category: 'drink', total: 50000, splitMode: 'equal' }],
      participants: [
        { userId: userA.id, playMinutes: 0 },
        { userId: userB.id, playMinutes: 0 },
      ],
    },
  });
  assert.equal(created.res.status, 201);
  const billId = created.json.bill.id;

  const patched = await call(`/api/bills/${billId}`, {
    method: 'PATCH',
    cookie: cookieA,
    body: { title: 'Nongkrong malam' },
  });
  assert.equal(patched.res.status, 200);
  assert.equal(patched.json.bill.title, 'Nongkrong malam');

  const removed = await call(`/api/bills/${billId}`, {
    method: 'DELETE',
    cookie: cookieA,
  });
  assert.equal(removed.res.status, 200);

  const detail = await call(`/api/bills/${billId}`, { cookie: cookieA });
  assert.equal(detail.res.status, 404);

  const activity = await call(`/api/activity?billId=${billId}`, { cookie: cookieA });
  const actions = activity.json.activity.map((a: any) => a.action);
  assert.ok(actions.includes('delete'));
});

test('bootstrap ngasih ringkasan dashboard', async () => {
  const boot = await call('/api/bootstrap', { cookie: cookieA });
  assert.equal(boot.res.status, 200);
  assert.ok(Array.isArray(boot.json.bills));
  assert.ok(boot.json.users.length >= 2);
  assert.ok('latestPayer' in boot.json);
  assert.ok('unpaidTotal' in boot.json);
});

async function waitJob(jobId: string) {
  for (let i = 0; i < 50; i += 1) {
    const poll = await call(`/api/scan/jobs/${jobId}`, { cookie: cookieA });
    if (poll.json.status !== 'pending') return poll;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('job ga selesai');
}

test('scan job: balas jobId dulu, hasil diambil lewat polling', async () => {
  const start = await call('/api/scan/jobs', {
    method: 'POST',
    cookie: cookieA,
    body: { imageDataUrl: 'data:image/jpeg;base64,SLOW' },
  });
  assert.equal(start.res.status, 202);
  assert.equal(typeof start.json.jobId, 'string');
  const first = await call(`/api/scan/jobs/${start.json.jobId}`, { cookie: cookieA });
  assert.equal(first.json.status, 'pending');
  const done = await waitJob(start.json.jobId);
  assert.equal(done.json.status, 'done');
  assert.equal(done.json.data.merchant, 'Penam Billiard');
  assert.equal(done.json.model, 'fake-vision');
});

test('scan job gagal dilaporkan lewat status failed, job ga dikenal 404', async () => {
  const start = await call('/api/scan/jobs', {
    method: 'POST',
    cookie: cookieA,
    body: { imageDataUrl: 'data:image/jpeg;base64,FAIL' },
  });
  const done = await waitJob(start.json.jobId);
  assert.equal(done.json.status, 'failed');
  assert.match(done.json.error, /AI/i);
  const missing = await call('/api/scan/jobs/ga-ada', { cookie: cookieA });
  assert.equal(missing.res.status, 404);
  const anon = await call(`/api/scan/jobs/${start.json.jobId}`);
  assert.equal(anon.res.status, 401);
});

test('lokasi tagihan disimpan, diubah, dihapus, dan masuk log', async () => {
  const created = await call('/api/bills', {
    method: 'POST',
    cookie: cookieA,
    body: {
      title: 'Selat Solo',
      billDate: '2026-11-28',
      payerId: userA.id,
      location: { lat: -7.567, lng: 110.8057, label: 'Selat Solo Tenda Biru', source: 'receipt' },
      items: [{ name: 'Selat', category: 'food', total: 72000 }],
      participants: [{ userId: userA.id, playMinutes: 0 }],
    },
  });
  assert.equal(created.res.status, 201);
  const bill = created.json.bill;
  assert.deepEqual(bill.location, { lat: -7.567, lng: 110.8057, label: 'Selat Solo Tenda Biru', source: 'receipt' });

  const list = await call('/api/bills', { cookie: cookieA });
  assert.equal(list.json.bills.find((b: any) => b.id === bill.id).location.source, 'receipt');

  const moved = await call(`/api/bills/${bill.id}`, {
    method: 'PATCH',
    cookie: cookieA,
    body: { location: { lat: -7.5, lng: 110.9, label: 'Pindah', source: 'manual' } },
  });
  assert.equal(moved.json.bill.location.label, 'Pindah');

  const cleared = await call(`/api/bills/${bill.id}`, {
    method: 'PATCH',
    cookie: cookieA,
    body: { location: null },
  });
  assert.equal(cleared.json.bill.location, null);

  const activity = await call(`/api/activity?billId=${bill.id}`, { cookie: cookieA });
  const summaries = activity.json.activity.map((a: any) => a.summary).join(' | ');
  assert.match(summaries, /Lokasi → Pindah/);
  assert.match(summaries, /Lokasi dihapus/);

  const bad = await call(`/api/bills/${bill.id}`, {
    method: 'PATCH',
    cookie: cookieA,
    body: { location: { lat: 200, lng: 0 } },
  });
  assert.equal(bad.res.status, 400);
});

test('tagihan tanpa lokasi tetap jalan (location null)', async () => {
  const created = await call('/api/bills', {
    method: 'POST',
    cookie: cookieA,
    body: {
      title: 'Tanpa lokasi',
      billDate: '2026-11-28',
      payerId: userA.id,
      items: [{ name: 'Es teh', category: 'drink', total: 5000 }],
      participants: [{ userId: userA.id, playMinutes: 0 }],
    },
  });
  assert.equal(created.res.status, 201);
  assert.equal(created.json.bill.location, null);
});

test('geocode alamat struk lewat geocoder yang diinject', async () => {
  const hit = await call(`/api/geocode?q=${encodeURIComponent('Jl. Dr. Wahidin No.26, Surakarta')}`, { cookie: cookieA });
  assert.equal(hit.res.status, 200);
  assert.equal(hit.json.result.lat, -7.567);
  const miss = await call('/api/geocode?q=antah%20berantah', { cookie: cookieA });
  assert.equal(miss.json.result, null);
  const empty = await call('/api/geocode?q=', { cookie: cookieA });
  assert.equal(empty.res.status, 400);
});

test('daftar nama buat layar login bisa dibaca tanpa sesi, isinya nama doang', async () => {
  const res = await call('/api/login/names');
  assert.equal(res.res.status, 200);
  assert.deepEqual(Object.keys(res.json), ['names']);
  assert.ok(res.json.names.includes('Juanda'));
  assert.ok(res.json.names.every((name: unknown) => typeof name === 'string'));
});

test('rekening: cuma bisa diubah pemiliknya, nomor dirapiin, ga bocor ke daftar publik', async () => {
  const payout = { bank: 'BCA', number: '012-345 6789', holder: '  ' };
  const other = await call(`/api/users/${userA.id}/payout`, {
    method: 'PUT', cookie: cookieB, body: { payout },
  });
  assert.equal(other.res.status, 403);

  const mine = await call(`/api/users/${userA.id}/payout`, {
    method: 'PUT', cookie: cookieA, body: { payout },
  });
  assert.equal(mine.res.status, 200);
  assert.deepEqual(mine.json.user.payout, { bank: 'BCA', number: '0123456789', holder: null });

  const invalid = await call(`/api/users/${userA.id}/payout`, {
    method: 'PUT', cookie: cookieA, body: { payout: { bank: 'BCA', number: 'abc' } },
  });
  assert.equal(invalid.res.status, 400);

  const boot = await call('/api/bootstrap', { cookie: cookieB });
  assert.equal(boot.json.users.find((u: any) => u.id === userA.id).payout.number, '0123456789');

  const names = await call('/api/login/names');
  assert.ok(!JSON.stringify(names.json).includes('0123456789'));

  const cleared = await call(`/api/users/${userA.id}/payout`, {
    method: 'PUT', cookie: cookieA, body: { payout: null },
  });
  assert.equal(cleared.json.user.payout, null);
});

test('item per porsi: simpan jatah, terapin ke item lain, tolak kalau kosong', async () => {
  const created = await call('/api/bills', {
    method: 'POST',
    cookie: cookieA,
    body: {
      title: 'Bar 7 orang',
      billDate: '2026-12-05',
      payerId: userA.id,
      items: [
        { name: '5 Anker Lychee', category: 'drink', total: 180000, splitMode: 'portions', portions: { [userA.id]: 2, [userB.id]: 1 } },
        { name: '3 Anker Lychee', category: 'drink', total: 110000 },
      ],
      participants: [{ userId: userA.id }, { userId: userB.id }],
    },
  });
  assert.equal(created.res.status, 201);
  const [first, second] = created.json.bill.items;
  assert.deepEqual(first.portions, { [userA.id]: 2, [userB.id]: 1 });
  const a = created.json.bill.participants.find((p: any) => p.user.id === userA.id);
  const b = created.json.bill.participants.find((p: any) => p.user.id === userB.id);
  assert.equal(a.share.itemShare + b.share.itemShare, 290000 - 110000 / 2 * 2 + 110000);

  const patched = await call(`/api/items/${second.id}`, {
    method: 'PATCH', cookie: cookieA,
    body: { splitMode: 'portions', portions: { [userA.id]: 2, [userB.id]: 1 } },
  });
  assert.equal(patched.res.status, 200);
  const pb = patched.json.bill.participants.find((p: any) => p.user.id === userB.id);
  assert.equal(pb.share.itemShare, Math.round(290000 / 3));

  const empty = await call(`/api/items/${second.id}`, {
    method: 'PATCH', cookie: cookieA, body: { splitMode: 'portions', portions: {} },
  });
  assert.equal(empty.res.status, 400);

  const stranger = await call(`/api/items/${second.id}`, {
    method: 'PATCH', cookie: cookieA, body: { splitMode: 'portions', portions: { 'nggak-ada': 3 } },
  });
  assert.equal(stranger.res.status, 400);
});

test('link pendek: butuh login buat bikin, preview publik tanpa rekening, mati kalau tagihan dihapus', async () => {
  await call(`/api/users/${userA.id}/payout`, {
    method: 'PUT', cookie: cookieA, body: { payout: { bank: 'BCA', number: '9988776655' } },
  });
  const created = await call('/api/bills', {
    method: 'POST', cookie: cookieA,
    body: { title: '<b>Uji "share"</b>', billDate: '2026-12-07', payerId: userA.id,
      items: [{ name: 'Meja', category: 'table', total: 81000 }], participants: [{ userId: userA.id }, { userId: userB.id }] },
  });
  const id = created.json.bill.id;
  assert.equal((await call(`/api/bills/${id}/share`, { method: 'POST' })).res.status, 401);

  const first = await call(`/api/bills/${id}/share`, { method: 'POST', cookie: cookieA });
  assert.match(first.json.path, /^\/b\/[a-z0-9]{8}$/);
  const again = await call(`/api/bills/${id}/share`, { method: 'POST', cookie: cookieB });
  assert.equal(again.json.path, first.json.path);

  const page = await call(first.json.path);
  assert.equal(page.res.status, 200);
  assert.ok(page.json.includes('og:image'));
  assert.ok(!page.json.includes('<b>Uji'), 'judul harus di-escape');
  assert.ok(!page.json.includes('9988776655'));

  const image = await fetch(`${base}${first.json.path}/preview.jpg`);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/jpeg');

  await call(`/api/bills/${id}`, { method: 'DELETE', cookie: cookieA });
  assert.equal((await call(first.json.path)).res.status, 404);
  assert.equal((await fetch(`${base}${first.json.path}/preview.jpg`)).status, 404);
});
