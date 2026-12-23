import { useEffect, useState } from 'react';
import { History, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ActivityEntry, AuditAction } from '../../shared/types';
import { useApp } from '../App';
import ActivityList from '../components/ActivityList';
import Avatar from '../components/Avatar';
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs';
import { api } from '../lib/api';
import { dayKey, dayLabel, todayIso } from '../lib/format';
import { TreeTrio } from '../festive/Ornaments';

const FILTERS = [
  { key: 'all', label: 'Semua', actions: null },
  { key: 'pay', label: 'Bayar', actions: ['pay', 'unpay'] },
  { key: 'create', label: 'Bikin', actions: ['create'] },
  { key: 'update', label: 'Ubah', actions: ['update'] },
  { key: 'delete', label: 'Hapus', actions: ['delete'] },
] as const satisfies readonly { key: string; label: string; actions: readonly AuditAction[] | null }[];
type FilterKey = (typeof FILTERS)[number]['key'];

export default function ActivityPage() {
  const { boot, tick } = useApp();
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>('all');

  useEffect(() => {
    let alive = true;
    api
      .activity()
      .then((res) => {
        if (alive) setEntries(res.activity);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [tick]);

  const actions: readonly AuditAction[] | null = FILTERS.find((item) => item.key === filter)!.actions;
  const shown = actions ? entries.filter((entry) => actions.includes(entry.action)) : entries;

  const groups = new Map<string, ActivityEntry[]>();
  for (const entry of shown) {
    const key = dayKey(entry.createdAt);
    const list = groups.get(key) ?? [];
    list.push(entry);
    groups.set(key, list);
  }

  return (
    <div className="pb-28">
      {/* Kepala halaman sama polanya kayak Beranda: judul gede kiri, pil nama kanan. */}
      <header className="safe-top sticky top-0 z-20 flow-root bg-background px-4">
        <div className="mt-3 flex min-h-14 items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[32px] font-semibold leading-9 tracking-[-0.02em]">Log</h1>
            <p className="truncate text-xs leading-4 text-muted-foreground">Siapa ngubah apa</p>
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

      <div className="mt-3 px-4">
        <Tabs<FilterKey>
          value={filter}
          onValueChange={setFilter}
          labels={{ scrollLeft: 'Geser filter ke kiri', scrollRight: 'Geser filter ke kanan' }}
        >
          <TabsList aria-label="Filter log" className="grid h-12 w-full grid-cols-5 gap-0 border border-border p-1">
            {FILTERS.map((item) => (
              <TabsTrigger key={item.key} value={item.key} className="h-[38px] w-full px-1 text-[15px]">
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {loading ? (
          <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" /> Ambil log…
          </p>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center py-14 text-center">
            <TreeTrio className="p6-only mb-2 h-16 w-auto" />
            <History size={40} strokeWidth={1.5} className="mb-3 text-muted-foreground" aria-hidden />
            <p className="text-sm font-medium">Belum ada log.</p>
            <p className="mt-1 text-xs leading-4 text-muted-foreground">
              {entries.length === 0 ? 'Tiap perubahan bakal nongol di sini.' : 'Coba pilih filter lain.'}
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {[...groups.entries()].map(([date, list]) => (
              <section key={date}>
                <h2 className="mb-1 px-4 font-sans text-[13px] font-normal leading-[18px] text-muted-foreground">
                  {date === todayIso() ? 'Hari ini' : dayLabel(`${date}T00:00:00`)}
                </h2>
                <ActivityList entries={list} variant="timeline" />
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
