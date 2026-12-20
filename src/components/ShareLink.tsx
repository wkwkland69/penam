import { useState } from 'react';
import { Check, Copy, Link2, Loader2, Share2 } from 'lucide-react';
import { ApiError, api } from '../lib/api';
import { copyText } from '../lib/clipboard';

export default function ShareLink({ billId, title }: { billId: string; title: string }) {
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
    <div className="mx-4 mb-2">
      {!url ? (
        <>
          <button type="button" className="btn btn-ghost w-full py-2 text-xs" onClick={() => void create()} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />} Bagikan link
          </button>
          <p className="mt-1 text-center text-[0.65rem] text-soft">
            Siapa pun yang dapet link bisa lihat total, yang nalangin, dan foto struk di preview.
          </p>
        </>
      ) : (
        <div className="sheet flex items-center gap-2 px-3 py-2">
          <span className="num min-w-0 flex-1 select-all break-all text-[0.75rem] font-semibold">{url}</span>
          <button type="button" className="chip shrink-0" onClick={() => void copy()}>
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Tersalin' : 'Salin'}
          </button>
          {'share' in navigator && (
            <button
              type="button"
              className="chip shrink-0"
              onClick={() => void navigator.share({ title, url }).catch(() => undefined)}
              aria-label="Kirim link"
            >
              <Share2 size={14} />
            </button>
          )}
        </div>
      )}
      {error && <p className="mt-1 text-[0.72rem] text-danger">{error}</p>}
    </div>
  );
}
