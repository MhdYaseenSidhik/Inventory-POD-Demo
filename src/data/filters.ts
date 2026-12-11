import type { Dims, Material, Row } from './types';

/** Global filters. Empty string = no filter ("All plants" for plant). They live in the URL query string. */
export interface Filters {
  plant: string; wh: string; cat: string; group: string; material: string;
  type: string; crit: string; cls: string; shutdown: string; prType: string; from: string; to: string;
}
export type FilterKey = keyof Filters;
export const FILTER_KEYS: FilterKey[] = ['plant', 'wh', 'cat', 'group', 'material', 'type', 'crit', 'cls', 'shutdown', 'prType', 'from', 'to'];
export const EMPTY_FILTERS: Filters = { plant: '', wh: '', cat: '', group: '', material: '', type: '', crit: '', cls: '', shutdown: '', prType: '', from: '', to: '' };
export const FILTER_LABEL: Record<FilterKey, string> = {
  plant: 'Plant', wh: 'Warehouse', cat: 'Category', group: 'Material group', material: 'Material', type: 'Material type',
  crit: 'Criticality', cls: 'Movement class', shutdown: 'Shutdown', prType: 'PR type', from: 'From month', to: 'To month',
};
/** Filters that restrict rows (months are handled per screen). */
export const ROW_FILTERS: FilterKey[] = ['plant', 'wh', 'cat', 'group', 'material', 'type', 'crit', 'cls', 'shutdown', 'prType'];

export function parseFilters(search: string): Filters {
  const p = new URLSearchParams(search);
  const f = { ...EMPTY_FILTERS };
  for (const k of FILTER_KEYS) f[k] = p.get(k) ?? '';
  return f;
}

export function toSearch(f: Filters): string {
  const p = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k]) p.set(k, f[k]);
  const s = p.toString();
  return s ? `?${s}` : '';
}

export function activeKeys(f: Filters, keys: FilterKey[] = ROW_FILTERS): FilterKey[] {
  return keys.filter((k) => f[k] !== '');
}

export interface Attr { plant: string; wh?: string; group: string; type: string; crit: string; cls: string; material: string }
export interface AttrIndex { byKey: Map<string, Attr>; catOfGroup: Map<string, string> }

export function buildAttrIndex(materials: Material[], whRows: Row[], dims: Dims): AttrIndex {
  const catOfGroup = new Map(dims.materialGroups.map((g) => [g.code, g.proposedCategory]));
  const whOf = new Map<string, string>();
  for (const w of whRows) whOf.set(`${w.materialId}|${w.plantId}`, w.warehouseId);
  const byKey = new Map<string, Attr>();
  for (const m of materials) {
    if (!m.stockLine || !m.plantId) continue;
    const key = `${m.materialId}|${m.plantId}`;
    byKey.set(key, { plant: m.plantId, wh: whOf.get(key), group: m.materialGroup, type: m.materialType, crit: m.criticality, cls: m.movementClass, material: m.materialId });
  }
  return { byKey, catOfGroup };
}

function bool(row: Row): boolean | undefined {
  if (typeof row.shutdownFlag === 'boolean') return row.shutdownFlag;
  if (typeof row.shutdownLinked === 'boolean') return row.shutdownLinked;
  if (typeof row.shutdownDriven === 'boolean') return row.shutdownDriven;
  if ('shutdownId' in row) return !!row.shutdownId;
  return undefined;
}

export function resolve(row: Row, key: FilterKey, idx: AttrIndex): string | undefined {
  const a = row.materialId && row.plantId ? idx.byKey.get(`${row.materialId}|${row.plantId}`) : undefined;
  switch (key) {
    case 'plant': return row.plantId ?? a?.plant;
    case 'wh': return row.warehouseId ?? a?.wh;
    case 'group': return row.materialGroup ?? a?.group;
    case 'cat': { const g = row.materialGroup ?? a?.group; return g ? idx.catOfGroup.get(g) : undefined; }
    case 'material': return row.materialId;
    case 'type': return row.materialType ?? a?.type;
    case 'crit': return row.criticality ?? row.materialCriticality ?? a?.crit;
    case 'cls': return row.movementClass ?? row.class ?? row.currentClass ?? a?.cls;
    case 'prType': return row.prType;
    case 'shutdown': { const b = bool(row); return b === undefined ? undefined : b ? 'yes' : 'no'; }
    default: return undefined;
  }
}

/** Filter rows by the keys a screen supports. A row that lacks the attribute is excluded while the filter is set. */
export function applyFilters<T extends Row>(rows: T[], f: Filters, idx: AttrIndex, supports: FilterKey[]): T[] {
  const on = supports.filter((k) => f[k] !== '' && ROW_FILTERS.includes(k));
  if (!on.length) return rows;
  return rows.filter((r) => on.every((k) => resolve(r, k, idx) === f[k]));
}

/** Active filters the screen cannot apply, so it can say so plainly. */
export function notFollowing(f: Filters, supports: FilterKey[]): FilterKey[] {
  return activeKeys(f).filter((k) => !supports.includes(k));
}

export const ALL_FILTERS: FilterKey[] = ROW_FILTERS;
