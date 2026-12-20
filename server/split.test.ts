import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPortions, computeSplit, deriveBillType, resolveSharedUsers, stepMinutes } from '../shared/split.ts';

const juanda = { userId: 'u-juanda', name: 'Juanda', playMinutes: 120 };
const budi = { userId: 'u-budi', name: 'Budi', playMinutes: 240 };
const rizky = { userId: 'u-rizky', name: 'Rizky', playMinutes: 0 };

function item(partial: Record<string, unknown>) {
  return {
    id: String(partial.id ?? 'i-1'),
    name: String(partial.name ?? 'Item'),
    category: partial.category ?? 'other',
    total: Number(partial.total ?? 0),
    splitMode: partial.splitMode ?? 'shared',
    assignedUserId: (partial.assignedUserId as string | null | undefined) ?? null,
    sharedUserIds: (partial.sharedUserIds as string[] | null | undefined) ?? null,
    portions: (partial.portions as Record<string, number> | null | undefined) ?? null,
    noTax: Boolean(partial.noTax),
  } as any;
}

function share(result: ReturnType<typeof computeSplit>, userId: string) {
  const row = result.participants.find((p) => p.userId === userId);
  assert.ok(row, `share for ${userId}`);
  return row;
}

test('meja billiard dibagi sesuai menit main, total pas', () => {
  const result = computeSplit({
    payerId: juanda.userId,
    tableMinutesFromBill: 360,
    participants: [juanda, budi],
    items: [
      item({
        id: 'table',
        name: 'Meja billiard 6 jam',
        category: 'table',
        total: 360000,
        splitMode: 'table_minutes',
      }),
    ],
  });

  assert.equal(share(result, juanda.userId).tableShare, 120000);
  assert.equal(share(result, budi.userId).tableShare, 240000);
  assert.equal(result.totals.total, 360000);
  assert.equal(share(result, juanda.userId).ratio, 1 / 3);
});

test('jam main overlap dinormalisasi supaya tidak overcharge', () => {
  const penuhA = { ...juanda, playMinutes: 360 };
  const penuhB = { ...budi, playMinutes: 360 };
  const result = computeSplit({
    payerId: penuhA.userId,
    tableMinutesFromBill: 360,
    participants: [penuhA, penuhB],
    items: [
      item({
        name: 'Meja 6 jam',
        category: 'table',
        total: 360000,
        splitMode: 'table_minutes',
      }),
    ],
  });

  assert.equal(share(result, penuhA.userId).tableShare, 180000);
  assert.equal(share(result, penuhB.userId).tableShare, 180000);
  assert.equal(result.totals.total, 360000);
});

test('minuman assigned cuma ditanggung pemesannya', () => {
  const rataA = { ...juanda, playMinutes: 60 };
  const rataB = { ...budi, playMinutes: 60 };
  const result = computeSplit({
    payerId: rataA.userId,
    participants: [rataA, rataB],
    items: [
      item({ name: 'Meja 1 jam', category: 'table', total: 100000, splitMode: 'table_minutes' }),
      item({
        name: 'Es teh',
        category: 'drink',
        total: 15000,
        splitMode: 'assigned',
        assignedUserId: budi.userId,
      }),
    ],
  });

  assert.equal(share(result, rataB.userId).itemShare, 15000);
  assert.equal(share(result, rataA.userId).itemShare, 0);
  assert.equal(share(result, rataA.userId).baseShare, 50000);
  assert.equal(share(result, rataB.userId).baseShare, 65000);
});

test('snack shared subset cuma dibagi ke yang ikut', () => {
  const result = computeSplit({
    payerId: juanda.userId,
    participants: [juanda, budi, rizky],
    items: [
      item({
        name: 'Kentang',
        category: 'food',
        total: 30000,
        splitMode: 'shared',
        sharedUserIds: [juanda.userId, budi.userId],
      }),
    ],
  });

  assert.equal(share(result, juanda.userId).itemShare, 15000);
  assert.equal(share(result, budi.userId).itemShare, 15000);
  assert.equal(share(result, rizky.userId).itemShare, 0);
});

