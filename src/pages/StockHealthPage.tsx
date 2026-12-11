import { TablePage } from '../components/TablePage';
import { TileGrid, Tile } from '../components/Tile';
import { Inr, Qty, Tag } from '../components/Cells';
import type { Col } from '../components/DataTable';
import type { Row } from '../data/types';
import { MAT_KEYS } from '../state/useScoped';
import { inr, num } from '../data/format';

const cols: Col<Row>[] = [
  { key: 'mat', label: 'Material', value: (r) => r.materialId },
  { key: 'desc', label: 'Description', value: (r) => r.description, clamp: true },
  { key: 'plant', label: 'Plant', value: (r) => r.plantId },
  { key: 'tags', label: 'Flags', value: (r) => (r.tags as string[]).join(' | '), render: (r) => <span className="flex flex-wrap gap-1">{(r.tags as string[]).map((t) => <Tag key={t} v={t === 'DOH_OVER_180' ? 'DOH>180' : t} />)}</span> },
  { key: 'crit', label: 'Criticality', value: (r) => r.criticality, render: (r) => <Tag v={r.criticality} /> },
  { key: 'avail', label: 'Available', align: 'r', value: (r) => r.availableQty, render: (r) => <Qty v={r.availableQty} uom={r.uom} /> },
  { key: 'ss', label: 'Safety stock', align: 'r', value: (r) => r.safetyStockQty, render: (r) => <Qty v={r.safetyStockQty} uom={r.uom} /> },
  { key: 'max', label: 'Max stock', align: 'r', value: (r) => r.maxStockQty, render: (r) => <Qty v={r.maxStockQty} uom={r.uom} /> },
  { key: 'doh', label: 'Days on hand', align: 'r', value: (r) => r.daysOnHand, render: (r) => num(r.daysOnHand, 0) },
  { key: 'excess', label: 'Excess (qty)', align: 'r', value: (r) => r.excessQty, render: (r) => <Qty v={r.excessQty} uom={r.uom} /> },
  { key: 'val', label: 'Value', align: 'r', value: (r) => r.valueInr, render: (r) => <Inr v={r.valueInr} /> },
  { key: 'why', label: 'Reason', value: (r) => r.reason, clamp: true },
];

export default function StockHealthPage() {
  return (
    <TablePage title="Stock health flags" item="2" dataset="stock_flags" supports={MAT_KEYS} cols={cols}
      blurb="Understock, critical shortage, overstock (above 1.5× max) and days on hand above 180. The rule beats the source flag; mismatches are reported in the data profile."
      tiles={(rows) => {
        const c = (t: string) => rows.filter((r) => (r.tags as string[]).includes(t)).length;
        const excess = rows.filter((r) => (r.tags as string[]).includes('OVERSTOCK')).reduce((a, r) => a + (r.excessValueInr ?? 0), 0);
        return (
          <TileGrid>
            <Tile label="Critical shortage" value={String(c('CRITICAL_SHORTAGE'))} sub="below safety stock, vital" />
            <Tile label="Understock" value={String(c('UNDERSTOCK'))} sub="below safety stock" />
            <Tile label="Overstock" value={String(c('OVERSTOCK'))} sub={`excess ${inr(excess)}`} definition="Available above 1.5 × max stock; excess = above max, overstock items only." />
            <Tile label="DOH > 180" value={String(c('DOH_OVER_180'))} sub="days on hand above 180" />
          </TileGrid>
        );
      }} />
  );
}
