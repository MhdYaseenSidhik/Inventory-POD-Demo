import type { KpiIndex } from './selectors';
import { fiscalYearOf, shiftMonth } from './selectors';
import { avgPriorFy, initiativeAdjustment, lowestPriorFy, met, quarterMonths, type Status } from './scorecard';
import { inr, pct, ratioPct } from './format';
import type { Material, Row } from './types';

export interface ScoreLine { no: number; name: string; baseline: string; target: string; actual: string; status: Status; period: string; reason: string; assumed: boolean }

export interface ScoreInputs {
  kpi: KpiIndex; plant: string; asOfMonth: string; initiatives: Row[]; materials: Material[];
  ropReview: Row[]; prRecs: Row[]; futureBacktest: Row[]; invBacktest: Row[]; holdout: Row | null; duplicates: Row[]; conversion: Row[];
}

/** Gross value with HZL-directed initiatives netted out (increases removed, decreases added back). */
export function netGross(kpi: KpiIndex, plant: string, month: string, initiatives: Row[]): number | null {
  const g = kpi.get(plant, 'GROSS_INVENTORY_VALUE_INR', month);
  if (g == null) return null;
  const inits = plant === 'ALL_PLANTS' ? initiatives : initiatives.filter((i) => i.plantId === plant);
  return g + initiativeAdjustment(inits, month);
}

/** DOH net of initiatives, assuming days on hand scales with value* (HZL to confirm). */
export function netDoh(kpi: KpiIndex, plant: string, month: string, initiatives: Row[]): number | null {
  const g = kpi.get(plant, 'GROSS_INVENTORY_VALUE_INR', month); const d = kpi.get(plant, 'DAYS_ON_HAND', month); const n = netGross(kpi, plant, month, initiatives);
  return g && d != null && n != null ? (d * n) / g : null;
}

export function halfOf(month: string): { fy: string; half: 'H1' | 'H2' } {
  const m = Number(month.slice(5)); return { fy: fiscalYearOf(month), half: m >= 4 && m <= 9 ? 'H1' : 'H2' };
}

