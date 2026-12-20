import { useEffect, useState } from 'react';
import { ChevronRight, Search, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import Avatar from './Avatar';

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');

/** Pemilih nama di layar login: 3 baris kelihatan, sisanya di-scroll atau dicari. */
export default function NamePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (name: string) => void;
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
    onChange(name);
  }

  if (value) {
    return (
      <div>
        <span className="label">Nama lo</span>
        <div className="sheet flex items-center gap-3 px-3 py-2">
          <Avatar name={value} size={34} tone="accent" />
          <span className="min-w-0 flex-1 truncate text-sm font-bold">{value}</span>
          <button type="button" className="chip" onClick={() => onChange('')}>
            Ganti
          </button>
        </div>
        {/* Biar password manager HP tetap tau username-nya. */}
        <input type="text" name="username" autoComplete="username" value={value} readOnly hidden />
      </div>
    );
  }

  const typed = query.trim().replace(/\s+/g, ' ');
  const matches = (names ?? []).filter((name) => key(name).includes(key(typed)));
  const exact = (names ?? []).find((name) => key(name) === key(typed));

  return (
    <div>
      <label className="block">
        <span className="label">Nama lo</span>
        <span className="relative block">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
          <input
            className="field pl-9"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              const choice = exact ?? (matches.length === 1 ? matches[0] : typed);
              if (choice) pick(choice);
            }}
            placeholder="cari nama lo…"
            maxLength={40}
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="next"
          />
        </span>
      </label>

      <div className="sheet mt-2 overflow-hidden">
        {/* 3,5 baris: setengah baris ke-4 nandain kalau bisa di-scroll. */}
        <ul className="max-h-[10.5rem] divide-y divide-line overflow-y-auto overscroll-contain">
          {matches.map((name) => (
            <li key={name}>
              <button
                type="button"
                className="flex h-12 w-full cursor-pointer items-center gap-3 px-3 text-left active:bg-accent-soft"
                onClick={() => pick(name)}
              >
                <Avatar name={name} size={30} tone="soft" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
                <ChevronRight size={15} className="text-soft" aria-hidden />
              </button>
            </li>
          ))}
          {typed && !exact && names !== null && (
            <li>
              <button
                type="button"
                className="flex h-12 w-full cursor-pointer items-center gap-3 px-3 text-left active:bg-accent-soft"
                onClick={() => pick(typed)}
              >
                <UserPlus size={18} className="mx-1.5 shrink-0 text-soft" />
                <span className="min-w-0 flex-1 truncate text-sm">
                  Pakai nama baru: <b>{typed}</b>
                </span>
              </button>
            </li>
          )}
        </ul>
        {names === null && <p className="px-3 py-3 text-xs text-soft">Ngambil daftar nama…</p>}
        {names?.length === 0 && !typed && (
          <p className="px-3 py-3 text-xs text-soft">Daftar nama kosong. Ketik nama lo di atas.</p>
        )}
      </div>

      {names && names.length > 3 && (
        <p className="mt-1.5 text-[0.7rem] text-soft">
          {typed ? `${matches.length} nama cocok` : `${names.length} nama · scroll atau cari`}
        </p>
      )}
    </div>
  );
}