test('pajak, service, dan diskon proporsional ke subtotal', () => {
  const enamPuluh = { ...juanda, playMinutes: 60 };
  const empatPuluh = { ...budi, playMinutes: 40 };
  const result = computeSplit({
    payerId: enamPuluh.userId,
    tableMinutesFromBill: 100,
    participants: [enamPuluh, empatPuluh],
    items: [
      item({ name: 'Meja', category: 'table', total: 100000, splitMode: 'table_minutes' }),
      item({ name: 'PPN 11%', category: 'tax', total: 11000, splitMode: 'shared' }),
      item({ name: 'Service 5%', category: 'service', total: 5000, splitMode: 'shared' }),
      item({ name: 'Diskon', category: 'discount', total: 6000, splitMode: 'shared' }),
    ],
  });

  const a = share(result, enamPuluh.userId);
  const b = share(result, empatPuluh.userId);
  assert.equal(a.taxShare, 6600);
  assert.equal(b.taxShare, 4400);
  assert.equal(a.serviceShare, 3000);
  assert.equal(b.serviceShare, 2000);
  assert.equal(a.discountShare, 3600);
  assert.equal(b.discountShare, 2400);
  assert.equal(a.total, 66000);
  assert.equal(b.total, 44000);
  assert.equal(result.totals.total, 110000);
});

test('jam kosong dibagi rata dan kasih warning', () => {
  const kosongA = { ...juanda, playMinutes: 0 };
  const kosongB = { ...budi, playMinutes: 0 };
  const result = computeSplit({
    payerId: kosongA.userId,
    tableMinutesFromBill: 60,
    participants: [kosongA, kosongB],
    items: [item({ name: 'Meja', category: 'table', total: 100000, splitMode: 'table_minutes' })],
  });

  assert.equal(share(result, kosongA.userId).tableShare, 50000);
  assert.equal(share(result, kosongB.userId).tableShare, 50000);
  assert.match(result.warnings.join(' '), /jam/i);
});

test('pembulatan Rp 100, selisih ke yang nalangin', () => {
  const a = { userId: 'a', name: 'A', playMinutes: 60 };
  const b = { userId: 'b', name: 'B', playMinutes: 60 };
  const c = { userId: 'c', name: 'C', playMinutes: 60 };
  const result = computeSplit({
    payerId: 'a',
    tableMinutesFromBill: 180,
    participants: [a, b, c],
    items: [item({ name: 'Meja', category: 'table', total: 100000, splitMode: 'table_minutes' })],
  });

  assert.deepEqual(
    result.participants.map((p) => p.total),
    [33400, 33300, 33300],
  );
  assert.equal(result.payerAdjustment, 100);
  assert.equal(
    result.participants.reduce((sum, p) => sum + p.total, 0),
    100000,
  );
});

test('total item tidak sama dengan durasi struk tetap dibagi penuh', () => {
  const result = computeSplit({
    payerId: juanda.userId,
    tableMinutesFromBill: 360,
    participants: [juanda, budi],
    items: [item({ name: 'Meja', category: 'table', total: 300000, splitMode: 'table_minutes' })],
  });
  assert.equal(share(result, juanda.userId).tableShare, 100000);
  assert.equal(share(result, budi.userId).tableShare, 200000);
  assert.equal(result.totals.total, 300000);
});

test('peserta tanpa jam tetap bayar minuman assigned', () => {
  const result = computeSplit({
    payerId: juanda.userId,
    tableMinutesFromBill: 60,
    participants: [juanda, rizky],
    items: [
      item({ name: 'Meja', category: 'table', total: 60000, splitMode: 'table_minutes' }),
      item({
        name: 'Kopi',
        category: 'drink',
        total: 20000,
        splitMode: 'assigned',
        assignedUserId: rizky.userId,
      }),
    ],
  });
  assert.equal(share(result, rizky.userId).tableShare, 0);
  assert.equal(share(result, rizky.userId).itemShare, 20000);
  assert.equal(share(result, rizky.userId).total, 20000);
});

