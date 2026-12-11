import type { Row } from './types';
import { fiscalYearOf, quarterOf } from './selectors';

export type Measure = 'consumption' | 'pr' | 'po' | 'gr';
export type Grain = 'month' | 'quarter' | 'fytd';
export type GroupBy = 'plant' | 'category' | 'group' | 'type';

export const MEASURES: { v: Measure; t: string; src: string }[] = [
  { v: 'consumption', t: 'Consumption', src: 'budgets.json' }, { v: 'pr', t: 'PR', src: 'budgets.json' },
  { v: 'po', t: 'PO', src: 'plan_vs_actual.json' }, { v: 'gr', t: 'GR', src: 'plan_vs_actual.json' },
];

export interface Line { month: string; plantId: string; materialGroup: string; materialType: string; budget: number; actual: number; shutdownDriven?: boolean }

/** Normalise budgets.json (consumption, PR) and plan_vs_actual.json (PO, GR) rows into plan-versus-actual lines. */
export function toLines(measure: Measure, budgets: Row[], plan: Row[]): Line[] {
  if (measure === 'consumption' || measure === 'pr') {
    const [b, a] = measure === 'consumption' ? ['consumptionBudgetInr', 'actualConsumptionInr'] : ['prBudgetInr', 'actualPrInr'];
    return budgets.map((r) => ({ month: r.month, plantId: r.plantId, materialGroup: r.materialGroup, materialType: r.materialType, budget: r[b], actual: r[a] }));
  }
  const a = measure === 'po' ? 'actualPoValueInr' : 'actualGrValueInr';
  return plan.map((r) => ({ month: r.month, plantId: r.plantId, materialGroup: r.materialGroup, materialType: r.materialType, budget: r.planValueInr, actual: r[a], shutdownDriven: !!r.shutdownDriven }));
}

/** Months of a calendar year, optionally limited to fiscal-year-to-date (Apr of the FY that contains Dec of that year, to Dec). */
export function monthsFor(cy: number, grain: Grain): (m: string) => boolean {
  if (grain !== 'fytd') return (m) => m.startsWith(`${cy}-`);
  const fy = fiscalYearOf(`${cy}-12`);
  return (m) => m <= `${cy}-12` && fiscalYearOf(m) === fy;
}

export interface Bucket { key: string; budget: number; actual: number; variance: number; variancePct: number | null }

/** Variance = Plan - Budget minus actual (positive = under plan*). */
export function bucket(lines: Line[], keyOf: (l: Line) => string): Bucket[] {
  const m = new Map<string, Bucket>();
  for (const l of lines) {
    const k = keyOf(l); const t = m.get(k) ?? { key: k, budget: 0, actual: 0, variance: 0, variancePct: null };
    t.budget += l.budget; t.actual += l.actual; m.set(k, t);
  }
  return [...m.values()].map((t) => ({ ...t, variance: t.budget - t.actual, variancePct: t.budget ? ((t.budget - t.actual) / t.budget) * 100 : null })).sort((a, b) => a.key.localeCompare(b.key));
}

export function periodKey(grain: Grain): (l: Line) => string {
  if (grain === 'quarter') return (l) => quarterOf(l.month);
  if (grain === 'fytd') return () => 'FYTD';
  return (l) => l.month;
}

export function dimKey(by: GroupBy, catOf: (g: string) => string): (l: Line) => string {
  if (by === 'plant') return (l) => l.plantId;
  if (by === 'category') return (l) => catOf(l.materialGroup);
  if (by === 'group') return (l) => l.materialGroup;
  return (l) => l.materialType;
}

export interface Driver { month: string; plantId: string; materialGroup: string; materialType: string; variance: number; budget: number; actual: number; shutdownDriven?: boolean; explanation: string }

/** Largest absolute variances with a factual explanation from the data (no invented causes). */
export function topVariances(lines: Line[], n = 5): Driver[] {
  const agg = new Map<string, Line>();
  for (const l of lines) {
    const k = `${l.month}|${l.plantId}|${l.materialGroup}|${l.materialType}`; const t = agg.get(k);
    if (t) { t.budget += l.budget; t.actual += l.actual; t.shutdownDriven = t.shutdownDriven || l.shutdownDriven; } else agg.set(k, { ...l });
  }
  return [...agg.values()].map((l) => ({ ...l, variance: l.budget - l.actual })).sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance)).slice(0, n).map((l) => {
    const over = l.variance < 0; const pct = l.budget ? Math.abs(l.variance / l.budget) * 100 : null;
    return { ...l, explanation: `${over ? 'Over' : 'Under'} plan by ${pct == null ? 'n/a' : pct.toFixed(0) + '%'} in ${l.materialGroup} (${l.materialType}) at ${l.plantId}, ${l.month}${l.shutdownDriven ? '; shutdown-driven month' : ''}. The source holds no cause code: the driver shown is the group, plant and month.` };
  });
}
