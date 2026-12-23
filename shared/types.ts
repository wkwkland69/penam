import type { ItemCategory, ParticipantShare, SplitMode } from './split';

export type { ItemCategory, ParticipantShare, SplitMode };

export interface UserRef {
  id: string;
  name: string;
}

/** Rekening / e-wallet buat nerima transfer waktu nalangin. */
export interface PayoutAccount {
  bank: string;
  number: string;
  holder: string | null;
}

export interface User extends UserRef {
  createdAt: string;
  /** ISO waktu terakhir member keliatan aktif; null kalau belum pernah tercatat. */
  lastSeenAt: string | null;
  payout: PayoutAccount | null;
}

export type BillType = 'billiard' | 'nongkrong' | 'other';
export type BillStatus = 'open' | 'settled';
export type MyStatus = 'payer' | 'paid' | 'unpaid' | 'none';
export type AuditAction = 'create' | 'update' | 'delete' | 'pay' | 'unpay';

/** Dari mana titik lokasi tagihan didapat. */
export type LocationSource = 'photo' | 'receipt' | 'device' | 'manual';

export interface BillLocation {
  lat: number;
  lng: number;
  label: string | null;
  source: LocationSource;
}

export interface GeoResult {
  lat: number;
  lng: number;
  label: string;
  /** true kalau cuma ketemu kotanya, bukan alamat persis. */
  approximate: boolean;
}

export interface BillSummary {
  id: string;
  title: string;
  type: BillType;
  venue: string | null;
  location: BillLocation | null;
  billDate: string;
  notes: string | null;
  total: number;
  status: BillStatus;
  payer: UserRef;
  participantCount: number;
  paidCount: number;
  myShare: number;
  myPaid: boolean;
  myStatus: MyStatus;
  isPayer: boolean;
  photoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BillItemDetail {
  id: string;
  name: string;
  category: ItemCategory;
  qty: number;
  unitPrice: number;
  total: number;
  splitMode: SplitMode;
  assignedUserId: string | null;
  sharedUserIds: string[];
  /** Jatah per orang buat mode 'portions'; kosong kalau mode lain. */
  portions: Record<string, number>;
  /** true = ga kena pajak/service. */
  noTax: boolean;
  sortOrder: number;
}

export interface ParticipantDetail {
  id: string;
  user: UserRef;
  playMinutes: number;
  paidAt: string | null;
  paidBy: UserRef | null;
  isPayer: boolean;
  share: ParticipantShare;
}

export interface ActivityEntry {
  id: string;
  actor: UserRef;
  action: AuditAction;
  entityType: string;
  entityId: string;
  billId: string | null;
  summary: string;
  createdAt: string;
  before: unknown;
  after: unknown;
}

export interface BillDetail {
  id: string;
  title: string;
  type: BillType;
  venue: string | null;
  location: BillLocation | null;
  billDate: string;
  notes: string | null;
  payer: UserRef;
  tableMinutes: number;
  subtotal: number;
  tax: number;
  service: number;
  discount: number;
  total: number;
  status: BillStatus;
  photoUrl: string | null;
  createdAt: string;
  updatedAt: string;
  items: BillItemDetail[];
  participants: ParticipantDetail[];
  participantCount: number;
  paidCount: number;
  warnings: string[];
  payerAdjustment: number;
  activity: ActivityEntry[];
  viewer: {
    isPayer: boolean;
    share: ParticipantShare | null;
    paid: boolean;
    status: MyStatus;
  };
}

export interface ScanItem {
  name: string;
  category: ItemCategory;
  qty: number;
  unitPrice: number;
  total: number;
}

export interface ScanData {
  merchant: string | null;
  /** Alamat tempat yang tercetak di struk, kalau ada. */
  address?: string | null;
  billDate: string | null;
  tableMinutes: number | null;
  items: ScanItem[];
  tax: number;
  service: number;
  discount: number;
  total: number;
  /** Total akhir yang tercetak di struk (dibaca model), null kalau ga kebaca. */
  printedTotal?: number | null;
  /** true kalau jumlah item cocok dengan total tercetak. */
  totalMatches?: boolean | null;
}

export interface ScanAttempt {
  model: string;
  ok: boolean;
  ms: number;
  error?: string;
}

export interface ScanJob {
  id: string;
  status: 'pending' | 'done' | 'failed';
  ownerId: string;
  createdAt: string;
  data?: ScanData;
  model?: string;
  attempts?: ScanAttempt[];
  error?: string;
  detail?: string;
}

export interface ScanOutput {
  data: ScanData;
  model: string;
  attempts: ScanAttempt[];
}

export interface LatestPayer {
  billId: string;
  title: string;
  payer: UserRef;
  amount: number;
  createdAt: string;
}

export interface Bootstrap {
  me: User;
  users: User[];
  bills: BillSummary[];
  latestPayer: LatestPayer | null;
  unpaidTotal: number;
  owedToMe: number;
  activity: ActivityEntry[];
}

export interface ParticipantInput {
  userId: string;
  playMinutes: number;
}

export interface ItemInput {
  name: string;
  category: ItemCategory;
  total: number;
  qty?: number;
  unitPrice?: number;
  splitMode?: SplitMode;
  assignedUserId?: string | null;
  sharedUserIds?: string[] | null;
  portions?: Record<string, number> | null;
  noTax?: boolean;
}

export interface CreateBillPayload {
  title: string;
  venue?: string | null;
  location?: BillLocation | null;
  billDate: string;
  payerId: string;
  tableMinutes?: number;
  notes?: string | null;
  items: ItemInput[];
  participants: ParticipantInput[];
  photoDataUrl?: string | null;
  aiMeta?: unknown;
}
