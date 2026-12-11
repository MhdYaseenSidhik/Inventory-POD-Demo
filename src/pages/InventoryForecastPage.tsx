import { TablePage } from '../components/TablePage';
import { TileGrid, Tile } from '../components/Tile';
import { Section } from '../components/Page';
import { DataTable, type Col } from '../components/DataTable';
import { Inr, Qty } from '../components/Cells';
import { MAT_KEYS } from '../state/useScoped';
import { inr, num, ratioPct } from '../data/format';
import { groupBy } from '../data/selectors';
import type { Row } from '../data/types';

type P = { period: string; receiptsQty: number; forecastQty: number; closingQty: number; closingValueInr: number; floored: boolean };
const pc = (r: Row, i: number) => (r.periods as P[])[i];
const colFor = (i: number, name: string): Col<Row>[] => [
  { key: `c${i}`, label: `Closing ${name}`, align: 'r', value: (r) => pc(r, i).closingQty, render: (r) => <Qty v={pc(r, i).closingQty} uom={r.uom} /> },
  { key: `v${i}`, label: `Value ${name}`, align: 'r', value: (r) => pc(r, i).closingValueInr, render: (r) => <Inr v={pc(r, i).closingValueInr} /> },
];
const cols: Col<Row>[] = [
  { key: 'mat', label: 'Material', value: (r) => r.materialId }, { key: 'plant', label: 'Plant', value: (r) => r.plantId },
  { key: 'open', label: 'Opening 31 Dec 2025', align: 'r', value: (r) => r.openingQty, render: (r) => <Qty v={r.openingQty} uom={r.uom} /> },
  { key: 'rec', label: 'Receipts to 31 Dec 2026', align: 'r', value: (r) => pc(r, 2).receiptsQty, render: (r) => <Qty v={pc(r, 2).receiptsQty} uom={r.uom} /> },
  ...colFor(0, 'Mar 26'), ...colFor(1, 'Jun 26'), ...colFor(2, 'Dec 26'),
  { key: 'fl', label: 'Floored at 0', value: (r) => ((r.periods as P[]).some((x) => x.floored) ? 'Yes' : 'No') },
];

export default function InventoryForecastPage() {
  return (
    <TablePage title="Inventory forecast" item="1" dataset="inventory_forecast" supports={MAT_KEYS} cols={cols}
      blurb="Closing stock at the end of March, June and December 2026 = opening + open-PO receipts promised by the date − adjusted forecast consumption, never below 0. Quantities per unit, INR second."
      tiles={(rows, ds) => (
        <TileGrid>
          {[0, 1, 2].map((i) => <Tile key={i} label={`Closing value ${pc(rows[0] ?? ({ periods: [{}, {}, {}] } as Row), i)?.period ?? ''}`.trim()} value={inr(rows.reduce((a, r) => a + pc(r, i).closingValueInr, 0))} sub={`${rows.filter((r) => pc(r, i).floored).length} items floored at 0`} />)}
          <Tile label="Items" value={String(rows.length)} sub={`${(ds.valueByMonthEndInr as Row[]).length / 3} plants in the file`} />
        </TileGrid>
      )}
      extra={(_rows, ds) => (
        <Section title="Backtest of month-end stock (not a forecast)" sub={String(ds.note)}>
          <DataTable name="inventory_forecast_backtest" rows={ds.backtest as Row[]} searchable={false} cols={[
            { key: 'u', label: 'Unit', value: (r) => r.uom }, { key: 'm', label: 'Month end', value: (r) => r.monthEnd }, { key: 's', label: 'Series', align: 'r', value: (r) => r.series },
            { key: 'w', label: 'WAPE', align: 'r', value: (r) => r.wape, render: (r) => ratioPct(r.wape) },
            { key: 'acc', label: '1 − WAPE', align: 'r', value: (r) => 1 - r.wape, render: (r) => ratioPct(1 - r.wape) },
            { key: 'a', label: 'Actual closing', align: 'r', value: (r) => r.actualClosingQty, render: (r) => `${num(r.actualClosingQty)} ${r.uom}` },
            { key: 'e', label: 'Absolute error', align: 'r', value: (r) => r.absErrorQty, render: (r) => `${num(r.absErrorQty)} ${r.uom}` },
          ]} />
          <p className="text-xs text-faint">{groupBy(ds.backtest as Row[], (r) => r.uom).size} units backtested. Backtest, 2025 held-out, reconstructed opening.</p>
        </Section>
      )} backtest />
  );
}
