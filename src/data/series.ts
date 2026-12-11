import type { Row } from './types';

/** Moving average over `n` trailing days (shorter at the start of the series). */
export function movingAverage(values: number[], n: number): number[] {
  const out: number[] = []; let acc = 0;
  for (let i = 0; i < values.length; i++) {
    acc += values[i];
    if (i >= n) acc -= values[i - n];
    out.push(acc / Math.min(i + 1, n));
  }
  return out;
}

/** Group daily rows [plant, material, uom, date, qty] into per-plant daily sums for ONE uom (never across UoM). */
export function dailyByPlant(rows: [string, string, string, string, number][], uom: string, keep: (plant: string, material: string) => boolean): { dates: string[]; byPlant: Map<string, number[]> } {
  const dates: string[] = []; const idx = new Map<string, number>();
  for (const r of rows) { if (r[2] === uom && !idx.has(r[3])) { idx.set(r[3], 0); dates.push(r[3]); } }
  dates.sort(); dates.forEach((d, i) => idx.set(d, i));
  const byPlant = new Map<string, number[]>();
  for (const [p, m, u, d, q] of rows) {
    if (u !== uom || !keep(p, m)) continue;
    let a = byPlant.get(p); if (!a) { a = new Array(dates.length).fill(0); byPlant.set(p, a); }
    a[idx.get(d)!] += q;
  }
  return { dates, byPlant };
}

export function sumArrays(arrs: number[][], len: number): number[] {
  const out = new Array(len).fill(0);
  for (const a of arrs) for (let i = 0; i < len; i++) out[i] += a[i] ?? 0;
  return out;
}

export function monthOf(date: string): string { return date.slice(0, 7); }

export function monthlyTotals(dates: string[], values: number[]): { month: string; total: number }[] {
  const m = new Map<string, number>();
  dates.forEach((d, i) => m.set(monthOf(d), (m.get(monthOf(d)) ?? 0) + values[i]));
  return [...m.entries()].map(([month, total]) => ({ month, total }));
}

/** Shutdown windows as [start,end] pairs for the given plants (All plants = union). */
export function shutdownWindows(shutdowns: Row[], plants: string[]): [string, string][] {
  const w = shutdowns.filter((s) => plants.includes(s.plantId)).map((s) => [s.startDate, s.endDate] as [string, string]);
  return w.sort((a, b) => a[0].localeCompare(b[0]));
}

/** Turn a sorted list of dates into contiguous [start,end] runs. */
export function runsOfDates(dates: string[]): [string, string][] {
  const out: [string, string][] = []; const s = [...new Set(dates)].sort();
  let start = ''; let prev = '';
  const next = (d: string) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
  for (const d of s) {
    if (!start) { start = d; prev = d; continue; }
    if (next(prev) === d) { prev = d; continue; }
    out.push([start, prev]); start = d; prev = d;
  }
  if (start) out.push([start, prev]);
  return out;
}
