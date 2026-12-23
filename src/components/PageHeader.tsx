import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

/**
 * Header halaman dorong: tombol balik bulat di kiri, judul dua baris di tengah,
 * slot opsional di kanan. `onBack` buat halaman yang "balik"-nya bukan riwayat browser.
 * `below`: isi di bawah judul yang ikut nempel (mis. garis progres langkah).
 */
export default function PageHeader({
  title,
  subtitle,
  right,
  below,
  back = true,
  onBack,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  below?: ReactNode;
  back?: boolean;
  onBack?: () => void;
}) {
  const navigate = useNavigate();
  return (
    <>
      {/* Nempel di atas kayak header app, isi halaman lewat di bawahnya. */}
      <header className="safe-top sticky top-0 z-20 flow-root bg-background px-4">
        <div className="relative mt-3 flex h-11 items-center justify-between gap-2">
          {back ? (
            <button
              type="button"
              onClick={() => (onBack ? onBack() : navigate(-1))}
              className="press relative z-10 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border-strong bg-card text-foreground"
              aria-label="Balik"
            >
              <ChevronLeft size={22} aria-hidden />
            </button>
          ) : (
            <span className="h-11 w-11 shrink-0" aria-hidden />
          )}
          {/* Judul di tengah layar, bukan di tengah sisa ruang, jadi ga geser kalau slot kanan kosong. */}
          <div className="pointer-events-none absolute inset-x-14 flex flex-col items-center text-center">
            <h1 className="max-w-full truncate font-display text-[17px] font-semibold leading-[22px] tracking-[-0.01em]">
              {title}
            </h1>
            {subtitle && (
              <p className="max-w-full truncate text-xs leading-4 text-muted-foreground">{subtitle}</p>
            )}
          </div>
          <div className="relative z-10 flex min-w-11 shrink-0 items-center justify-end gap-1.5">{right}</div>
        </div>
        {below}
      </header>
      <div className="p6-garland" aria-hidden="true" />
    </>
  );
}
