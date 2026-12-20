import { CalendarDays } from 'lucide-react';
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
      <span className={`field flex items-center justify-between gap-2 ${dense ? 'py-2 text-sm' : ''}`}>
        <span className={`min-w-0 truncate ${value ? '' : 'text-[#a39a86]'}`}>
          {value ? dateLabel(value) : 'Pilih tanggal'}
        </span>
        <CalendarDays size={16} className="shrink-0 text-soft" />
      </span>
      <input
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label="Tanggal"
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </span>
  );
}
