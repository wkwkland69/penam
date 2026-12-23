import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { ArrowRight, ChevronRight, Music, ReceiptText, Square } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { BillSummary } from '../../shared/types';
import { useApp } from '../App';
import Avatar from '../components/Avatar';
import BillCard from '../components/BillCard';
import { openCatatMenu } from '../components/BottomNav';
import HeroLight from '../components/HeroLight';
import { Button, ButtonLink } from '@/components/motion/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs';
import { cn } from '@/lib/utils';
import { rupiah } from '../lib/format';
import WinterScene from '../festive/WinterScene';
import { TreeTrio } from '../festive/Ornaments';
import StickySanta from '../festive/StickySanta';
import { playSong, songState, stopSong, useSong } from '../festive/audio';
import { startParty, stopParty } from '../festive/party';
import { santaSays } from '../festive/celebrate';
import { useFestive } from '../festive/season';

const FILTERS = [
  { key: 'all', label: 'Semua' },
  { key: 'billiard', label: 'Billiard' },
  { key: 'nongkrong', label: 'Nongkrong' },
] as const;
type FilterKey = (typeof FILTERS)[number]['key'];

const CARD_HEIGHT = 190;
const CARD_RADIUS = 24;

// Kartu kaca tumpukan "Belum lo bayar". Satu-satunya tempat di Beranda yang pakai bayangan.
const GLASS = cn(
  'rounded-3xl border backdrop-blur-[18px] backdrop-saturate-[1.6]',
  'border-[rgb(11_11_11/0.1)] bg-[linear-gradient(135deg,rgb(255_255_255/0.8),rgb(255_255_255/0.46))]',
  'dark:border-white/16 dark:bg-[linear-gradient(135deg,rgb(64_64_64/0.7),rgb(30_30_30/0.58))]',
);
const GLASS_EDGE =
  'shadow-[inset_0_1px_0_#fff,inset_0_-14px_22px_-16px_rgb(11_11_11/0.1)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.24),inset_0_-14px_22px_-16px_rgb(0_0_0/0.5)]';
const GLASS_FRONT =
  'shadow-[inset_0_1px_0_#fff,inset_0_-14px_22px_-16px_rgb(11_11_11/0.1),0_16px_28px_-14px_rgb(0_0_0/0.45)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.24),inset_0_-14px_22px_-16px_rgb(0_0_0/0.5),0_16px_28px_-14px_rgb(0_0_0/0.45)]';

// Kartu depan yang udah dibayar terbang ke kanan, kartu di belakangnya maju.
const CARD_SPRING = { type: 'spring', stiffness: 300, damping: 24, mass: 0.9 } as const;

