import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, Search, UserPlus } from 'lucide-react';
import { Input } from '@/components/motion/input';
import { api } from '../lib/api';
import Avatar from './Avatar';
import PageHeader from './PageHeader';

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');

const ROW =
  'group relative flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors active:bg-card';

/**
 * Layar pilih nama di login: cari, pilih dari daftar, atau pakai nama baru.
 * `value` = nama yang lagi kepilih (dapat centang). `onBack` ada kalau layar ini dibuka
 * dari "Ganti nama"; tanpa itu (pertama kali) ga ada tombol balik.
 */
export default function NamePicker({
  value,
  onPick,
  onBack,
  intro,
}: {
  value: string;
  onPick: (name: string) => void;
  onBack?: () => void;
  /** Teks kecil di bawah header, buat yang baru pertama buka. */
  intro?: ReactNode;
}) {
  const [names, setNames] = useState<string[] | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    api
      .loginNames()
      .then((data) => alive && setNames(data.names))
      .catch(() => alive && setNames([]));
    return () => {
      alive = false;
    };
  }, []);

  function pick(name: string) {
    setQuery('');
    onPick(name);
  }

  const typed = query.trim().replace(/\s+/g, ' ');
  const matches = (names ?? []).filter((name) => key(name).includes(key(typed)));
  const exact = (names ?? []).find((name) => key(name) === key(typed));
  const showNew = Boolean(typed) && !exact && names !== null;

  return (
    <div className="mx-auto w-full max-w-md pb-8">
      <PageHeader title="Nama lo" back={Boolean(onBack)} onBack={onBack} />
      <div className="flex flex-col gap-4 px-4 pt-4">
        {intro && <p className="text-center text-sm leading-5 text-muted-foreground">{intro}</p>}

        <Input
          type="search"
          value={query}
          onChange={setQuery}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            const choice = exact ?? (matches.length === 1 ? matches[0] : typed);
            if (choice) pick(choice);
          }}
          leftIcon={<Search aria-hidden />}
          aria-label="Nama lo"
          placeholder="cari nama lo…"
          maxLength={40}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="next"
          classNames={{ field: 'h-12 border-border-strong', leftIcon: 'left-4', input: 'pl-11' }}
        />

        <div className="overflow-hidden rounded-2xl border border-border">
          {(matches.length > 0 || showNew) && (
            <ul className="max-h-[min(60dvh,26rem)] overflow-y-auto overscroll-contain">
              {matches.map((name) => {
                const selected = Boolean(value) && key(name) === key(value);
                return (
                  <li key={name}>
                    <button type="button" className={ROW} aria-pressed={selected} onClick={() => pick(name)}>
                      <span
                        className="pointer-events-none absolute left-[64px] right-0 top-0 h-px bg-border [li:first-child_&]:hidden"
                        aria-hidden
                      />
                      <Avatar name={name} size={36} />
                      <span className="min-w-0 flex-1 truncate text-base leading-[22px]">{name}</span>
                      {selected && <Check size={18} strokeWidth={2} className="shrink-0 text-foreground" aria-hidden />}
                    </button>
                  </li>
                );
              })}
              {showNew && (
                <li>
                  <button type="button" className={ROW} onClick={() => pick(typed)}>
                    <span
                      className="pointer-events-none absolute left-[64px] right-0 top-0 h-px bg-border [li:first-child_&]:hidden"
                      aria-hidden
                    />
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
                      <UserPlus size={18} strokeWidth={1.8} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-base leading-[22px]">
                      Pakai nama baru: <b className="font-semibold">{typed}</b>
                    </span>
                  </button>
                </li>
              )}
            </ul>
          )}
          {names === null && <p className="px-4 py-4 text-sm text-muted-foreground">Ngambil daftar nama…</p>}
          {names?.length === 0 && !typed && (
            <p className="px-4 py-4 text-sm text-muted-foreground">Daftar nama kosong. Ketik nama lo di atas.</p>
          )}
        </div>

        <div className="px-4 text-[13px] leading-5 text-muted-foreground">
          {names && names.length > 7 && (
            <p className="mb-1.5">
              {typed ? `${matches.length} nama cocok` : `${names.length} nama · scroll atau cari`}
            </p>
          )}
          <p>Belum ada di daftar? Ketik namanya, akun langsung kebikin. Password-nya satu buat semua.</p>
        </div>
      </div>
    </div>
  );
}
