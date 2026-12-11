import { TablePage } from '../components/TablePage';
import { TileGrid, Tile } from '../components/Tile';
import { Tag } from '../components/Cells';
import type { Col } from '../components/DataTable';
import type { Row } from '../data/types';
import { MAT_KEYS } from '../state/useScoped';

const cols: Col<Row>[] = [
  { key: 'mat', label: 'Material', value: (r) => r.materialId },
  { key: 'plant', label: 'Plant', value: (r) => r.plantId },
  { key: 'class', label: 'Recommendation', value: (r) => r.mrpClass, render: (r) => <span className={`badge ${r.mrpClass === 'MRP Eligible' ? 'badge-success' : 'badge-warning'}`}>{r.mrpClass}</span> },
  { key: 'm', label: 'Months used (of 12)', align: 'r', value: (r) => r.monthsUsedOf12 },
  { key: 'mc', label: 'Movement', value: (r) => r.movementClass, render: (r) => <Tag v={r.movementClass} /> },
  { key: 'trend', label: 'Trend', value: (r) => r.trend },
  { key: 'bar', label: '2025 by month', value: (r) => (r.months as number[]).join(''), render: (r) => (
    <span className="inline-flex gap-1" role="img" aria-label={`Used in ${r.monthsUsedOf12} of 12 months`}>
      {(r.months as number[]).map((m, i) => <span key={i} className={`h-3 w-2 rounded-sm ${m ? 'bg-accent' : 'bg-line'}`} />)}
    </span>
  ) },
  { key: 'why', label: 'Reason', value: (r) => r.reason, clamp: true },
];

export default function MrpPage() {
  return (
    <TablePage title="MRP eligibility" item="8" dataset="mrp_eligibility" supports={MAT_KEYS} cols={cols}
      blurb="MRP Eligible when the item was used in at least 9 of the last 12 months and is Active; otherwise Manual."
      tiles={(rows) => (
        <TileGrid>
          <Tile label="MRP Eligible" value={String(rows.filter((r) => r.mrpClass === 'MRP Eligible').length)} sub="used ≥ 9 of 12 months and Active" />
          <Tile label="Manual" value={String(rows.filter((r) => r.mrpClass !== 'MRP Eligible').length)} sub="everything else" />
          <Tile label="Rising trend" value={String(rows.filter((r) => r.trend === 'Rising').length)} />
          <Tile label="Falling trend" value={String(rows.filter((r) => r.trend === 'Falling').length)} />
        </TileGrid>
      )} />
  );
}
