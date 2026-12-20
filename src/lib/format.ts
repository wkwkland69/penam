export function rupiah(value: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(value || 0))}`;
}

export function rupiahShort(value: number): string {
  const n = Math.round(value || 0);
  if (n >= 1_000_000) {
    const juta = n / 1_000_000;
    return `Rp ${juta.toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  }
  if (n >= 10_000) {
    const ribu = Math.round(n / 1000);
    return `Rp ${ribu.toLocaleString('id-ID')} rb`;
  }
  return rupiah(n);
}

export function dateLabel(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function dayLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function timeLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(date);
}

export function relativeLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  const minute = 60_000;
  if (diff < minute) return 'baru aja';
  if (diff < 60 * minute) return `${Math.floor(diff / minute)} menit lalu`;
  if (diff < 24 * 60 * minute) return `${Math.floor(diff / (60 * minute))} jam lalu`;
  if (diff < 7 * 24 * 60 * minute) return `${Math.floor(diff / (24 * 60 * minute))} hari lalu`;
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(date);
}

export function minutesLabel(minutes: number): string {
  const total = Math.max(0, Math.round(minutes || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h && m) return `${h} jam ${m} mnt`;
  if (h) return `${h} jam`;
  return `${m} mnt`;
}

export function percent(ratio: number): string {
  if (!ratio) return '0%';
  return `${Math.round(ratio * 100)}%`;
}

const TYPE_LABEL: Record<string, string> = {
  billiard: 'Billiard',
  nongkrong: 'Nongkrong',
  other: 'Lainnya',
};

export function typeLabel(type: string): string {
  return TYPE_LABEL[type] ?? 'Lainnya';
}

const CATEGORY_LABEL: Record<string, string> = {
  table: 'Meja',
  package: 'Paket',
  drink: 'Minuman',
  food: 'Makanan',
  tax: 'Pajak',
  service: 'Service',
  discount: 'Diskon',
  other: 'Lainnya',
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABEL[category] ?? 'Lainnya';
}

const MODE_LABEL: Record<string, string> = {
  table_minutes: 'Porsi jam',
  equal: 'Bagi rata',
  assigned: 'Solo',
  shared: 'Sharing',
  portions: 'Per porsi',
};

export function modeLabel(mode: string): string {
  return MODE_LABEL[mode] ?? 'Bagi rata';
}

export function dayKey(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

export function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 10);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part.charAt(0).toUpperCase()).join('') || '?';
}
