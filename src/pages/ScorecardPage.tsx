import { useMemo, useState } from 'react';
import { Page, Section, FilterNote } from '../components/Page';
import { Gate, Notice } from '../components/Loaded';
import { DataTable } from '../components/DataTable';
import { Chart, axisStyle } from '../components/Chart';
import { KpiTile, useKpiPlant } from '../components/KpiTile';
import { TileGrid } from '../components/Tile';
import { Inr } from '../components/Cells';
import { Segmented } from '../components/UomSelect';
import { useCore, useDataset } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { buildScoreLines } from '../data/scoreRows';
import { lowestPriorFy } from '../data/scorecard';
import { fiscalYearOf, groupBy, quarterOf, toneFor } from '../data/selectors';
import { inr, inrFull, monthLabel } from '../data/format';
import type { Dataset, Row } from '../data/types';

const STATUS = { Met: 'badge-success', 'Not met': 'badge-danger', Simulated: 'badge-info', 'N/A': '' } as const;
type Dim = 'warehouse' | 'materialType' | 'materialGroup' | 'criticality';

export default function ScorecardPage() {
  const { kpis, kpiIndex, manifest, materials, warehouse } = useCore();
  const { filters } = useRoute();
  const plant = useKpiPlant();
  const ini = useDataset<Dataset>('initiatives'); const rop = useDataset<Dataset>('rop_review'); const pr = useDataset<Dataset>('pr_recommendations');
  const fut = useDataset<Row>('future_slow_moving'); const inv = useDataset<Row>('inventory_forecast'); const ho = useDataset<Row>('forecast_holdout');
  const dup = useDataset<Dataset>('duplicates'); const idle = useDataset<Row>('idle_value');
  const [grain, setGrain] = useState<'month' | 'quarter'>('month');
  const [dim, setDim] = useState<Dim>('materialType');
  const loading = [ini, rop, pr, fut, inv, ho, dup, idle].some((d) => d.loading);
  const error = [ini, rop, pr, fut, inv, ho, dup, idle].find((d) => d.error)?.error ?? null;
  const am = manifest.asOf.slice(0, 7);

  const lines = useMemo(() => (loading || error ? [] : buildScoreLines({ kpi: kpiIndex, plant, asOfMonth: am, initiatives: ini.data!.rows, materials,
    ropReview: rop.data!.rows.filter((r) => !filters.plant || r.plantId === filters.plant), prRecs: pr.data!.rows.filter((r) => !filters.plant || r.plantId === filters.plant),
    futureBacktest: fut.data!.backtest as Row[], invBacktest: inv.data!.backtest as Row[], holdout: ho.data, duplicates: dup.data!.rows, conversion: idle.data!.obsoleteConversionByFY as Row[] })), [loading, error, kpiIndex, plant, am, ini.data, materials, rop.data, pr.data, fut.data, inv.data, ho.data, dup.data, idle.data, filters.plant]);

  const hist = useMemo(() => {
    const codes = ['GROSS_INVENTORY_VALUE_INR', 'NON_MOVING_VALUE_INR', 'SLOW_MOVING_VALUE_INR'];
    const months = kpiIndex.months.filter((m) => m >= '2023-04');
    const keyOf = (m: string) => (grain === 'month' ? m : quarterOf(m));
    const buckets = [...new Set(months.map(keyOf))];
    return codes.map((c) => {
      const base = lowestPriorFy(kpiIndex, plant, c, am);
      const f = c.startsWith('GROSS') ? 0.9 : c.startsWith('NON') ? 0.9 : 0.8;
      return { code: c, target: base == null ? null : base * f, data: buckets.map((b) => { const ms = months.filter((m) => keyOf(m) === b); return kpiIndex.get(plant, c, ms[ms.length - 1]); }), buckets };
    });
  }, [kpiIndex, plant, grain, am]);

  const byDim = useMemo(() => {
    const whOf = new Map(warehouse.map((w) => [`${w.materialId}|${w.plantId}`, w.warehouseId]));
    const rows = materials.filter((m) => m.stockLine && (!filters.plant || m.plantId === filters.plant));
    const key = (m: (typeof rows)[number]) => (dim === 'warehouse' ? whOf.get(`${m.materialId}|${m.plantId}`) ?? 'Unassigned' : String(m[dim]));
    return [...groupBy(rows, key).entries()].map(([k, ms]) => ({ k, gross: ms.reduce((a, m) => a + (m.valueInr ?? 0), 0),
      nm: ms.filter((m) => m.movementClass === 'NON_MOVING').reduce((a, m) => a + (m.valueInr ?? 0), 0), sm: ms.filter((m) => m.movementClass === 'SLOW_MOVING').reduce((a, m) => a + (m.valueInr ?? 0), 0),
      obs: ms.filter((m) => m.movementClass === 'OBSOLETE').reduce((a, m) => a + (m.valueInr ?? 0), 0) })).sort((a, b) => b.gross - a.gross);
  }, [materials, warehouse, filters.plant, dim]);

  return (
    <Page title="KPI scorecard" item="14, 15" blurb="Every KPI in the catalog with its latest value, change versus the prior month and the same month last year, coloured by its direction; then the SoW KPIs 1-13 with baseline, target, actual and status, and history against target.">
      <FilterNote supports={['plant']} extra="kpis.json is per plant only, so the monthly KPI tiles keep plant values and are not filtered by warehouse, type, group or criticality. The breakdown below is computed from stock as at the as-of date." />
      <Section title={`Catalog scorecard · ${plant === 'ALL_PLANTS' ? 'All plants (portfolio rows as published)' : plant}`} sub={`${kpis.catalog.length} KPIs, latest month ${monthLabel(kpiIndex.latestMonth())}. Green = moving the good way for its direction; neutral KPIs are never green or red.`}>
        <TileGrid>{kpis.catalog.map((c) => <KpiTile key={c.code} code={c.code} spark />)}</TileGrid>
        <DataTable name="kpi_catalog_scorecard" caption="Same figures as a table, with the change versus the same month last year" rows={kpis.catalog} cols={[
          { key: 'k', label: 'KPI', value: (c) => c.label }, { key: 'd', label: 'Direction', value: (c) => c.direction.replace(/_/g, ' ') },
          { key: 'v', label: 'Latest', align: 'r', value: (c) => kpiIndex.snapshot(plant, c.code).value, render: (c) => { const v = kpiIndex.snapshot(plant, c.code).value; return c.uom === 'INR' ? <Inr v={v} /> : v == null ? '–' : v.toFixed(c.uom === 'RATIO' || c.uom === 'DAYS' || c.uom === 'PCT' ? 1 : 0); } },
          { key: 'u', label: 'Unit', value: (c) => c.uom },
          { key: 'm', label: 'vs prior month', align: 'r', value: (c) => kpiIndex.snapshot(plant, c.code).deltaMoM, render: (c) => { const s = kpiIndex.snapshot(plant, c.code); const t = toneFor(c.direction, s.deltaMoM); return <span className={t === 'good' ? 'text-success' : t === 'bad' ? 'text-danger' : ''}>{s.deltaMoM == null ? '–' : (s.deltaMoM > 0 ? '+' : '') + (c.uom === 'INR' ? inr(s.deltaMoM) : s.deltaMoM.toFixed(1))}</span>; } },
          { key: 'y', label: 'vs same month last year', align: 'r', value: (c) => kpiIndex.snapshot(plant, c.code).deltaYoY, render: (c) => { const s = kpiIndex.snapshot(plant, c.code); const t = toneFor(c.direction, s.deltaYoY); return <span className={t === 'good' ? 'text-success' : t === 'bad' ? 'text-danger' : ''}>{s.deltaYoY == null ? '–' : (s.deltaYoY > 0 ? '+' : '') + (c.uom === 'INR' ? inr(s.deltaYoY) : s.deltaYoY.toFixed(1))}</span>; } },
        ]} />
      </Section>
      <Section title="SoW KPIs 1-13: baseline, target, actual, status" sub="Baselines for 1-3 are the lowest month-end of the prior fiscal year (FY Apr-Mar*); 5-11 have none. Assumed* targets: HZL to confirm. Small bases carry the INR value beside the percentage.">
        <Gate loading={loading} error={error}>
          <DataTable name="sow_kpis" rows={lines} searchable={false} cols={[
            { key: 'n', label: '#', value: (r) => r.no }, { key: 'k', label: 'KPI', value: (r) => (r.assumed && !r.name.includes('*') ? r.name + ' *' : r.name) },
            { key: 'b', label: 'Baseline', value: (r) => r.baseline }, { key: 't', label: 'Target', value: (r) => r.target }, { key: 'a', label: 'Actual', value: (r) => r.actual },
            { key: 's', label: 'Status', value: (r) => r.status, render: (r) => <span className={`badge ${STATUS[r.status]}`}>{r.status}</span> },
            { key: 'p', label: 'Period', value: (r) => r.period }, { key: 'r', label: 'Reason', value: (r) => r.reason, clamp: true },
          ]} />
        </Gate>
      </Section>
      <Section title="History against target: KPIs 1-3" sub="Month-end values FY24-FY26 (kpis.json). The dashed line is the target from the prior-fiscal-year baseline*." actions={<div className="no-print"><Segmented label="Grain" value={grain} onChange={setGrain} options={[{ v: 'month', t: 'Month' }, { v: 'quarter', t: 'Quarter' }]} /></div>}>
        <div className="card p-4">
          <Chart label="KPI 1-3 history versus target" height={300} deps={[hist]} build={(t) => ({
            xAxis: { type: 'category', data: hist[0].buckets, ...axisStyle(t) }, yAxis: { type: 'value', ...axisStyle(t), axisLabel: { color: t.axis, formatter: (v: number) => inr(v) } }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => inrFull(v) },
            series: hist.flatMap((h, i) => [{ name: h.code.replace(/_VALUE_INR|_/g, ' ').trim().toLowerCase(), type: 'line', showSymbol: false, data: h.data, lineStyle: { width: 2 },
              markLine: h.target == null ? undefined : { silent: true, symbol: 'none', lineStyle: { type: 'dashed', color: t.colors[i] }, label: { show: false }, data: [{ yAxis: h.target }] } }]),
          })} />
        </div>
      </Section>
      <Section title="KPIs 1-4 by warehouse, type, group and criticality" sub={`Stock value as at ${manifest.asOf} (materials.json). History by these dimensions is Not available: kpis.json is per plant only.`} actions={<div className="no-print"><Segmented label="By" value={dim} onChange={setDim} options={[{ v: 'warehouse', t: 'Warehouse' }, { v: 'materialType', t: 'Type' }, { v: 'materialGroup', t: 'Group' }, { v: 'criticality', t: 'Criticality' }]} /></div>}>
        <DataTable name={`kpi_1_4_by_${dim}`} rows={byDim} cols={[
          { key: 'k', label: dim, value: (r) => r.k }, { key: 'g', label: 'Gross (1)', align: 'r', value: (r) => r.gross, render: (r) => <Inr v={r.gross} /> },
          { key: 'nm', label: 'Non-moving (2)', align: 'r', value: (r) => r.nm, render: (r) => <Inr v={r.nm} /> }, { key: 'sm', label: 'Slow-moving (3)', align: 'r', value: (r) => r.sm, render: (r) => <Inr v={r.sm} /> },
          { key: 'o', label: 'Obsolete (4, stock)', align: 'r', value: (r) => r.obs, render: (r) => <Inr v={r.obs} /> },
        ]} />
      </Section>
      <Notice tone="info">FY {fiscalYearOf(manifest.asOf.slice(0, 7))} is the current fiscal year at the as-of date. Variable pay and the POC result use these figures; see those screens.</Notice>
    </Page>
  );
}
