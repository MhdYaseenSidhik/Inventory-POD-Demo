import { useState } from 'react';
import { Check, MessageSquare, X } from 'lucide-react';
import { DataTable, type Col } from './DataTable';
import { Notice } from './Loaded';
import { Section } from './Page';
import { Inr, Qty } from './Cells';
import { allowed, PR_STATUSES, prKey, statusOf, type PrStatus, type PrStore } from '../data/prFlow';
import { dateTimeIst } from '../data/format';
import type { Row } from '../data/types';

const TONE: Record<PrStatus, string> = { Suggested: 'badge-info', 'Under review': 'badge-warning', Approved: 'badge-success', Rejected: 'badge-danger' };

interface Props { rows: Row[]; store: PrStore; onMove: (key: string, to: PrStatus, comment: string) => void; onComment: (key: string, comment: string) => void }

export function PrFlowPanel({ rows, store, onMove, onComment }: Props) {
  const [sel, setSel] = useState<string | null>(null);
  const [text, setText] = useState('');
  const counts = PR_STATUSES.map((s) => ({ s, n: rows.filter((r) => statusOf(store, prKey(r)) === s).length }));
  const row = rows.find((r) => prKey(r) === sel);
  const rec = sel ? store[sel] : undefined;
  const cur = sel ? statusOf(store, sel) : 'Suggested';
  const cols: Col<Row>[] = [
    { key: 'st', label: 'Flow status', value: (r) => statusOf(store, prKey(r)), render: (r) => <span className={`badge ${TONE[statusOf(store, prKey(r))]}`}>{statusOf(store, prKey(r))}</span> },
    { key: 'mat', label: 'Material', value: (r) => r.materialId }, { key: 'plant', label: 'Plant', value: (r) => r.plantId },
    { key: 'date', label: 'PR date', value: (r) => r.recommendedPrDate },
    { key: 'qty', label: 'Qty', align: 'r', value: (r) => r.recommendedQty, render: (r) => <Qty v={r.recommendedQty} uom={r.uom} /> },
    { key: 'val', label: 'Value', align: 'r', value: (r) => r.estimatedValueInr, render: (r) => <Inr v={r.estimatedValueInr} /> },
    { key: 'last', label: 'Last change', value: (r) => store[prKey(r)]?.history.slice(-1)[0]?.at ?? '', render: (r) => { const h = store[prKey(r)]?.history.slice(-1)[0]; return h ? dateTimeIst(h.at) : <span className="text-faint">none yet</span>; } },
    { key: 'n', label: 'Notes', align: 'r', value: (r) => store[prKey(r)]?.history.length ?? 0 },
  ];
  const exportRows = rows;
  void exportRows;
  return (
    <Section title="PR flow" sub="Suggested → Under review → Approved or Rejected. Click a row to move it, comment and read its history.">
      <Notice tone="info">Simulated - not connected. Moves are kept in this browser only; nothing is sent to any purchasing system. A rejection needs a comment.</Notice>
      <div className="flex flex-wrap gap-2" role="list" aria-label="PR flow counts">
        {counts.map((c) => <span key={c.s} role="listitem" className={`badge ${TONE[c.s]}`}>{c.s}: {c.n}</span>)}
      </div>
      <DataTable name="pr_flow" rows={rows} cols={cols} onRowClick={(r) => setSel(prKey(r))} maxHeight="22rem" />
      {row && (
        <div className="card flex flex-col gap-3 p-4" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-auto text-base">{row.materialId} · {row.plantId}</h3>
            <span className={`badge ${TONE[cur]}`}>{cur}</span>
            <button type="button" className="btn h-10 w-10 p-0" aria-label="Close PR panel" onClick={() => setSel(null)}><X size={16} /></button>
          </div>
          <p className="text-muted">{row.reason}</p>
          <label className="flex flex-col gap-1"><span className="label">Comment</span>
            <textarea className="field" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Why this move? Required when rejecting." /></label>
          <div className="flex flex-wrap gap-2">
            {allowed(cur).map((to) => (
              <button key={to} type="button" className={`btn ${to === 'Approved' ? 'btn-primary' : to === 'Rejected' ? 'btn-danger' : ''}`} disabled={to === 'Rejected' && !text.trim()}
                onClick={() => { onMove(sel!, to, text); setText(''); }}>
                {to === 'Approved' && <Check size={16} aria-hidden />}{to === 'Rejected' && <X size={16} aria-hidden />}Move to {to}
              </button>
            ))}
            <button type="button" className="btn" disabled={!text.trim()} onClick={() => { onComment(sel!, text); setText(''); }}><MessageSquare size={16} aria-hidden /> Add comment</button>
            {allowed(cur).length === 0 && <span className="self-center text-muted">Final status. No further moves.</span>}
          </div>
          <div>
            <p className="label mb-1">History</p>
            {!rec?.history.length ? <p className="text-muted">No history yet. The suggestion starts as Suggested.</p> : (
              <ol className="m-0 flex list-none flex-col gap-2 p-0">
                {[...rec.history].reverse().map((h, i) => (
                  <li key={i} className="rounded-sm bg-sunken px-3 py-2">
                    <span className="num text-xs text-faint">{dateTimeIst(h.at)} · {h.by}</span><br />
                    {h.from !== h.to ? <>{h.from} → <strong>{h.to}</strong></> : 'Comment'}{h.comment && <> — {h.comment}</>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </Section>
  );
}