test('stepMinutes naik 30 menit dan 1 jam', () => {
  assert.equal(stepMinutes(0, 30), 30);
  assert.equal(stepMinutes(300, 60), 360);
});

test('stepMinutes turun tidak pernah di bawah batas minimal', () => {
  assert.equal(stepMinutes(30, -30, 30), 30);
  assert.equal(stepMinutes(45, -30), 15);
});

test('stepMinutes tidak melewati 24 jam', () => {
  assert.equal(stepMinutes(1440, 60), 1440);
});

test('resolveSharedUsers buang id yang bukan peserta', () => {
  assert.deepEqual(
    resolveSharedUsers(['a', 'b', 'hantu'], ['a', 'b', 'c']),
    ['a', 'b'],
  );
});

test('resolveSharedUsers kosong berarti semua peserta', () => {
  assert.deepEqual(resolveSharedUsers(null, ['a', 'b']), ['a', 'b']);
  assert.deepEqual(resolveSharedUsers([], ['a', 'b']), ['a', 'b']);
});

test('resolveSharedUsers dedupe pilihan dobel', () => {
  assert.deepEqual(resolveSharedUsers(['a', 'a', 'b'], ['a', 'b', 'c']), ['a', 'b']);
});

test('tagihan campur: minuman sharing + makanan solo tetap akurat', () => {
  const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
  const orang = ids.map((userId, index) => ({
    userId,
    name: `Orang ${index + 1}`,
    playMinutes: 120,
  }));
  const result = computeSplit({
    payerId: 'p1',
    tableMinutesFromBill: 120,
    participants: orang,
    items: [
      item({ id: 'meja', name: 'Meja 2 jam', category: 'table', total: 180000, splitMode: 'table_minutes' }),
      item({
        id: 'botol',
        name: 'Paket 10 botol',
        category: 'drink',
        total: 130000,
        splitMode: 'shared',
        sharedUserIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'],
      }),
      item({
        id: 'nasgor',
        name: 'Nasi goreng',
        category: 'food',
        total: 25000,
        splitMode: 'assigned',
        assignedUserId: 'p2',
      }),
      item({
        id: 'mie',
        name: 'Mie goreng',
        category: 'food',
        total: 30000,
        splitMode: 'assigned',
        assignedUserId: 'p5',
      }),
    ],
  });

  for (const userId of ids) {
    assert.equal(share(result, userId).tableShare, 30000);
  }
  const botol = result.participants.reduce((sum, row) => sum + (row.itemShare - (row.userId === 'p2' ? 25000 : 0) - (row.userId === 'p5' ? 30000 : 0)), 0);
  assert.equal(botol, 130000);
  for (const userId of ids) {
    const expectedExtra = userId === 'p2' ? 25000 : userId === 'p5' ? 30000 : 0;
    const row = share(result, userId);
    assert.ok(row.itemShare >= expectedExtra, `${userId} dapat minimal porsi makan sendiri`);
  }
  assert.equal(result.totals.total, 365000);
  assert.equal(
    result.participants.reduce((sum, row) => sum + row.total, 0),
    result.totals.total,
  );
});

test('deriveBillType: ada durasi meja berarti billiard', () => {
  assert.equal(deriveBillType([], 120), 'billiard');
});

test('deriveBillType: item meja bernominal berarti billiard', () => {
  const items = [item({ name: 'Meja', category: 'table', total: 90000, splitMode: 'table_minutes' })];
  assert.equal(deriveBillType(items, 0), 'billiard');
});

test('deriveBillType: paket billiard dengan mode jam main berarti billiard', () => {
  const items = [item({ name: 'Paket 2 jam', category: 'package', total: 150000, splitMode: 'table_minutes' })];
  assert.equal(deriveBillType(items, 0), 'billiard');
});

