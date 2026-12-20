import { Link } from 'react-router-dom';
import type { BillSummary } from '../../shared/types';
import { dateLabel, rupiah, typeLabel } from '../lib/format';
import StatusStamp from './StatusStamp';

export default function BillCard({ bill }: { bill: BillSummary }) {
  return (
    <Link
      to={`/bills/${bill.id}`}
      className="flex items-start gap-3 py-3 transition-opacity active:opacity-60"
      aria-label={`Buka tagihan ${bill.title}`}
    >
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[0.95rem] font-semibold leading-snug">{bill.title}</h3>
        <p className="mt-0.5 truncate text-[0.72rem] text-soft">
          {typeLabel(bill.type)} · {dateLabel(bill.billDate)}
          {bill.myStatus === 'none' ? ' · lo ga ikut' : ` · bagian lo ${rupiah(bill.myShare)}`}
        </p>
        <p className="mt-0.5 truncate text-[0.72rem] text-soft">
          {bill.payer.name} nalangin
          {bill.participantCount > 0 ? ` · ${bill.paidCount}/${bill.participantCount} setor` : ''}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="num text-[0.95rem] font-bold leading-snug">{rupiah(bill.total)}</p>
        <div className="mt-1 flex justify-end">
          <StatusStamp status={bill.status} mine={bill.myStatus} />
        </div>
      </div>
    </Link>
  );
}
