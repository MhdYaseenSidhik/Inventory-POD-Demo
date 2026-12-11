import { useMemo, useState } from 'react';
import { Page, Section, FilterNote } from '../components/Page';
import { Gate, Notice } from '../components/Loaded';
import { DataTable } from '../components/DataTable';
import { Chart, axisStyle } from '../components/Chart';
import { Tile, TileGrid } from '../components/Tile';
import { Inr } from '../components/Cells';
import { Segmented } from '../components/UomSelect';
import { useCore, useDataset } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { inr, inrFull, pct, signed } from '../data/format';
import { bucket, type Line } from '../data/budget';
import type { Dataset } from '../data/types';

type By = 'month' | 'plant' | 'group';

export default function PlanVsActualPage() {
  const { dims } = useCore();
  const { filters } = useRoute();
  const ds = useDataset<Dataset>('plan_vs_actual');
  const [by, setBy] = useState<By>('month');
  const rows = useMemo(() => (ds.data?.rows ?? []).filter((r) => (!filters.plant || r.plantId === filters.plant) && (!filters.group || r.materialGroup === filters.group) && (!filters.type || r.materialType === filters.type)
    && (!filters.cat || dims.materialGroups.find((g) => g.code === r.materialGroup)?.proposedCategory === filters.cat) && (filters.shutdown === '' || (filters.shutdown === 'yes') === !!r.shutdownDriven)), [ds.data, filters, dims]);
  const lines = useMemo(() => rows.map((r) => ({ month: r.month, plantId: r.plantId, materialGroup: r.materialGroup, materialType: r.materialType, budget: r.planValueInr, actual: r.actualPoValueInr, gr: r.actualGrValueInr })), [rows]);
  type L = Line;
  const key = (by === 'month' ? (l: L) => l.month : by === 'plant' ? (l: L) => l.plantId : (l: L) => l.materialGroup);
  const b = useMemo(() => bucket(lines, key), [lines, by]); // eslint-disable-line react-hooks/exhaustive-deps
  const gr = useMemo(() => { const m = new Map<string, number>(); for (const l of lines) m.set(key(l), (m.get(key(l)) ?? 0) + (l as Line & { gr: number }).gr); return m; }, [lines, by]); // eslint-disable-line react-hooks/exhaustive-deps
  const t = useMemo(() => bucket(lines, () => 'T')[0], [lines]);
  return (
    <Page title="Plan versus PO versus GR" blurb="Plan, PO and GR value by month, plant and material group. Variance = Plan - PO, so a positive variance is under plan*. Shutdown-driven lines can be filtered.">
      <FilterNote supports={['plant', 'cat', 'group', 'type', 'shutdown']} extra="Warehouse, class, criticality and material are not carried by the plan file." />
      <div className="no-print"><Segmented label="Split by" value={by} onChange={setBy} options={[{ v: 'month', t: 'Month' }, { v: 'plant', t: 'Plant' }, { v: 'group', t: 'Material group' }]} /></div>
      <Gate loading={ds.loading} error={ds.error}>
        {!t ? <Notice tone="info">No plan lines for these filters.</Notice> : (
          <>
            <TileGrid>
              <Tile label="Plan" value={inr(t.budget)} full={inrFull(t.budget)} sub="plan_vs_actual.json" />
              <Tile label="PO value" value={inr(t.actual)} full={inrFull(t.actual)} />
              <Tile label="Variance = Plan − PO" value={signed(t.variance, inr)} full={inrFull(t.variance)} sub={t.variance >= 0 ? 'under plan*' : 'over plan*'} delta={{ text: t.variancePct == null ? '–' : pct(t.variancePct), tone: 'neutral' }} definition="Variance = Plan - PO (+ = under plan*)." />
              <Tile label="GR value" value={inr([...gr.values()].reduce((a, v) => a + v, 0))} sub="goods receipts" />
            </TileGrid>
            <Section title={`By ${by}`}>
              <div className="card p-4"><Chart label="Plan, PO and GR" height={260} deps={[b]} build={(th) => ({ xAxis: { type: 'category', data: b.map((r) => r.key), ...axisStyle(th) },
                yAxis: { type: 'value', ...axisStyle(th), axisLabel: { color: th.axis, formatter: (v: number) => inr(v) } }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => inrFull(v) },
                series: [{ name: 'Plan', type: 'bar', data: b.map((r) => r.budget) }, { name: 'PO', type: 'bar', data: b.map((r) => r.actual) }, { name: 'GR', type: 'bar', data: b.map((r) => gr.get(r.key) ?? 0) }] })} /></div>
              <DataTable name={`plan_vs_actual_by_${by}`} rows={b} cols={[
                { key: 'k', label: by, value: (r) => r.key }, { key: 'p', label: 'Plan', align: 'r', value: (r) => r.budget, render: (r) => <Inr v={r.budget} /> }, { key: 'o', label: 'PO', align: 'r', value: (r) => r.actual, render: (r) => <Inr v={r.actual} /> },
                { key: 'g', label: 'GR', align: 'r', value: (r) => gr.get(r.key) ?? 0, render: (r) => <Inr v={gr.get(r.key) ?? 0} /> },
                { key: 'v', label: 'Variance = Plan − PO', align: 'r', value: (r) => r.variance, render: (r) => <Inr v={r.variance} /> }, { key: 'vp', label: 'Variance %', align: 'r', value: (r) => r.variancePct, render: (r) => pct(r.variancePct) },
              ]} />
            </Section>
          </>
        )}
      </Gate>
    </Page>
  );
}
