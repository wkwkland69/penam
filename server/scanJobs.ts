import crypto from 'node:crypto';
import type { ScanBillFn } from './ai';
import { ScanFailedError } from './ai';
import type { ScanJob } from '../shared/types';

interface Entry {
  job: ScanJob;
  expiresAt: number;
}

/**
 * Scan struk sebagai job di server. HP cuma kirim foto lalu nanya status
 * berkala; kalau HP dikunci / browser di-pause, scan tetap jalan dan hasilnya
 * nunggu sampai HP nanya lagi.
 */
export function createScanJobs(
  scan: ScanBillFn,
  { ttlMs = 60 * 60 * 1000, now = () => Date.now() } = {},
) {
  const jobs = new Map<string, Entry>();

  function prune(): void {
    const t = now();
    for (const [id, entry] of jobs) if (entry.expiresAt <= t) jobs.delete(id);
  }

  function start(imageDataUrl: string, ownerId: string): ScanJob {
    prune();
    const id = crypto.randomUUID();
    const job: ScanJob = { id, status: 'pending', ownerId, createdAt: new Date(now()).toISOString() };
    jobs.set(id, { job, expiresAt: now() + ttlMs });
    scan(imageDataUrl).then(
      (output) => {
        job.status = 'done';
        job.data = output.data;
        job.model = output.model;
        job.attempts = output.attempts;
      },
      (error: unknown) => {
        job.status = 'failed';
        job.error = 'AI lagi ga bisa baca struk. Coba lagi atau isi manual ya.';
        job.detail = error instanceof Error ? error.message : String(error);
        job.attempts = error instanceof ScanFailedError ? error.attempts : [];
        console.warn(`[scan] job ${id} gagal: ${job.detail}`);
      },
    );
    return job;
  }

  function get(id: string): ScanJob | null {
    prune();
    return jobs.get(id)?.job ?? null;
  }

  return { start, get };
}

export type ScanJobs = ReturnType<typeof createScanJobs>;
