import test from 'node:test';
import assert from 'node:assert/strict';
import { withScanCache } from './scanCache.ts';
import type { ScanOutput } from '../shared/types';

const output = (model: string): ScanOutput => ({
  model,
  attempts: [],
  data: { merchant: null, billDate: null, tableMinutes: null, items: [], tax: 0, service: 0, discount: 0, total: 0 },
});

test('foto sama yang dikirim ulang selagi scan jalan cuma manggil AI sekali', async () => {
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const scan = withScanCache(async () => {
    calls += 1;
    await gate;
    return output('m1');
  });
  const first = scan('data:image/jpeg;base64,AAA');
  const second = scan('data:image/jpeg;base64,AAA');
  release();
  assert.equal((await first).model, 'm1');
  assert.equal((await second).model, 'm1');
  assert.equal(calls, 1);
});

test('hasil yang sudah jadi langsung dipakai ulang, foto beda tetap discan', async () => {
  let calls = 0;
  const scan = withScanCache(async () => output(`m${++calls}`));
  await scan('data:image/jpeg;base64,AAA');
  assert.equal((await scan('data:image/jpeg;base64,AAA')).model, 'm1');
  assert.equal((await scan('data:image/jpeg;base64,BBB')).model, 'm2');
  assert.equal(calls, 2);
});

test('scan gagal ga disimpan, percobaan berikutnya manggil AI lagi', async () => {
  let calls = 0;
  const scan = withScanCache(async () => {
    calls += 1;
    if (calls === 1) throw new Error('down');
    return output('ok');
  });
  await assert.rejects(scan('data:image/jpeg;base64,AAA'));
  assert.equal((await scan('data:image/jpeg;base64,AAA')).model, 'ok');
  assert.equal(calls, 2);
});

test('hasil kadaluarsa setelah TTL', async () => {
  let t = 0;
  let calls = 0;
  const scan = withScanCache(async () => output(`m${++calls}`), { ttlMs: 1000, now: () => t });
  await scan('data:image/jpeg;base64,AAA');
  t = 2000;
  assert.equal((await scan('data:image/jpeg;base64,AAA')).model, 'm2');
});
