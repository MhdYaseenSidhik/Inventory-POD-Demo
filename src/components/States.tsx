import type { ReactNode } from 'react';
import { AlertTriangle, Inbox } from 'lucide-react';

export function SkeletonBlock({ h = 'h-40' }: { h?: string }) {
  return <div className={`skeleton w-full ${h}`} aria-hidden />;
}

/** Skeleton in the final layout: tiles row, chart, table. */
export function ScreenSkeleton() {
  return (
    <div role="status" aria-label="Loading data" className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <SkeletonBlock key={i} h="h-24" />)}
      </div>
      <SkeletonBlock h="h-64" />
      <SkeletonBlock h="h-48" />
    </div>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center" role="status">
      <Inbox size={24} className="text-faint" aria-hidden />
      <p className="font-semibold">{title}</p>
      {hint && <p className="max-w-prose text-muted">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ title = 'This screen could not load', message, onRetry }: { title?: string; message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="card flex items-start gap-3 border-danger p-4">
      <AlertTriangle size={20} className="mt-1 shrink-0 text-danger" aria-hidden />
      <div className="flex flex-col gap-2">
        <p className="font-semibold">{title}</p>
        <p className="text-muted">{message}</p>
        {onRetry && <button type="button" className="btn w-fit" onClick={onRetry}>Retry</button>}
      </div>
    </div>
  );
}
