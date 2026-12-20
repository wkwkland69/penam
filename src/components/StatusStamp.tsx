import type { BillStatus, MyStatus } from '../../shared/types';

type StampKind = 'settled' | 'unpaid' | 'paid' | 'payer' | 'open' | 'deleted';

export function stampFor(status: BillStatus, mine: MyStatus): StampKind {
  if (status === 'settled') return 'settled';
  if (mine === 'payer') return 'payer';
  if (mine === 'paid') return 'paid';
  if (mine === 'unpaid') return 'unpaid';
  return 'open';
}

const STYLES: Record<StampKind, { label: string; className: string }> = {
  settled: { label: 'Lunas', className: 'text-ok' },
  paid: { label: 'Udah bayar', className: 'text-ok' },
  unpaid: { label: 'Belum', className: 'text-danger' },
  payer: { label: 'Nalangin', className: 'text-ink' },
  open: { label: 'Jalan', className: 'text-soft' },
  deleted: { label: 'Dihapus', className: 'text-soft' },
};

export default function StatusStamp({
  status,
  mine = 'none',
  kind,
}: {
  status?: BillStatus;
  mine?: MyStatus;
  kind?: StampKind;
}) {
  const resolved = kind ?? stampFor(status ?? 'open', mine);
  const style = STYLES[resolved];
  return <span className={`stamp ${style.className}`}>{style.label}</span>;
}
