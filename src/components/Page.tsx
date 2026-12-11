import type { ReactNode } from 'react';
import { Info, Printer, RefreshCw } from 'lucide-react';
import { useCore } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { dateLabel, dateTimeIst } from '../data/format';
import { FILTER_LABEL, notFollowing, type FilterKey } from '../data/filters';

/** Strip shown on every screen: data as of, last / next refresh, simulated label. */
export function AsOfStrip() {
  const { manifest } = useCore();
  const r = manifest.refresh;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <span className="badge badge-warning">SIMULATED DATA</span>
      <span>Data as of <strong className="num text-ink">{dateLabel(manifest.asOf)}</strong></span>
      <span className="inline-flex items-center gap-1"><RefreshCw size={12} aria-hidden />Last refresh <span className="num">{dateTimeIst(r.lastRefresh)}</span></span>
      <span>Next refresh <span className="num">{dateTimeIst(r.nextRefresh)}</span></span>
      <span className="text-faint">{r.schedule} · {r.note}</span>
    </p>
  );
}

/** Says plainly which active filters this screen does not apply. */
export function FilterNote({ supports, extra }: { supports: FilterKey[]; extra?: string }) {
  const { filters } = useRoute();
  const miss = notFollowing(filters, supports);
  if (!miss.length && !extra) return null;
  return (
    <p className="flex items-start gap-2 rounded-sm bg-info-soft px-3 py-2 text-info" role="note">
      <Info size={16} className="mt-1 shrink-0" aria-hidden />
      <span>
        {miss.length > 0 && <>Not filtered by <strong>{miss.map((k) => FILTER_LABEL[k]).join(', ')}</strong>: this screen's source does not carry {miss.length > 1 ? 'those attributes' : 'that attribute'}, so those tiles and tables keep their unfiltered values. </>}
        {extra}
      </span>
    </p>
  );
}

interface Props { title: string; item?: string; blurb: string; children: ReactNode; backtest?: boolean; actions?: ReactNode }

export function Page({ title, item, blurb, children, backtest, actions }: Props) {
  const { manifest } = useCore();
  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold md:text-2xl">{title}</h1>
            <p className="mt-1 max-w-3xl text-muted">{blurb}</p>
          </div>
          <div className="no-print flex gap-2">
            {actions}
            <button type="button" className="btn" onClick={() => window.print()}><Printer size={16} aria-hidden /> Print</button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {item && <span className="badge badge-accent">SoW item {item}</span>}
          {backtest && <span className="badge badge-warning">Backtest: held-out 2025 days, not a forecast</span>}
        </div>
        <AsOfStrip />
      </header>
      {children}
      <footer className="border-t border-line pt-3 text-xs text-faint">
        <p>{manifest.disclaimer}</p>
        <p>PR, mail, push and the HZL environment: working demo, Simulated - not connected. Variance = Plan - PO (+ = under plan*).</p>
      </footer>
    </article>
  );
}

export function Section({ title, sub, children, actions }: { title: string; sub?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="mr-auto">
          <h2 className="text-lg">{title}</h2>
          {sub && <p className="text-muted">{sub}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Wrapper that shows a reason from the data file ("Not available" + reason). */
export function ReasonNote({ text }: { text?: string }) {
  if (!text) return null;
  return <p className="text-xs text-faint">{text}</p>;
}
