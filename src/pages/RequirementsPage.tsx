import { useMemo, useState } from 'react';
import { TablePage } from '../components/TablePage';
import { TileGrid, Tile } from '../components/Tile';
import { Segmented } from '../components/UomSelect';
import { Inr, Qty, Tag } from '../components/Cells';
import { Notice } from '../components/Loaded';
import type { Col } from '../components/DataTable';
import type { Row } from '../data/types';
import { MAT_KEYS } from '../state/useScoped';
import { inr, inrFull, num } from '../data/format';
import { sum, sumByUom } from '../data/selectors';

const PERIODS = [{ v: 0, t: 'to 31 Mar 2026' }, { v: 1, t: 'to 30 Jun 2026' }, { v: 2, t: 'to 31 Dec 2026' }];

export default function RequirementsPage() {
  const [p, setP] = useState(0);
  const per = (r: Row) => (r.periods as Row[])[p];
  const cols: Col<Row>[] = useMemo(() => [
    { key: 'mat', label: 'Material', value: (r) => r.materialId },
    { key: 'plant', label: 'Plant', value: (r) => r.plantId },
    { key: 'cls', label: 'Class', value: (r) => r.movementClass, render: (r) => <Tag v={r.movementClass} /> },
    { key: 'fc', label: 'Forecast', align: 'r', value: (r) => per(r).forecastQty, render: (r) => <Qty v={per(r).forecastQty} uom={r.uom} /> },
    { key: 'pm', label: 'Planned maint.', align: 'r', value: (r) => per(r).plannedMaintenanceQty, render: (r) => <Qty v={per(r).plannedMaintenanceQty} uom={r.uom} /> },
    { key: 'pj', label: 'Project (separate)', align: 'r', value: (r) => per(r).projectQty, render: (r) => <Qty v={per(r).projectQty} uom={r.uom} /> },
    { key: 'gross', label: 'Gross', align: 'r', value: (r) => per(r).grossQty, render: (r) => <Qty v={per(r).grossQty} uom={r.uom} /> },
    { key: 'ss', label: 'Safety stock', align: 'r', value: (r) => per(r).safetyStockQty, render: (r) => <Qty v={per(r).safetyStockQty} uom={r.uom} /> },
    { key: 'stk', label: 'Stock', align: 'r', value: (r) => per(r).stockQty, render: (r) => <Qty v={per(r).stockQty} uom={r.uom} /> },
    { key: 'po', label: 'Open PO due', align: 'r', value: (r) => per(r).openPoDueQty, render: (r) => <Qty v={per(r).openPoDueQty} uom={r.uom} /> },
    { key: 'net', label: 'Net requirement', align: 'r', value: (r) => per(r).netQty, render: (r) => <strong><Qty v={per(r).netQty} uom={r.uom} /></strong> },
    { key: 'inr', label: 'Net value', align: 'r', value: (r) => per(r).netValueInr, render: (r) => <Inr v={per(r).netValueInr} /> },
    { key: 'lt', label: 'Lead time mean ± sd (d)', align: 'r', value: (r) => r.leadTimeMeanDays, render: (r) => `${num(r.leadTimeMeanDays, 0)} ± ${num(r.leadTimeStdDays, 0)}` },
    { key: 'sss', label: 'Suggested SS', align: 'r', value: (r) => r.suggestedSafetyStockQty, render: (r) => <Qty v={r.suggestedSafetyStockQty} uom={r.uom} /> },
    { key: 'prd', label: 'PR date', value: (r) => r.recommendedPrDate, render: (r) => (r.prStatus === 'Raise now' ? <span className="badge badge-danger">Raise now</span> : r.prStatus === 'Planned' ? r.recommendedPrDate : <span className="text-faint">No 2026 requirement</span>) },
    { key: 'model', label: 'In model', value: (r) => (r.inModel ? 'Yes' : 'No'), render: (r) => (r.inModel ? <span className="badge badge-success">Model</span> : <span className="badge" title={r.reason}>Planned reqs only</span>) },
  ], [p]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <TablePage title="Requirement forecast" dataset="requirement_forecast" supports={MAT_KEYS} cols={cols} initialSort={{ key: 'inr', desc: true }}
      blurb="Gross = adjusted forecast + project requirements due in the period (planned maintenance is already a model input, so it is not added twice). Net = gross + safety stock − stock − open PO due, never below 0. Quantities per unit; INR second."
      actions={<div className="no-print"><Segmented label="Period" value={p} onChange={setP} options={PERIODS} /></div>}
      tiles={(rows) => (
        <>
          <TileGrid>
            <Tile label="Net requirement value" value={inr(sum(rows.map((r) => per(r)), 'netValueInr'))} full={inrFull(sum(rows.map((r) => per(r)), 'netValueInr'))} sub={PERIODS[p].t} />
            <Tile label="Gross requirement value" value={inr(sum(rows.map((r) => per(r)), 'grossValueInr'))} full={inrFull(sum(rows.map((r) => per(r)), 'grossValueInr'))} sub="forecast + project" />
            <Tile label="Items with a net need" value={String(rows.filter((r) => per(r).netQty > 0).length)} sub={`of ${rows.length} item-plants`} />
            <Tile label="Raise now" value={String(rows.filter((r) => r.prStatus === 'Raise now').length)} sub="stock-out need date already passed" />
          </TileGrid>
          <Tile label="Net quantity by unit (never summed across units)" value={Object.entries(sumByUom(rows.map((r) => ({ ...per(r), uom: r.uom })), 'netQty')).map(([u, v]) => `${num(v)} ${u}`).join(' · ') || '–'} />
          <Notice tone="info">Obsolete, non-moving and no-movement items are listed with a zero consumption forecast plus planned and project requirements, and the reason (hover the "Planned reqs only" badge). Project requirements are kept separate from the consumption forecast.</Notice>
        </>
      )} />
  );
}
