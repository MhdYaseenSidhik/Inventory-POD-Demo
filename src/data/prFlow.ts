/** PR flow: Suggested > Under review > Approved / Rejected, with comments and history. Demo only: kept in this browser (Simulated - not connected). */
export type PrStatus = 'Suggested' | 'Under review' | 'Approved' | 'Rejected';
export const PR_STATUSES: PrStatus[] = ['Suggested', 'Under review', 'Approved', 'Rejected'];

export interface PrEvent { at: string; from: PrStatus | null; to: PrStatus; by: string; comment: string }
export interface PrRecord { key: string; status: PrStatus; history: PrEvent[] }
export type PrStore = Record<string, PrRecord>;

const NEXT: Record<PrStatus, PrStatus[]> = {
  Suggested: ['Under review'],
  'Under review': ['Approved', 'Rejected', 'Suggested'],
  Approved: [],
  Rejected: ['Suggested'],
};

export function allowed(from: PrStatus): PrStatus[] { return NEXT[from]; }
export function prKey(r: { materialId?: string; plantId?: string }): string { return `${r.materialId}|${r.plantId}`; }

/** Rejecting needs a comment; every move is recorded. Returns the same store when the move is not allowed. */
export function transition(store: PrStore, key: string, to: PrStatus, by: string, comment: string, now: string): PrStore {
  const cur = store[key]?.status ?? 'Suggested';
  if (!NEXT[cur].includes(to)) return store;
  if (to === 'Rejected' && !comment.trim()) return store;
  const rec: PrRecord = store[key] ?? { key, status: 'Suggested', history: [] };
  return { ...store, [key]: { key, status: to, history: [...rec.history, { at: now, from: cur, to, by, comment: comment.trim() }] } };
}

export function addComment(store: PrStore, key: string, by: string, comment: string, now: string): PrStore {
  if (!comment.trim()) return store;
  const cur = store[key] ?? { key, status: 'Suggested' as PrStatus, history: [] };
  return { ...store, [key]: { ...cur, history: [...cur.history, { at: now, from: cur.status, to: cur.status, by, comment: comment.trim() }] } };
}

export function statusOf(store: PrStore, key: string): PrStatus { return store[key]?.status ?? 'Suggested'; }

const LS = 'hzl-pr-flow';
export function loadStore(): PrStore { try { return JSON.parse(localStorage.getItem(LS) ?? '{}') as PrStore; } catch { return {}; } }
export function saveStore(s: PrStore): void { try { localStorage.setItem(LS, JSON.stringify(s)); } catch { /* ignore */ } }
