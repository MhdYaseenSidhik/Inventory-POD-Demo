import type { ReactNode } from 'react';
import { ErrorState, ScreenSkeleton } from './States';

/** Loading skeleton / error / content for a lazily loaded dataset. */
export function Gate({ loading, error, children }: { loading: boolean; error: string | null; children: ReactNode }) {
  if (error) return <ErrorState title="This data could not be loaded" message={error} onRetry={() => window.location.reload()} />;
  if (loading) return <ScreenSkeleton />;
  return <>{children}</>;
}

export function Notice({ tone = 'warning', children }: { tone?: 'warning' | 'info' | 'danger'; children: ReactNode }) {
  const cls = tone === 'warning' ? 'bg-warning-soft text-warning' : tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-info-soft text-info';
  return <p className={`rounded-sm px-3 py-2 ${cls}`} role="note">{children}</p>;
}
