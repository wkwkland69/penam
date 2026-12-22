import { CalendarDays } from 'lucide-react';
import { cn } from '@/lib/utils';
import { dateLabel } from '../lib/format';

export default function DateField({
  value,
  onChange,
  dense = false,
}: {
  value: string;
  onChange: (value: string) => void;
  dense?: boolean;
}) {
  return (
    <span className="relative block">
      {/* Input asli di atas (transparan) biar pemilih tanggal HP tetap jalan; pil di bawahnya cuma tampilan. */}
      <input
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label="Tanggal"
        className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
      />
      <span
        className={cn(
          'flex h-11 items-center justify-between gap-2 rounded-full border border-border-strong px-3.5 text-base',
          'peer-focus-visible:border-foreground/40 peer-focus-visible:ring-2 peer-focus-visible:ring-ring',
          dense && 'h-10 text-sm',
        )}
      >
        <span className={cn('min-w-0 truncate', !value && 'text-muted-foreground')}>
          {value ? dateLabel(value) : 'Pilih tanggal'}
        </span>
        <CalendarDays size={16} className="shrink-0 text-muted-foreground" aria-hidden />
      </span>
    </span>
  );
}
