import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadDataset } from '../data/loader';
import { SUPPORTED_SCHEMA, type Dataset, type Dims, type Kpis, type Manifest, type Material, type Row } from '../data/types';
import { buildAttrIndex, type AttrIndex } from '../data/filters';
import { KpiIndex } from '../data/selectors';

export interface Core {
  manifest: Manifest; dims: Dims; kpis: Kpis; kpiIndex: KpiIndex; materials: Material[]; warehouse: Row[]; attrs: AttrIndex;
}
type State = { status: 'loading' } | { status: 'error'; message: string; schema?: boolean } | { status: 'ready'; core: Core };

const Ctx = createContext<State>({ status: 'loading' });

export function DataProvider({ children, preload }: { children: ReactNode; preload?: Core }) {
  const [state, setState] = useState<State>(preload ? { status: 'ready', core: preload } : { status: 'loading' });
  useEffect(() => {
    if (preload) return;
    let live = true;
    (async () => {
      try {
        const manifest = await loadDataset<Manifest>('manifest');
        if (manifest.schemaVersion !== SUPPORTED_SCHEMA) {
          if (live) setState({ status: 'error', schema: true, message: `manifest.json has schemaVersion ${manifest.schemaVersion} but this dashboard was built for SCHEMA.md version ${SUPPORTED_SCHEMA}.` });
          return;
        }
        const [dims, kpis, mat, wh] = await Promise.all([
          loadDataset<Dims>('dims'), loadDataset<Kpis>('kpis'), loadDataset<Dataset<Material>>('materials'), loadDataset<Dataset>('warehouse_stock'),
        ]);
        const attrs = buildAttrIndex(mat.rows, wh.rows, dims);
        if (live) setState({ status: 'ready', core: { manifest, dims, kpis, kpiIndex: new KpiIndex(kpis.rows), materials: mat.rows, warehouse: wh.rows, attrs } });
      } catch (e) {
        if (live) setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => { live = false; };
  }, [preload]);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function useCoreState(): State { return useContext(Ctx); }
export function useCore(): Core {
  const s = useContext(Ctx);
  if (s.status !== 'ready') throw new Error('Core data not ready');
  return s.core;
}

export function useDataset<T = Dataset>(name: string): { data: T | null; error: string | null; loading: boolean } {
  const [st, setSt] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    let live = true;
    setSt({ data: null, error: null });
    loadDataset<T>(name).then((d) => live && setSt({ data: d, error: null }), (e) => live && setSt({ data: null, error: e instanceof Error ? e.message : String(e) }));
    return () => { live = false; };
  }, [name]);
  return useMemo(() => ({ ...st, loading: !st.data && !st.error }), [st]);
}