/** Latest complete fiscal half at the as-of month: months of that half. */
export function latestCompleteHalf(asOfMonth: string): { label: string; months: string[]; sameHalfLastFy: string[] } {
  const y = Number(asOfMonth.slice(0, 4)); const m = Number(asOfMonth.slice(5));
  // as-of month end completes a half when it is Sep or Mar; otherwise the previous half.
  let endY = y; let endM: number;
  if (m >= 9) endM = 9; else if (m >= 3) endM = 3; else { endY = y - 1; endM = 9; }
  const mk = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, '0')}`;
  const end = mk(endY, endM);
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(end, -5 + i));
  return { label: `${halfOf(end).half} ${fiscalYearOf(end)}`, months, sameHalfLastFy: months.map((x) => shiftMonth(x, -12)) };
}

const sumKpi = (k: KpiIndex, plant: string, code: string, months: string[]) => months.reduce((a, m) => a + (k.get(plant, code, m) ?? 0), 0);

export function buildScoreLines(i: ScoreInputs): ScoreLine[] {
  const { kpi, plant, asOfMonth: am } = i;
  const fy = fiscalYearOf(am); const out: ScoreLine[] = [];
  const idleCodes = [{ no: 1, code: 'GROSS_INVENTORY_VALUE_INR', name: 'Gross inventory value', f: 0.9, per: 'Quarter / Year*', net: true }, { no: 2, code: 'NON_MOVING_VALUE_INR', name: 'Non-moving inventory (NMI)', f: 0.9, per: 'Monthly', net: false }, { no: 3, code: 'SLOW_MOVING_VALUE_INR', name: 'Slow-moving inventory (SMI)', f: 0.8, per: 'Monthly', net: false }];
  for (const c of idleCodes) {
    const base = lowestPriorFy(kpi, plant, c.code, am);
    const actual = c.net ? netGross(kpi, plant, am, i.initiatives) : kpi.get(plant, c.code, am);
    const target = base == null ? null : base * c.f;
    out.push({ no: c.no, name: `${c.name}: -${Math.round((1 - c.f) * 100)}%`, baseline: base == null ? 'Not available' : inr(base), target: target == null ? 'Not available' : `≤ ${inr(target)}`,
      actual: actual == null ? 'Not available' : inr(actual), status: met(actual, target, true), period: `${am} vs lowest month-end of ${fiscalYearOf(shiftMonth(am, -12))}`, assumed: c.no === 1,
      reason: c.net ? 'Net of HZL-directed initiatives (strategic bulk purchases removed, order freeze added back).' : `${c.per}; published value, small base: ${inr(base)} baseline.` });
  }
  // 4 obsolete conversion
  const cur = i.conversion.find((r) => r.fy === `FY${fy.slice(4, 6)}`)?.newlyObsoleteValueInr ?? 0;
  const prevFy = `FY${String(Number(fy.slice(4, 6)) - 1).padStart(2, '0')}`; const prev = i.conversion.find((r) => r.fy === prevFy)?.newlyObsoleteValueInr ?? null;
  out.push({ no: 4, name: 'Obsolete conversion: -5% vs past FY*', baseline: prev == null ? 'Not available' : `${inr(prev)} (${prevFy})`, target: prev == null ? 'Not available' : `≤ ${inr(prev * 0.95)}`, actual: `${inr(cur)} (${fy} to date)`,
    status: met(cur, prev == null ? null : prev * 0.95, true), period: `${fy} to ${am}`, assumed: true, reason: 'Newly obsolete value by obsolete-since date at as-of stock value; part-year.' });
  // 5 demand accuracy
  const w = i.holdout?.error as Row | undefined; const w365 = w?.totals?.find((t: Row) => t.days === 365)?.wape as number | undefined;
  out.push({ no: 5, name: 'Demand forecast accuracy (1 − WAPE)', baseline: 'N/A', target: '100%', actual: w ? `${ratioPct(1 - w.wape)} daily · ${w365 == null ? '–' : ratioPct(1 - w365)} 365-day total` : 'Not available', status: w ? 'Not met' : 'N/A', period: 'Backtest, held-out 2025', assumed: false, reason: 'Backtest, not a forecast. Intermittent demand and shutdown days drive the error.' });
  // 6 inventory accuracy
  const dec = i.invBacktest.filter((r) => r.monthEnd === 'Dec 2025');
  const best = dec.length ? dec.map((r) => `${r.uom} ${pct((1 - r.wape) * 100)}`).join(' · ') : 'Not available';
  out.push({ no: 6, name: 'Inventory forecast accuracy (1 − WAPE) > 90%*', baseline: 'N/A', target: '> 90%', actual: `Dec 2025 month-end: ${best}`, status: dec.length && dec.every((r) => 1 - r.wape > 0.9) ? 'Met' : 'Not met', period: 'Backtest month-ends 2025', assumed: true, reason: 'Backtest per unit of measure (not summable); opening stock reconstructed.' });
  // 7 SM/NM recall + precision
  const b12 = i.futureBacktest.find((r) => r.days === 365); const b3 = i.futureBacktest.find((r) => r.days === 90);
  out.push({ no: 7, name: 'SM/NM prediction recall + precision 100%*', baseline: 'N/A', target: '100% / 100%', actual: b3 && b12 ? `3m ${ratioPct(b3.recall)} / ${ratioPct(b3.precision)} · 12m ${ratioPct(b12.recall)} / ${ratioPct(b12.precision)}` : 'Not available',
    status: i.futureBacktest.length && i.futureBacktest.every((r) => r.recall === 1 && r.precision === 1) ? 'Met' : 'Not met', period: 'Backtest origin 31 Dec 2024', assumed: true, reason: '12-month recall is low: most items that went slow were not flagged.' });
  // 8 vital + insurance >= SS
  const vi = i.materials.filter((m) => m.stockLine && (m.criticality === 'VITAL' || m.insuranceSpare === 'Y') && m.safetyStockQty != null);
  const ok = vi.filter((m) => (m.availableQty ?? 0) >= (m.safetyStockQty ?? 0)).length;
  out.push({ no: 8, name: 'Vital + insurance spares at or above safety stock > 95%*', baseline: 'N/A', target: '> 95%', actual: vi.length ? `${pct((ok / vi.length) * 100)} (${ok} of ${vi.length} lines)` : 'Not available', status: vi.length ? met((ok / vi.length) * 100, 95, false) === 'Met' && ok / vi.length > 0.95 ? 'Met' : 'Not met' : 'N/A', period: `Stock at ${am}`, assumed: true, reason: 'Lines with no safety stock are excluded.' });
  // 9 ROP reviewed
  const reviewed = i.ropReview.filter((r) => r.changes > 0 && r.lastChangeDate >= shiftMonth(am, -11) + '-01').length;
  out.push({ no: 9, name: 'ROP reviewed 100%*', baseline: 'N/A', target: '100%', actual: i.ropReview.length ? `${pct((reviewed / i.ropReview.length) * 100)} (${reviewed} of ${i.ropReview.length})` : 'Not available', status: i.ropReview.length && reviewed === i.ropReview.length ? 'Met' : 'Not met', period: 'ROP changed in the last 12 months', assumed: true, reason: `${i.ropReview.filter((r) => r.flag).length} items differ from the suggested ROP by more than 10% and need review.` });
  // 10 duplicates
  out.push({ no: 10, name: 'Duplicates found 100% (H/Y)', baseline: 'N/A', target: '100%', actual: `${i.duplicates.length} pairs, all Needs review`, status: 'Simulated', period: 'Latest run', assumed: false, reason: 'Recall against the test labels is scored offline (not served); see the report.' });
  // 11 PR date coverage
  const withDate = i.prRecs.filter((r) => r.recommendedPrDate).length;
  out.push({ no: 11, name: 'PR date coverage 100%*', baseline: 'N/A', target: '100%', actual: i.prRecs.length ? `${pct((withDate / i.prRecs.length) * 100)} (${withDate} of ${i.prRecs.length})` : 'Not available', status: i.prRecs.length && withDate === i.prRecs.length ? 'Met' : 'Not met', period: `Recommendations at ${am}`, assumed: true, reason: 'Raise now counts as a date (already due).' });
  // 12 PR count -10% vs same half last FY
  const h = latestCompleteHalf(am); const pc = sumKpi(kpi, plant, 'PR_COUNT', h.months); const pp = sumKpi(kpi, plant, 'PR_COUNT', h.sameHalfLastFy);
  const chg = pp ? ((pc - pp) / pp) * 100 : null;
  out.push({ no: 12, name: 'PR count: -10% vs same FY half', baseline: `${pp} PRs`, target: `≤ ${Math.floor(pp * 0.9)} PRs`, actual: `${pc} PRs (${chg == null ? '–' : (chg > 0 ? '+' : '') + chg.toFixed(1) + '%'})`, status: met(pc, pp * 0.9, true), period: `${h.label} vs same half last FY`, assumed: false, reason: 'Latest complete half; PR_COUNT from kpis.json.' });
  // 13 NOM days cut
  const q = quarterMonths(am).filter((m) => m <= am); const avgCur = q.map((m) => netDoh(kpi, plant, m, i.initiatives)).filter((x): x is number => x != null);
  const priorMonths = avgPriorFy(kpi, plant, 'DAYS_ON_HAND', am);
  const cut = priorMonths != null && avgCur.length ? priorMonths - avgCur.reduce((a, b) => a + b, 0) / avgCur.length : null;
  out.push({ no: 13, name: 'NOM (= DOH*) cut vs prior-FY average ≥ 1 day', baseline: priorMonths == null ? 'Not available' : `${priorMonths.toFixed(1)} days (avg monthly ${fiscalYearOf(shiftMonth(am, -12))})`, target: '≥ 1.0 day cut', actual: cut == null ? 'Not available' : `${cut.toFixed(1)} days cut (quarter avg ${(priorMonths! - cut).toFixed(1)} d)`, status: met(cut, 1, false), period: `Quarter to ${am}, net of initiatives`, assumed: true, reason: 'DOH net of initiatives assumes days scale with value*.' });
  return out;
}
