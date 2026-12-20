import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { ActivityEntry } from '../../shared/types';
import { useApp } from '../App';
import PageHeader from '../components/PageHeader';
import ActivityList from '../components/ActivityList';
import { api } from '../lib/api';
import { dayKey, dayLabel } from '../lib/format';
import { TreeTrio } from '../festive/Ornaments';

export default function ActivityPage() {
  const { tick } = useApp();
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);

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

  const groups = new Map<string, ActivityEntry[]>();
  for (const entry of entries) {
    const key = dayKey(entry.createdAt);
    const list = groups.get(key) ?? [];
    list.push(entry);
    groups.set(key, list);
  }

  return (
    <div className="pb-24">
      <PageHeader title="Log" subtitle="Siapa ngubah apa" />
      {loading ? (
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-soft">
          <Loader2 size={16} className="animate-spin" /> Ambil log…
        </p>
      ) : entries.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-soft">
          <TreeTrio className="p6-only mx-auto mb-2 h-16 w-auto" />
          Belum ada log.
        </div>
      ) : (
        <div className="space-y-5 px-4">
          {[...groups.entries()].map(([date, list]) => (
            <section key={date}>
              <h2 className="mb-1 text-[0.7rem] font-semibold text-soft">
                {dayLabel(`${date}T00:00:00`)}
              </h2>
              <div className="sheet px-3.5">
                <ActivityList entries={list} />
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
