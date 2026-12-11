import { useMemo, useState } from 'react';
import { Page, Section, FilterNote } from '../components/Page';
import { Gate, Notice } from '../components/Loaded';
import { Segmented } from '../components/UomSelect';
import { DataTable } from '../components/DataTable';
import { Chart, axisStyle } from '../components/Chart';
import { Tile, TileGrid } from '../components/Tile';
import { Inr } from '../components/Cells';
import { useCore, useDataset } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { bucket, dimKey, MEASURES, monthsFor, periodKey, toLines, topVariances, type Grain, type GroupBy, type Measure } from '../data/budget';
import { applyFilters } from '../data/filters';
import { inr, inrFull, pct, signed } from '../data/format';
import type { Dataset } from '../data/types';

export default function BudgetPage() {
  const { dims, attrs } = useCore();
  const { filters } = useRoute();
  const bud = useDataset<Dataset>('budgets');
  const pva = useDataset<Dataset>('plan_vs_actual');
  const [measure, setMeasure] = useState<Measure>('consumption');
  const [cy, setCy] = useState(2025);
  const [grain, setGrain] = useState<Grain>('month');
  const [by, setBy] = useState<GroupBy>('plant');
  const catOf = useMemo(() => { const m = new Map(dims.materialGroups.map((g) => [g.code, g.proposedCategory])); return (g: string) => m.get(g) ?? '–'; }, [dims]);

  const lines = useMemo(() => {
    if (!bud.data || !pva.data) return [];
    const all = toLines(measure, bud.data.rows, pva.data.rows);
    const inYear = monthsFor(cy, grain);
    const scoped = applyFilters(all.map((l) => ({ ...l, criticality: undefined })), filters, attrs, ['plant', 'cat', 'group', 'type']);
    void scoped;
    return all.filter((l) => inYear(l.month) && (!filters.plant || l.plantId === filters.plant) && (!filters.group || l.materialGroup === filters.group)
      && (!filters.type || l.materialType === filters.type) && (!filters.cat || catOf(l.materialGroup) === filters.cat));
  }, [bud.data, pva.data, measure, cy, grain, filters, attrs, catOf]);

  const time = useMemo(() => bucket(lines, periodKey(grain)), [lines, grain]);
  const dim = useMemo(() => bucket(lines, dimKey(by, catOf)), [lines, by, catOf]);
  const total = useMemo(() => bucket(lines, () => 'Total')[0], [lines]);
  const top = useMemo(() => topVariances(lines), [lines]);
  const name = MEASURES.find((m) => m.v === measure)!;
  const label = measure === 'consumption' || measure === 'pr' ? 'Budget' : 'Plan';

  return (
    <Page title="Budget versus actual" item="13" blurb="Consumption and PR against budget (budgets.json); PO and GR against plan (plan_vs_actual.json). Calendar years 2024 and 2025 by month, quarter and fiscal-year-to-date, split by plant, category*, group and type. Variance = Plan - PO, so a positive variance is under plan*.">
      <FilterNote supports={['plant', 'cat', 'group', 'type']} extra="Warehouse and material: Not available. The source holds budgets and plans by plant, group and type only." />
      <div className="no-print flex flex-wrap items-center gap-x-6 gap-y-3">
        <Segmented label="Measure" value={measure} onChange={setMeasure} options={MEASURES.map((m) => ({ v: m.v, t: m.t }))} />
        <Segmented label="Year" value={cy} onChange={setCy} options={[{ v: 2024, t: 'CY2024' }, { v: 2025, t: 'CY2025' }]} />
        <Segmented label="Period" value={grain} onChange={setGrain} options={[{ v: 'month', t: 'Month' }, { v: 'quarter', t: 'Quarter' }, { v: 'fytd', t: 'FYTD' }]} />
        <Segmented label="Split by" value={by} onChange={setBy} options={[{ v: 'plant', t: 'Plant' }, { v: 'category', t: 'Category*' }, { v: 'group', t: 'Group' }, { v: 'type', t: 'Type' }]} />
      </div>
      <Gate loading={bud.loading || pva.loading} error={bud.error ?? pva.error}>
        {!total ? <Notice tone="info">No {name.t} lines for these filters in CY{cy}.</Notice> : (
          <>
            <TileGrid>
              <Tile label={`${label} (${name.t})`} value={inr(total.budget)} full={inrFull(total.budget)} sub={`${grain === 'fytd' ? 'fiscal year to date' : 'CY' + cy} · ${name.src}`} />
              <Tile label="Actual" value={inr(total.actual)} full={inrFull(total.actual)} sub={name.t} />
              <Tile label={`Variance (${label} − actual)`} value={signed(total.variance, inr)} full={inrFull(total.variance)} sub={total.variance >= 0 ? 'under plan*' : 'over plan*'}
                delta={{ text: total.variancePct == null ? '–' : `${total.variance >= 0 ? '+' : '−'}${Math.abs(total.variancePct).toFixed(1)}%`, tone: 'neutral', title: 'Variance as a percentage of plan' }} definition="Variance = Plan - PO convention; + = under plan*." />
              <Tile label="Lines" value={String(lines.length)} sub="plant × group × type × month" />
            </TileGrid>
            <Section title={`By ${grain === 'fytd' ? 'FYTD' : grain}`} sub={`${label} versus actual, ${name.t}.`}>
              <div className="card p-4">
                <Chart label={`${label} versus actual by ${grain}`} height={260} deps={[time]} build={(t) => ({
                  xAxis: { type: 'category', data: time.map((r) => r.key), ...axisStyle(t) }, yAxis: { type: 'value', ...axisStyle(t), axisLabel: { color: t.axis, formatter: (v: number) => inr(v) } },
                  tooltip: { trigger: 'axis', valueFormatter: (v: number) => inrFull(v) },
                  series: [{ name: label, type: 'bar', data: time.map((r) => r.budget) }, { name: 'Actual', type: 'bar', data: time.map((r) => r.actual) }],
                })} />
              </div>
              <DataTable name={`budget_${measure}_${cy}_${grain}`} rows={time} searchable={false} cols={[
                { key: 'k', label: grain === 'fytd' ? 'Period' : grain === 'month' ? 'Month' : 'Quarter', value: (r) => r.key }, { key: 'b', label: label, align: 'r', value: (r) => r.budget, render: (r) => <Inr v={r.budget} /> },
                { key: 'a', label: 'Actual', align: 'r', value: (r) => r.actual, render: (r) => <Inr v={r.actual} /> }, { key: 'v', label: 'Variance', align: 'r', value: (r) => r.variance, render: (r) => <Inr v={r.variance} /> },
                { key: 'p', label: 'Variance %', align: 'r', value: (r) => r.variancePct, render: (r) => pct(r.variancePct) },
              ]} />
            </Section>
            <Section title={`By ${by}`} sub="Plant › category › group › type; warehouse and material are Not available in the source.">
              <DataTable name={`budget_${measure}_${cy}_by_${by}`} rows={dim} cols={[
                { key: 'k', label: by, value: (r) => r.key }, { key: 'b', label: label, align: 'r', value: (r) => r.budget, render: (r) => <Inr v={r.budget} /> },
                { key: 'a', label: 'Actual', align: 'r', value: (r) => r.actual, render: (r) => <Inr v={r.actual} /> }, { key: 'v', label: 'Variance', align: 'r', value: (r) => r.variance, render: (r) => <Inr v={r.variance} /> },
                { key: 'p', label: 'Variance %', align: 'r', value: (r) => r.variancePct, render: (r) => pct(r.variancePct) },
              ]} />
            </Section>
            <Section title="Top variances explained" sub="Largest absolute variances by month, plant, group and type, with what the data says about them.">
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {top.map((d, i) => (
                  <li key={i} className="card flex flex-wrap items-baseline gap-x-3 gap-y-1 p-3">
                    <strong className="num">{signed(d.variance, inr)}</strong><span>{d.explanation}</span>
                  </li>
                ))}
              </ul>
            </Section>
          </>
        )}
      </Gate>
    </Page>
  );
}
