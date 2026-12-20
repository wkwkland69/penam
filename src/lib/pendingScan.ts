import type { BillLocation } from '../../shared/types';

/**
 * Scan yang lagi jalan di server, disimpan di HP. Kalau browser nge-reload tab
 * waktu HP dikunci (iOS suka gitu), halaman Catat tagihan bisa nyambung lagi
 * ke scan yang sama tanpa upload ulang.
 */
export interface PendingScan {
  jobId: string;
  startedAt: number;
  photo: string | null;
  location: BillLocation | null;
}

const KEY = 'penam.pendingScan';
const MAX_AGE_MS = 50 * 60 * 1000; // server nyimpen job 1 jam

export function savePendingScan(scan: PendingScan): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(scan));
  } catch {
    // Kuota penuh (foto kegedean): simpan tanpa foto, scan tetap bisa diambil.
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...scan, photo: null }));
    } catch {
      /* storage mati: ga masalah, polling di tab ini tetap jalan */
    }
  }
}

export function loadPendingScan(): PendingScan | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const scan = JSON.parse(raw) as PendingScan;
    if (!scan?.jobId || Date.now() - scan.startedAt > MAX_AGE_MS) {
      clearPendingScan();
      return null;
    }
    return scan;
  } catch {
    return null;
  }
}

export function clearPendingScan(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* abaikan */
  }
}
