import { useState } from 'react';
import { Check, Loader2, LogOut, Moon, Pencil, Sun, SunMoon } from 'lucide-react';
import { useApp } from '../App';
import PageHeader from '../components/PageHeader';
import Avatar from '../components/Avatar';
import PayoutForm from '../components/PayoutForm';
import { ApiError, api } from '../lib/api';
import { rupiah } from '../lib/format';
import { lastSeenLabel } from '../../shared/lastSeen';
import { useFestive } from '../festive/season';
import SegmentTabs from '../components/SegmentTabs';
import { useTheme, type ThemePref } from '../lib/theme';

export default function Profile() {
  const { boot, refresh, logout } = useApp();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(boot.me.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const festive = useFestive();
  const theme = useTheme();

  const myBills = boot.bills.filter((bill) => bill.myStatus !== 'none');

  async function saveName() {
    if (!name.trim() || name.trim() === boot.me.name) {
      setEditing(false);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.renameUser(boot.me.id, name.trim());
      await refresh();
      setEditing(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal ganti nama.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pb-24">
      <PageHeader title="Gue" back={false} />

      <section className="sheet mx-4 px-4 py-3.5">
        <div className="flex items-center gap-3">
          <Avatar name={boot.me.name} size={44} tone="ink" />
          <div className="min-w-0 flex-1">
            {editing ? (
              <input
                className="field text-sm"
                value={name}
                autoFocus
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void saveName();
                }}
              />
            ) : (
              <p className="truncate text-[1.05rem] font-bold">{boot.me.name}</p>
            )}
            <p className="mt-0.5 text-[0.72rem] text-soft">{myBills.length} tagihan</p>
          </div>
          {editing ? (
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-paper"
              onClick={() => void saveName()}
              disabled={busy}
              aria-label="Simpan nama"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={16} />}
            </button>
          ) : (
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center text-soft"
              onClick={() => setEditing(true)}
              aria-label="Ganti nama"
            >
              <Pencil size={15} />
            </button>
          )}
        </div>
        {error && <p className="mt-2 text-[0.72rem] text-danger">{error}</p>}
      </section>

      <div className="sheet mx-4 mt-2 px-3.5">
        <div className="row justify-between border-b border-line">
          <span className="text-[0.8rem] text-soft">Belum lo bayar</span>
          <span className="num text-[0.85rem] font-bold text-danger">
            {rupiah(boot.unpaidTotal)}
          </span>
        </div>
        <div className="row justify-between">
          <span className="text-[0.8rem] text-soft">Ditagih ke lo</span>
          <span className="num text-[0.85rem] font-bold text-ok">{rupiah(boot.owedToMe)}</span>
        </div>
      </div>

      <PayoutForm />

      <section className="sheet mx-4 mt-2 px-4 py-3.5">
        <h2 className="text-[0.95rem] font-bold">Member circle</h2>
        <ul className="mt-1 divide-y divide-line">
          {boot.users.map((user) => (
            <li key={user.id} className="flex items-center gap-2.5 py-2">
              <Avatar name={user.name} size={26} tone={user.id === boot.me.id ? 'accent' : 'soft'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.85rem]">{user.name}</span>
                <span className="block text-[0.68rem] text-soft">
                  {user.id === boot.me.id ? 'lagi online' : `last seen ${lastSeenLabel(user.lastSeenAt)}`}
                </span>
              </span>
              {user.id === boot.me.id && (
                <span className="text-[0.7rem] text-soft">lo</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="sheet mx-4 mt-2 px-4 py-3.5">
        <h2 className="text-[0.95rem] font-bold">Password bareng</h2>
        <p className="mt-1 text-[0.8rem] leading-relaxed text-soft">
          Satu password buat semua. Kalau ada temen baru, kasih tau langsung, jangan disebar ke luar circle.
        </p>
      </section>

      <section className="sheet mx-4 mt-2 px-4 py-3.5">
        <h2 className="text-[0.95rem] font-bold">Tampilan</h2>
        <p className="mt-0.5 text-[0.75rem] text-soft">
          {theme.pref === 'auto'
            ? `Otomatis: gelap jam 18.00–06.00 WIB. Sekarang ${theme.dark ? 'mode malam' : 'mode terang'}.`
            : theme.pref === 'dark'
              ? 'Selalu gelap.'
              : 'Selalu terang.'}
        </p>
        <SegmentTabs<ThemePref>
          className="mt-2.5"
          compact
          items={[
            { key: 'auto', label: 'Otomatis', icon: <SunMoon size={15} /> },
            { key: 'light', label: 'Terang', icon: <Sun size={15} /> },
            { key: 'dark', label: 'Gelap', icon: <Moon size={15} /> },
          ]}
          value={theme.pref}
          onChange={theme.setPref}
        />
      </section>

      {festive.season && (
        <label className="sheet mx-4 mt-2 flex cursor-pointer items-center gap-3 px-4 py-3.5">
          <span className="min-w-0 flex-1">
            <span className="block text-[0.95rem] font-bold">Mode Natal</span>
            <span className="mt-0.5 block text-[0.75rem] text-soft">
              Salju, Santa, sama lampu di tombol. Mati sendiri abis 6 Januari.
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            className="peer sr-only"
            checked={festive.active}
            onChange={(event) => festive.setEnabled(event.target.checked)}
          />
          <span className="relative h-6 w-10 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-ok peer-focus-visible:outline-2 peer-focus-visible:outline-ink after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-card after:shadow after:transition-transform peer-checked:after:translate-x-4" />
        </label>
      )}

      <section className="sheet mx-4 mt-2 px-4 py-3.5">
        <h2 className="text-[0.95rem] font-bold">Aturan main</h2>
        <ul className="mt-1 space-y-1 text-[0.78rem] leading-relaxed text-soft">
          <li>Ga ada admin. Semua bisa bikin, ubah, hapus.</li>
          <li>Tiap perubahan masuk log.</li>
          <li>Tandain lunas tanpa bukti. Jujur aja.</li>
          <li>Tagihan dihapus tetap nyimpen jejak.</li>
        </ul>
      </section>

      <button
        type="button"
        className="btn btn-ghost mx-4 mt-2 w-[calc(100%-2rem)]"
        onClick={() => void logout()}
      >
        <LogOut size={15} /> Keluar
      </button>
    </div>
  );
}
