import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { Camera, ChevronRight, Music, PencilLine, Square } from 'lucide-react';
import { useApp } from '../App';
import Avatar from '../components/Avatar';
import BillCard from '../components/BillCard';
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
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('all');

  const bills = useMemo(
    () => (filter === 'all' ? boot.bills : boot.bills.filter((bill) => bill.type === filter)),
    [boot.bills, filter],
  );
  const openBilliard = boot.bills.find((bill) => bill.type === 'billiard' && bill.status === 'open');
  const unpaidCount = boot.bills.filter((bill) => bill.myStatus === 'unpaid').length;

  return (
    <div className="pb-24">
      <header className="safe-top flex items-center justify-between px-4 pb-2 pt-3">
        <div className="flex items-baseline gap-2">
          <span className="num text-xl font-black tracking-tighter">P6</span>
          <span className="text-[0.72rem] text-soft">split bill</span>
        </div>
        <Link to="/profile" aria-label="Profil">
          <Avatar name={boot.me.name} size={32} tone="ink" />
        </Link>
      </header>
      <div className="p6-garland mb-1" aria-hidden="true" />

      <div className="space-y-2 px-4">
        {festive.active && <WinterScene bills={boot.bills} />}
        {festive.active && <StickySanta />}
        {openBilliard && (
          <Link
            to={`/bills/${openBilliard.id}`}
            className="sheet flex items-center gap-2 px-3 py-2.5"
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ok" />
            <span className="min-w-0 flex-1 truncate text-[0.78rem] font-semibold">
              Meja jalan: {openBilliard.title}
            </span>
            <span className="num shrink-0 text-[0.72rem] text-soft">
              {openBilliard.paidCount}/{openBilliard.participantCount} setor
            </span>
            <ChevronRight size={14} className="shrink-0 text-soft" />
          </Link>
        )}

        <div className="flex gap-2">
          <Link to="/bills/new" className="btn btn-primary flex-1 py-3">
            <Camera size={17} />
            Scan struk
          </Link>
          <Link to="/bills/new?manual=1" className="btn btn-ghost shrink-0">
            <PencilLine size={15} />
            Manual
          </Link>
        </div>

        <div className="sheet px-3.5">
          <div className="row justify-between border-b border-line">
            <span className="text-[0.8rem] text-soft">
              Belum lo bayar{unpaidCount > 0 ? ` · ${unpaidCount} tagihan` : ''}
            </span>
            <span className="num text-[0.85rem] font-bold text-danger">
              {rupiah(boot.unpaidTotal)}
            </span>
          </div>
          <div className="row justify-between">
            <span className="text-[0.8rem] text-soft">Ditagih ke lo</span>
            <span className="num text-[0.85rem] font-bold text-ok">{rupiah(boot.owedToMe)}</span>
          </div>
        </div>
      </div>

      <section className="mt-6">
        <h2 className="px-4 text-[0.95rem] font-bold">Tagihan</h2>
        <div className="mt-1 flex gap-4 border-b border-line px-4">
          {FILTERS.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => setFilter(entry.key)}
              className={`-mb-px border-b-2 pb-1.5 text-[0.78rem] ${
                filter === entry.key
                  ? 'p6-candy-border border-ink font-semibold text-ink'
                  : 'border-transparent text-soft'
              }`}
            >
              {entry.label}
            </button>
          ))}
          <span className="num ml-auto pb-1.5 text-[0.7rem] text-soft">{bills.length}</span>
        </div>

        <div className="mx-4 divide-y divide-line">
          {bills.length === 0 ? (
            <div className="py-8 text-center">
              {festive.active && <TreeTrio className="mx-auto mb-2 h-16 w-auto" />}
              <p className="text-sm font-semibold">Belum ada tagihan.</p>
              <p className="mt-1 text-xs text-soft">Habis main, foto struknya di sini.</p>
            </div>
          ) : (
            bills.map((bill) => <BillCard key={bill.id} bill={bill} />)
          )}
        </div>
      </section>
      {festive.active &&
        createPortal(
            <button
              type="button"
              className="p6-mute"
              onClick={(event) => void toggleSong(event)}
              aria-pressed={song === 'playing' || song === 'loading'}
              aria-label={song === 'playing' || song === 'loading' ? 'Stop lagu Natal' : 'Puter lagu Natal'}
              title={song === 'playing' || song === 'loading' ? 'Stop lagu' : 'Puter lagu'}
            >
              {song === 'playing' || song === 'loading' ? <Square size={16} fill="currentColor" /> : <Music size={20} />}
            </button>,
          document.body,
        )}
    </div>
  );
}
