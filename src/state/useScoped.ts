import { useMemo } from 'react';
import { useCore, useDataset } from './DataContext';
import { useRoute } from './FilterContext';
import { applyFilters, notFollowing, type FilterKey } from '../data/filters';
import type { Dataset, Material, Row } from '../data/types';

/** Filters every material-keyed file can follow (resolved through the stock index). */
export const MAT_KEYS: FilterKey[] = ['plant', 'wh', 'cat', 'group', 'material', 'type', 'crit', 'cls'];
export const MAT_SHUT: FilterKey[] = [...MAT_KEYS, 'shutdown'];
export const MAT_PR: FilterKey[] = [...MAT_SHUT, 'prType'];

export function useFilteredMaterials(): Material[] {
  const { materials, attrs } = useCore();
  const { filters } = useRoute();
  return useMemo(() => applyFilters(materials.filter((m) => m.stockLine), filters, attrs, MAT_KEYS), [materials, attrs, filters]);
}

export function useScoped<T extends Row = Row>(name: string, supports: FilterKey[] = MAT_KEYS, pick: (d: Dataset<T>) => T[] = (d) => d.rows) {
  const { attrs } = useCore();
  const { filters } = useRoute();
  const ds = useDataset<Dataset<T>>(name);
  const rows = useMemo(() => (ds.data ? applyFilters(pick(ds.data), filters, attrs, supports) : []), [ds.data, filters, attrs, supports, pick]);
  return { ...ds, rows, supports, missing: notFollowing(filters, supports) };
}
