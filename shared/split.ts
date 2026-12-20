export type ItemCategory =
  | 'table'
  | 'package'
  | 'drink'
  | 'food'
  | 'tax'
  | 'service'
  | 'discount'
  | 'other';

export type SplitMode = 'table_minutes' | 'equal' | 'assigned' | 'shared' | 'portions';

export interface SplitItemInput {
  id: string;
  name: string;
  category: ItemCategory;
  total: number;
  splitMode: SplitMode;
  assignedUserId?: string | null;
  sharedUserIds?: string[] | null;
  /** Mode 'portions': jatah per orang (mis. jumlah botol). Dibagi sebanding jatah. */
  portions?: Record<string, number> | null;
  /** true = item ini ga kena pajak/service (mis. ongkos Gocar yang bukan bagian struk). */
  noTax?: boolean;
}

export interface SplitParticipantInput {
  userId: string;
  name: string;
  playMinutes: number;
}

export interface ComputeSplitInput {
  items: SplitItemInput[];
  participants: SplitParticipantInput[];
  payerId: string;
  tableMinutesFromBill?: number;
}

/** Satu item yang ikut ditanggung seseorang, buat rincian "lo bayar apa aja". */
export interface ShareLine {
  itemId: string;
  name: string;
  amount: number;
  mode: SplitMode;
  /** Jatah orang ini dibanding total jatah item (porsi / menit / 1 per orang). */
  weight: number;
  totalWeight: number;
  /** Berapa orang yang nanggung item ini. */
  people: number;
}

export interface ParticipantShare {
  lines: ShareLine[];
  userId: string;
  name: string;
  playMinutes: number;
  ratio: number;
  tableShare: number;
  itemShare: number;
  baseShare: number;
  taxShare: number;
  serviceShare: number;
  discountShare: number;
  total: number;
}

export interface SplitTotals {
  table: number;
  items: number;
  base: number;
  tax: number;
  service: number;
  discount: number;
  total: number;
}

export interface SplitResult {
  participants: ParticipantShare[];
  totals: SplitTotals;
  warnings: string[];
  payerAdjustment: number;
}

interface WeightedUser {
  userId: string;
  weight: number;
}

function allocateInteger(total: number, weights: WeightedUser[]): Map<string, number> {
  const result = new Map<string, number>();
  const unique = new Map<string, number>();
  for (const entry of weights) {
    unique.set(entry.userId, (unique.get(entry.userId) ?? 0) + Math.max(0, entry.weight));
  }
  if (unique.size === 0 || total <= 0) {
    for (const userId of unique.keys()) result.set(userId, 0);
    return result;
  }

  let weightSum = 0;
  for (const weight of unique.values()) weightSum += weight;
  const effective = weightSum > 0
    ? [...unique.entries()]
    : [...unique.keys()].map((userId) => [userId, 1] as [string, number]);

  const totalWeight = weightSum > 0 ? weightSum : effective.length;
  const raw = effective.map(([userId, weight], index) => {
    const exact = (total * weight) / totalWeight;
    return { userId, index, floor: Math.floor(exact), fraction: exact - Math.floor(exact) };
  });
  let assigned = 0;
  for (const row of raw) {
    result.set(row.userId, row.floor);
    assigned += row.floor;
  }
  let remainder = total - assigned;
  const ordered = [...raw].sort((a, b) => {
    if (b.fraction !== a.fraction) return b.fraction - a.fraction;
    return a.index - b.index;
  });
  for (let i = 0; i < ordered.length && remainder > 0; i += 1) {
    const row = ordered[i]!;
    result.set(row.userId, (result.get(row.userId) ?? 0) + 1);
    remainder -= 1;
  }
  return result;
}

function roundTo100(value: number): number {
  return Math.round(value / 100) * 100;
}

