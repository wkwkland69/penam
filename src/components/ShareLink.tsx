import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link2, Loader2, Share2 } from 'lucide-react';
import { BottomSheet } from '@/components/motion/bottom-sheet';
import { Button } from '@/components/motion/button';
import { CopyButton } from '@/components/motion/copy-button';
import { ApiError, api } from '../lib/api';
import { copyText } from '../lib/clipboard';

/** Sheet bawah halaman tagihan: BottomSheet beUI setinggi isinya, plus tombol Tutup. */
export function DetailSheet({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      snapPoints={['auto']}
      title={title}
      description={description}
      labels={{ close: 'Tutup', label: title }}
      className="max-w-md"
    >
      <Button variant="secondary" size="sm" className="absolute right-4 top-7 h-10 px-4" onClick={onClose}>
        Tutup
      </Button>
      <div className="flex flex-col gap-3 pb-[env(safe-area-inset-bottom)] pt-2">{children}</div>
    </BottomSheet>
  );
}

export default function ShareLink({
  billId,
  title,
  open,
  onClose,
}: {
  billId: string;
  title: string;
  open: boolean;
  onClose: () => void;
}) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  async function create() {
    setBusy(true);
    setError('');
    try {
      const { path } = await api.shareBill(billId);
      setUrl(`${window.location.origin}${path}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal bikin link.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    const ok = await copyText(url);
    setCopied(ok);
    setError(ok ? '' : 'Ga bisa nyalin otomatis. Blok link-nya terus salin manual.');
    if (ok) window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <DetailSheet open={open} onClose={onClose} title="Bagikan link">
      {!url ? (
        <Button size="lg" className="w-full" onClick={() => void create()} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />} Bagikan link
        </Button>
      ) : (
        <>
          <div className="flex min-h-12 items-center gap-2 rounded-3xl border border-border py-1.5 pl-4 pr-1.5">
            <span className="num min-w-0 flex-1 select-all break-all text-xs">{url}</span>
            <CopyButton
              value={url}
              onClick={() => void copy()}
              showLabel
              labels={{ copy: copied ? 'Tersalin' : 'Salin', copied: 'Tersalin' }}
              className="h-10 shrink-0 bg-card text-foreground"
            />
          </div>
          {'share' in navigator && (
            <Button
              size="lg"
              className="w-full"
              onClick={() => void navigator.share({ title, url }).catch(() => undefined)}
              aria-label="Kirim link"
            >
              <Share2 size={16} /> Kirim link
            </Button>
          )}
        </>
      )}
      {error && <p className="px-1 text-xs text-danger">{error}</p>}
      <p className="px-4 text-xs leading-[18px] text-muted-foreground">
        Siapa pun yang dapet link bisa lihat total, yang nalangin, dan foto struk di preview.
      </p>
    </DetailSheet>
  );
}
