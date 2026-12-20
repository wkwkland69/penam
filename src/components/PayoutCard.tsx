import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import type { PayoutAccount } from '../../shared/types';
import { copyText } from '../lib/clipboard';

/** Rekening yang nalangin: seluruh baris bisa diklik/tap buat nyalin nomornya. */
export default function PayoutCard({
  payerName,
  payout,
  isMe,
}: {
  payerName: string;
  payout: PayoutAccount | null;
  isMe: boolean;
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (status !== 'copied') return;
    const timer = window.setTimeout(() => setStatus('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  if (!payout) {
    return (
      <p className="mt-2 text-[0.72rem] text-soft">
        {isMe ? (
          <Link to="/profile" className="font-semibold text-ink underline underline-offset-2">
            Isi nomor rekening lo biar gampang ditransfer
          </Link>
        ) : (
          `${payerName} belum ngisi nomor rekening.`
        )}
      </p>
    );
  }

  const copied = status === 'copied';

  async function copy() {
    setStatus((await copyText(payout!.number)) ? 'copied' : 'failed');
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={`Salin nomor rekening ${payout.bank} ${payout.number}`}
        className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
          copied ? 'border-ok bg-ok/5' : 'border-line bg-paper hover:border-ink active:bg-accent-soft'
        }`}
      >
        <span className="max-w-24 shrink-0 truncate rounded-md bg-ink px-2 py-1 text-[0.7rem] font-bold text-paper">
          {payout.bank}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`num block break-all text-[1.05rem] font-bold leading-tight ${status === 'failed' ? 'select-all' : ''}`}
          >
            {payout.number}
          </span>
          {payout.holder && (
            <span className="block truncate text-[0.7rem] text-soft">a.n. {payout.holder}</span>
          )}
        </span>
        <span
          className={`flex w-12 shrink-0 flex-col items-center gap-0.5 text-[0.65rem] font-semibold ${
            copied ? 'text-ok' : 'text-soft'
          }`}
        >
          {copied ? <Check size={20} /> : <Copy size={20} />}
          {copied ? 'Tersalin' : 'Salin'}
        </span>
      </button>
      <p className="sr-only" role="status">
        {copied ? 'Nomor rekening tersalin' : ''}
      </p>
      {status === 'failed' && (
        <p className="mt-1 text-[0.72rem] text-danger">
          Ga bisa nyalin otomatis. Tahan atau blok nomornya, terus salin manual.
        </p>
      )}
    </div>
  );
}
