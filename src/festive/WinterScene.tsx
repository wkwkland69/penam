import { useMemo } from 'react';
import type { BillSummary } from '../../shared/types';
import { rupiah, typeLabel } from '../lib/format';
import { Fireworks, Gift, SantaSleigh, Tree } from './Ornaments';
import { santaSays } from './celebrate';
import { seeded } from './season';

const DAY = 86400000;

function countdown(now: Date): { year: number; line: string } {
  if (now.getMonth() === 0) {
    return { year: now.getFullYear() - 1, line: `Selamat tahun baru ${now.getFullYear()}. Struk lama udah beres?` };
  }
  const next = now.getFullYear() + 1;
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((new Date(next, 0, 1).getTime() - midnight.getTime()) / DAY);
  const when = days <= 1 ? 'Besok udah' : `${days} hari lagi ke`;
  return { year: now.getFullYear(), line: `${when} ${next}. Lunasin yang nyangkut, ya.` };
}

function Sky() {
  const stars = useMemo(() => {
    const rand = seeded(2026);
    return Array.from({ length: 26 }, () => ({
      x: rand() * 360,
      y: rand() * 78,
      r: 0.4 + rand() * 0.9,
      delay: -rand() * 4,
      dur: 2 + rand() * 3,
    }));
  }, []);
  return (
    <>
      <defs>
        <linearGradient id="p6-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f1c2e" />
          <stop offset="0.7" stopColor="#1d3550" />
          <stop offset="1" stopColor="#2b4a66" />
        </linearGradient>
        <mask id="p6-moon">
          <rect width="360" height="170" fill="#fff" />
          <circle cx="324" cy="24" r="11" fill="#000" />
        </mask>
      </defs>
      <rect width="360" height="170" fill="url(#p6-sky)" />
      {stars.map((star, index) => (
        <circle
          key={index}
          cx={star.x}
          cy={star.y}
          r={star.r}
          fill="#fff"
          className="p6-twinkle"
          style={{ animationDelay: `${star.delay}s`, animationDuration: `${star.dur}s` }}
        />
      ))}
      <circle cx="318" cy="28" r="22" fill="#fff6d8" opacity="0.08" />
      <circle cx="318" cy="28" r="11" fill="#fff3c8" mask="url(#p6-moon)" />
    </>
  );
}

export default function WinterScene({ bills }: { bills: BillSummary[] }) {
  const now = new Date();
  const { year, line } = countdown(now);
  const nye =
    (now.getMonth() === 11 && now.getDate() === 31) ||
    (now.getMonth() === 0 && now.getDate() === 1) ||
    window.location.search.includes('nye=1');

  const recap = useMemo(() => {
    const inYear = bills.filter((bill) => bill.billDate.startsWith(String(year)));
    const total = inYear.reduce((sum, bill) => sum + bill.total, 0);
    const mine = inYear.reduce((sum, bill) => sum + (bill.myStatus === 'none' ? 0 : bill.myShare), 0);
    const byType = new Map<string, number>();
    for (const bill of inYear) byType.set(bill.type, (byType.get(bill.type) ?? 0) + 1);
    const top = [...byType.entries()].sort((a, b) => b[1] - a[1])[0];
    return { count: inYear.length, total, mine, top };
  }, [bills, year]);

  return (
    <section className="p6-scene sheet overflow-hidden" aria-label={`Rekap ${year}`}>
      <div className="relative">
        <svg viewBox="0 0 360 170" className="block h-auto w-full" aria-hidden="true">
          <Sky />
          {nye && <Fireworks />}
          <path d="M0 132 Q70 112 150 126 T300 118 T360 122 V170 H0 Z" fill="#cfdbe5" />
          <Tree x={250} base={136} h={74} seed={3} />
          <Tree x={334} base={134} h={56} seed={7} />
          <path d="M0 146 Q90 130 190 144 T360 140 V170 H0 Z" fill="#e9eff3" />
          <Tree x={292} base={152} h={98} seed={5} />
          <Gift x={262} y={145} w={11} color="#c8242f" ribbon="#ffd34d" />
          <Gift x={312} y={147} w={9} color="#2f8a5c" ribbon="#fff" />
          <Gift x={276} y={149} w={8} color="#8cc8ff" ribbon="#c8242f" />
          <Tree x={206} base={154} h={48} seed={11} />
          <path d="M0 156 Q120 146 240 158 T360 154 V170 H0 Z" fill="var(--color-card)" />
        </svg>

        <button type="button" className="p6-scene-santa" aria-label="Santa lewat" onClick={() => santaSays()}>
          <span className="p6-bob">
            <SantaSleigh className="h-auto w-full" />
          </span>
        </button>

        <div className="pointer-events-none absolute left-4 top-3.5 max-w-[58%] text-white">
          <p className="num text-[2.6rem] font-black leading-none tracking-tighter">{year}</p>
          <p className="mt-1.5 text-[0.74rem] leading-snug text-white/80">{line}</p>
        </div>
      </div>

      <div className="px-3.5 pb-1">
        <p className="pb-1 text-[0.8rem] font-bold">Struk akhir tahun</p>
        {recap.count === 0 ? (
          <p className="pb-3 text-[0.78rem] text-soft">Belum ada tagihan di {year}. Masih sempet main.</p>
        ) : (
          <dl className="num pb-2 text-[0.78rem]">
            <ReceiptRow label="Tagihan" value={String(recap.count)} />
            <ReceiptRow label="Total bareng" value={rupiah(recap.total)} />
            <ReceiptRow label="Bagian lo" value={rupiah(recap.mine)} />
            {recap.top && (
              <ReceiptRow label="Paling sering" value={`${typeLabel(recap.top[0])} ×${recap.top[1]}`} />
            )}
          </dl>
        )}
      </div>
    </section>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-2 py-[0.2rem]">
      <dt className="shrink-0 text-soft">{label}</dt>
      <span className="min-w-4 flex-1 translate-y-[-0.2rem] border-b border-dotted border-line" />
      <dd className="shrink-0 font-bold">{value}</dd>
    </div>
  );
}
