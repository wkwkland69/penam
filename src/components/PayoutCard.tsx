import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { CopyButton } from '@/components/motion/copy-button';
import { cn } from '@/lib/utils';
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
      <p className="rounded-2xl border border-border px-4 py-3 text-sm text-muted-foreground">
        {isMe ? (
          <Link to="/profile" className="flex min-h-6 items-center font-medium text-foreground underline underline-offset-2">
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

  // Tap di luar tombol diterusin ke tombol Salin.
  function tapRow(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button')) return;
    // Lagi nge-blok nomornya buat salin manual: jangan diganggu.
    if (window.getSelection()?.toString()) return;
    event.currentTarget.querySelector('button')?.click();
  }

  return (
    <div>
      <div
        onClick={tapRow}
        className={cn(
          'flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 transition-colors',
          copied ? 'border-success-bd bg-success-bg' : 'border-border active:bg-card',
        )}
      >
        <span className="max-w-24 shrink-0 truncate rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
          {payout.bank}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'num block break-all text-lg font-semibold leading-6',
              status === 'failed' && 'select-all',
            )}
          >
            {payout.number}
          </span>
          {payout.holder && (
            <span className="block truncate text-[13px] leading-5 text-muted-foreground">a.n. {payout.holder}</span>
          )}
        </span>
        {/* CopyButton cuma kenal navigator.clipboard; copyText di onClick yang megang cadangan + pesan gagalnya. */}
        <CopyButton
          value={payout.number}
          onClick={() => void copy()}
          showLabel
          labels={{ copy: copied ? 'Tersalin' : 'Salin', copied: 'Tersalin' }}
          aria-label={`Salin nomor rekening ${payout.bank} ${payout.number}`}
          className="h-10 shrink-0 border-transparent px-2.5 text-foreground"
        />
      </div>
      <p className="sr-only" role="status">
        {copied ? 'Nomor rekening tersalin' : ''}
      </p>
      {status === 'failed' && (
        <p className="mt-1.5 px-1 text-xs text-danger">
          Ga bisa nyalin otomatis. Tahan atau blok nomornya, terus salin manual.
        </p>
      )}
    </div>
  );
}
