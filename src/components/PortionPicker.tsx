import { Minus, Plus } from 'lucide-react';
import { rupiah } from '../lib/format';

export interface PortionPerson {
  id: string;
  name: string;
}

export interface PortionTarget {
  key: string;
  label: string;
}

/** Jatah per orang (mis. jumlah botol): harga item dibagi sebanding jatah. */
export default function PortionPicker({
  people,
  value,
  total,
  onChange,
  targets = [],
  selectedTargets = [],
  onToggleTarget,
  onApplyTargets,
}: {
  people: PortionPerson[];
  value: Record<string, number>;
  total: number;
  onChange: (next: Record<string, number>) => void;
  /** Item lain yang bisa diberi jatah yang sama (misal 3 paket bir). */
  targets?: PortionTarget[];
  selectedTargets?: string[];
  onToggleTarget?: (key: string) => void;
  /** Kalau diisi, muncul tombol terapin langsung. Kalau tidak, orang tuanya yang nerapin saat simpan. */
  onApplyTargets?: () => void;
}) {
  const count = (id: string) => value[id] ?? 0;
  const sum = people.reduce((acc, person) => acc + count(person.id), 0);

  function step(id: string, delta: number) {
    const next = Math.min(99, Math.max(0, count(id) + delta));
    const copy = { ...value };
    if (next > 0) copy[id] = next;
    else delete copy[id];
    onChange(copy);
  }

  return (
    <div className="mt-2 rounded-lg bg-paper px-2.5 py-2">
      <p className="text-[0.7rem] text-soft">
        {sum === 0
          ? 'Isi berapa porsi/botol tiap orang. Yang 0 nggak ikut bayar item ini.'
          : `${sum} porsi total · tiap porsi ≈ ${rupiah(Math.round(total / sum))}`}
      </p>
      <ul className="mt-1 divide-y divide-line">
        {people.map((person) => {
          const n = count(person.id);
          return (
            <li key={person.id} className="flex items-center gap-2 py-1.5">
              <span className={`min-w-0 flex-1 truncate text-[0.8rem] ${n ? 'font-semibold' : 'text-soft'}`}>
                {person.name}
              </span>
              {n > 0 && sum > 0 && (
                <span className="num text-[0.68rem] text-soft">
                  {rupiah(Math.round((total * n) / sum))}
                </span>
              )}
              <button
                type="button"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-card disabled:opacity-40"
                onClick={() => step(person.id, -1)}
                disabled={n === 0}
                aria-label={`Kurangi jatah ${person.name}`}
              >
                <Minus size={14} />
              </button>
              <span className="num w-6 text-center text-[0.9rem] font-bold">{n}</span>
              <button
                type="button"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-card"
                onClick={() => step(person.id, 1)}
                aria-label={`Tambah jatah ${person.name}`}
              >
                <Plus size={14} />
              </button>
            </li>
          );
        })}
      </ul>

      {targets.length > 0 && onToggleTarget && (
        <div className="mt-2 border-t border-line pt-2">
          <p className="text-[0.7rem] text-soft">Jatah yang sama juga buat:</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {targets.map((target) => (
              <button
                key={target.key}
                type="button"
                className="chip"
                data-active={selectedTargets.includes(target.key)}
                onClick={() => onToggleTarget(target.key)}
              >
                {target.label}
              </button>
            ))}
          </div>
          {onApplyTargets && (
            <button
              type="button"
              className="btn btn-ghost mt-2 w-full py-1.5 text-[0.72rem]"
              disabled={selectedTargets.length === 0 || sum === 0}
              onClick={onApplyTargets}
            >
              Terapin ke {selectedTargets.length} item
            </button>
          )}
        </div>
      )}
    </div>
  );
}
