/** Number formatting: Indian lakh/crore for INR, quantities with their UoM, percentages with one decimal. */
const IN = 'en-IN';
export const NA = 'Not available';

export function num(v: number | null | undefined, digits = 0): string {
  if (v == null || Number.isNaN(v)) return '–';
  return v.toLocaleString(IN, { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

/** ₹1.25 Cr / ₹4.3 L / ₹12,345. */
export function inr(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '–';
  const a = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toLocaleString(IN, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(1)} L`;
  return `${sign}₹${a.toLocaleString(IN, { maximumFractionDigits: 0 })}`;
}

export function inrFull(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '–';
  return `₹${v.toLocaleString(IN, { maximumFractionDigits: 2 })}`;
}

export function qty(v: number | null | undefined, uom?: string | null): string {
  if (v == null || Number.isNaN(v)) return '–';
  return `${num(v, Math.abs(v) < 100 && v % 1 !== 0 ? 1 : 0)}${uom ? ' ' + uom : ''}`;
}

/** value is already a percentage number (e.g. 46.2). */
export function pct(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '–';
  return `${v.toFixed(1)}%`;
}
/** value is a ratio (0.4286 -> 42.9%). */
export function ratioPct(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '–';
  return `${(v * 100).toFixed(1)}%`;
}

export function signed(v: number | null | undefined, fmt: (n: number) => string): string {
  if (v == null || Number.isNaN(v)) return '–';
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v))}`;
}

export function dateLabel(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: iso.length === 10 ? 'UTC' : 'Asia/Kolkata' });
}

export function dateTimeIst(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })} IST`;
}

export function monthLabel(m: string): string {
  const [y, mm] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mm - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}

export function pretty(code: string): string {
  return code.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}
