import { TablePage } from '../components/TablePage';
import { TileGrid, Tile } from '../components/Tile';
import { Inr, Qty } from '../components/Cells';
import type { Col } from '../components/DataTable';
import type { Row } from '../data/types';
import { MAT_KEYS } from '../state/useScoped';
import { inr, inrFull, num } from '../data/format';
import { sum } from '../data/selectors';

const cols: Col<Row>[] = [
  { key: 'mat', label: 'Material', value: (r) => r.materialId },
  { key: 'plant', label: 'Plant', value: (r) => r.plantId },
  { key: 'cur', label: 'Current qty', align: 'r', value: (r) => r.currentQty, render: (r) => <Qty v={r.currentQty} uom={r.uom} /> },
  { key: 'adv', label: 'Advised qty', align: 'r', value: (r) => r.advisedQty, render: (r) => <Qty v={r.advisedQty} uom={r.uom} /> },
  { key: 'dq', label: 'Difference', align: 'r', value: (r) => r.differenceQty, render: (r) => <Qty v={r.differenceQty} uom={r.uom} /> },
  { key: 'cv', label: 'Current value', align: 'r', value: (r) => r.currentValueInr, render: (r) => <Inr v={r.currentValueInr} /> },
  { key: 'av', label: 'Advised value', align: 'r', value: (r) => r.advisedValueInr, render: (r) => <Inr v={r.advisedValueInr} /> },
  { key: 'hs', label: 'Holding saving / yr', align: 'r', value: (r) => r.holdingSavingPerYearInr, render: (r) => <Inr v={r.holdingSavingPerYearInr} /> },
  { key: 'hi', label: 'Holding increase / yr', align: 'r', value: (r) => r.holdingCostIncreasePerYearInr, render: (r) => <Inr v={r.holdingCostIncreasePerYearInr} /> },
  { key: 'pc', label: 'PRs 2025', align: 'r', value: (r) => r.currentPrCount2025 },
  { key: 'pa', label: 'PRs advised', align: 'r', value: (r) => r.advisedPrCount },
];

export default function SavingsPage() {
  return (
    <TablePage title="Savings" item="11" dataset="savings" supports={MAT_KEYS} cols={cols}
      blurb="Current versus advised stock quantity and PR count, with holding-cost effect at 8% a year*. Quantities stay per unit of measure; INR and PR counts are totals."
      tiles={(rows) => {
        const s = sum(rows, 'holdingSavingPerYearInr'); const i = sum(rows, 'holdingCostIncreasePerYearInr');
        return (
          <TileGrid>
            <Tile label="Holding saving / year*" value={inr(s)} full={inrFull(s)} sub="8% a year of value above advised" />
            <Tile label="Holding cost increase / year*" value={inr(i)} full={inrFull(i)} sub="where advised stock is above current" />
            <Tile label="PRs in 2025" value={num(sum(rows, 'currentPrCount2025'))} sub="current" />
            <Tile label="PRs advised" value={num(sum(rows, 'advisedPrCount'))} sub={`${num(sum(rows, 'prCountDifference'))} fewer; MOQ of 1 assumed*`} />
          </TileGrid>
        );
      }} />
  );
}
