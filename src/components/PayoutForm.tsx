import { useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { useApp } from '../App';
import { ApiError, api } from '../lib/api';

const BANKS = ['BCA', 'Mandiri', 'BNI', 'BRI', 'BSI', 'CIMB Niaga', 'Jago', 'SeaBank', 'blu', 'DANA', 'GoPay', 'OVO', 'ShopeePay'];

export default function PayoutForm() {
  const { boot, refresh } = useApp();
  const saved = boot.me.payout;
  const [bank, setBank] = useState(saved?.bank ?? '');
  const [number, setNumber] = useState(saved?.number ?? '');
  const [holder, setHolder] = useState(saved?.holder ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function save(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    const clearing = !bank && !number.trim();
    if (!clearing && (!bank || !number.trim())) {
      setError('Bank sama nomornya diisi dua-duanya ya.');
      return;
    }
    setBusy(true);
    try {
      const { user } = await api.setPayout(
        boot.me.id,
        clearing ? null : { bank, number, holder: holder.trim() || null },
      );
      setNumber(user.payout?.number ?? '');
      if (clearing) setHolder('');
      await refresh();
      setMessage(clearing ? 'Rekening dihapus.' : 'Kesimpen.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal nyimpen rekening.');
    } finally {
      setBusy(false);
    }
  }

  // Nama bank di luar daftar (kalau pernah keisi) tetap kepilih.
  const options = bank && !BANKS.includes(bank) ? [bank, ...BANKS] : BANKS;

  return (
    <form onSubmit={save} className="sheet mx-4 mt-2 px-4 py-3.5">
      <h2 className="text-[0.95rem] font-bold">Rekening gue</h2>
      <p className="mt-0.5 text-[0.72rem] text-soft">Muncul di tagihan yang lo talangin.</p>
      <div className="mt-2 grid grid-cols-[7.5rem_1fr] gap-2">
        <select
          className="field text-sm"
          value={bank}
          onChange={(event) => setBank(event.target.value)}
          aria-label="Bank atau e-wallet"
        >
          <option value="">Bank…</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <input
          className="field num text-sm"
          value={number}
          onChange={(event) => setNumber(event.target.value)}
          inputMode="numeric"
          placeholder="nomor rekening / HP"
          aria-label="Nomor rekening"
        />
      </div>
      <input
        className="field mt-2 text-sm"
        value={holder}
        onChange={(event) => setHolder(event.target.value)}
        maxLength={60}
        placeholder="atas nama (opsional)"
        aria-label="Nama pemilik rekening"
      />
      {error && <p className="mt-2 text-[0.72rem] text-danger">{error}</p>}
      {message && <p className="mt-2 text-[0.72rem] text-ok">{message}</p>}
      <button type="submit" className="btn btn-primary mt-2 w-full py-2 text-xs" disabled={busy}>
        {busy && <Loader2 size={14} className="animate-spin" />} Simpan rekening
      </button>
    </form>
  );
}
