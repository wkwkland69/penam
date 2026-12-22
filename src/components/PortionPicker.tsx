import {
  AdaptiveStepper,
  AdaptiveStepperDecrement,
  AdaptiveStepperIncrement,
  AdaptiveStepperValue,
} from '@/components/motion/adaptive-stepper';
import { Button } from '@/components/motion/button';
import { cn } from '@/lib/utils';
import Avatar from './Avatar';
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
    <div className="mt-2 space-y-2">
      <ul className="divide-y divide-border rounded-2xl border border-border">
        {people.map((person) => {
          const n = count(person.id);
          return (
            <li key={person.id} className="flex min-h-14 items-center gap-2 py-1.5 pl-3 pr-2">
              <Avatar name={person.name} size={28} tone={n ? 'ink' : 'soft'} />
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate text-sm', n ? 'font-medium' : 'text-muted-foreground')}>
                  {person.name}
                </span>
                {n > 0 && sum > 0 && (
                  <span className="num block truncate text-xs text-muted-foreground">
                    {rupiah(Math.round((total * n) / sum))}
                  </span>
                )}
              </span>
              {/* Stepper beUI ukurannya tetap 216x48; dikecilin dikit (tombol masih 41px) biar nama muat. */}
              <div className="h-[41px] w-[184px] shrink-0">
                <AdaptiveStepper
                  value={n}
                  min={0}
                  max={99}
                  aria-label={`Jatah ${person.name}`}
                  className="origin-top-left scale-[0.85]"
                >
                  <AdaptiveStepperDecrement
                    aria-label={`Kurangi jatah ${person.name}`}
                    onClick={(event) => {
                      event.preventDefault();
                      step(person.id, -1);
                    }}
                  />
                  <AdaptiveStepperValue className="num font-semibold" />
                  <AdaptiveStepperIncrement
                    aria-label={`Tambah jatah ${person.name}`}
                    onClick={(event) => {
                      event.preventDefault();
                      step(person.id, 1);
                    }}
                  />
                </AdaptiveStepper>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="px-1 text-xs leading-4 text-muted-foreground">
        {sum === 0
          ? 'Isi berapa porsi/botol tiap orang. Yang 0 nggak ikut bayar item ini.'
          : `${sum} porsi total · tiap porsi ≈ ${rupiah(Math.round(total / sum))}`}
      </p>

      {targets.length > 0 && onToggleTarget && (
        <div className="rounded-2xl border border-border p-3">
          <p className="text-xs text-muted-foreground">Jatah yang sama juga buat:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {targets.map((target) => {
              const on = selectedTargets.includes(target.key);
              return (
                <Button
                  key={target.key}
                  variant={on ? 'primary' : 'outline'}
                  aria-pressed={on}
                  className="max-w-full px-4"
                  onClick={() => onToggleTarget(target.key)}
                >
                  <span className="truncate">{target.label}</span>
                </Button>
              );
            })}
          </div>
          {onApplyTargets && (
            <Button
              variant="secondary"
              className="mt-2 w-full"
              disabled={selectedTargets.length === 0 || sum === 0}
              onClick={onApplyTargets}
            >
              Terapin ke {selectedTargets.length} item
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
