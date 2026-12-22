import { motion, useReducedMotion } from 'motion/react';
import type { BillDetail, ParticipantDetail } from '../../shared/types';
import type { ShareLine } from '../../shared/split';
import { dateLabel, minutesLabel, rupiah } from '../lib/format';
import StatusBadge from './StatusBadge';

function explain(line: ShareLine): string {
  if (line.people <= 1) return 'lo sendiri';
  if (line.mode === 'portions') return `jatah lo ${line.weight} dari ${line.totalWeight} porsi`;
  // totalWeight > people artinya bobotnya menit main, bukan 1 per orang.
  if (line.mode === 'table_minutes' && line.totalWeight > line.people) {
    return `main ${minutesLabel(line.weight)} dari total ${minutesLabel(line.totalWeight)}`;
  }
  return `dibagi ${line.people} orang`;
}

/** Service, pajak, diskon, dan pembulatan bagian gue; cuma yang ada isinya. */
function extras(share: ParticipantDetail['share']): { label: string; value: string }[] {
  const rounding =
    share.total - (share.baseShare + share.taxShare + share.serviceShare - share.discountShare);
  const rows: { label: string; value: string }[] = [];
  if (share.serviceShare > 0) rows.push({ label: 'Service', value: rupiah(share.serviceShare) });
  if (share.taxShare > 0) rows.push({ label: 'Pajak', value: rupiah(share.taxShare) });
  if (share.discountShare > 0) rows.push({ label: 'Diskon', value: `− ${rupiah(share.discountShare)}` });
  if (rounding !== 0) {
    rows.push({ label: 'Pembulatan', value: `${rounding > 0 ? '+' : '−'} ${rupiah(Math.abs(rounding))}` });
  }
  return rows;
}

// Tepi gerigi kertas struk, atas dan bawah.
const ZIGZAG =
  'conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) bottom/12px 51% repeat-x,' +
  'conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg) top/12px 51% repeat-x';

const RULE = 'my-2.5 border-t-[1.5px] border-dashed border-[#15140f]/45';

/** Struk "bagian lo": satu-satunya tempat di halaman ini yang pakai gaya kertas (sama di terang/gelap). */
function Receipt({ bill, me }: { bill: BillDetail; me: ParticipantDetail }) {
  const reduce = useReducedMotion();
  const { share } = me;
  const paid = Boolean(me.paidAt);
  const rows = extras(share);

  return (
    <section aria-label="Bagian lo" className="relative px-1.5 pt-1.5">
      <div className="-rotate-[1.5deg] [filter:drop-shadow(0_16px_20px_rgb(0_0_0/0.22))_drop-shadow(0_2px_3px_rgb(0_0_0/0.18))] dark:[filter:drop-shadow(0_20px_26px_rgb(0_0_0/0.55))]">
        <div
          className="flex flex-col bg-[#f3eedf] px-5 pb-7 pt-[26px] font-mono text-[#15140f]"
          style={{ mask: ZIGZAG, WebkitMask: ZIGZAG }}
        >
          <p className="break-words text-center text-[15px] font-bold uppercase tracking-[0.08em]">
            {bill.venue || bill.title}
          </p>
          <p className="mt-1 text-center text-[11px] uppercase text-[#15140f]/65">
            {dateLabel(bill.billDate)} · {bill.payer.name} nalangin
          </p>
          <div className={RULE} />

          {share.lines.length === 0 ? (
            <p className="text-[12px]">Lo ga kena item apa-apa di tagihan ini.</p>
          ) : (
            <ul className="space-y-1.5">
              {share.lines.map((line) => (
                <li key={line.itemId} className="flex items-start justify-between gap-3 text-[13px] leading-5">
                  <span className="min-w-0">
                    <span className="block break-words uppercase">{line.name}</span>
                    <span className="block text-[10px] leading-4 text-[#15140f]/60">{explain(line)}</span>
                  </span>
                  <span className="num shrink-0">{rupiah(line.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {rows.length > 0 && (
            <dl className="mt-1.5">
              {rows.map((row) => (
                <div key={row.label} className="flex justify-between gap-3 text-[13px] leading-5">
                  <dt className="uppercase">{row.label}</dt>
                  <dd className="num">{row.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className={RULE} />
          <div className="flex items-end justify-between gap-2">
            <h2 className="pb-1.5 font-mono text-[12px] font-bold uppercase tracking-[0.04em]">Bagian lo</h2>
            <p className="num whitespace-nowrap bg-[linear-gradient(transparent_38%,rgb(47_98_232/0.34)_38%,rgb(47_98_232/0.34)_90%,transparent_90%)] px-1.5 text-[32px] font-bold leading-10">
              {rupiah(share.total)}
            </p>
          </div>
          <div className="mt-1 flex justify-between gap-3 text-[11px] uppercase text-[#15140f]/60">
            <span>Total tagihan</span>
            <span className="num">{rupiah(bill.total)}</span>
          </div>
        </div>
      </div>

      {paid && (
        <motion.div
          className="pointer-events-none absolute inset-x-0 top-[34%] flex justify-center"
          initial={reduce ? false : { opacity: 0, scale: 2.8, rotate: -20 }}
          animate={{ opacity: 0.88, scale: 1, rotate: -11 }}
          transition={{ duration: 0.45, ease: [0.2, 1.2, 0.3, 1], delay: 0.12 }}
        >
          <span className="rounded-xl border-4 border-[#c62828] px-5 py-1 font-mono text-[34px] font-extrabold uppercase tracking-[0.14em] text-[#c62828] outline outline-1 outline-offset-[3px] outline-[#c62828]">
            Lunas
          </span>
        </motion.div>
      )}
    </section>
  );
}

/** Rincian bagian gue versi polos, buat yang nalangin (ga ada yang perlu dibayar). */
function Breakdown({ me }: { me: ParticipantDetail }) {
  const { share } = me;
  const rows = extras(share);
  return (
    <section aria-label="Bagian lo" className="rounded-2xl border border-border px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-sans text-base font-medium">Bagian lo</h2>
        <StatusBadge tone="info">lo yang nalangin</StatusBadge>
      </div>
      <p className="num mt-1 text-2xl font-semibold leading-8">{rupiah(share.total)}</p>
      {share.lines.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Lo ga kena item apa-apa di tagihan ini.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border border-t border-border">
          {share.lines.map((line) => (
            <li key={line.itemId} className="flex items-start justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block text-sm font-medium leading-5">{line.name}</span>
                <span className="block text-xs text-muted-foreground">{explain(line)}</span>
              </span>
              <span className="num shrink-0 text-sm font-semibold">{rupiah(line.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <dl className="space-y-0.5 border-t border-border pt-2 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="num">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** Total gue dan gue bayar apa aja. */
export default function MyShareCard({ bill, me }: { bill: BillDetail; me: ParticipantDetail }) {
  return me.isPayer ? <Breakdown me={me} /> : <Receipt bill={bill} me={me} />;
}
