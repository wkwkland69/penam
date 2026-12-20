import crypto from 'node:crypto';
import type { ScanBillFn } from './ai';
import type { ScanOutput } from '../shared/types';

interface Entry {
  promise: Promise<ScanOutput>;
  expiresAt: number;
}

/**
 * Bungkus scanner supaya hasil scan ga hilang kalau HP dikunci / koneksi putus.
 *
 * - Scan tetap jalan di server walau request dari HP sudah putus.
 * - Foto yang sama (hash isi) yang dikirim lagi — misal tombol "Baca ulang"
 *   setelah buka HP — nunggu scan yang masih jalan, atau langsung dapat hasil
 *   yang sudah jadi, tanpa manggil AI lagi.
 * - Scan yang gagal ga disimpan, jadi "Baca ulang" tetap nyoba ulang.
 */
export function withScanCache(
  scan: ScanBillFn,
  { ttlMs = 60 * 60 * 1000, maxEntries = 100, now = () => Date.now() } = {},
): ScanBillFn {
  const entries = new Map<string, Entry>();

  function prune(): void {
    const t = now();
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= t) entries.delete(key);
    }
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
  }

  return (imageDataUrl: string) => {
    prune();
    const key = crypto.createHash('sha256').update(imageDataUrl).digest('hex');
    const hit = entries.get(key);
    if (hit) return hit.promise;
    const promise = scan(imageDataUrl);
    entries.set(key, { promise, expiresAt: now() + ttlMs });
    promise.catch(() => {
      if (entries.get(key)?.promise === promise) entries.delete(key);
    });
    return promise;
  };
}
