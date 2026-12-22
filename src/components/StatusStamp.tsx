import type { BillStatus, MyStatus } from '../../shared/types';
import StatusBadge, { type StatusTone } from './StatusBadge';

type StampKind = 'settled' | 'unpaid' | 'paid' | 'payer' | 'open' | 'deleted';

export function stampFor(status: BillStatus, mine: MyStatus): StampKind {
  if (status === 'settled') return 'settled';
  if (mine === 'payer') return 'payer';
  if (mine === 'paid') return 'paid';
  if (mine === 'unpaid') return 'unpaid';
  return 'open';
}

const STYLES: Record<StampKind, { label: string; tone: StatusTone }> = {
  settled: { label: 'Lunas', tone: 'success' },
  paid: { label: 'Udah bayar', tone: 'success' },
  unpaid: { label: 'Belum', tone: 'warning' },
  payer: { label: 'Nalangin', tone: 'info' },
  open: { label: 'Jalan', tone: 'neutral' },
  deleted: { label: 'Dihapus', tone: 'error' },
};

/** Status tagihan dari sudut pandang yang lagi login, sebagai badge berwarna. */
export default function StatusStamp({
  status,
  mine = 'none',
  kind,
  size,
}: {
  status?: BillStatus;
  mine?: MyStatus;
  kind?: StampKind;
  size?: 'sm' | 'md';
}) {
  const resolved = kind ?? stampFor(status ?? 'open', mine);
  const style = STYLES[resolved];
  return (
    <StatusBadge tone={style.tone} size={size}>
      {style.label}
    </StatusBadge>
  );
}
