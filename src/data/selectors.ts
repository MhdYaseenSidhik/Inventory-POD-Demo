import type { Direction, KpiCatalogItem, KpiRow, Material, Row, Tone } from './types';

/** Sum a numeric field. */
export function sum(rows: Row[], field: string): number {
  let t = 0;
  for (const r of rows) { const v = r[field]; if (typeof v === 'number') t += v; }
  return t;
}

/** Quantities are summed per UoM only; never across UoM. */
export function sumByUom(rows: Row[], field: string, uomField = 'uom'): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) { const v = r[field]; if (typeof v === 'number') out[r[uomField]] = (out[r[uomField]] ?? 0) + v; }
  return out;
}

export function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) { const k = key(r); const a = m.get(k); if (a) a.push(r); else m.set(k, [r]); }
  return m;
}

/** Colour a change against the KPI direction: neutral is never good or bad. */
export function toneFor(direction: Direction, delta: number | null | undefined): Tone {
  if (delta == null || delta === 0 || direction === 'neutral') return 'neutral';
  if (direction === 'lower_is_better') return delta < 0 ? 'good' : 'bad';
  return delta > 0 ? 'good' : 'bad';
}

export function shiftMonth(m: string, delta: number): string {
  const [y, mm] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mm - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export interface KpiSnapshot {
  code: string; month: string; value: number | null; prior: number | null; yearAgo: number | null;
  deltaMoM: number | null; deltaYoY: number | null; pctMoM: number | null; series: { month: string; value: number | null }[];
}

export class KpiIndex {
  private m = new Map<string, number | null>();
  months: string[];
  constructor(rows: KpiRow[]) {
    const ms = new Set<string>();
    for (const r of rows) { this.m.set(`${r.plantId}|${r.kpiCode}|${r.month}`, r.value); ms.add(r.month); }
    this.months = [...ms].sort();
  }
  get(plant: string, code: string, month: string): number | null {
    return this.m.get(`${plant}|${code}|${month}`) ?? null;
  }
  latestMonth(): string { return this.months[this.months.length - 1]; }
  /** plantId is a real plant or ALL_PLANTS (the portfolio row from the source; never summed here). */
  snapshot(plant: string, code: string, month = this.latestMonth()): KpiSnapshot {
    const value = this.get(plant, code, month);
    const prior = this.get(plant, code, shiftMonth(month, -1));
    const yearAgo = this.get(plant, code, shiftMonth(month, -12));
    const d = (a: number | null, b: number | null) => (a != null && b != null ? a - b : null);
    const series = this.months.filter((x) => x <= month).map((x) => ({ month: x, value: this.get(plant, code, x) }));
    return { code, month, value, prior, yearAgo, deltaMoM: d(value, prior), deltaYoY: d(value, yearAgo),
      pctMoM: value != null && prior ? ((value - prior) / Math.abs(prior)) * 100 : null, series };
  }
}

export function kpiValueText(item: KpiCatalogItem, v: number | null, fmt: { inr: (n: number | null) => string; pct: (n: number | null) => string; num: (n: number | null, d?: number) => string }): string {
  if (v == null) return '–';
  if (item.uom === 'INR') return fmt.inr(v);
  if (item.uom === 'PCT') return fmt.pct(v);
  if (item.uom === 'DAYS') return `${fmt.num(v, 1)} days`;
  if (item.uom === 'RATIO') return `${fmt.num(v, 2)}×`;
  return fmt.num(v, 0);
}

export interface StockTiles {
  lines: number; grossValueInr: number; grossQtyByUom: Record<string, number>;
  valueByClass: Record<string, number>; itemsByClass: Record<string, number>;
  criticalShortage: number; understock: number; overstock: number; excessValueInr: number;
  vitalBelowSs: number; doh180: number; t12mValueInr: number; turnover: number | null;
}

/** Stock position for the selected rows (stock lines only; no-stock materials are not in any total). */
export function stockTiles(materials: Material[]): StockTiles {
  const rows = materials.filter((m) => m.stockLine);
  const valueByClass: Record<string, number> = {}; const itemsByClass: Record<string, number> = {};
  let gross = 0; let excess = 0; let t12 = 0; let cs = 0; let us = 0; let os = 0; let vital = 0; let d180 = 0;
  for (const m of rows) {
    const v = m.valueInr ?? 0; gross += v; excess += m.excessValueInr ?? 0;
    valueByClass[m.movementClass] = (valueByClass[m.movementClass] ?? 0) + v;
    itemsByClass[m.movementClass] = (itemsByClass[m.movementClass] ?? 0) + 1;
    if (m.inventoryStatus === 'CRITICAL_SHORTAGE') cs++;
    if (m.inventoryStatus === 'UNDERSTOCK') us++;
    if (m.inventoryStatus === 'OVERSTOCK') os++;
    if (m.criticality === 'VITAL' && m.availableQty != null && m.safetyStockQty != null && m.availableQty < m.safetyStockQty) vital++;
    if ((m.daysOnHand ?? 0) > 180) d180++;
    if (m.availableQty && m.valueInr != null && m.trailing12mDemandQty != null) t12 += (m.valueInr / m.availableQty) * m.trailing12mDemandQty;
  }
  return { lines: rows.length, grossValueInr: gross, grossQtyByUom: sumByUom(rows, 'availableQty'), valueByClass, itemsByClass,
    criticalShortage: cs, understock: us, overstock: os, excessValueInr: excess, vitalBelowSs: vital, doh180: d180,
    t12mValueInr: t12, turnover: gross > 0 ? t12 / gross : null };
}

/** Fiscal year label for a month (FY Apr-Mar): 2025-10 -> FY2025-26. */
export function fiscalYearOf(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const s = m >= 4 ? y : y - 1;
  return `FY${s}-${String((s + 1) % 100).padStart(2, '0')}`;
}
export function quarterOf(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${y}-Q${Math.floor((m - 1) / 3) + 1}`;
}
export function inMonthRange(month: string, from: string, to: string): boolean {
  return (!from || month >= from) && (!to || month <= to);
}
