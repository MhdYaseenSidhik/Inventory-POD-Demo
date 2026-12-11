import { useMemo, useState } from 'react';
import { Page, Section, FilterNote } from '../components/Page';
import { TileGrid, Tile } from '../components/Tile';
import { Gate } from '../components/Loaded';
import { DataTable, type Col } from '../components/DataTable';
import { Inr, Tag } from '../components/Cells';
import { useScoped, MAT_KEYS } from '../state/useScoped';
import { inr, inrFull, pct } from '../data/format';
import { sum } from '../data/selectors';
import type { Row } from '../data/types';

const cols: Col<Row>[] = [
  { key: 'mat', label: 'Material', value: (r) => r.materialId },
  { key: 'plant', label: 'Plant', value: (r) => r.plantId },
  { key: 'cls', label: 'Class', value: (r) => r.class, render: (r) => <Tag v={r.class} /> },
  { key: 'ex', label: 'Excess', align: 'r', value: (r) => r.excessValueInr, render: (r) => <Inr v={r.excessValueInr} /> },
  { key: 'idle', label: 'SM/NM/obsolete', align: 'r', value: (r) => r.idleValueInr, render: (r) => <Inr v={r.idleValueInr} /> },
  { key: 'opp', label: 'Opportunity (counted once)', align: 'r', value: (r) => r.opportunityValueInr, render: (r) => <Inr v={r.opportunityValueInr} /> },
  { key: 'why', label: 'Reason', value: (r) => r.reason, clamp: true },
];

export default function OpportunityPage() {
  const sc = useScoped('opportunity', MAT_KEYS);
  const [target, setTarget] = useState<number | null>(null);
  const sm = sc.data?.summary as Row | undefined;
  const t = target ?? (sm?.targetPct as number | undefined) ?? 10;
  const opp = useMemo(() => sum(sc.rows, 'opportunityValueInr'), [sc.rows]);
  const gross = (sm?.grossInventoryValueInr as number | undefined) ?? 0;
  const filtered = sc.rows.length !== (sc.data?.rows.length ?? 0);
  const pctOfGross = gross ? (opp / gross) * 100 : 0;
  return (
    <Page title="Opportunity" item="12" blurb="Excess (overstock items only) plus slow-moving, non-moving and obsolete stock, each item counted once, against an editable reduction target, with projected inventory and working capital released at 3, 6 and 12 months.">
      <FilterNote supports={MAT_KEYS} extra="Percentages use the portfolio gross inventory value from the file; the projected horizons below are portfolio totals." />
      <Gate loading={sc.loading} error={sc.error}>
        <TileGrid>
          <Tile label="Opportunity" value={inr(opp)} full={inrFull(opp)} sub={filtered ? 'selected items' : 'all items'} definition="Excess above max for overstock items, plus idle value for slow/non-moving/obsolete, each item once." />
          <Tile label="% of gross inventory" value={pct(pctOfGross)} sub={`gross ${inr(gross)}`} />
          <Tile label="Target*" value={pct(t)} sub={pctOfGross >= t ? 'opportunity exceeds the target' : 'below target'} definition="Editable. 10% default; HZL to confirm." />
          <Tile label="Target value" value={inr((gross * t) / 100)} full={inrFull((gross * t) / 100)} sub="target % × gross" />
        </TileGrid>
        <div className="card flex flex-wrap items-end gap-3 p-4">
          <label className="flex flex-col gap-1"><span className="label">Reduction target (% of gross inventory)</span>
            <input className="field w-32" type="number" min={0} max={100} step={0.5} value={t} onChange={(e) => setTarget(Number(e.target.value))} /></label>
          <button type="button" className="btn" onClick={() => setTarget(null)}>Reset to 10%</button>
          <p className="text-muted">Edits stay in this session only; nothing is written back.</p>
        </div>
        <Section title="Projected inventory and working capital released" sub={(sm?.horizonNote as string) ?? ''}>
          <DataTable name="opportunity_horizons" rows={(sm?.horizons as Row[]) ?? []} searchable={false} cols={[
            { key: 'p', label: 'Horizon', value: (r) => r.period },
            { key: 'v', label: 'Projected inventory', align: 'r', value: (r) => r.projectedInventoryValueInr, render: (r) => <Inr v={r.projectedInventoryValueInr} /> },
            { key: 'w', label: 'Working capital released', align: 'r', value: (r) => r.workingCapitalReleasedInr, render: (r) => <Inr v={r.workingCapitalReleasedInr} /> },
          ]} />
        </Section>
        <Section title="Items" sub={sc.data?.reason as string}>
          <DataTable name="opportunity" rows={sc.rows} cols={cols} initialSort={{ key: 'opp', desc: true }} />
        </Section>
      </Gate>
    </Page>
  );
}
