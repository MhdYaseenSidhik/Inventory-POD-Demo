import { Suspense, useEffect, useState } from 'react';
import { BarChart3, Menu, Moon, Sun, X } from 'lucide-react';
import { GROUPS, ROUTES } from '../routes';
import { useRoute } from '../state/FilterContext';
import { useCoreState } from '../state/DataContext';
import { useTheme } from '../state/ThemeContext';
import { toSearch } from '../data/filters';
import { FilterBar } from './FilterBar';
import { ErrorState, ScreenSkeleton } from './States';
import { ErrorBoundary } from './ErrorBoundary';

function Nav({ onPick }: { onPick: () => void }) {
  const { path, filters } = useRoute();
  return (
    <nav aria-label="Screens" className="flex flex-col gap-4">
      {GROUPS.map((g) => (
        <div key={g} className="flex flex-col gap-1">
          <p className="label px-3 uppercase tracking-wide">{g}</p>
          {ROUTES.filter((r) => r.group === g).map((r) => {
            const on = path === r.path;
            return (
              <a key={r.path} href={`#${r.path}${toSearch(filters)}`} onClick={onPick} aria-current={on ? 'page' : undefined}
                className={`flex min-h-10 items-center justify-between gap-2 rounded-sm px-3 text-ink no-underline transition-colors hover:bg-sunken hover:no-underline ${on ? 'bg-accent-soft font-semibold text-accent' : ''}`}>
                <span>{r.label}</span>
                {r.item && <span className="text-xs text-faint">#{r.item}</span>}
              </a>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function Shell() {
  const { path } = useRoute();
  const state = useCoreState();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const route = ROUTES.find((r) => r.path === path) ?? ROUTES[0];
  const Page = route.page;
  useEffect(() => { document.title = `${route.label} · HZL AI Inventory Dashboard (simulated)`; window.scrollTo(0, 0); }, [route]);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[var(--w-nav)_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-sm focus:bg-surface focus:p-2" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <aside className={`no-print fixed inset-y-0 left-0 z-40 w-nav overflow-y-auto border-r border-line bg-surface p-3 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? 'translate-x-0 shadow-3' : '-translate-x-full'}`}>
        <div className="mb-4 flex items-center gap-2 px-3 py-2">
          <BarChart3 size={20} className="text-accent" aria-hidden />
          <div className="leading-tight"><p className="font-semibold">HZL Inventory</p><p className="text-xs text-muted">AI control · demo</p></div>
          <button type="button" className="btn ml-auto h-10 w-10 p-0 lg:hidden" aria-label="Close navigation" onClick={() => setOpen(false)}><X size={16} /></button>
        </div>
        <Nav onPick={() => setOpen(false)} />
      </aside>
      {open && <div className="no-print fixed inset-0 z-30 bg-ink/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <div className="min-w-0">
        <header className="no-print sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-surface px-4 py-2">
          <button type="button" className="btn h-10 w-10 p-0 lg:hidden" aria-label="Open navigation" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={16} /></button>
          <p className="truncate font-semibold">{route.label}</p>
          <span className="badge badge-warning ml-2 hidden sm:inline-flex">Simulated data</span>
          <button type="button" className="btn ml-auto h-10 w-10 p-0" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto flex w-full max-w-page flex-col gap-4 p-4 outline-none md:p-6">
          {state.status === 'loading' && <ScreenSkeleton />}
          {state.status === 'error' && <ErrorState title={state.schema ? 'Data contract mismatch' : 'Data could not be loaded'} message={state.message} onRetry={() => window.location.reload()} />}
          {state.status === 'ready' && (
            <>
              <FilterBar />
              <ErrorBoundary key={route.path}>
                <Suspense fallback={<ScreenSkeleton />}><Page /></Suspense>
              </ErrorBoundary>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
