import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { rupiah } from '../lib/format';

/** Dua kotak kecil sejajar: yang belum gue bayar dan yang ditagih ke gue. */
export default function MoneyBento({
  unpaid,
  owed,
  unpaidCount,
  className = '',
}: {
  unpaid: number;
  owed: number;
  unpaidCount?: number;
  className?: string;
}) {
  return (
    <div className={`grid grid-cols-2 gap-2 ${className}`}>
      <div className="sheet px-3 py-2.5">
        <p className="flex items-center gap-1 text-[0.7rem] text-soft">
          <ArrowUpRight size={13} className="text-danger" />
          Belum lo bayar
        </p>
        <p className="num mt-1 truncate text-[1.05rem] font-bold leading-tight text-danger">{rupiah(unpaid)}</p>
        {unpaidCount !== undefined && unpaidCount > 0 && (
          <p className="mt-0.5 text-[0.65rem] text-soft">{unpaidCount} tagihan</p>
        )}
      </div>
      <div className="sheet px-3 py-2.5">
        <p className="flex items-center gap-1 text-[0.7rem] text-soft">
          <ArrowDownLeft size={13} className="text-ok" />
          Ditagih ke lo
        </p>
        <p className="num mt-1 truncate text-[1.05rem] font-bold leading-tight text-ok">{rupiah(owed)}</p>
      </div>
    </div>
  );
}
