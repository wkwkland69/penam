import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type StatusTone = 'success' | 'warning' | 'info' | 'error' | 'neutral';

// Satu warna satu arti: hijau lunas, amber belum, biru nalangin, merah hapus/error, abu sisanya.
const TONE: Record<StatusTone, string> = {
  success: 'border-success-bd bg-success-bg text-success',
  warning: 'border-warning-bd bg-warning-bg text-warning',
  info: 'border-info-bd bg-info-bg text-info',
  error: 'border-error-bd bg-error-bg text-error',
  neutral: 'border-border bg-card text-muted-foreground',
};

const SIZE = {
  sm: 'px-2 py-[3px] text-[11px] leading-4',
  md: 'px-2.5 py-1 text-xs leading-[18px]',
};

/** Badge pil kecil buat status. Sengaja span polos (bukan AnimatedBadge) biar ringan di daftar panjang. */
export default function StatusBadge({
  tone = 'neutral',
  size = 'sm',
  icon,
  className,
  children,
}: {
  tone?: StatusTone;
  size?: keyof typeof SIZE;
  /** Ikon kecil di depan teks, opsional. */
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      data-tone={tone}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border font-medium',
        TONE[tone],
        SIZE[size],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
