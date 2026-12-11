import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { Tone } from '../data/types';

const TONE_CLASS: Record<Tone, string> = { good: 'badge-success', bad: 'badge-danger', neutral: '' };

export function Delta({ text, tone, title }: { text: string; tone: Tone; title?: string }) {
  const Icon = text.startsWith('+') ? ArrowUpRight : text.startsWith('−') ? ArrowDownRight : Minus;
  return <span className={`badge num ${TONE_CLASS[tone]}`} title={title}><Icon size={12} aria-hidden />{text}</span>;
}

interface Props {
  label: string; value: string; full?: string; definition?: string; asOf?: string; sub?: ReactNode;
  delta?: { text: string; tone: Tone; title?: string }; spark?: ReactNode; note?: string;
}

/** KPI tile: label, value (full value in tooltip), change, definition, unit and as-of. */
export function Tile({ label, value, full, definition, asOf, sub, delta, spark, note }: Props) {
  return (
    <div className="card flex min-w-0 flex-col gap-2 p-4" title={definition}>
      <p className="label truncate">{label}</p>
      <p className="num text-xl font-semibold" title={full}>{value}</p>
      <div className="flex flex-wrap items-center gap-2">
        {delta && <Delta {...delta} />}
        {sub && <span className="text-xs text-muted">{sub}</span>}
      </div>
      {spark}
      {definition && <p className="line-clamp-2 text-xs text-faint">{definition}</p>}
      {(asOf || note) && <p className="text-xs text-faint">{[asOf && `as of ${asOf}`, note].filter(Boolean).join(' · ')}</p>}
    </div>
  );
}

export function TileGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 lg:grid-cols-4">{children}</div>;
}