test('deriveBillType: item meja tanpa nominal tidak bikin billiard', () => {
  const items = [item({ name: 'Meja', category: 'table', total: 0, splitMode: 'table_minutes' })];
  assert.equal(deriveBillType(items, 0), 'nongkrong');
});

test('deriveBillType: paket minuman dibagi rata bukan billiard', () => {
  const items = [
    item({ name: 'Bakmi Ayam', category: 'food', total: 30000, splitMode: 'shared' }),
    item({ name: 'Paket Singaraja Pint 10', category: 'package', total: 130000, splitMode: 'equal' }),
    item({ name: 'Pajak', category: 'tax', total: 21000, splitMode: 'shared' }),
  ];
  assert.equal(deriveBillType(items, 0), 'nongkrong');
});

test('deriveBillType: tagihan kosong berarti nongkrong', () => {
  assert.equal(deriveBillType([], 0), 'nongkrong');
});

test('sharing cuma ke 6 peminum, yang gak ikut minum nol', () => {
  const peminum = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'];
  const others = ['s1', 's2'];
  const participants = [...peminum, ...others].map((userId) => ({
    userId,
    name: userId,
    playMinutes: 120,
  }));
  const result = computeSplit({
    payerId: 'd1',
    tableMinutesFromBill: 120,
    participants,
    items: [
      item({ id: 'meja', name: 'Meja', category: 'table', total: 60000, splitMode: 'table_minutes' }),
      item({
        id: 'botol',
        name: 'Paket 10 botol',
        category: 'drink',
        total: 130000,
        splitMode: 'shared',
        sharedUserIds: peminum,
      }),
    ],
  });

  const totalBotol = result.participants.reduce((sum, row) => sum + row.itemShare, 0);
  assert.equal(totalBotol, 130000);
  for (const userId of others) {
    assert.equal(share(result, userId).itemShare, 0);
  }
  for (const userId of peminum) {
    const shareValue = share(result, userId).itemShare;
    assert.ok(shareValue >= 21666 && shareValue <= 21667, `${userId} dapat ${shareValue}`);
  }
});


test('struk bar 7 orang: 13 botol dari 3 paket, jatah beda-beda, platter dibagi rata', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const participants = ids.map((userId) => ({ userId, name: userId, playMinutes: 0 }));
  // 6 orang 2 botol, 1 orang (g) cuma 1 botol = 13.
  const portions = { a: 2, b: 2, c: 2, d: 2, e: 2, f: 2, g: 1 };
  const result = computeSplit({
    payerId: 'a',
    participants,
    items: [
      item({ id: 'l5', name: '5 Anker Lychee', category: 'drink', total: 180000, splitMode: 'portions', portions }),
      item({ id: 'p5', name: '5 Anker Pilsener', category: 'drink', total: 180000, splitMode: 'portions', portions }),
      item({ id: 'l3', name: '3 Anker Lychee', category: 'drink', total: 110000, splitMode: 'portions', portions }),
      item({ id: 'mix', name: 'Mix Platter', category: 'food', total: 80000, splitMode: 'equal' }),
      item({ id: 'svc', name: 'Service 10%', category: 'service', total: 55000 }),
      item({ id: 'tax', name: 'Tax 10%', category: 'tax', total: 60500 }),
    ],
  });
  assert.equal(result.totals.total, 665500);
  assert.equal(result.participants.reduce((sum, row) => sum + row.total, 0), 665500);
  const dua = share(result, 'b');
  const satu = share(result, 'g');
  // itemShare = bagian botol + platter. Yang 2 botol bayar ~2x bagian botol yang 1 botol.
  const platter = Math.round(80000 / 7);
  assert.ok(Math.abs(dua.itemShare - platter - 2 * (470000 / 13)) <= 8, `dua botol: ${dua.itemShare}`);
  assert.ok(Math.abs(satu.itemShare - platter - 470000 / 13) <= 8, `satu botol: ${satu.itemShare}`);
  assert.ok(dua.total > satu.total);
  assert.deepEqual(result.warnings, []);
});

