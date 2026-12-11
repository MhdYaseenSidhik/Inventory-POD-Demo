import { TablePage } from '../components/TablePage';
import { TileGrid, Tile } from '../components/Tile';
import { Section } from '../components/Page';
import { DataTable, type Col } from '../components/DataTable';
import { Inr, Qty, Sev, Tag } from '../components/Cells';
import type { Row } from '../data/types';
import { MAT_KEYS } from '../state/useScoped';
import { ratioPct } from '../data/format';

type H = { horizon: string; goingSlowOrNon: boolean; predictedClass: string; predictedIdleDays: number };
const hz = (r: Row, d: number) => (r.horizons as H[]).find((x) => x.horizon.startsWith(String(d)));
const hcol = (d: number): Col<Row> => ({ key: `h${d}`, label: `${d} months`, value: (r) => hz(r, d)?.predictedClass ?? '', render: (r) => {
  const h = hz(r, d); return h ? <span className={`badge ${h.goingSlowOrNon ? 'badge-warning' : 'badge-success'}`}>{h.predictedClass.replace('_', ' ').toLowerCase()}</span> : <span>–</span>; } });

const cols: Col<Row>[] = [
  { key: 'mat', label: 'Material', value: (r) => r.materialId },
  { key: 'plant', label: 'Plant', value: (r) => r.plantId },
  { key: 'risk', label: 'Risk', value: (r) => r.risk, render: (r) => <Sev v={r.risk} /> },
  { key: 'cur', label: 'Now', value: (r) => r.currentClass, render: (r) => <Tag v={r.currentClass} /> },
  hcol(3), hcol(6), hcol(12),
  { key: 'avail', label: 'Available', align: 'r', value: (r) => r.availableQty, render: (r) => <Qty v={r.availableQty} uom={r.uom} /> },
  { key: 'val', label: 'Value', align: 'r', value: (r) => r.valueInr, render: (r) => <Inr v={r.valueInr} /> },
  { key: 'why', label: 'Reason', value: (r) => r.reason, clamp: true },
];

const btCols: Col<Row>[] = [
  { key: 'h', label: 'Horizon', value: (r) => r.horizon },
  { key: 'o', label: 'Origin (prior data only)', value: (r) => r.originDate },
  { key: 'e', label: 'Outcome date', value: (r) => r.outcomeDate },
  { key: 'tp', label: 'True +', align: 'r', value: (r) => r.truePositive },
  { key: 'fp', label: 'False +', align: 'r', value: (r) => r.falsePositive },
  { key: 'fn', label: 'False −', align: 'r', value: (r) => r.falseNegative },
  { key: 'tn', label: 'True −', align: 'r', value: (r) => r.trueNegative },
  { key: 'p', label: 'Precision', align: 'r', value: (r) => r.precision, render: (r) => ratioPct(r.precision) },
  { key: 'rc', label: 'Recall', align: 'r', value: (r) => r.recall, render: (r) => ratioPct(r.recall) },
];

export default function FutureIdlePage() {
  return (
    <TablePage title="Future slow-moving" item="4" dataset="future_slow_moving" supports={MAT_KEYS} cols={cols} backtest tableTitle="Active items predicted to turn slow or non-moving"
      blurb="Active materials predicted to become slow- or non-moving within 3, 6 and 12 months of the forecast, with a risk level. The backtest below replays each horizon from 31 Dec 2024 on prior data only and compares it with what happened to 31 Dec 2025."
      tiles={(rows) => (
        <TileGrid>
          <Tile label="Active items assessed" value={String(rows.length)} />
          <Tile label="Flagged within 12 months" value={String(rows.filter((r) => (r.flaggedHorizons as unknown[]).length > 0).length)} sub="going slow or non-moving" />
          <Tile label="High risk" value={String(rows.filter((r) => r.risk === 'High').length)} />
          <Tile label="Medium risk" value={String(rows.filter((r) => r.risk === 'Medium').length)} />
        </TileGrid>
      )}
      extra={(_rows, ds) => (
        <Section title="Backtest by horizon (not a forecast)" sub="Origin 31 Dec 2024; the prediction uses the held-out 2025 model output; the outcome is the actual 2025 issues. The 12-month recall is low and reported as it is.">
          <DataTable name="future_idle_backtest" rows={ds.backtest as Row[]} cols={btCols} searchable={false} />
        </Section>
      )} />
  );
}