export function computeSplit(input: ComputeSplitInput): SplitResult {
  const warnings: string[] = [];
  const participants = input.participants.map((p) => ({
    ...p,
    playMinutes: Math.max(0, Math.round(p.playMinutes || 0)),
  }));

  const byId = new Map(participants.map((p) => [p.userId, p]));
  const shares = new Map<string, ParticipantShare>();
  for (const p of participants) {
    shares.set(p.userId, {
      userId: p.userId,
      name: p.name,
      playMinutes: p.playMinutes,
      lines: [],
      ratio: 0,
      tableShare: 0,
      itemShare: 0,
      baseShare: 0,
      taxShare: 0,
      serviceShare: 0,
      discountShare: 0,
      total: 0,
    });
  }

  const allIds = participants.map((p) => p.userId);
  const minuteSum = participants.reduce((sum, p) => sum + p.playMinutes, 0);

  let tableTotal = 0;
  let itemTotal = 0;
  let taxTotal = 0;
  let serviceTotal = 0;
  let discountTotal = 0;

  // Dasar hitung pajak & service: bagian tiap orang TANPA item yang dikecualikan.
  const taxable = new Map<string, number>(participants.map((p) => [p.userId, 0]));
  const add = (userId: string, key: 'tableShare' | 'itemShare', amount: number, exempt = false) => {
    const row = shares.get(userId);
    if (row) row[key] += amount;
    if (!exempt) taxable.set(userId, (taxable.get(userId) ?? 0) + amount);
  };

  for (const rawItem of input.items) {
    const total = Math.round(Math.abs(rawItem.total || 0));
    if (rawItem.category === 'tax') {
      taxTotal += total;
      continue;
    }
    if (rawItem.category === 'service') {
      serviceTotal += total;
      continue;
    }
    if (rawItem.category === 'discount') {
      discountTotal += total;
      continue;
    }
    if (total <= 0 || allIds.length === 0) continue;

    const isTable = rawItem.category === 'table' || rawItem.category === 'package';
    const bucket: 'tableShare' | 'itemShare' = isTable ? 'tableShare' : 'itemShare';
    if (isTable) tableTotal += total;
    else itemTotal += total;

    let weights: WeightedUser[] = [];
    if (rawItem.splitMode === 'table_minutes') {
      weights = participants.map((p) => ({ userId: p.userId, weight: p.playMinutes }));
      if (minuteSum === 0) {
        warnings.push('Jam main belum diisi. Biaya meja dibagi rata dulu.');
      }
    } else if (rawItem.splitMode === 'assigned') {
      if (rawItem.assignedUserId && byId.has(rawItem.assignedUserId)) {
        weights = [{ userId: rawItem.assignedUserId, weight: 1 }];
      } else {
        weights = allIds.map((userId) => ({ userId, weight: 1 }));
        warnings.push(`Item "${rawItem.name}" nunjuk orang yang ga ada di peserta. Dibagi rata dulu.`);
      }
    } else if (rawItem.splitMode === 'portions') {
      const given = Object.entries(rawItem.portions ?? {}).filter(
        ([userId, count]) => byId.has(userId) && count > 0,
      );
      if (given.length > 0) {
        weights = given.map(([userId, count]) => ({ userId, weight: count }));
      } else {
        weights = allIds.map((userId) => ({ userId, weight: 1 }));
        warnings.push(`Item "${rawItem.name}" belum ada jatah per orang. Dibagi rata dulu.`);
      }
    } else if (rawItem.splitMode === 'shared' && rawItem.sharedUserIds && rawItem.sharedUserIds.length > 0) {
      const selected = rawItem.sharedUserIds.filter((id) => byId.has(id));
      if (selected.length > 0) {
        weights = selected.map((userId) => ({ userId, weight: 1 }));
      } else {
        weights = allIds.map((userId) => ({ userId, weight: 1 }));
        warnings.push(`Item "${rawItem.name}" ga punya peserta yang valid. Dibagi rata dulu.`);
      }
    } else {
      weights = allIds.map((userId) => ({ userId, weight: 1 }));
    }

    const allocation = allocateInteger(total, weights);
    // Semua bobot 0 (mis. jam belum diisi) = allocateInteger bagi rata, jadi samain di sini.
    const weightSum = weights.reduce((sum, w) => sum + w.weight, 0);
    const people = weightSum > 0 ? weights.filter((w) => w.weight > 0).length : weights.length;
    const weightOf = new Map(weights.map((w) => [w.userId, weightSum > 0 ? w.weight : 1]));
    for (const [userId, amount] of allocation) {
      add(userId, bucket, amount, Boolean(rawItem.noTax));
      if (amount > 0) {
        shares.get(userId)?.lines.push({
          itemId: rawItem.id,
          name: rawItem.name,
          amount,
          mode: rawItem.splitMode,
          weight: weightOf.get(userId) ?? 0,
          totalWeight: weightSum > 0 ? weightSum : weights.length,
          people,
        });
      }
    }
  }

  let baseTotal = 0;
  for (const row of shares.values()) {
    row.baseShare = row.tableShare + row.itemShare;
    baseTotal += row.baseShare;
  }

  const baseWeights: WeightedUser[] = participants.map((p) => ({
    userId: p.userId,
    weight: shares.get(p.userId)?.baseShare ?? 0,
  }));
  const taxWeights: WeightedUser[] = participants.map((p) => ({
    userId: p.userId,
    weight: taxable.get(p.userId) ?? 0,
  }));
  const taxAllocation = allocateInteger(taxTotal, taxWeights);
  const serviceAllocation = allocateInteger(serviceTotal, taxWeights);
  const discountAllocation = allocateInteger(discountTotal, baseWeights);

  for (const row of shares.values()) {
    row.taxShare = taxAllocation.get(row.userId) ?? 0;
    row.serviceShare = serviceAllocation.get(row.userId) ?? 0;
    row.discountShare = discountAllocation.get(row.userId) ?? 0;
    row.total = row.baseShare + row.taxShare + row.serviceShare - row.discountShare;
    row.ratio = minuteSum > 0 ? row.playMinutes / minuteSum : 0;
  }

  const totals: SplitTotals = {
    table: tableTotal,
    items: itemTotal,
    base: baseTotal,
    tax: taxTotal,
    service: serviceTotal,
    discount: discountTotal,
    total: baseTotal + taxTotal + serviceTotal - discountTotal,
  };

  if (totals.total < 0) {
    warnings.push('Diskon lebih besar dari total tagihan. Cek lagi nominalnya.');
  }
  if (
    input.tableMinutesFromBill &&
    input.tableMinutesFromBill > 0 &&
    minuteSum > input.tableMinutesFromBill
  ) {
    warnings.push(
      `Total jam peserta (${minuteSum} menit) lebih dari durasi struk (${input.tableMinutesFromBill} menit). Porsi meja dinormalisasi biar totalnya pas.`,
    );
  }

  let payerAdjustment = 0;
  if (participants.length > 0) {
    let roundedSum = 0;
    for (const row of shares.values()) {
      row.total = roundTo100(row.total);
      roundedSum += row.total;
    }
    payerAdjustment = totals.total - roundedSum;
    const payer = shares.get(input.payerId);
    if (payer) {
      payer.total += payerAdjustment;
    } else {
      warnings.push('Yang nalangin ga ada di daftar peserta.');
      const first = shares.values().next().value as ParticipantShare | undefined;
      if (first) first.total += payerAdjustment;
    }
  }

  return {
    participants: participants.map((p) => shares.get(p.userId)!),
    totals,
    warnings,
    payerAdjustment,
  };
}

