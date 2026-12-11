import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { EMPTY_FILTERS, parseFilters, toSearch, type FilterKey, type Filters } from '../data/filters';

/** Hash routing keeps the app a pure static site. Route and filters both live in the URL: #/overview?plant=HZL_DEMO_01 */
export interface Loc { path: string; filters: Filters }

export function parseHash(hash: string): Loc {
  const h = hash.replace(/^#/, '') || '/overview';
  const [path, q = ''] = h.split('?');
  return { path: path || '/overview', filters: parseFilters(q) };
}

interface Api {
  path: string; filters: Filters;
  setFilter: (k: FilterKey, v: string) => void; setMany: (p: Partial<Filters>) => void; reset: () => void;
  go: (path: string, p?: Partial<Filters>) => void;
}
const Ctx = createContext<Api | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState<Loc>(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => setLoc(parseHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const write = useCallback((path: string, f: Filters) => {
    window.location.hash = `#${path}${toSearch(f)}`;
  }, []);
  const api = useMemo<Api>(() => ({
    path: loc.path, filters: loc.filters,
    setFilter: (k, v) => {
      const next = { ...loc.filters, [k]: v };
      // drilling down resets what depends on the changed level
      if (k === 'plant') { next.wh = ''; }
      if (k === 'cat') { next.group = ''; next.material = ''; }
      if (k === 'group' || k === 'wh') { next.material = ''; }
      write(loc.path, next);
    },
    setMany: (p) => write(loc.path, { ...loc.filters, ...p }),
    reset: () => write(loc.path, EMPTY_FILTERS),
    go: (path, p) => write(path, { ...loc.filters, ...(p ?? {}) }),
  }), [loc, write]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useRoute(): Api {
  const c = useContext(Ctx);
  if (!c) throw new Error('RouterProvider missing');
  return c;
}
