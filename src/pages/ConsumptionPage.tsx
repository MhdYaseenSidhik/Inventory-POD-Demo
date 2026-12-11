import { useMemo, useState } from 'react';
import { Page, Section, FilterNote } from '../components/Page';
import { Gate, Notice } from '../components/Loaded';
import { Chart, axisStyle } from '../components/Chart';
import { UomSelect } from '../components/UomSelect';
import { DataTable } from '../components/DataTable';
import { shutdownMarkArea } from '../components/shutdown';
import { useCore, useDataset } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { MAT_KEYS } from '../state/useScoped';
import { applyFilters } from '../data/filters';
import { dailyByPlant, movingAverage, monthlyTotals, shutdownWindows, sumArrays } from '../data/series';
import { monthLabel, num } from '../data/format';
import type { ConsumptionFile, Dataset } from '../data/types';

export default function ConsumptionPage() {
  const { attrs, dims } = useCore();
  const { filters } = useRoute();
  const cons = useDataset<ConsumptionFile>('consumption_daily');
  const sd = useDataset<Dataset>('shutdowns');
  const [uom, setUom] = useState('EA');

  const view = useMemo(() => {
    if (!cons.data) return null;
    const allowed = new Set(applyFilters([...attrs.byKey.values()].map((a) => ({ plantId: a.plant, materialId: a.material })), filters, attrs, MAT_KEYS).map((r) => `${r.materialId}|${r.plantId}`));
    const { dates, byPlant } = dailyByPlant(cons.data.rows, uom, (p, m) => allowed.has(`${m}|${p}`));
    const total = sumArrays([...byPlant.values()], dates.length);
    return { dates, byPlant, total, ma7: movingAverage(total, 7), ma30: movingAverage(total, 30), monthly: monthlyTotals(dates, total) };
  }, [cons.data, attrs, filters, uom]);

  const plants = filters.plant ? [filters.plant] : dims.plants.map((p) => p.plantId);
  const windows = useMemo(() => shutdownWindows(sd.data?.rows ?? [], plants), [sd.data, plants.join(',')]);
  const empty = view && view.total.every((v) => v === 0);

  return (
    <Page title="Daily consumption" blurb="Daily net consumption (issues 261 minus reversals 262; 0 where none) with 7- and 30-day moving averages, monthly totals and shutdown periods shaded. Drag the slider under the chart to choose a date range.">
      <FilterNote supports={MAT_KEYS} extra="Shutdown shading follows the Plant filter." />
      <div className="no-print"><UomSelect value={uom} onChange={setUom} /></div>
      <Gate loading={cons.loading || sd.loading} error={cons.error ?? sd.error}>
        {view && (empty ? <div className="card"><Notice tone="info">No consumption in {uom} for these filters. Pick another unit or clear a filter.</Notice></div> : (
          <>
            <Section title={`Daily net consumption (${uom}) · ${filters.plant || 'All plants (plant sum)'}`} sub={`${view.dates[0]} to ${view.dates[view.dates.length - 1]}, ${num(view.dates.length)} days. Shaded = planned or completed shutdown.`}>
              <div className="card p-4">
                <Chart label="Daily net consumption with moving averages" height={340} deps={[view, windows]} build={(t) => ({
                  xAxis: { type: 'category', data: view.dates, boundaryGap: false, ...axisStyle(t) },
                  yAxis: { type: 'value', ...axisStyle(t), name: uom, nameTextStyle: { color: t.axis } },
                  dataZoom: [{ type: 'inside' }, { type: 'slider', height: 24, bottom: 0, borderColor: t.line, textStyle: { color: t.axis } }],
                  grid: { left: 8, right: 16, top: 40, bottom: 48, containLabel: true },
                  series: [
                    { name: 'Daily', type: 'line', data: view.total.map((v) => Math.round(v * 10) / 10), showSymbol: false, lineStyle: { width: 1, opacity: 0.55 }, markArea: shutdownMarkArea(windows, t.shade) },
                    { name: '7-day average', type: 'line', data: view.ma7.map((v) => Math.round(v * 10) / 10), showSymbol: false, lineStyle: { width: 2 } },
                    { name: '30-day average', type: 'line', data: view.ma30.map((v) => Math.round(v * 10) / 10), showSymbol: false, lineStyle: { width: 2 } },
                  ],
                })} />
              </div>
            </Section>
            <Section title="Monthly totals" sub={`Per ${uom}; the last 24 months are charted, the table lists every month.`}>
              <div className="card p-4">
                <Chart label="Monthly net consumption" height={240} deps={[view]} build={(t) => ({
                  legend: { show: false }, xAxis: { type: 'category', data: view.monthly.slice(-24).map((m) => monthLabel(m.month)), ...axisStyle(t) },
                  yAxis: { type: 'value', ...axisStyle(t) }, series: [{ type: 'bar', data: view.monthly.slice(-24).map((m) => Math.round(m.total)), itemStyle: { color: t.colors[0], borderRadius: [4, 4, 0, 0] } }],
                })} />
              </div>
              <DataTable name={`consumption_monthly_${uom}`} rows={view.monthly} initialSort={{ key: 'm', desc: true }} searchable={false} cols={[
                { key: 'm', label: 'Month', value: (r) => r.month }, { key: 't', label: `Net consumption (${uom})`, align: 'r', value: (r) => Math.round(r.total), render: (r) => num(r.total) },
              ]} />
            </Section>
          </>
        ))}
      </Gate>
    </Page>
  );
}
