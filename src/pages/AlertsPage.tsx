import { TablePage } from '../components/TablePage';
import { TileGrid, Tile } from '../components/Tile';
import { Basis, Sev } from '../components/Cells';
import type { Col } from '../components/DataTable';
import type { Row } from '../data/types';
import { MAT_KEYS } from '../state/useScoped';
import { useRoute } from '../state/FilterContext';
import { groupBy } from '../data/selectors';

const cols: Col<Row>[] = [
  { key: 'sev', label: 'Severity', value: (r) => r.severity, render: (r) => <Sev v={r.severity} /> },
  { key: 'type', label: 'Alert', value: (r) => r.alertType },
  { key: 'basis', label: 'Rule / Prediction', value: (r) => r.basis, render: (r) => <Basis v={r.basis} /> },
  { key: 'mat', label: 'Material', value: (r) => r.materialId },
  { key: 'plant', label: 'Plant', value: (r) => r.plantId },
  { key: 'owner', label: 'Owner*', value: (r) => r.owner },
  { key: 'action', label: 'Action', value: (r) => r.action, clamp: true },
  { key: 'reason', label: 'Reason', value: (r) => r.reason, clamp: true },
];

export default function AlertsPage() {
  const { filters } = useRoute();
  void filters;
  return (
    <TablePage title="Alerts" item="7" dataset="alerts" supports={MAT_KEYS} cols={cols} initialSort={{ key: 'sev' }}
      blurb="Over/understock, slow- and non-moving, predicted slow/non-moving, forecast shortage and excess, PR timing, overdue PR and PO, excess on order. Each carries severity, owner, action and whether it is a Rule or a Prediction."
      tiles={(rows) => {
        const by = groupBy(rows, (r) => r.severity);
        const t = groupBy(rows, (r) => r.alertType);
        return (
          <TileGrid>
            {['Critical', 'High', 'Medium', 'Low'].map((s) => <Tile key={s} label={`${s} severity`} value={String(by.get(s)?.length ?? 0)} sub="alerts in current filters" />)}
            <Tile label="Rule-based" value={String(rows.filter((r) => r.basis === 'Rule').length)} sub="derived from stock rules" />
            <Tile label="Prediction-based" value={String(rows.filter((r) => r.basis === 'Prediction').length)} sub="derived from the forecast" />
            <Tile label="Alert types" value={String(t.size)} sub="distinct types present" />
            <Tile label="Owners*" value={String(new Set(rows.map((r) => r.owner)).size)} sub="role titles are assumed, HZL to confirm" />
          </TileGrid>
        );
      }} />
  );
}
