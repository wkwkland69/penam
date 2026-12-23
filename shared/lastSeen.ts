const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Lewat dari ini ga usah dihitung lagi, cukup "long ago". */
export const LAST_SEEN_LONG_AGO_MS = 14 * DAY;

/** Label "last seen" buat list member: relatif, atau "long ago" kalau lewat 2 minggu / belum pernah. */
export function lastSeenLabel(value: string | null | undefined, now = Date.now()): string {
  if (!value) return 'long ago';
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return 'long ago';
  const diff = Math.max(0, now - time);
  if (diff > LAST_SEEN_LONG_AGO_MS) return 'long ago';
  if (diff < MINUTE) return 'baru aja';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} menit lalu`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} jam lalu`;
  const days = Math.floor(diff / DAY);
  if (days === 1) return 'kemarin';
  if (days < 7) return `${days} hari lalu`;
  return `${Math.floor(days / 7)} minggu lalu`;
}
