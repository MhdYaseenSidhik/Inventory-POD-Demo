/** Illustrative variable pay. All slab tables are from the brief; averages and the 8% rate are assumed* (HZL to confirm). */
export const NOM_SLABS: { upTo: number; pct: number }[] = [
  { upTo: 1, pct: 0 }, { upTo: 2, pct: 10 }, { upTo: 3, pct: 15 }, { upTo: 4, pct: 20 }, { upTo: 7, pct: 25 }, { upTo: Infinity, pct: 35 },
];

/** Slabs: <=1 0%; >1-2 10%; >2-3 15%; >3-4 20%; >4-7 25%; >7 35%. */
export function nomSlab(days: number): number {
  for (const s of NOM_SLABS) if (days <= s.upTo) return s.pct;
  return 35;
}

export const HOLDING_RATE = 0.08;

/** Days cut x (average inventory value / average DOH) x 8% x slab. */
export function nomPay(daysCut: number, avgValueInr: number, avgDoh: number): number {
  if (daysCut <= 0 || avgDoh <= 0) return 0;
  return daysCut * (avgValueInr / avgDoh) * HOLDING_RATE * (nomSlab(daysCut) / 100);
}

export interface SmiRate { incentive: number; penalty: number }
/** SMI % change band: 0-5 0/1; >5-10 0/2; >10-20 0/5; >20-25 5/5; >25-30 8/5; >30 undefined. */
export function smiRate(absPct: number): SmiRate | null {
  if (absPct > 30) return null;
  if (absPct > 25) return { incentive: 8, penalty: 5 };
  if (absPct > 20) return { incentive: 5, penalty: 5 };
  if (absPct > 10) return { incentive: 0, penalty: 5 };
  if (absPct > 5) return { incentive: 0, penalty: 2 };
  return { incentive: 0, penalty: 1 };
}

export interface SmiResult { kind: 'incentive' | 'penalty' | 'none' | 'undefined'; rate: number; amountInr: number }

/** Incentive on a fall, penalty on a rise: change in crore x 8% x rate, the rate read as a percentage* (HZL to confirm). SMI above 30% change is undefined in the brief. */
export function smiPay(pctChange: number, changeInr: number): SmiResult {
  const r = smiRate(Math.abs(pctChange));
  if (!r) return { kind: 'undefined', rate: 0, amountInr: 0 };
  const cr = Math.abs(changeInr) / 1e7;
  if (pctChange < 0) return { kind: r.incentive ? 'incentive' : 'none', rate: r.incentive, amountInr: cr * HOLDING_RATE * (r.incentive / 100) * 1e7 };
  if (pctChange > 0) return { kind: 'penalty', rate: r.penalty, amountInr: -(cr * HOLDING_RATE * (r.penalty / 100) * 1e7) };
  return { kind: 'none', rate: 0, amountInr: 0 };
}
