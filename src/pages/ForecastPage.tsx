import { useMemo, useState } from 'react';
import { Page, Section, FilterNote } from '../components/Page';
import { Gate, Notice } from '../components/Loaded';
import { UomSelect, Segmented } from '../components/UomSelect';
import { DataTable } from '../components/DataTable';
import { ForecastChart } from '../components/ForecastChart';
import { Chart, axisStyle } from '../components/Chart';
import { Tile, TileGrid } from '../components/Tile';
import { BacktestPanel } from '../components/BacktestPanel';
import { AdjustmentPanel } from '../components/AdjustmentPanel';
import { useCore, useDataset } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { applyFilters } from '../data/filters';
import { addDays, dailyForecast, FC_KEYS, horizonTotals, monthlyFromDaily, seriesWithBand, shutdownRuns, totalsBy, type Basis } from '../data/forecastSel';
import { dailyByPlant, sumArrays } from '../data/series';
import { dateLabel, monthLabel, num } from '../data/format';
import type { ConsumptionFile, Row } from '../data/types';

interface Fc { available: boolean; reason: string | null; forecastFrom: string; forecastTo: string; predictionLength: number; horizons: { label: string; days: number }[];
  note: string; plannedShutdownDays: Row[]; totals: Row[]; byPlantDay: Row[]; byPlantMonth: Row[]; rows: Row[]; experimentId: string }

