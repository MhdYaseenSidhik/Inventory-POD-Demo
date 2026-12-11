import { inr, inrFull, qty } from '../data/format';

export const Inr = ({ v }: { v: number | null | undefined }) => <span title={inrFull(v)}>{inr(v)}</span>;
export const Qty = ({ v, uom }: { v: number | null | undefined; uom?: string | null }) => <span>{qty(v, uom)}</span>;

const SEV: Record<string, string> = { Critical: 'badge-danger', High: 'badge-danger', Medium: 'badge-warning', Low: 'badge-info', HIGH: 'badge-danger', MEDIUM: 'badge-warning', LOW: 'badge-info' };
export const Sev = ({ v }: { v: string }) => <span className={`badge ${SEV[v] ?? ''}`}>{v}</span>;

const CLS: Record<string, string> = { ACTIVE: 'badge-success', SLOW_MOVING: 'badge-warning', NON_MOVING: 'badge-danger', OBSOLETE: 'badge-danger',
  CRITICAL_SHORTAGE: 'badge-danger', UNDERSTOCK: 'badge-warning', OVERSTOCK: 'badge-info', NORMAL: 'badge-success', VITAL: 'badge-danger', ESSENTIAL: 'badge-warning', DESIRABLE: '' };
export const Tag = ({ v }: { v: string | null | undefined }) => (v ? <span className={`badge ${CLS[v] ?? ''}`}>{v.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</span> : <span>–</span>);

export const Basis = ({ v }: { v: string }) => <span className={`badge ${v === 'Prediction' ? 'badge-accent' : ''}`}>{v}</span>;
