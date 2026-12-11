import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Page, Section, FilterNote } from '../components/Page';
import { Gate, Notice } from '../components/Loaded';
import { TileGrid, Tile } from '../components/Tile';
import { DataTable, type Col } from '../components/DataTable';
import { PrFlowPanel } from '../components/PrFlowPanel';
import { Inr, Qty, Tag } from '../components/Cells';
import { useScoped, MAT_PR } from '../state/useScoped';
import { addComment, loadStore, prKey, saveStore, transition, type PrStatus, type PrStore } from '../data/prFlow';
import { downloadCsv } from '../lib/csv';
import { inr, inrFull, num } from '../data/format';
import { sum } from '../data/selectors';
import type { Row } from '../data/types';

const BY = 'Planner (demo user)';

export default function ReplenishmentPage() {
  const sc = useScoped('pr_recommendations', MAT_PR);
  const [store, setStore] = useState<PrStore>(loadStore);
  useEffect(() => saveStore(store), [store]);
  const now = () => new Date().toISOString();
  const onMove = useCallback((key: string, to: PrStatus, c: string) => setStore((s) => transition(s, key, to, BY, c, now())), []);
  const onComment = useCallback((key: string, c: string) => setStore((s) => addComment(s, key, BY, c, now())), []);
  const rows = sc.rows;
  const raise = rows.filter((r) => r.recommendedPrDate === 'Raise now');
  const covered = rows.filter((r) => r.coveredByPipeline);
  const cols: Col<Row>[] = [
    { key: 'when', label: 'PR date', value: (r) => (r.recommendedPrDate === 'Raise now' ? `Raise now (${r.daysOverdue} d overdue)` : r.recommendedPrDate),
      render: (r) => (r.recommendedPrDate === 'Raise now' ? <span className="badge badge-danger">Raise now · {r.daysOverdue} d overdue</span> : r.recommendedPrDate) },
    { key: 'mat', label: 'Material', value: (r) => r.materialId }, { key: 'plant', label: 'Plant', value: (r) => r.plantId },
    { key: 'crit', label: 'Criticality', value: (r) => r.criticality, render: (r) => <Tag v={r.criticality} /> },
    { key: 'avail', label: 'Stock', align: 'r', value: (r) => r.availableQty, render: (r) => <Qty v={r.availableQty} uom={r.uom} /> },
    { key: 'pipe', label: 'Pipeline', align: 'r', value: (r) => r.pipelineQty, render: (r) => <Qty v={r.pipelineQty} uom={r.uom} /> },
    { key: 'rop', label: 'ROP', align: 'r', value: (r) => r.reorderPointQty, render: (r) => <Qty v={r.reorderPointQty} uom={r.uom} /> },
    { key: 'qty', label: 'Order qty', align: 'r', value: (r) => r.recommendedQty, render: (r) => <Qty v={r.recommendedQty} uom={r.uom} /> },
    { key: 'moq', label: 'MOQ / multiple', align: 'r', value: (r) => `${r.minOrderQty} / ${r.orderMultiple}` },
    { key: 'val', label: 'Value', align: 'r', value: (r) => r.estimatedValueInr, render: (r) => <Inr v={r.estimatedValueInr} /> },
    { key: 'pt', label: 'PR type*', value: (r) => r.prType }, { key: 'sd', label: 'Shutdown', value: (r) => (r.shutdownFlag ? `Yes (${r.shutdownId})` : 'No') },
    { key: 'cov', label: 'Pipeline cover', value: (r) => (r.coveredByPipeline ? 'Covered by pipeline' : 'Not covered'), render: (r) => (r.coveredByPipeline ? <span className="badge badge-info">Covered by pipeline</span> : <span className="badge badge-warning">Below ROP, no cover</span>) },
    { key: 'basis', label: 'Basis', value: (r) => r.basis }, { key: 'why', label: 'Reason', value: (r) => r.reason, clamp: true },
  ];
  const exportHistory = () => {
    const out: (string | number)[][] = [];
    for (const rec of Object.values(store)) for (const h of rec.history) out.push([rec.key, h.at, h.from ?? '', h.to, h.by, h.comment]);
    downloadCsv('pr_flow_history', ['material|plant', 'at', 'from', 'to', 'by', 'comment'], out);
  };
  return (
    <Page title="Replenishment & PR flow" item="5" blurb="For active items that are not overstock: the date stock plus pipeline reaches the reorder point, and the quantity to order up to max stock respecting MOQ and order multiple. At or below ROP shows Raise now with the days overdue."
      actions={<button type="button" className="btn no-print" onClick={exportHistory}><Download size={16} aria-hidden /> PR history CSV</button>}>
      <FilterNote supports={MAT_PR} extra="PR type is the proposed* type for the recommended PR; HZL to confirm." />
      <Gate loading={sc.loading} error={sc.error}>
        <TileGrid>
          <Tile label="Recommendations" value={String(rows.length)} sub={`value ${inr(sum(rows, 'estimatedValueInr'))}`} full={inrFull(sum(rows, 'estimatedValueInr'))} />
          <Tile label="Raise now" value={String(raise.length)} sub={`${num(sum(raise, 'daysOverdue'))} overdue days in total`} definition="Stock plus pipeline is already at or below the reorder point." />
          <Tile label="Covered by pipeline" value={String(covered.length)} sub="below ROP on stock, covered by open POs" definition="Flagged: pipeline-covered items that are below ROP." />
          <Tile label="Shutdown-linked" value={String(rows.filter((r) => r.shutdownFlag).length)} sub="needed for a planned shutdown" />
        </TileGrid>
        {covered.length > 0 && <Notice tone="info">{covered.length} recommendations are below the reorder point on stock alone but covered by the open-PO pipeline; they are flagged so a PR is not raised twice.</Notice>}
        <Section title="Recommendations" sub={sc.data?.reason as string}>
          <DataTable name="pr_recommendations" rows={rows} cols={cols} initialSort={{ key: 'when' }} />
        </Section>
        <PrFlowPanel rows={rows} store={store} onMove={onMove} onComment={onComment} />
      </Gate>
    </Page>
  );
}
