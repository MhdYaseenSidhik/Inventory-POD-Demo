import { describe, expect, it } from 'vitest';
import { KpiIndex, toneFor, sumByUom, shiftMonth, fiscalYearOf, quarterOf, stockTiles } from '../data/selectors';
import { inr, qty, pct, signed } from '../data/format';
import { movingAverage, runsOfDates, monthlyTotals } from '../data/series';
import { addDays, monthlyFromDaily, daysInMonth } from '../data/forecastSel';
import { parseFilters, toSearch, applyFilters, buildAttrIndex, notFollowing } from '../data/filters';
import { mtdYtd, windows, withAllPlants } from '../data/period';
import { nomSlab, nomPay, smiRate, smiPay } from '../data/pay';
import { transition, addComment, statusOf } from '../data/prFlow';
import { bucket, monthsFor } from '../data/budget';
import { toCsv } from '../lib/csv';
import { priorFyMonths, lowestPriorFy, met, initiativeAdjustment } from '../data/scorecard';
import { latestCompleteHalf } from '../data/scoreRows';
import type { Dims, Material } from '../data/types';

describe('INR formatting', () => {
  it('uses crore and lakh with Indian grouping', () => {
    expect(inr(12500000)).toBe('₹1.25 Cr');
    expect(inr(430000)).toBe('₹4.3 L');
    expect(inr(12345)).toBe('₹12,345');
    expect(inr(19710100000)).toBe('₹1,971.01 Cr');
    expect(inr(-250000)).toBe('-₹2.5 L');
    expect(inr(null)).toBe('–');
  });
  it('quantities carry the unit, percentages one decimal', () => {
    expect(qty(2844769, 'EA')).toBe('28,44,769 EA');
    expect(pct(46.234)).toBe('46.2%');
    expect(signed(-3, String)).toBe('−3');
  });
});

describe('KPI direction colouring', () => {
  it('lower_is_better: a fall is good', () => { expect(toneFor('lower_is_better', -1)).toBe('good'); expect(toneFor('lower_is_better', 2)).toBe('bad'); });
  it('higher_is_better: a rise is good', () => { expect(toneFor('higher_is_better', 1)).toBe('good'); expect(toneFor('higher_is_better', -1)).toBe('bad'); });
  it('neutral is never green or red', () => { expect(toneFor('neutral', 5)).toBe('neutral'); expect(toneFor('neutral', -5)).toBe('neutral'); expect(toneFor('lower_is_better', 0)).toBe('neutral'); });
});

describe('KpiIndex: All plants uses the published ALL_PLANTS row, never a sum', () => {
  const rows = [
    { month: '2025-11', plantId: 'A', kpiCode: 'DOH', value: 100, scenario: 's' }, { month: '2025-11', plantId: 'B', kpiCode: 'DOH', value: 200, scenario: 's' },
    { month: '2025-11', plantId: 'ALL_PLANTS', kpiCode: 'DOH', value: 150, scenario: 's' },
    { month: '2025-12', plantId: 'ALL_PLANTS', kpiCode: 'DOH', value: 160, scenario: 's' }, { month: '2024-12', plantId: 'ALL_PLANTS', kpiCode: 'DOH', value: 120, scenario: 's' },
  ];
  const k = new KpiIndex(rows);
  it('snapshot reads the portfolio row and computes MoM and YoY', () => {
    const s = k.snapshot('ALL_PLANTS', 'DOH');
    expect(s.value).toBe(160); expect(s.prior).toBe(150); expect(s.deltaMoM).toBe(10); expect(s.deltaYoY).toBe(40); expect(s.month).toBe('2025-12');
  });
  it('does not equal the sum of plants', () => { expect(k.get('ALL_PLANTS', 'DOH', '2025-11')).not.toBe(k.get('A', 'DOH', '2025-11')! + k.get('B', 'DOH', '2025-11')!); });
});

describe('quantities are summed per UoM only', () => {
  it('sumByUom keeps units apart', () => { expect(sumByUom([{ uom: 'EA', q: 2 }, { uom: 'EA', q: 3 }, { uom: 'L', q: 7 }], 'q')).toEqual({ EA: 5, L: 7 }); });
});

