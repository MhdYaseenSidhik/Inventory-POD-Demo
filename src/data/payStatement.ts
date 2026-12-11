import type { KpiIndex } from './selectors';
import { shiftMonth } from './selectors';
import { avgPriorFy, quarterMonths } from './scorecard';
import { netDoh, netGross } from './scoreRows';
import { nomPay, nomSlab, smiPay, type SmiResult } from './pay';
import type { Row } from './types';

export interface PayStatement {
  quarter: string; months: string[]; nomBaseline: number | null; nomQuarterAvg: number | null; daysCut: number | null; avgValueInr: number | null; avgDoh: number | null; slabPct: number;
  nomAmountInr: number; smiPrior: number | null; smiNow: number | null; smiChangeInr: number | null; smiChangePct: number | null; smi: SmiResult | null;
  bothFall: boolean; totalInr: number; note: string;
}

/** Quarter statement. Payable only if NOM and SMI both fall; net of listed initiatives. Illustrative; assumptions* HZL to confirm. */
export function payStatement(kpi: KpiIndex, plant: string, qEndMonth: string, initiatives: Row[]): PayStatement {
  const months = quarterMonths(qEndMonth);
  const base = avgPriorFy(kpi, plant, 'DAYS_ON_HAND', qEndMonth);
  const dohs = months.map((m) => netDoh(kpi, plant, m, initiatives)).filter((x): x is number => x != null);
  const vals = months.map((m) => netGross(kpi, plant, m, initiatives)).filter((x): x is number => x != null);
  const avgDoh = dohs.length ? dohs.reduce((a, b) => a + b, 0) / dohs.length : null;
  const avgVal = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  const cut = base != null && avgDoh != null ? base - avgDoh : null;
  const nom = cut != null && avgVal != null && avgDoh != null ? nomPay(cut, avgVal, avgDoh) : 0;
  const priorEnd = shiftMonth(months[2], -3);
  const sNow = kpi.get(plant, 'SLOW_MOVING_VALUE_INR', months[2]); const sPrior = kpi.get(plant, 'SLOW_MOVING_VALUE_INR', priorEnd);
  const chg = sNow != null && sPrior != null ? sNow - sPrior : null;
  const pct = chg != null && sPrior ? (chg / sPrior) * 100 : null;
  const smi = chg != null && pct != null ? smiPay(pct, chg) : null;
  const both = cut != null && cut > 0 && chg != null && chg < 0;
  const total = both ? nom + (smi?.amountInr ?? 0) : 0;
  const note = both ? 'NOM and SMI both fell: payable.' : cut == null || chg == null ? 'Not available: a KPI input is missing.' : `Not payable: ${cut <= 0 ? 'NOM days did not fall' : ''}${cut <= 0 && chg >= 0 ? ' and ' : ''}${chg >= 0 ? 'SMI did not fall' : ''}.`;
  return { quarter: `${months[0]} to ${months[2]}`, months, nomBaseline: base, nomQuarterAvg: avgDoh, daysCut: cut, avgValueInr: avgVal, avgDoh, slabPct: cut == null ? 0 : nomSlab(cut),
    nomAmountInr: nom, smiPrior: sPrior, smiNow: sNow, smiChangeInr: chg, smiChangePct: pct, smi, bothFall: both, totalInr: total, note };
}
