import { useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import type { BillDetail, ParticipantDetail, PayoutAccount } from '../../shared/types';
import type { ShareLine } from '../../shared/split';
import { minutesLabel, rupiah } from '../lib/format';
import PayoutCard from './PayoutCard';
import SlideToConfirm from './SlideToConfirm';

function explain(line: ShareLine): string {
  if (line.people <= 1) return 'lo sendiri';
  if (line.mode === 'portions') return `jatah lo ${line.weight} dari ${line.totalWeight} porsi`;
  // totalWeight > people artinya bobotnya menit main, bukan 1 per orang.
  if (line.mode === 'table_minutes' && line.totalWeight > line.people) {
    return `main ${minutesLabel(line.weight)} dari total ${minutesLabel(line.totalWeight)}`;
  }
  return `dibagi ${line.people} orang`;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-soft">{label}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}

/** Paling atas halaman tagihan: total gue dan gue bayar apa aja. */
export default function MyShareCard({
  bill,
  me,
  payout,
  busy,
  onSetPaid,
}: {
  bill: BillDetail;
  me: ParticipantDetail | null;
  payout: PayoutAccount | null;
  busy: boolean;
  /** Balikin true kalau server nerima. */
  onSetPaid: (paid: boolean) => Promise<boolean>;
}) {
  // Slider tetep kepasang sampe animasi centangnya kelar, walau data udah "lunas".
  const [finishing, setFinishing] = useState(false);
  if (!me) {
    return <p className="mx-4 mb-2 text-xs text-soft">Lo ga ikut di tagihan ini.</p>;
  }
  const { share } = me;
  const rounding =
    share.total - (share.baseShare + share.taxShare + share.serviceShare - share.discountShare);
  const status = me.isPayer ? 'lo yang nalangin' : me.paidAt ? 'lunas' : 'belum bayar';

  return (
    <section className="mx-4 mb-2 rounded-2xl border border-accent bg-accent-soft px-4 py-3.5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[0.95rem] font-bold">Bagian lo</h2>
        <span
          className={`text-[0.7rem] font-semibold ${
            me.isPayer ? 'text-ink' : me.paidAt ? 'text-ok' : 'text-danger'
          }`}
        >
          {status}
        </span>
      </div>
      <p className="num mt-1 text-3xl font-black leading-none">{rupiah(share.total)}</p>

      <div className="mt-3 rounded-xl bg-card px-3 py-1">
        {share.lines.length === 0 ? (
          <p className="py-2 text-[0.75rem] text-soft">Lo ga kena item apa-apa di tagihan ini.</p>
        ) : (
          <ul className="divide-y divide-line">
            {share.lines.map((line) => (
              <li key={line.itemId} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block text-[0.85rem] font-semibold leading-snug">{line.name}</span>
                  <span className="block text-[0.68rem] text-soft">{explain(line)}</span>
                </span>
                <span className="num shrink-0 text-[0.85rem] font-semibold">{rupiah(line.amount)}</span>
              </li>
            ))}
          </ul>
        )}
        {(share.taxShare > 0 || share.serviceShare > 0 || share.discountShare > 0 || rounding !== 0) && (
          <dl className="space-y-0.5 border-t border-line py-2 text-[0.75rem]">
            {share.serviceShare > 0 && <Row label="Service" value={rupiah(share.serviceShare)} />}
            {share.taxShare > 0 && <Row label="Pajak" value={rupiah(share.taxShare)} />}
            {share.discountShare > 0 && <Row label="Diskon" value={`− ${rupiah(share.discountShare)}`} />}
            {rounding !== 0 && (
              <Row label="Pembulatan" value={`${rounding > 0 ? '+' : '−'} ${rupiah(Math.abs(rounding))}`} />
            )}
          </dl>
        )}
      </div>

      {!me.isPayer && (
        <>
          {(!me.paidAt || finishing) && (
            <>
              <p className="mt-3 truncate text-[0.72rem] text-soft">
                Transfer ke <b className="text-ink">{bill.payer.name}</b>
                {!payout && ' · belum ngisi nomor rekening'}
              </p>
              {payout && <PayoutCard payerName={bill.payer.name} payout={payout} isMe={false} />}
              <div className="mt-3">
                <SlideToConfirm
                  label="Geser kalau udah transfer"
                  disabled={busy && !finishing}
                  onConfirm={async () => {
                    setFinishing(true);
                    const ok = await onSetPaid(true);
                    if (!ok) setFinishing(false);
                    return ok;
                  }}
                  onFinish={() => setFinishing(false)}
                />
              </div>
            </>
          )}
          {me.paidAt && !finishing && (
            <button
              type="button"
              className="btn btn-ghost mt-3 w-full bg-card text-[0.8rem]"
              disabled={busy}
              onClick={() => void onSetPaid(false)}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
              Batalin tanda lunas
            </button>
          )}
        </>
      )}
    </section>
  );
}