describe('fiscal calendar (Apr-Mar)', () => {
  it('maps months to FY and quarter', () => { expect(fiscalYearOf('2025-10')).toBe('FY2025-26'); expect(fiscalYearOf('2026-02')).toBe('FY2025-26'); expect(fiscalYearOf('2025-03')).toBe('FY2024-25'); expect(quarterOf('2025-05')).toBe('2025-Q2'); expect(shiftMonth('2025-01', -2)).toBe('2024-11'); });
  it('prior-FY months run Apr to Mar and the baseline is the lowest month-end', () => {
    expect(priorFyMonths('2025-12')[0]).toBe('2024-04'); expect(priorFyMonths('2025-12')[11]).toBe('2025-03');
    const k = new KpiIndex(priorFyMonths('2025-12').map((m, i) => ({ month: m, plantId: 'P', kpiCode: 'G', value: 100 - i, scenario: 's' })));
    expect(lowestPriorFy(k, 'P', 'G', '2025-12')).toBe(89);
  });
  it('latest complete half', () => { expect(latestCompleteHalf('2025-12').label).toBe('H1 FY2025-26'); expect(latestCompleteHalf('2025-12').months[0]).toBe('2025-04'); expect(latestCompleteHalf('2026-02').label).toBe('H1 FY2025-26'); });
  it('met/not met follows direction', () => { expect(met(5, 10, true)).toBe('Met'); expect(met(15, 10, true)).toBe('Not met'); expect(met(null, 10, true)).toBe('N/A'); });
  it('initiatives net out increases and add back decreases', () => {
    const ini = [{ effectiveDate: '2025-10-01', effect: 'INCREASE', inventoryValueImpactInr: 100 }, { effectiveDate: '2025-11-01', effect: 'DECREASE', inventoryValueImpactInr: 30 }];
    expect(initiativeAdjustment(ini, '2025-10')).toBe(-100); expect(initiativeAdjustment(ini, '2025-12')).toBe(-70); expect(initiativeAdjustment(ini, '2025-09')).toBe(0);
  });
});

describe('series helpers', () => {
  it('moving average over a trailing window', () => { expect(movingAverage([2, 4, 6, 8], 2)).toEqual([2, 3, 5, 7]); });
  it('runsOfDates joins consecutive days', () => { expect(runsOfDates(['2026-01-01', '2026-01-02', '2026-01-05'])).toEqual([['2026-01-01', '2026-01-02'], ['2026-01-05', '2026-01-05']]); });
  it('monthlyTotals', () => { expect(monthlyTotals(['2025-01-01', '2025-01-02', '2025-02-01'], [1, 2, 4])).toEqual([{ month: '2025-01', total: 3 }, { month: '2025-02', total: 4 }]); });
  it('horizon dates and partial months', () => {
    expect(addDays('2026-01-01', 89)).toBe('2026-03-31'); expect(daysInMonth('2026-02')).toBe(28);
    const pts = Array.from({ length: 15 }, (_, i) => ({ date: `2026-04-${String(i + 1).padStart(2, '0')}`, value: 1 }));
    const m = monthlyFromDaily(pts); expect(m[0].partial).toBe(true); expect(m[0].days).toBe(15);
  });
});

describe('filters in the URL', () => {
  it('round-trips', () => { const f = parseFilters('?plant=HZL_DEMO_01&type=ZSPR'); expect(f.plant).toBe('HZL_DEMO_01'); expect(toSearch(f)).toBe('?plant=HZL_DEMO_01&type=ZSPR'); expect(toSearch(parseFilters(''))).toBe(''); });
  const dims = { materialGroups: [{ code: 'G1', proposedCategory: 'Mech' }] } as unknown as Dims;
  const mats = [{ materialId: 'M1', plantId: 'P1', materialGroup: 'G1', materialType: 'ZSPR', criticality: 'VITAL', movementClass: 'ACTIVE', stockLine: true },
    { materialId: 'M2', plantId: 'P2', materialGroup: 'G1', materialType: 'ZSPN', criticality: 'DESIRABLE', movementClass: 'OBSOLETE', stockLine: true }] as unknown as Material[];
  const idx = buildAttrIndex(mats, [{ materialId: 'M1', plantId: 'P1', warehouseId: 'W1' }], dims);
  it('resolves attributes of material-keyed rows', () => {
    const rows = [{ materialId: 'M1', plantId: 'P1' }, { materialId: 'M2', plantId: 'P2' }];
    expect(applyFilters(rows, { ...parseFilters(''), crit: 'VITAL' }, idx, ['crit'])).toHaveLength(1);
    expect(applyFilters(rows, { ...parseFilters(''), cat: 'Mech' }, idx, ['cat'])).toHaveLength(2);
    expect(applyFilters(rows, { ...parseFilters(''), wh: 'W1' }, idx, ['wh'])).toHaveLength(1);
  });
  it('a filter that matches nothing returns no rows, and unsupported filters are reported', () => {
    expect(applyFilters([{ materialId: 'M1', plantId: 'P1' }], { ...parseFilters(''), type: 'ZZZ' }, idx, ['type'])).toHaveLength(0);
    expect(notFollowing({ ...parseFilters(''), crit: 'VITAL' }, ['plant'])).toEqual(['crit']);
  });
  it('stockTiles sums value and reports counts per class', () => {
    const t = stockTiles([{ stockLine: true, valueInr: 100, movementClass: 'ACTIVE', inventoryStatus: 'OVERSTOCK', excessValueInr: 10, availableQty: 5, uom: 'EA', criticality: 'VITAL', safetyStockQty: 9, daysOnHand: 200, trailing12mDemandQty: 5 },
      { stockLine: false, valueInr: 999 }] as unknown as Material[]);
    expect(t.grossValueInr).toBe(100); expect(t.lines).toBe(1); expect(t.overstock).toBe(1); expect(t.vitalBelowSs).toBe(1); expect(t.doh180).toBe(1); expect(t.grossQtyByUom).toEqual({ EA: 5 }); expect(t.turnover).toBe(1);
  });
});

