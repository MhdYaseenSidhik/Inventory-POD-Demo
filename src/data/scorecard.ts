import type { KpiIndex } from './selectors';
import { fiscalYearOf, shiftMonth } from './selectors';
import type { Row } from './types';

export type Status = 'Met' | 'Not met' | 'Simulated' | 'N/A';
export interface ScoreRow {
  no: number; name: string; unit: 'INR' | 'PCT' | 'DAYS' | 'COUNT'; baseline: number | null; baselineNote: string; target: number | null; targetText: string;
  actual: number | null; status: Status; period: string; reason: string; assumed: boolean; smallBase?: string;
}

/** Initiatives net out: HZL-directed increases are removed from inventory, HZL-led decreases are added back (by effective month). */
export function initiativeAdjustment(initiatives: Row[], month: string): number {
  let adj = 0;
  for (const i of initiatives) {
    if (i.effectiveDate.slice(0, 7) > month) continue;
    adj += i.effect === 'INCREASE' ? -i.inventoryValueImpactInr : i.inventoryValueImpactInr;
  }
  return adj;
}

export function priorFyMonths(month: string): string[] {
  const fy = fiscalYearOf(month);
  const cur = Number(fy.slice(2, 6));
  return Array.from({ length: 12 }, (_, i) => { const m = 4 + i; const y = m > 12 ? cur : cur - 1; return `${m > 12 ? y : y}-${String(((m - 1) % 12) + 1).padStart(2, '0')}`; })
    .map((_, i) => { const t = new Date(Date.UTC(cur - 1, 3 + i, 1)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`; });
}

/** Lowest month-end value in the prior fiscal year (KPIs 1-3 baseline). */
export function lowestPriorFy(idx: KpiIndex, plant: string, code: string, month: string): number | null {
  const v = priorFyMonths(month).map((m) => idx.get(plant, code, m)).filter((x): x is number => x != null);
  return v.length ? Math.min(...v) : null;
}

export function avgPriorFy(idx: KpiIndex, plant: string, code: string, month: string): number | null {
  const v = priorFyMonths(month).map((m) => idx.get(plant, code, m)).filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export function quarterMonths(month: string): string[] {
  const m = Number(month.slice(5)); const q0 = Math.floor((m - 1) / 3) * 3 + 1; const y = month.slice(0, 4);
  return [0, 1, 2].map((i) => `${y}-${String(q0 + i).padStart(2, '0')}`);
}

export function met(actual: number | null, target: number | null, lowerIsBetter: boolean): Status {
  if (actual == null || target == null) return 'N/A';
  return (lowerIsBetter ? actual <= target : actual >= target) ? 'Met' : 'Not met';
}

export { shiftMonth };
