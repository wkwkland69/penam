import type { CSSProperties, ReactNode } from 'react';
import { haptic } from '../lib/haptics';

export type SegmentItem<K extends string> = {
  key: K;
  label: string;
  icon?: ReactNode;
  badge?: ReactNode;
};

/** Pil geser: indikatornya meluncur (sedikit mantul) ke tab yang dipilih. */
export default function SegmentTabs<K extends string>({
  items,
  value,
  onChange,
  className = '',
  compact = false,
}: {
  items: SegmentItem<K>[];
  value: K;
  onChange: (key: K) => void;
  className?: string;
  compact?: boolean;
}) {
  const index = Math.max(0, items.findIndex((item) => item.key === value));
  return (
    <div
      role="tablist"
      className={`seg ${compact ? 'seg-compact' : ''} ${className}`}
      style={{ '--n': items.length, '--i': index } as CSSProperties}
    >
      <span className="seg-ind" aria-hidden />
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active}
            data-active={active}
            className="seg-btn"
            onClick={() => {
              if (active) return;
              haptic('tick');
              onChange(item.key);
            }}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
            {item.badge !== undefined && <span className="seg-badge num">{item.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}