test('portions: jatah 0 nggak ikut bayar, kosong jatuh ke bagi rata dengan peringatan', () => {
  const participants = ['a', 'b', 'c'].map((userId) => ({ userId, name: userId, playMinutes: 0 }));
  const part = computeSplit({
    payerId: 'a',
    participants,
    items: [item({ id: 'x', name: 'Bir', category: 'drink', total: 90000, splitMode: 'portions', portions: { a: 2, b: 1, c: 0 } })],
  });
  assert.equal(share(part, 'a').itemShare, 60000);
  assert.equal(share(part, 'b').itemShare, 30000);
  assert.equal(share(part, 'c').itemShare, 0);

  const kosong = computeSplit({
    payerId: 'a',
    participants,
    items: [item({ id: 'x', name: 'Bir', category: 'drink', total: 90000, splitMode: 'portions', portions: {} })],
  });
  assert.equal(share(kosong, 'c').itemShare, 30000);
  assert.equal(kosong.warnings.length, 1);
});

test('cleanPortions: buang orang asing, nol, dan angka ngaco', () => {
  assert.deepEqual(cleanPortions({ a: 2.4, b: 0, z: 3, c: -1, d: 500 }, ['a', 'b', 'c', 'd']), { a: 2, d: 99 });
  assert.deepEqual(cleanPortions(null, ['a']), {});
});

test('rincian per item: jumlah lines sama dengan bagian dasar tiap orang', () => {
  const participants = ['a', 'b', 'c'].map((userId) => ({ userId, name: userId, playMinutes: 0 }));
  const result = computeSplit({
    payerId: 'a',
    participants,
    items: [
      item({ id: 'bir', name: 'Bir', category: 'drink', total: 100000, splitMode: 'portions', portions: { a: 2, b: 1 } }),
      item({ id: 'kopi', name: 'Kopi', category: 'drink', total: 18000, splitMode: 'assigned', assignedUserId: 'c' }),
      item({ id: 'meja', name: 'Meja', category: 'table', total: 81000, splitMode: 'table_minutes' }),
      item({ id: 'tax', name: 'Pajak', category: 'tax', total: 19900 }),
    ],
  });
  for (const row of result.participants) {
    assert.equal(row.lines.reduce((sum, line) => sum + line.amount, 0), row.baseShare);
  }
  assert.deepEqual(share(result, 'c').lines.map((line) => line.itemId), ['kopi', 'meja']);
  const bir = share(result, 'a').lines[0]!;
  assert.deepEqual([bir.weight, bir.totalWeight, bir.people], [2, 3, 2]);
  const meja = share(result, 'b').lines.at(-1)!;
  assert.deepEqual([meja.people, meja.totalWeight, meja.amount], [3, 3, 27000]);
});

test('item tanpa pajak (Gocar): pajak dan service cuma dibagi dari item lain', () => {
  const participants = ['a', 'b'].map((userId) => ({ userId, name: userId, playMinutes: 0 }));
  const result = computeSplit({
    payerId: 'a',
    participants,
    items: [
      item({ id: 'nasi', name: 'Nasi', category: 'food', total: 100000, splitMode: 'assigned', assignedUserId: 'a' }),
      item({ id: 'gocar', name: 'Gocar', category: 'other', total: 20000, splitMode: 'assigned', assignedUserId: 'b', noTax: true }),
      item({ id: 'svc', name: 'Service', category: 'service', total: 10000 }),
      item({ id: 'tax', name: 'Pajak', category: 'tax', total: 10000 }),
    ],
  });
  // b cuma bawa Gocar (tanpa pajak): ga ketagih pajak/service sama sekali.
  assert.equal(share(result, 'b').taxShare, 0);
  assert.equal(share(result, 'b').serviceShare, 0);
  assert.equal(share(result, 'b').total, 20000);
  assert.equal(share(result, 'a').total, 120000);
  assert.equal(result.totals.total, 140000);
});