export default function ForecastPage() {
  const { attrs, manifest } = useCore();
  const { filters } = useRoute();
  const fc = useDataset<Fc>('forecast');
  const cons = useDataset<ConsumptionFile>('consumption_daily');
  const [days, setDays] = useState(90);
  const [uom, setUom] = useState('EA');
  const [basis, setBasis] = useState<Basis>('adjusted');
  const m = manifest.forecast as Row | null;

  const view = useMemo(() => {
    if (!fc.data || !cons.data || !fc.data.available) return null;
    const d = fc.data;
    const totals = horizonTotals(d.totals, days, filters, attrs);
    const points = dailyForecast(d, filters, attrs, uom, days, basis, d.forecastFrom);
    const allowed = new Set(applyFilters([...attrs.byKey.values()].map((a) => ({ plantId: a.plant, materialId: a.material })), filters, attrs, FC_KEYS).map((r) => `${r.materialId}|${r.plantId}`));
    const hist = dailyByPlant(cons.data.rows, uom, (p, mat) => allowed.has(`${mat}|${p}`));
    const tot = sumArrays([...hist.byPlant.values()], hist.dates.length);
    const last = hist.dates.length;
    const actuals = hist.dates.slice(Math.max(0, last - 90)).map((date, i) => ({ date, value: tot[Math.max(0, last - 90) + i] }));
    const single = filters.material && filters.plant ? seriesWithBand(d.rows, filters.material, filters.plant, days, d.forecastFrom) : [];
    return { totals, points, actuals, monthly: monthlyFromDaily(points), single };
  }, [fc.data, cons.data, filters, attrs, days, uom, basis]);

  const d = fc.data;
  const windows = useMemo(() => (d ? shutdownRuns(d.plannedShutdownDays, filters.plant) : []), [d, filters.plant]);
  const horizonEnd = d ? addDays(d.forecastFrom, days - 1) : '';
  const inWin = windows.filter(([a]) => a <= horizonEnd);
  const horizonMonths = days === 90 ? 3 : days === 180 ? 6 : 12;
  const byPlant = view ? totalsBy(view.totals, 'plantId', basis) : [];
  const byType = view ? totalsBy(view.totals, 'materialType', basis) : [];
  const byGroup = view ? totalsBy(view.totals, 'materialGroup', basis) : [];
  const byMat = view ? totalsBy(view.totals.filter((t) => t.uom === uom), 'materialId', basis) : [];
  const upl = view?.totals.filter((t) => t.uom === uom) ?? [];
  const sumUom = upl.reduce((a, t) => a + (t[basis] ?? 0), 0);
  const tcols = (k: string) => [
    { key: 'k', label: k, value: (r: { key: string }) => r.key },
    { key: 'u', label: 'Unit', value: (r: { uom: string }) => r.uom },
    { key: 'n', label: 'Series', align: 'r' as const, value: (r: { series: number }) => r.series },
    { key: 'q', label: `${horizonMonths}-month forecast (${days} days)`, align: 'r' as const, value: (r: { qty: number }) => Math.round(r.qty), render: (r: { qty: number; uom: string }) => `${num(r.qty)} ${r.uom}` },
  ];

  return (
    <Page title="Demand forecast" blurb="Daily demand forecast per material and plant for 2026 from the Context Flow time-series model, shown over 3, 6 and 12 months. Quantities per unit of measure; project requirements are kept separate (see Requirement forecast)." item="Module B">
      <FilterNote supports={FC_KEYS} extra="Forecast files do not carry shutdown or PR type; the shaded days are the planned shutdowns." />
      <Gate loading={fc.loading || cons.loading} error={fc.error ?? cons.error}>
        {d && !d.available && <Notice tone="warning">Forecast not available: {d.reason}. Only the backtest below is shown.</Notice>}
        {d && d.available && view && (
          <>
            <div className="no-print flex max-w-full flex-wrap items-center gap-x-6 gap-y-3">
              <Segmented label="Horizon" value={days} onChange={setDays} options={d.horizons.map((h) => ({ v: h.days, t: `${h.label} (${h.days} d)` }))} />
              <UomSelect value={uom} onChange={setUom} />
              <Segmented label="Basis" value={basis} onChange={setBasis} options={[{ v: 'adjusted', t: 'Adjusted' }, { v: 'predicted', t: 'Unadjusted' }]} />
            </div>
            <TileGrid>
              <Tile label={`Forecast ${horizonMonths} months (${uom})`} value={`${num(sumUom)} ${uom}`} sub={`${dateLabel(d.forecastFrom)} to ${dateLabel(horizonEnd)}`} definition="Sum of the totals rows for this horizon within one unit of measure; never a single day times a number of days." />
              <Tile label="Series in selection" value={String(upl.length)} sub={`${view.totals.length} across all units`} />
              <Tile label="Model" value={String(m?.bestModel ?? '–')} sub={`${m?.preset ?? ''} preset · RMSE ${m?.metric ? num((m.metric as Row).value, 1) : '–'}`} definition="Context Flow time_series experiment; the best model is a weighted ensemble." />
              <Tile label="Backtest WAPE (daily)" value={m?.backtestError ? `${((m.backtestError as Row).wape * 100).toFixed(1)}%` : '–'} sub="held-out 2025, not a forecast" />
            </TileGrid>
            <Notice tone="info">Forecast of future days {dateLabel(d.forecastFrom)} to {dateLabel(d.forecastTo)} ({d.predictionLength} days); the horizon selected covers {days} days = {horizonMonths} months. The model was <strong>given</strong> the planned 2026 shutdown days as a covariate (shaded). Totals have no band; bands exist per day and material only. Calendar-month forecast totals are partial where flagged.</Notice>
            <Section title={`Last 90 days of actuals, then forecast (${uom})`} sub={filters.material && filters.plant ? 'One material: the lower-upper (P10-P90, recalibrated) band is shown.' : 'Totals for the selection; the lower-upper band is available for one material and plant (pick both in the filters).'}>
              <div className="card p-4">
                <ForecastChart uom={uom} actuals={view.actuals} forecast={view.points} windows={inWin} forecastFrom={d.forecastFrom} label="Actuals then forecast with shutdowns shaded"
                  band={view.single.filter((r) => r.uom === uom).map((r) => ({ date: r.date, lower: r.lower, upper: r.upper }))} />
              </div>
            </Section>
            <Section title="Monthly forecast totals" sub={`Within the ${days}-day horizon, ${uom}. A partial month is flagged with the number of forecast days.`}>
              <div className="card p-4">
                <Chart label="Monthly forecast totals" height={220} deps={[view.monthly]} build={(t) => ({ legend: { show: false }, xAxis: { type: 'category', data: view.monthly.map((x) => monthLabel(x.month)), ...axisStyle(t) },
                  yAxis: { type: 'value', ...axisStyle(t) }, series: [{ type: 'bar', data: view.monthly.map((x) => Math.round(x.qty)), itemStyle: { color: t.colors[1], borderRadius: [4, 4, 0, 0] } }] })} />
              </div>
              <DataTable name={`forecast_monthly_${uom}_${days}d`} rows={view.monthly} searchable={false} cols={[
                { key: 'm', label: 'Month', value: (r) => r.month },
                { key: 'q', label: `Forecast (${uom})`, align: 'r', value: (r) => Math.round(r.qty), render: (r) => num(r.qty) },
                { key: 'd', label: 'Forecast days', align: 'r', value: (r) => r.days },
                { key: 'p', label: 'Partial?', value: (r) => (r.partial ? `Partial month (${r.days} days)` : 'Full month'), render: (r) => (r.partial ? <span className="badge badge-warning">Partial · {r.days} days</span> : <span>Full</span>) },
              ]} />
            </Section>
            <Section title={`Horizon totals · ${horizonMonths} months`} sub="Sums of the totals rows; each unit of measure separately.">
              <div className="grid min-w-0 gap-4 lg:grid-cols-2">
                <DataTable name="forecast_by_plant" rows={byPlant} cols={tcols('Plant')} searchable={false} caption="By plant" />
                <DataTable name="forecast_by_type" rows={byType} cols={tcols('Material type')} searchable={false} caption="By material type" />
              </div>
              <DataTable name="forecast_by_group" rows={byGroup} cols={tcols('Material group')} caption="By material group" />
              <DataTable name={`forecast_by_material_${uom}`} rows={byMat} cols={tcols('Material')} caption={`By material (${uom})`} initialSort={{ key: 'q', desc: true }} />
            </Section>
          </>
        )}
        <AdjustmentPanel />
        <BacktestPanel />
      </Gate>
    </Page>
  );
}