describe('MTD / YTD', () => {
  it('windows follow the as-of date and fiscal year', () => { const w = windows('2025-12-31'); expect(w.mtdFrom).toBe('2025-12-01'); expect(w.ytdFrom).toBe('2025-04-01'); expect(windows('2026-02-10').ytdFrom).toBe('2025-04-01'); });
  it('sums per plant and UoM, and All plants only within a UoM', () => {
    const w = windows('2025-12-31');
    const r = withAllPlants(mtdYtd([{ plantId: 'A', uom: 'EA', date: '2025-12-02', qty: 5 }, { plantId: 'B', uom: 'EA', date: '2025-06-02', qty: 7 }, { plantId: 'A', uom: 'L', date: '2025-12-03', qty: 2 }, { plantId: 'A', uom: 'EA', date: '2025-03-01', qty: 99 }], w));
    const all = r.filter((x) => x.plantId === 'All plants');
    expect(all.find((x) => x.uom === 'EA')).toMatchObject({ mtd: 5, ytd: 12 }); expect(all.find((x) => x.uom === 'L')).toMatchObject({ mtd: 2, ytd: 2 });
  });
});

describe('variable pay slabs', () => {
  it('NOM slabs', () => { expect([1, 1.5, 2.5, 3.5, 4.4, 7, 7.1].map(nomSlab)).toEqual([0, 10, 15, 20, 25, 25, 35]); });
  it('NOM pay = days × (value ÷ DOH) × 8% × slab', () => { expect(nomPay(4.4, 1000, 100)).toBeCloseTo(4.4 * 10 * 0.08 * 0.25, 6); expect(nomPay(0, 1000, 100)).toBe(0); });
  it('SMI bands', () => { expect(smiRate(3)).toEqual({ incentive: 0, penalty: 1 }); expect(smiRate(8)).toEqual({ incentive: 0, penalty: 2 }); expect(smiRate(15)).toEqual({ incentive: 0, penalty: 5 }); expect(smiRate(22)).toEqual({ incentive: 5, penalty: 5 }); expect(smiRate(28)).toEqual({ incentive: 8, penalty: 5 }); expect(smiRate(31)).toBeNull(); });
  it('incentive on a fall, penalty on a rise, undefined above 30%', () => {
    expect(smiPay(-22, -1e7).kind).toBe('incentive'); expect(smiPay(-22, -1e7).amountInr).toBeGreaterThan(0);
    expect(smiPay(12, 1e7).amountInr).toBeLessThan(0); expect(smiPay(-40, -1e7).kind).toBe('undefined'); expect(smiPay(-3, -1e7).kind).toBe('none');
  });
});

describe('PR flow', () => {
  const t0 = '2026-01-01T00:00:00Z';
  it('moves Suggested > Under review > Approved and records history', () => {
    let s = transition({}, 'k', 'Under review', 'u', 'check', t0); s = transition(s, 'k', 'Approved', 'u', '', t0);
    expect(statusOf(s, 'k')).toBe('Approved'); expect(s.k.history).toHaveLength(2);
  });
  it('refuses a skip, a move out of a final state, and a rejection without a comment', () => {
    expect(statusOf(transition({}, 'k', 'Approved', 'u', '', t0), 'k')).toBe('Suggested');
    const s = transition(transition({}, 'k', 'Under review', 'u', '', t0), 'k', 'Rejected', 'u', ' ', t0); expect(statusOf(s, 'k')).toBe('Under review');
    const a = transition(transition({}, 'k', 'Under review', 'u', '', t0), 'k', 'Approved', 'u', '', t0); expect(transition(a, 'k', 'Suggested', 'u', '', t0)).toBe(a);
  });
  it('comments are added to history without changing status', () => { const s = addComment({}, 'k', 'u', 'note', t0); expect(statusOf(s, 'k')).toBe('Suggested'); expect(s.k.history[0].comment).toBe('note'); expect(addComment(s, 'k', 'u', ' ', t0)).toBe(s); });
});

describe('budget variance (Plan - actual, + = under plan)', () => {
  const lines = [{ month: '2025-01', plantId: 'A', materialGroup: 'G', materialType: 'ZSPR', budget: 100, actual: 80 }, { month: '2025-02', plantId: 'A', materialGroup: 'G', materialType: 'ZSPR', budget: 100, actual: 130 }];
  it('positive when under plan, negative when over', () => { const b = bucket(lines, (l) => l.month); expect(b[0].variance).toBe(20); expect(b[1].variance).toBe(-30); expect(bucket(lines, () => 'T')[0].variancePct).toBeCloseTo(-5, 6); });
  it('FYTD for CY2025 is Apr-Dec 2025', () => { const f = monthsFor(2025, 'fytd'); expect(f('2025-04')).toBe(true); expect(f('2025-03')).toBe(false); expect(monthsFor(2025, 'month')('2025-03')).toBe(true); });
});

describe('CSV', () => { it('quotes commas, quotes and newlines', () => { expect(toCsv(['a', 'b'], [['x,y', 'say "hi"'], [1, null]])).toBe('a,b\r\n"x,y","say ""hi"""\r\n1,'); }); });
