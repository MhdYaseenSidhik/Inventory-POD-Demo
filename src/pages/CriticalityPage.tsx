import { TablePage } from '../components/TablePage';
import { TileGrid, Tile } from '../components/Tile';
import { Sev, Tag } from '../components/Cells';
import type { Col } from '../components/DataTable';
import type { Row } from '../data/types';
import { MAT_SHUT } from '../state/useScoped';
import { num } from '../data/format';
import { Notice } from '../components/Loaded';

const cols: Col<Row>[] = [
  { key: 'mat', label: 'Material', value: (r) => r.materialId },
  { key: 'plant', label: 'Plant', value: (r) => r.plantId },
  { key: 'level', label: 'Level', value: (r) => r.level, render: (r) => <Sev v={r.level} /> },
  { key: 'score', label: 'Score', align: 'r', value: (r) => r.score, render: (r) => num(r.score, 1) },
  { key: 'mc', label: 'Material crit.', value: (r) => r.materialCriticality, render: (r) => <Tag v={r.materialCriticality} /> },
  { key: 'ec', label: 'Equipment crit.', value: (r) => r.equipmentCriticality, render: (r) => <Tag v={r.equipmentCriticality} /> },
  { key: 'risk', label: 'Stock-out risk', align: 'r', value: (r) => r.stockoutRisk, render: (r) => num(r.stockoutRisk, 2) },
  { key: 'cover', label: 'Cover (d)', align: 'r', value: (r) => r.coverDays, render: (r) => num(r.coverDays) },
  { key: 'lt', label: 'Lead time (d)', align: 'r', value: (r) => r.leadTimeDays, render: (r) => num(r.leadTimeDays) },
  { key: 'ratio', label: 'Cover ÷ lead', align: 'r', value: (r) => r.coverToLeadTimeRatio, render: (r) => num(r.coverToLeadTimeRatio, 2) },
  { key: 'sd', label: 'Shutdown-linked', value: (r) => (r.shutdownLinked ? 'Yes' : 'No') },
  { key: 'why', label: 'Reason', value: (r) => r.reason, clamp: true },
];

export default function CriticalityPage() {
  return (
    <TablePage title="Criticality score" item="6" dataset="criticality_score" supports={MAT_SHUT} cols={cols} initialSort={{ key: 'score', desc: true }}
      blurb="High / Medium / Low from a 0-100 score built from material criticality, equipment criticality, stock-out risk, cover versus lead time and shutdown. Weights and bands are assumed*."
      tiles={(rows, ds) => {
        const w = ds.weights as Record<string, number>;
        return (
          <>
            <TileGrid>
              {['High', 'Medium', 'Low'].map((l) => <Tile key={l} label={`${l} criticality`} value={String(rows.filter((r) => r.level === l).length)} sub={`score ${(ds.bands as Record<string, string>)[l]}`} />)}
              <Tile label="Shutdown-linked" value={String(rows.filter((r) => r.shutdownLinked).length)} sub="items needed in a planned shutdown" />
            </TileGrid>
            <Notice tone="info">Weights* (points): {Object.entries(w).map(([k, v]) => `${k} ${v}`).join(' · ')}. HZL to confirm.</Notice>
          </>
        );
      }} />
  );
}
