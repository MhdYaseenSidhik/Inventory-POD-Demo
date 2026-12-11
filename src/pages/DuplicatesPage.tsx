import { TablePage } from '../components/TablePage';
import { TileGrid, Tile } from '../components/Tile';
import type { Col } from '../components/DataTable';
import type { Row } from '../data/types';

const cols: Col<Row>[] = [
  { key: 'a', label: 'Material A', value: (r) => `${r.materialIdA}` },
  { key: 'da', label: 'Description A', value: (r) => r.descriptionA, clamp: true },
  { key: 'b', label: 'Material B', value: (r) => `${r.materialIdB}` },
  { key: 'db', label: 'Description B', value: (r) => r.descriptionB, clamp: true },
  { key: 'g', label: 'Group', value: (r) => r.materialGroup },
  { key: 's', label: 'Score', align: 'r', value: (r) => r.score, render: (r) => (r.score as number).toFixed(2) },
  { key: 'st', label: 'Status', value: (r) => r.status, render: (r) => <span className="badge badge-warning">{r.status}</span> },
  { key: 'why', label: 'Reason', value: (r) => r.reason, clamp: true },
];

export default function DuplicatesPage() {
  return (
    <TablePage title="Duplicate materials" item="10" dataset="duplicates" supports={['cat', 'group', 'type']} cols={cols} initialSort={{ key: 's', desc: true }}
      blurb="Possible duplicates inside a material group, matched on description ignoring case, word order and typos. Every pair is Needs review: a person confirms before anything is merged."
      tiles={(rows) => (
        <TileGrid>
          <Tile label="Pairs found" value={String(rows.length)} sub="all Needs review" />
          <Tile label="Score 1.00" value={String(rows.filter((r) => r.score === 1).length)} sub="identical after normalising" />
          <Tile label="Below 1.00" value={String(rows.filter((r) => r.score < 1).length)} sub="similar, possible typo" />
        </TileGrid>
      )} />
  );
}
