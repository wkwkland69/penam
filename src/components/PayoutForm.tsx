import { useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { useApp } from '../App';
import { Button } from '@/components/motion/button';
import { Input } from '@/components/motion/input';
import { toast } from '@/lib/toast';
import { ApiError, api } from '../lib/api';

const BANKS = ['BCA', 'Mandiri', 'BNI', 'BRI', 'BSI', 'CIMB Niaga', 'Jago', 'SeaBank', 'blu', 'DANA', 'GoPay', 'OVO', 'ShopeePay'];

export default function PayoutForm({ onDone }: { onDone?: () => void }) {
  const { boot, refresh } = useApp();
  const saved = boot.me.payout;
  const [bank, setBank] = useState(saved?.bank ?? '');
  const [number, setNumber] = useState(saved?.number ?? '');
  const [holder, setHolder] = useState(saved?.holder ?? '');
  const [busy, setBusy] = useState<'save' | 'clear' | null>(null);
  const [error, setError] = useState('');

  async function send(clearing: boolean) {
    setBusy(clearing ? 'clear' : 'save');
    try {
      const { user } = await api.setPayout(
        boot.me.id,
        clearing ? null : { bank, number, holder: holder.trim() || null },
      );
      setNumber(user.payout?.number ?? '');
      if (clearing) {
        setBank('');
        setHolder('');
      }
      await refresh();
      toast.success(clearing ? 'Rekening dihapus.' : 'Kesimpen.');
      onDone?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal nyimpen rekening.');
    } finally {
      setBusy(null);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    setError('');
    const clearing = !bank && !number.trim();
    if (!clearing && (!bank || !number.trim())) {
      setError('Bank sama nomornya diisi dua-duanya ya.');
      return;
    }
    void send(clearing);
  }

  // Nama bank di luar daftar (kalau pernah keisi) tetap kepilih.
  const options = bank && !BANKS.includes(bank) ? [bank, ...BANKS] : BANKS;

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <div>
        <p id="payout-bank" className="px-1 text-sm font-medium">
          Bank atau e-wallet
        </p>
        <div role="group" aria-labelledby="payout-bank" className="mt-1.5 flex flex-wrap gap-2">
          {options.map((option) => (
            <Button
              key={option}
              variant={bank === option ? 'primary' : 'secondary'}
              aria-pressed={bank === option}
              className="px-4"
              // Tap lagi buat batal milih (sama kayak pilihan kosong "Bank…").
              onClick={() => setBank(bank === option ? '' : option)}
            >
              {option}
            </Button>
          ))}
        </div>
      </div>
      <Input
        label="Nomor rekening / HP"
        value={number}
        onChange={setNumber}
        inputMode="numeric"
        placeholder="nomor rekening / HP"
        aria-label="Nomor rekening"
        classNames={{ input: 'num' }}
      />
      <Input
        label="Atas nama (opsional)"
        value={holder}
        onChange={setHolder}
        maxLength={60}
        placeholder="atas nama (opsional)"
        aria-label="Nama pemilik rekening"
      />
      {error && (
        <p role="alert" className="px-1 text-xs text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy !== null}>
        {busy === 'save' && <Loader2 size={16} className="animate-spin" />} Simpan rekening
      </Button>
      {saved && (
        <Button
          variant="ghost"
          size="lg"
          className="w-full text-danger hover:text-danger"
          disabled={busy !== null}
          onClick={() => {
            setError('');
            void send(true);
          }}
        >
          {busy === 'clear' ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} aria-hidden />}
          Hapus rekening
        </Button>
      )}
    </form>
  );
}
