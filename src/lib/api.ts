import type {
  ActivityEntry,
  BillDetail,
  BillSummary,
  Bootstrap,
  CreateBillPayload,
  ItemInput,
  PayoutAccount,
  GeoResult,
  ScanData,
  ScanAttempt,
  User,
} from '../../shared/types';

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(options.headers ?? {}),
    },
  });
  const text = await res.text();
  let json: any = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
  }
  if (!res.ok) {
    throw new ApiError(json?.error ?? 'Ada error di server.', res.status, json);
  }
  return json as T;
}

export interface ScanResult {
  data: ScanData;
  model: string | null;
  attempts: ScanAttempt[];
}

export type ScanJobPoll =
  | { status: 'pending' }
  | ({ status: 'done' } & ScanResult)
  | { status: 'failed'; error: string; detail?: string; attempts: ScanAttempt[] };

/** Tunggu sampai `ms` lewat ATAU tab balik kelihatan (HP baru dibuka), mana duluan. */
function waitOrVisible(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', done);
      resolve();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') done();
    };
    const timer = setTimeout(done, ms);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', done);
  });
}

/**
 * Tanya status scan job sampai selesai. Error jaringan (HP dikunci, sinyal
 * putus) ga bikin gagal: tunggu lalu tanya lagi. Scan-nya sendiri jalan di server.
 */
export async function waitForScanJob(
  jobId: string,
  alive: () => boolean,
  { intervalMs = 1500, timeoutMs = 6 * 60 * 1000 } = {},
): Promise<ScanResult | null> {
  const started = Date.now();
  while (alive()) {
    if (Date.now() - started > timeoutMs) {
      throw new ApiError('JARVIS kelamaan. Baca ulang atau isi manual ya.', 504);
    }
    if (document.visibilityState === 'visible') {
      try {
        const poll = await api.scanJob(jobId);
        if (!alive()) return null;
        if (poll.status === 'done') {
          return { data: poll.data, model: poll.model, attempts: poll.attempts };
        }
        if (poll.status === 'failed') throw new ApiError(poll.error, 502, poll);
      } catch (err) {
        // 4xx/5xx dari server = jawaban beneran; selain itu (fetch gagal) coba lagi.
        if (err instanceof ApiError) throw err;
      }
    }
    await waitOrVisible(intervalMs);
  }
  return null;
}

export const api = {
  login(name: string, password: string) {
    return request<{ user: User }>('/api/login', {
      method: 'POST',
      body: JSON.stringify({ name, password }),
    });
  },
  loginNames() {
    return request<{ names: string[] }>('/api/login/names');
  },
  logout() {
    return request<{ ok: true }>('/api/logout', { method: 'POST' });
  },
  me() {
    return request<{ user: User }>('/api/me');
  },
  bootstrap() {
    return request<Bootstrap>('/api/bootstrap');
  },
  users() {
    return request<{ users: User[] }>('/api/users');
  },
  createUser(name: string) {
    return request<{ user: User }>('/api/users', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },
  renameUser(id: string, name: string) {
    return request<{ user: User }>(`/api/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  },
  setPayout(id: string, payout: PayoutAccount | null) {
    return request<{ user: User }>(`/api/users/${id}/payout`, {
      method: 'PUT',
      body: JSON.stringify({ payout }),
    });
  },
  shareBill(id: string) {
    return request<{ path: string }>(`/api/bills/${id}/share`, { method: 'POST' });
  },
  bills() {
    return request<{ bills: BillSummary[] }>('/api/bills');
  },
  bill(id: string) {
    return request<{ bill: BillDetail }>(`/api/bills/${id}`);
  },
  createBill(payload: CreateBillPayload) {
    return request<{ bill: BillDetail }>('/api/bills', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateBill(id: string, patch: Record<string, unknown>) {
    return request<{ bill: BillDetail }>(`/api/bills/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  deleteBill(id: string) {
    return request<{ ok: true }>(`/api/bills/${id}`, { method: 'DELETE' });
  },
  markPaid(billId: string, participantId: string, paid: boolean) {
    return request<{ bill: BillDetail }>(`/api/bills/${billId}/paid`, {
      method: 'POST',
      body: JSON.stringify({ participantId, paid }),
    });
  },
  addParticipant(
    billId: string,
    input: { userId?: string; name?: string; playMinutes?: number },
  ) {
    return request<{ bill: BillDetail }>(`/api/bills/${billId}/participants`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateParticipant(participantId: string, playMinutes: number) {
    return request<{ bill: BillDetail }>(`/api/participants/${participantId}`, {
      method: 'PATCH',
      body: JSON.stringify({ playMinutes }),
    });
  },
  removeParticipant(participantId: string) {
    return request<{ bill: BillDetail }>(`/api/participants/${participantId}`, {
      method: 'DELETE',
    });
  },
  addItem(billId: string, item: ItemInput) {
    return request<{ bill: BillDetail }>(`/api/bills/${billId}/items`, {
      method: 'POST',
      body: JSON.stringify(item),
    });
  },
  updateItem(itemId: string, item: Partial<ItemInput>) {
    return request<{ bill: BillDetail }>(`/api/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(item),
    });
  },
  deleteItem(itemId: string) {
    return request<{ bill: BillDetail }>(`/api/items/${itemId}`, { method: 'DELETE' });
  },
  activity(billId?: string) {
    const query = billId ? `?billId=${encodeURIComponent(billId)}` : '';
    return request<{ activity: ActivityEntry[] }>(`/api/activity${query}`);
  },
  startScan(imageDataUrl: string) {
    return request<{ jobId: string }>('/api/scan/jobs', {
      method: 'POST',
      body: JSON.stringify({ imageDataUrl }),
    });
  },
  scanJob(jobId: string) {
    return request<ScanJobPoll>(`/api/scan/jobs/${encodeURIComponent(jobId)}`);
  },
  geocode(q: string) {
    return request<{ result: GeoResult | null }>(`/api/geocode?q=${encodeURIComponent(q)}`);
  },
  scan(imageDataUrl: string) {
    return request<ScanResult>('/api/scan', {
      method: 'POST',
      body: JSON.stringify({ imageDataUrl }),
    });
  },
};
