import { Check, ChevronRight, Pencil, ReceiptText, Trash2, Undo2, UserPen, UserPlus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ActivityEntry, AuditAction } from '../../shared/types';
import { useApp } from '../App';
import { cn } from '@/lib/utils';
import { relativeLabel, rupiah } from '../lib/format';

const ACTION_LABEL: Record<string, string> = {
  create: 'bikin',
  update: 'ubah',
  delete: 'hapus',
  pay: 'bayar',
  unpay: 'batal bayar',
};

// Warna sama kayak StatusBadge: hijau bayar, biru bikin, amber ubah/batal, merah hapus.
const TONE: Record<AuditAction, string> = {
  pay: 'border-success-bd bg-success-bg text-success',
  unpay: 'border-warning-bd bg-warning-bg text-warning',
  create: 'border-info-bd bg-info-bg text-info',
  update: 'border-warning-bd bg-warning-bg text-warning',
  delete: 'border-error-bd bg-error-bg text-error',
};

function iconFor(entry: ActivityEntry): LucideIcon {
  if (entry.action === 'pay') return Check;
  if (entry.action === 'unpay') return Undo2;
  if (entry.entityType === 'user') return entry.action === 'create' ? UserPlus : UserPen;
  if (entry.action === 'update') return Pencil;
  if (entry.action === 'delete') return entry.entityType === 'bill' ? ReceiptText : Trash2;
  return ReceiptText;
}

function Sentence({ entry }: { entry: ActivityEntry }) {
  return (
    <>
      <span className="font-semibold">{entry.actor.name}</span> <span>{entry.summary}</span>
    </>
  );
}

/**
 * Jejak perubahan sebagai linimasa: ikon berwarna per aksi, baris yang bisa dibuka ke tagihannya.
 * Dipakai di Log dan di tab Riwayat detail tagihan. `billId`: tagihan yang lagi dibuka, jadi
 * barisnya ga nge-link ke dirinya sendiri dan judulnya ga diulang.
 */
export default function ActivityList({ entries, billId }: { entries: ActivityEntry[]; billId?: string }) {
  const { boot } = useApp();
  if (entries.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Belum ada jejak perubahan.</p>;
  }
  return (
    <ul>
      {entries.map((entry, index) => {
        // Tagihan yang udah dihapus ga ada di daftar, jadi barisnya ga bisa dibuka.
        const bill =
          entry.billId && entry.billId !== billId ? boot.bills.find((item) => item.id === entry.billId) : undefined;
        // Judul dan nominal cuma ditambahin kalau kalimatnya belum nyebut, biar ga dobel.
        const meta = [
          bill && !entry.summary.includes(bill.title) ? bill.title : null,
          bill && !entry.summary.includes('Rp ') ? rupiah(bill.total) : null,
          relativeLabel(entry.createdAt),
        ].filter(Boolean);
        const Icon = iconFor(entry);
        const row = (
          <>
            <span className="relative z-10 shrink-0 rounded-full bg-background">
              <span
                className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-full border',
                  TONE[entry.action] ?? 'border-border bg-card text-muted-foreground',
                )}
              >
                <Icon size={17} strokeWidth={1.8} aria-hidden />
                <span className="sr-only">{ACTION_LABEL[entry.action] ?? entry.action}: </span>
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-[15px] leading-[21px]">
                <Sentence entry={entry} />
              </span>
              <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-muted-foreground">
                {meta.join(' · ')}
              </span>
            </span>
          </>
        );
        const rowClass = 'flex min-h-16 items-center gap-3 rounded-xl px-0.5 py-2.5';
        return (
          <li key={entry.id} className="relative">
            {entries.length > 1 && (
              <span
                aria-hidden
                className={cn(
                  'absolute left-[19.5px] w-px bg-border',
                  index === 0 ? 'bottom-0 top-1/2' : index === entries.length - 1 ? 'bottom-1/2 top-0' : 'inset-y-0',
                )}
              />
            )}
            {bill ? (
              <Link to={`/bills/${bill.id}`} className={cn(rowClass, 'transition-colors active:bg-card')}>
                {row}
                <ChevronRight size={18} strokeWidth={1.8} className="shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            ) : (
              <div className={rowClass}>{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
