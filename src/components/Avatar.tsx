import { initials } from '../lib/format';

export default function Avatar({
  name,
  size = 36,
  tone = 'ink',
}: {
  name: string;
  size?: number;
  tone?: 'ink' | 'accent' | 'soft';
}) {
  const palette =
    tone === 'accent'
      ? 'bg-accent text-ink border-accent'
      : tone === 'soft'
        ? 'bg-paper text-soft border-line'
        : 'bg-ink text-paper border-ink';
  return (
    <span
      className={`p6-avatar flex shrink-0 items-center justify-center rounded-full border font-bold ${palette}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}