/** Tumpukan tagihan yang belum dibayar: yang paling depan bisa langsung dibuka, sisanya ngintip di bawah. */
function UnpaidStack({ unpaid, total }: { unpaid: BillSummary[]; total: number }) {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const front = unpaid[0];
  const more = unpaid.length > 1;

  function open(event: ReactMouseEvent<HTMLAnchorElement>, to: string) {
    // Klik biasa pindah halaman di dalam app; ctrl/cmd-klik tetap buka tab baru.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }

  return (
    <div className="relative" style={{ height: CARD_HEIGHT + (more ? 14 : 0) }}>
      {front && <HeroLight cardHeight={CARD_HEIGHT} radius={CARD_RADIUS} />}

      {!front && (
        <section
          className={cn(GLASS, GLASS_EDGE, 'absolute inset-x-0 top-0 z-[1] flex flex-col justify-center gap-1.5 p-[18px]')}
          style={{ height: CARD_HEIGHT }}
          aria-label="Belum lo bayar"
        >
          <svg
            aria-hidden="true"
            width="96"
            height="96"
            viewBox="0 0 96 96"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="absolute right-[18px] top-1/2 -mt-12 text-muted-foreground"
          >
            <path d="M26 14h40v64l-6.7-5-6.7 5-6.6-5-6.7 5-6.6-5-6.7 5z" />
            <path d="M36 28h20M36 38h12M36 48h8" />
            <circle cx="64" cy="58" r="14" className="fill-card" />
            <path d="M57.5 58.5l4.5 4.5 8.5-9" className="text-foreground" />
            <path d="M14 30v8M10 34h8M82 20v6M79 23h6" />
          </svg>
          <span className="text-sm leading-5 text-muted-foreground">Belum lo bayar</span>
          <span className="mt-2 font-display text-[22px] font-semibold leading-7">Semua beres.</span>
          <span className="text-sm leading-5 text-muted-foreground">Ga ada yang harus lo bayar.</span>
        </section>
      )}

      {more && (
        <div
          aria-hidden="true"
          className={cn(GLASS, GLASS_EDGE, 'pointer-events-none absolute inset-x-0 top-0 z-[1] origin-bottom translate-y-[14px] scale-[0.93]')}
          style={{ height: CARD_HEIGHT }}
        />
      )}

      <AnimatePresence initial={false}>
        {front && (
          <motion.section
            key={front.id}
            aria-label="Belum lo bayar"
            className={cn(GLASS, GLASS_FRONT, 'absolute inset-x-0 top-0 z-[2] flex origin-bottom flex-col gap-1.5 p-[18px]')}
            style={{ height: CARD_HEIGHT }}
            initial={reduce ? false : { y: 14, scale: 0.93 }}
            animate={{ x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { x: '118%', rotate: 9, opacity: 0 }}
            transition={reduce ? { duration: 0 } : CARD_SPRING}
          >
            <p className="flex justify-between gap-3 text-sm leading-5 text-muted-foreground">
              <span className="shrink-0">Belum lo bayar</span>
              <span className="min-w-0 truncate">
                1 dari {unpaid.length}
                {more && (
                  <>
                    {' '}
                    · total <span className="num">{rupiah(total)}</span>
                  </>
                )}
              </span>
            </p>
            <p className="num text-[38px] font-semibold leading-[46px]">{rupiah(front.myShare)}</p>
            <p className="truncate text-sm leading-5 text-muted-foreground">
              {front.title} · ke {front.payer.name}
            </p>
            <span className="flex-1" />
            <ButtonLink
              href={`/bills/${front.id}`}
              onClick={(event) => open(event, `/bills/${front.id}`)}
              size="lg"
              className="w-full"
            >
              <span className="truncate">Bayar ke {front.payer.name}</span>
              <ArrowRight size={18} strokeWidth={1.8} className="shrink-0" aria-hidden />
            </ButtonLink>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Home() {
  const { boot } = useApp();
  const festive = useFestive();
  const song = useSong();
  const laserTimer = useRef(0);

  // lagu selesai atau di-stop: laser ikut padam (bareng fade out 2 detik)
  useEffect(() => {
    if (song === 'idle' || song === 'stopping') stopParty();
  }, [song]);
  useEffect(
    () => () => {
      window.clearTimeout(laserTimer.current);
      stopParty(true);
    },
    [],
  );

  async function toggleSong(event: React.MouseEvent<HTMLButtonElement>) {
    window.clearTimeout(laserTimer.current);
    if (song === 'playing' || song === 'loading') {
      stopSong();
      stopParty();
      return;
    }
    startParty(event.currentTarget);
    const ok = await playSong();
    if (!ok) {
      santaSays(songState() === 'missing' ? 'Lagunya belum dipasang. Lasernya duluan ya.' : 'Lagunya ga bisa diputer.');
      laserTimer.current = window.setTimeout(() => stopParty(), 8000);
    }
  }
  const [filter, setFilter] = useState<FilterKey>('all');

  const bills = useMemo(
    () => (filter === 'all' ? boot.bills : boot.bills.filter((bill) => bill.type === filter)),
    [boot.bills, filter],
  );
  const openBilliard = boot.bills.find((bill) => bill.type === 'billiard' && bill.status === 'open');
  // Tagihan yang lo talangin dan masih ada yang belum setor: asal angka "Belum balik ke lo".
  const fronted = boot.bills.filter(
    (bill) => bill.isPayer && bill.status !== 'settled' && bill.paidCount < bill.participantCount,
  ).length;
  const unpaid = useMemo(() => boot.bills.filter((bill) => bill.myStatus === 'unpaid'), [boot.bills]);
  const playing = song === 'playing' || song === 'loading';

  const musicButton =
    festive.active &&
    createPortal(
      <button
        type="button"
        className="p6-mute"
        // Nav baru lebih tinggi dari yang lama: naikin dikit biar ga nindih.
        style={{ bottom: 'calc(env(safe-area-inset-bottom) + 104px)' }}
        onClick={(event) => void toggleSong(event)}
        aria-pressed={playing}
        aria-label={playing ? 'Stop lagu Natal' : 'Puter lagu Natal'}
        title={playing ? 'Stop lagu' : 'Puter lagu'}
      >
        {playing ? <Square size={16} fill="currentColor" /> : <Music size={20} />}
      </button>,
      document.body,
    );

  const header = (
    <>
      <header className="safe-top relative z-10 px-4">
        <div className="mt-3 flex h-11 items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold leading-[26px] tracking-[-0.02em]">P6</h1>
            <p className="truncate text-xs leading-4 text-muted-foreground">Split bill circle penam</p>
          </div>
          <Link
            to="/profile"
            aria-label={`Profil ${boot.me.name}`}
            className="press flex min-w-0 shrink items-center gap-2 rounded-full border border-border bg-card py-[3px] pl-3.5 pr-[3px] text-sm font-medium leading-5 text-foreground"
          >
            <span className="truncate">{boot.me.name}</span>
            <Avatar name={boot.me.name} size={36} />
          </Link>
        </div>
      </header>
      <div className="p6-garland relative z-10 mt-1" aria-hidden="true" />
    </>
  );

  // Belum ada tagihan sama sekali: satu ajakan aja, sisanya disembunyiin.
  if (boot.bills.length === 0) {
    return (
      <div>
        {header}
        {festive.active && <StickySanta />}
        <div className="flex flex-col items-center gap-2 px-4 pt-[18dvh] text-center">
          {festive.active ? (
            <TreeTrio className="mb-1 h-16 w-auto" />
          ) : (
            <ReceiptText size={44} strokeWidth={1.5} className="text-muted-foreground" aria-hidden />
          )}
          <h2 className="font-display text-xl font-semibold leading-[26px] tracking-[-0.02em]">Belum ada tagihan.</h2>
          <p className="max-w-[260px] text-[15px] leading-[22px] text-muted-foreground">
            Habis main, foto struknya di sini.
          </p>
          <Button size="lg" className="mt-2.5" onClick={openCatatMenu}>
            Catat tagihan pertama
          </Button>
        </div>
        {musicButton}
      </div>
    );
  }

  return (
    <div className="relative" data-hero-stage>
      {header}

      <div className="mt-4 flex flex-col gap-4 px-4">
        <UnpaidStack unpaid={unpaid} total={boot.unpaidTotal} />

        {/* Piutang: uang orang lain yang belum balik ke lo, dari tagihan yang lo talangin. */}
        <div className="relative z-10 flex min-h-14 items-center gap-3 rounded-2xl border border-border px-4 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block text-base leading-[22px]">Belum balik ke lo</span>
            {fronted > 0 && (
              <span className="block text-xs leading-4 text-muted-foreground">
                dari {fronted} tagihan yang lo talangin
              </span>
            )}
          </span>
          <span className={cn('num text-base font-semibold leading-[22px]', boot.owedToMe > 0 && 'text-success')}>
            {rupiah(boot.owedToMe)}
          </span>
        </div>

        {openBilliard && (
          <Link
            to={`/bills/${openBilliard.id}`}
            className="flex min-h-12 items-center gap-2.5 rounded-2xl border border-border px-4 py-2.5 transition-colors active:bg-card"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium leading-5">Billiard masih jalan</span>
              <span className="block truncate text-xs leading-4 text-muted-foreground">
                {openBilliard.title} · {openBilliard.paidCount}/{openBilliard.participantCount} udah setor
              </span>
            </span>
            <ChevronRight size={18} strokeWidth={1.8} className="shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        )}

        {festive.active && <WinterScene bills={boot.bills} />}
        {festive.active && <StickySanta />}

        <section className="flex flex-col gap-3" aria-labelledby="home-bills">
          <Tabs<FilterKey> value={filter} onValueChange={setFilter} labels={{ scrollLeft: 'Geser filter ke kiri', scrollRight: 'Geser filter ke kanan' }}>
            <TabsList aria-label="Filter tagihan" className="grid h-12 w-full grid-cols-3 gap-0 border border-border p-1">
              {FILTERS.map((entry) => (
                <TabsTrigger key={entry.key} value={entry.key} className="h-[38px] w-full text-[15px]">
                  {entry.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="flex items-center justify-between px-1 text-xs leading-4 text-muted-foreground">
            <h2 id="home-bills" className="font-sans font-medium">
              Tagihan
            </h2>
            <span className="num">{bills.length}</span>
          </div>

          {bills.length === 0 ? (
            <div className="py-6 text-center">
              {festive.active && <TreeTrio className="mx-auto mb-2 h-16 w-auto" />}
              <p className="text-sm font-medium">Belum ada tagihan.</p>
              <p className="mt-1 text-xs text-muted-foreground">Habis main, foto struknya di sini.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border">
              {bills.map((bill) => (
                <BillCard key={bill.id} bill={bill} />
              ))}
            </div>
          )}
        </section>
      </div>
      {musicButton}
    </div>
  );
}
