import { cn } from '@/lib/utils';
import { initials } from '../lib/format';

/** Lingkaran inisial. `ink` = bawaan (kartu bergaris), `accent` = terisi biru, `soft` = teks redup. */
export default function Avatar({
  name,
  size = 36,
  tone = 'ink',
  className,
}: {
  name: string;
  size?: number;
  tone?: 'ink' | 'accent' | 'soft';
  className?: string;
}) {
  const palette =
    tone === 'accent'
      ? 'border-accent bg-accent text-accent-foreground'
      : tone === 'soft'
        ? 'border-border bg-card text-muted-foreground'
        : 'border-border bg-card text-foreground';
  return (
    <span
      className={cn(
        'p6-avatar flex shrink-0 items-center justify-center rounded-full border font-medium',
        palette,
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.38)) }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}
