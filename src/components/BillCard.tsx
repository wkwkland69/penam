import { Link } from 'react-router-dom';
import { CircleDot, Coffee, ReceiptText } from 'lucide-react';
import type { BillSummary, BillType } from '../../shared/types';
import { dateLabel, rupiah, typeLabel } from '../lib/format';

/** Tanggal pendek buat baris daftar: tahun cuma ditulis kalau bukan tahun ini. */
function shortDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  if (date.getFullYear() !== new Date().getFullYear()) return dateLabel(value);
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(date);
}
import StatusStamp from './StatusStamp';

const TYPE_ICON: Record<BillType, typeof CircleDot> = {
  billiard: CircleDot,
  nongkrong: Coffee,
  other: ReceiptText,
};

/** Satu baris tagihan di daftar Beranda. Dipakai di dalam kartu bergaris; pemisah antarbaris diurus di sini. */
export default function BillCard({ bill }: { bill: BillSummary }) {
  const Icon = TYPE_ICON[bill.type] ?? ReceiptText;
  const involved = bill.myStatus !== 'none';
  return (
    <Link
      to={`/bills/${bill.id}`}
      className="group relative flex min-h-[66px] items-center gap-3 px-4 py-2.5 transition-colors active:bg-card"
      aria-label={`Buka tagihan ${bill.title}`}
    >
      {/* Garis pemisah mulai dari teks, bukan dari ikon. */}
      <span
        className="pointer-events-none absolute left-[68px] right-0 top-0 h-px bg-border group-first:hidden"
        aria-hidden
      />
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card text-foreground"
        title={typeLabel(bill.type)}
      >
        <Icon size={18} strokeWidth={1.8} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-sans text-base font-medium leading-[22px]">{bill.title}</h3>
        {/* Jumlah orang ga ada di ringkasan (yang ada cuma jumlah yang harus setor), jadi ga ditampilin. */}
        <p className="truncate text-sm leading-5 text-muted-foreground">
          <span className="sr-only">{typeLabel(bill.type)} · </span>
          {shortDate(bill.billDate)} · {bill.isPayer ? 'lo nalangin' : `${bill.payer.name} nalangin`}
        </p>
        <p className="truncate text-xs leading-4 text-muted-foreground">
          {involved ? `total ${rupiah(bill.total)}` : 'lo ga ikut'}
          {bill.participantCount > 0 ? ` · ${bill.paidCount}/${bill.participantCount} setor` : ''}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-[3px]">
        {/* Angka besar = bagian lo; kalau lo ga ikut, total tagihannya. */}
        <span
          className="num text-base font-semibold leading-[22px]"
          aria-label={involved ? `Bagian lo ${rupiah(bill.myShare)}` : `Total ${rupiah(bill.total)}`}
        >
          {rupiah(involved ? bill.myShare : bill.total)}
        </span>
        <StatusStamp status={bill.status} mine={bill.myStatus} />
      </div>
    </Link>
  );
}
