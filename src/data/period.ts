/** MTD / YTD windows relative to the data as-of date. YTD = fiscal year to date (Apr-Mar*). */
export interface Windows { mtdFrom: string; ytdFrom: string; asOf: string }

export function windows(asOf: string): Windows {
  const [y, m] = asOf.split('-').map(Number);
  const fyStartYear = m >= 4 ? y : y - 1;
  return { mtdFrom: `${y}-${String(m).padStart(2, '0')}-01`, ytdFrom: `${fyStartYear}-04-01`, asOf };
}

export interface PlantUomTotal { plantId: string; uom: string; mtd: number; ytd: number }

/** Sum [date, qty] events into MTD and YTD per plant × UoM (never across UoM). */
export function mtdYtd(events: { plantId: string; uom: string; date: string; qty: number }[], w: Windows): PlantUomTotal[] {
  const m = new Map<string, PlantUomTotal>();
  for (const e of events) {
    if (e.date > w.asOf || e.date < w.ytdFrom) continue;
    const k = `${e.plantId}|${e.uom}`;
    let t = m.get(k); if (!t) { t = { plantId: e.plantId, uom: e.uom, mtd: 0, ytd: 0 }; m.set(k, t); }
    t.ytd += e.qty; if (e.date >= w.mtdFrom) t.mtd += e.qty;
  }
  return [...m.values()].sort((a, b) => a.uom.localeCompare(b.uom) || a.plantId.localeCompare(b.plantId));
}

/** "All plants" row per UoM = sum of the real plants within that UoM. */
export function withAllPlants(rows: PlantUomTotal[], allId = 'All plants'): PlantUomTotal[] {
  const by = new Map<string, PlantUomTotal>();
  for (const r of rows) {
    const t = by.get(r.uom) ?? { plantId: allId, uom: r.uom, mtd: 0, ytd: 0 };
    t.mtd += r.mtd; t.ytd += r.ytd; by.set(r.uom, t);
  }
  return [...rows, ...by.values()].sort((a, b) => a.uom.localeCompare(b.uom) || (a.plantId === allId ? 1 : 0) - (b.plantId === allId ? 1 : 0) || a.plantId.localeCompare(b.plantId));
}