export function stepMinutes(current: number, delta: number, min = 0, max = 24 * 60): number {
  const next = Math.round((current || 0) + delta);
  return Math.min(max, Math.max(min, next));
}

export function resolveSharedUsers(
  selected: string[] | null | undefined,
  participantIds: string[],
): string[] {
  const valid = new Set(participantIds);
  const filtered = [...new Set((selected ?? []).filter((id) => valid.has(id)))];
  return filtered.length > 0 ? filtered : [...participantIds];
}

export function deriveBillType(
  items: Array<{ category: ItemCategory; splitMode: SplitMode; total: number }>,
  tableMinutes: number,
): 'billiard' | 'nongkrong' {
  if ((tableMinutes || 0) > 0) return 'billiard';
  const adaMeja = items.some((entry) => {
    if (Math.round(Math.abs(entry.total || 0)) <= 0) return false;
    if (entry.category === 'table') return true;
    return entry.category === 'package' && entry.splitMode === 'table_minutes';
  });
  return adaMeja ? 'billiard' : 'nongkrong';
}

/** Jatah yang valid: bilangan bulat 1–99, cuma buat peserta yang ada. */
export function cleanPortions(
  portions: Record<string, number> | null | undefined,
  participantIds: string[],
): Record<string, number> {
  const valid = new Set(participantIds);
  const result: Record<string, number> = {};
  for (const [userId, count] of Object.entries(portions ?? {})) {
    const n = Math.min(99, Math.round(Number(count)));
    if (valid.has(userId) && Number.isFinite(n) && n > 0) result[userId] = n;
  }
  return result;
}
