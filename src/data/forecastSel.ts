import { applyFilters, type AttrIndex, type FilterKey, type Filters } from './filters';
import { sumByUom } from './selectors';
import { runsOfDates } from './series';
import type { Row } from './types';

export type Basis = 'adjusted' | 'predicted';
export const FC_KEYS: FilterKey[] = ['plant', 'wh', 'cat', 'group', 'material', 'type', 'crit', 'cls'];

/** Horizon totals come from the `totals` rows for that many days (never a single day times a number). Quantities stay per UoM. */
export function horizonTotals(totals: Row[], days: number, f: Filters, idx: AttrIndex): Row[] {
  return applyFilters(totals.filter((t) => t.days === days), f, idx, FC_KEYS);
}

export function totalsBy(rows: Row[], key: 'plantId' | 'materialType' | 'materialGroup' | 'materialId', basis: Basis): { key: string; uom: string; qty: number; series: number }[] {
  const m = new Map<string, { key: string; uom: string; qty: number; series: number }>();
  for (const r of rows) {
    const k = `${r[key]}|${r.uom}`;
    const t = m.get(k) ?? { key: r[key], uom: r.uom, qty: 0, series: 0 };
    t.qty += r[basis] ?? 0; t.series += 1; m.set(k, t);
  }
  return [...m.values()].sort((a, b) => a.uom.localeCompare(b.uom) || b.qty - a.qty);
}

/** Only the Plant filter is set: published plant-level days apply as they are. */
export function onlyPlant(f: Filters): boolean {
  return !f.wh && !f.cat && !f.group && !f.material && !f.type && !f.crit && !f.cls;
}

export interface DayPoint { date: string; value: number }

/** Daily forecast for one UoM, plant sum (All plants = sum of plants within the UoM). */
export function dailyForecast(fc: { byPlantDay: Row[]; rows: Row[] }, f: Filters, idx: AttrIndex, uom: string, days: number, basis: Basis, from: string): DayPoint[] {
  const end = addDays(from, days - 1);
  const acc = new Map<string, number>();
  if (onlyPlant(f)) {
    for (const r of fc.byPlantDay) {
      if (r.uom !== uom || r.date > end || (f.plant && r.plantId !== f.plant)) continue;
      acc.set(r.date, (acc.get(r.date) ?? 0) + (r[basis] ?? 0));
    }
  } else {
    const rows = applyFilters(fc.rows.filter((r) => r.uom === uom && r.date <= end), f, idx, FC_KEYS);
    for (const r of rows) acc.set(r.date, (acc.get(r.date) ?? 0) + (r[basis] ?? 0));
  }
  return [...acc.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, value]) => ({ date, value }));
}

export function addDays(d: string, n: number): string {
  const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10);
}
export function daysInMonth(m: string): number {
  const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm, 0)).getUTCDate();
}

export interface MonthPoint { month: string; qty: number; days: number; partial: boolean }
/** Monthly forecast totals within the horizon; a month with fewer forecast days than calendar days is partial. */
export function monthlyFromDaily(points: DayPoint[]): MonthPoint[] {
  const m = new Map<string, MonthPoint>();
  for (const p of points) {
    const k = p.date.slice(0, 7);
    const t = m.get(k) ?? { month: k, qty: 0, days: 0, partial: false };
    t.qty += p.value; t.days += 1; m.set(k, t);
  }
  const out = [...m.values()]; // days counted per date; one date may appear once per UoM only
  for (const t of out) t.partial = t.days < daysInMonth(t.month);
  return out;
}

/** One series with its band (per material and plant only; bands are never summed). */
export function seriesWithBand(rows: Row[], materialId: string, plantId: string, days: number, from: string) {
  const end = addDays(from, days - 1);
  return rows.filter((r) => r.materialId === materialId && r.plantId === plantId && r.date <= end).sort((a, b) => a.date.localeCompare(b.date));
}

export function shutdownRuns(planned: Row[], plant: string): [string, string][] {
  const dates = planned.filter((p) => !plant || p.plantId === plant).map((p) => p.date as string);
  return runsOfDates(dates);
}

export { sumByUom };
