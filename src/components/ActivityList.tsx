import type { ActivityEntry } from '../../shared/types';
import { relativeLabel } from '../lib/format';

const ACTION_LABEL: Record<string, string> = {
  create: 'bikin',
  update: 'ubah',
  delete: 'hapus',
  pay: 'bayar',
  unpay: 'batal bayar',
};

export default function ActivityList({ entries }: { entries: ActivityEntry[] }) {
  if (entries.length === 0) {
    return <p className="py-6 text-center text-sm text-soft">Belum ada jejak perubahan.</p>;
  }
  return (
    <ul className="divide-y divide-line">
      {entries.map((entry) => (
        <li key={entry.id} className="py-2.5">
          <p className="text-[0.82rem] leading-snug">
            <span className="font-semibold">{entry.actor.name}</span>{' '}
            <span className="text-soft">{entry.summary}</span>
          </p>
          <p className="mt-0.5 text-[0.7rem] text-soft">
            {ACTION_LABEL[entry.action] ?? entry.action} · {relativeLabel(entry.createdAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}
