import { TablePage } from '../components/TablePage';
import { TileGrid, Tile } from '../components/Tile';
import { Qty } from '../components/Cells';
import type { Col } from '../components/DataTable';
import type { Row } from '../data/types';
import { MAT_KEYS } from '../state/useScoped';
import { dateLabel, num } from '../data/format';

const cols: Col<Row>[] = [
  { key: 'mat', label: 'Material', value: (r) => r.materialId },
  { key: 'plant', label: 'Plant', value: (r) => r.plantId },
  { key: 'cur', label: 'Current ROP', align: 'r', value: (r) => r.currentRopQty, render: (r) => <Qty v={r.currentRopQty} uom={r.uom} /> },
  { key: 'sug', label: 'Suggested ROP', align: 'r', value: (r) => r.suggestedRopQty, render: (r) => <Qty v={r.suggestedRopQty} uom={r.uom} /> },
  { key: 'diff', label: 'Difference', align: 'r', value: (r) => r.diffPct, render: (r) => <span className={r.flag ? 'font-semibold text-warning' : ''}>{r.diffPct > 0 ? '+' : ''}{num(r.diffPct, 1)}%</span> },
  { key: 'flag', label: '> 10%', value: (r) => (r.flag ? 'Flag' : 'OK'), render: (r) => <span className={`badge ${r.flag ? 'badge-warning' : 'badge-success'}`}>{r.flag ? 'Review' : 'Within 10%'}</span> },
  { key: 'ss', label: 'Safety stock', align: 'r', value: (r) => r.currentSafetyStockQty, render: (r) => <Qty v={r.currentSafetyStockQty} uom={r.uom} /> },
  { key: 'sss', label: 'Suggested SS', align: 'r', value: (r) => r.suggestedSafetyStockQty, render: (r) => <Qty v={r.suggestedSafetyStockQty} uom={r.uom} /> },
  { key: 'lt', label: 'Lead time mean (d)', align: 'r', value: (r) => r.leadTimeMeanDays, render: (r) => num(r.leadTimeMeanDays, 1) },
  { key: 'last', label: 'Last change', value: (r) => r.lastChangeDate, render: (r) => dateLabel(r.lastChangeDate) },
  { key: 'n', label: 'Changes', align: 'r', value: (r) => r.changes },
];

export default function RopPage() {
  return (
    <TablePage title="ROP review" item="9" dataset="rop_review" supports={MAT_KEYS} cols={cols} initialSort={{ key: 'diff' }}
      blurb="Reorder-point change history, with a suggested ROP and safety stock against the current values. Differences above 10% are flagged for review."
      tiles={(rows) => (
        <TileGrid>
          <Tile label="Items reviewed" value={String(rows.length)} sub="one row per material × plant" />
          <Tile label="Flagged > 10%" value={String(rows.filter((r) => r.flag).length)} sub="suggested ROP differs from current by more than 10%" />
          <Tile label="Within 10%" value={String(rows.filter((r) => !r.flag).length)} />
          <Tile label="With a change in history" value={String(rows.filter((r) => r.changes > 0).length)} sub="rop_history.json" />
        </TileGrid>
      )} />
  );
}
