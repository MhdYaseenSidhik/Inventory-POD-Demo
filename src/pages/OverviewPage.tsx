import { useMemo } from 'react';
import { Page, Section, FilterNote } from '../components/Page';
import { TileGrid, Tile } from '../components/Tile';
import { KpiTile, useKpiPlant } from '../components/KpiTile';
import { Chart, axisStyle } from '../components/Chart';
import { DataTable, type Col } from '../components/DataTable';
import { Gate, Notice } from '../components/Loaded';
import { Sev } from '../components/Cells';
import { useCore } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { useFilteredMaterials, useScoped, MAT_KEYS } from '../state/useScoped';
import { stockTiles } from '../data/selectors';
import { inr, inrFull, monthLabel, num, qty } from '../data/format';
import { activeKeys } from '../data/filters';
import type { Row } from '../data/types';

const CLASSES = ['ACTIVE', 'SLOW_MOVING', 'NON_MOVING', 'OBSOLETE'];

export default function OverviewPage() {
  const { kpiIndex, manifest } = useCore();
  const { filters } = useRoute();
  const kp = useKpiPlant();
  const mats = useFilteredMaterials();
  const tiles = useMemo(() => stockTiles(mats), [mats]);
  const alerts = useScoped('alerts');
  const filtered = activeKeys(filters).length > 0;
  const months = kpiIndex.months;
  const top = useMemo(() => alerts.rows.filter((a) => a.severity === 'Critical' || a.severity === 'High').slice(0, 50), [alerts.rows]);
  const cols: Col<Row>[] = [
    { key: 'sev', label: 'Severity', value: (r) => r.severity, render: (r) => <Sev v={r.severity} /> },
    { key: 'type', label: 'Alert', value: (r) => r.alertType },
    { key: 'mat', label: 'Material', value: (r) => r.materialId },
    { key: 'plant', label: 'Plant', value: (r) => r.plantId },
    { key: 'owner', label: 'Owner*', value: (r) => r.owner },
    { key: 'reason', label: 'Why', value: (r) => r.reason, clamp: true },
  ];
  const classShare = CLASSES.map((c) => ({ c, v: tiles.valueByClass[c] ?? 0, n: tiles.itemsByClass[c] ?? 0 }));
  return (
    <Page title="Overview" blurb="Inventory value, idle stock, cover, turnover and the alerts that need action first." item="Module A">
      <FilterNote supports={MAT_KEYS} extra={filtered ? `Monthly KPI tiles (kpis.json) are per plant only and follow the Plant filter; every other filter applies to the stock-position tiles and the alert list.` : undefined} />
      <Section title={`Monthly KPIs · ${kp === 'ALL_PLANTS' ? 'All plants (portfolio rows as published)' : kp}`} sub="Latest month with change versus the prior month; green/red follows each KPI's direction.">
        <TileGrid>
          {['GROSS_INVENTORY_VALUE_INR', 'NON_MOVING_VALUE_INR', 'SLOW_MOVING_VALUE_INR', 'OBSOLETE_VALUE_INR', 'DAYS_ON_HAND', 'INVENTORY_TURNOVER',
            'CRITICAL_SPARE_AVAILABILITY_PCT', 'STOCKOUT_LINES'].map((c) => <KpiTile key={c} code={c} />)}
        </TileGrid>
      </Section>
      <Section title="Stock position for the current filters" sub={`Computed from materials.json at ${manifest.asOf} (${tiles.lines} stock lines). Follows every filter.`}>
        <TileGrid>
          <Tile label="Gross inventory value" value={inr(tiles.grossValueInr)} full={inrFull(tiles.grossValueInr)} sub={`${tiles.lines} lines`} definition="Sum of stock value of the selected lines." />
          <Tile label="Stock-outs (critical shortage)" value={num(tiles.criticalShortage)} sub={`${tiles.vitalBelowSs} vital below safety stock`} definition="Lines in CRITICAL_SHORTAGE status; vital lines below safety stock." />
          <Tile label="Understock" value={num(tiles.understock)} sub={`${tiles.doh180} lines with DOH > 180`} definition="Lines below safety stock but not critical; days on hand above 180." />
          <Tile label="Excess (overstock items only)" value={inr(tiles.excessValueInr)} full={inrFull(tiles.excessValueInr)} sub={`${tiles.overstock} overstock lines`} definition="Value above max stock, for items above 1.5 × max stock." />
          <Tile label="Turnover (derived*)" value={tiles.turnover == null ? 'Not available' : `${tiles.turnover.toFixed(2)}×`} sub="trailing-12m demand at unit value ÷ stock value" definition="Derived in the dashboard from materials.json; the monthly tile above is the published KPI." />
          <Tile label="Quantity by unit" value={Object.entries(tiles.grossQtyByUom).map(([u, v]) => qty(v, u)).join(' · ') || '–'} sub="never summed across UoM" definition="Available quantity per base unit of measure." />
        </TileGrid>
      </Section>
      <Section title="Value by movement class" sub="Idle-day rule: Active 0-90, Slow 91-180, Non-moving 181-365, Obsolete >365 days.">
        <div className="card p-4">
          <Chart label="Stock value by movement class" height={220} deps={[tiles]} build={(t) => ({
            legend: { show: false }, xAxis: { type: 'category', data: classShare.map((x) => x.c.replace('_', ' ')), ...axisStyle(t) },
            yAxis: { type: 'value', ...axisStyle(t), axisLabel: { color: t.axis, formatter: (v: number) => inr(v) } },
            tooltip: { trigger: 'axis', formatter: (p: { dataIndex: number }[]) => `${classShare[p[0].dataIndex].c}<br/>${inrFull(classShare[p[0].dataIndex].v)} · ${classShare[p[0].dataIndex].n} lines` },
            series: [{ type: 'bar', data: classShare.map((x) => x.v), itemStyle: { color: t.colors[0], borderRadius: [4, 4, 0, 0] } }],
          })} />
        </div>
      </Section>
      <Section title="Gross inventory value trend" sub={`${kp === 'ALL_PLANTS' ? 'All plants' : kp}, ${monthLabel(months[0])} to ${monthLabel(months[months.length - 1])}`}>
        <div className="card p-4">
          <Chart label="Gross inventory value by month" deps={[kp]} build={(t) => ({
            legend: { show: false }, xAxis: { type: 'category', data: months.map(monthLabel), ...axisStyle(t) },
            yAxis: { type: 'value', ...axisStyle(t), axisLabel: { color: t.axis, formatter: (v: number) => inr(v) } },
            tooltip: { trigger: 'axis', valueFormatter: (v: number) => inrFull(v) },
            series: [{ name: 'Gross inventory value', type: 'line', showSymbol: false, data: months.map((m) => kpiIndex.get(kp, 'GROSS_INVENTORY_VALUE_INR', m)), lineStyle: { width: 2 } }],
          })} />
        </div>
      </Section>
      <Section title="Top alerts" sub="Critical and high severity (alerts.json). Owners are assumed*.">
        <Gate loading={alerts.loading} error={alerts.error}>
          {alerts.rows.length === 0 && <Notice tone="info">No alerts match the current filters.</Notice>}
          {alerts.rows.length > 0 && <DataTable name="top-alerts" rows={top} cols={cols} caption={`${top.length} of ${alerts.rows.length} alerts`} empty={{ title: 'No critical or high alerts for these filters' }} maxHeight="22rem" />}
        </Gate>
      </Section>
    </Page>
  );
}
