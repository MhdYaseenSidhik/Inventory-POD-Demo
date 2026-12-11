import { useMemo, useState } from 'react';
import { Section } from './Page';
import { Gate, Notice } from './Loaded';
import { DataTable } from './DataTable';
import { Chart, axisStyle } from './Chart';
import { Tile, TileGrid } from './Tile';
import { UomSelect } from './UomSelect';
import { shutdownMarkArea } from './shutdown';
import { useCore, useDataset } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { shutdownWindows } from '../data/series';
import { monthLabel, num, ratioPct } from '../data/format';
import type { Dataset, Row } from '../data/types';

/** Backtest on held-out 2025 days (forecast_holdout.json). Always labelled a backtest, never a forecast. */
export function BacktestPanel() {
  const { manifest, dims } = useCore();
  const { filters } = useRoute();
  const ho = useDataset<Row>('forecast_holdout');
  const sd = useDataset<Dataset>('shutdowns');
  const [uom, setUom] = useState('EA');
  const h = ho.data;
  const plants = filters.plant ? [filters.plant] : dims.plants.map((p) => p.plantId);
  const days = useMemo(() => {
    if (!h) return null;
    const rows = (h.byPlantDay as Row[]).filter((r) => r.uom === uom && plants.includes(r.plantId));
    const m = new Map<string, { a: number; p: number }>();
    for (const r of rows) { const t = m.get(r.date) ?? { a: 0, p: 0 }; t.a += r.actual; t.p += r.chosen ?? r.predicted; m.set(r.date, t); }
    const dates = [...m.keys()].sort();
    return { dates, a: dates.map((d) => Math.round(m.get(d)!.a)), p: dates.map((d) => Math.round(m.get(d)!.p)) };
  }, [h, uom, plants.join(',')]);
  const windows = useMemo(() => shutdownWindows(sd.data?.rows ?? [], plants).filter(([a]) => a >= (h?.holdoutFrom as string) && a <= (h?.holdoutTo as string)), [sd.data, plants.join(','), h]);
  const months = useMemo(() => (h ? (h.byPlantMonth as Row[]).filter((r) => plants.includes(r.plantId)) : []), [h, plants.join(',')]);
  const monthRows = useMemo(() => {
    const m = new Map<string, { month: string; uom: string; actual: number; chosen: number }>();
    for (const r of months) { const k = `${r.month}|${r.uom}`; const t = m.get(k) ?? { month: r.month, uom: r.uom, actual: 0, chosen: 0 }; t.actual += r.actual; t.chosen += r.chosen ?? r.predicted; m.set(k, t); }
    return [...m.values()].sort((a, b) => a.month.localeCompare(b.month) || a.uom.localeCompare(b.uom));
  }, [months]);
  const mf = manifest.forecast as Row | null;
  const err = h?.error as Row | undefined;
  const base = h?.baselines as Record<string, Row> | undefined;
  const cov = h?.coverage as Row | undefined;
  const sdw = err?.shutdownDays as Row | undefined;

  return (
    <Section title="Backtest (not a forecast)" sub="Actual versus predicted on held-out days of 2025. The model was trained on data before them; this measures accuracy and is never presented as a forecast.">
      <span className="badge badge-warning w-fit">Backtest · held-out {String(h?.holdoutFrom ?? '2025-01-01')} to {String(h?.holdoutTo ?? '2025-12-31')}</span>
      <Gate loading={ho.loading || sd.loading} error={ho.error ?? sd.error}>
        {h && err && base && (
          <>
            <TileGrid>
              <Tile label="Model" value={String(mf?.bestModel ?? '–')} sub={`${String(mf?.preset ?? '')} · RMSE ${num((h.metric as Row).value, 1)} (Context Flow)`} definition="Best model of the Context Flow time_series experiment." />
              <Tile label="Daily WAPE" value={ratioPct(err.wape)} sub={`MAE ${num(err.mae, 1)} · bias ${ratioPct(err.biasPct)}`} definition="Weighted absolute percentage error over all series-days (units mixed in the ratio only)." />
              {(err.totals as Row[]).map((t) => <Tile key={t.days} label={`WAPE ${t.days}-day totals`} value={ratioPct(t.wape)} sub={`naive ${ratioPct(base.naive.totals.find((x: Row) => x.days === t.days)?.wape)} · seasonal naive ${ratioPct(base.snaive.totals.find((x: Row) => x.days === t.days)?.wape)}`} />)}
            </TileGrid>
            <Notice tone="info">Method per demand class (X/Y/Z): {Object.entries(h.methodByXyz as Row).map(([k, v]) => `${k}: ${v.method} (best baseline ${v.bestBaseline}${v.modelLoses ? ', model loses' : ', model wins'})`).join(' · ')}. Z is intermittent; its competing baseline is SBA.</Notice>
            <div className="no-print"><UomSelect value={uom} onChange={setUom} /></div>
            {days && (
              <div className="card p-4">
                <Chart label="Backtest: actual versus predicted on held-out 2025 days" height={320} deps={[days, windows]} build={(t) => ({
                  xAxis: { type: 'category', data: days.dates, boundaryGap: false, ...axisStyle(t) }, yAxis: { type: 'value', name: uom, nameTextStyle: { color: t.axis }, ...axisStyle(t) },
                  dataZoom: [{ type: 'inside' }, { type: 'slider', height: 24, bottom: 0, borderColor: t.line, textStyle: { color: t.axis } }], grid: { left: 8, right: 16, top: 40, bottom: 48, containLabel: true },
                  series: [{ name: 'Actual', type: 'line', data: days.a, showSymbol: false, lineStyle: { width: 1.5 }, markArea: shutdownMarkArea(windows, t.shade) },
                    { name: 'Backtest prediction', type: 'line', data: days.p, showSymbol: false, lineStyle: { width: 1.5, type: 'dashed' } }],
                })} />
              </div>
            )}
            <DataTable name={`backtest_monthly`} rows={monthRows} searchable={false} caption="Backtest by month (held-out 2025)" cols={[
              { key: 'm', label: 'Month', value: (r) => r.month, render: (r) => monthLabel(r.month) }, { key: 'u', label: 'Unit', value: (r) => r.uom },
              { key: 'a', label: 'Actual', align: 'r', value: (r) => Math.round(r.actual), render: (r) => num(r.actual) },
              { key: 'p', label: 'Backtest prediction', align: 'r', value: (r) => Math.round(r.chosen), render: (r) => num(r.chosen) },
              { key: 'e', label: 'Error', align: 'r', value: (r) => (r.actual ? (r.chosen - r.actual) / r.actual : null), render: (r) => (r.actual ? ratioPct((r.chosen - r.actual) / r.actual) : '–') },
            ]} />
            <Section title="Model versus baselines" sub="Lower is better. Naive = last value; seasonal naive = same day last year; SBA = intermittent-demand baseline.">
              <DataTable name="backtest_baselines" searchable={false} rows={[
                { m: 'Model (chosen per demand class)', mae: err.mae, wape: err.wape, bias: err.bias, t: err.totals },
                ...(['naive', 'snaive', 'sba'] as const).map((k) => ({ m: (h.baselineDefinitions as Row)[k] ? `${k === 'snaive' ? 'Seasonal naive' : k.toUpperCase() === 'SBA' ? 'SBA' : 'Naive'}` : k, mae: base[k].mae, wape: base[k].wape, bias: base[k].bias, t: base[k].totals })),
              ]} cols={[
                { key: 'm', label: 'Method', value: (r) => r.m }, { key: 'mae', label: 'Daily MAE', align: 'r', value: (r) => r.mae, render: (r) => num(r.mae, 1) },
                { key: 'w', label: 'Daily WAPE', align: 'r', value: (r) => r.wape, render: (r) => ratioPct(r.wape) }, { key: 'b', label: 'Bias', align: 'r', value: (r) => r.bias, render: (r) => num(r.bias, 1) },
                ...[90, 180, 365].map((dd) => ({ key: `t${dd}`, label: `WAPE ${dd}-day`, align: 'r' as const, value: (r: Row) => (r.t as Row[]).find((x) => x.days === dd)?.wape, render: (r: Row) => ratioPct((r.t as Row[]).find((x) => x.days === dd)?.wape) })),
              ]} />
              <p className="text-xs text-faint">{String(h.overallWapeNote)}</p>
            </Section>
            <div className="grid min-w-0 gap-4 lg:grid-cols-2">
              <DataTable name="backtest_by_xyz" rows={h.byXyz as Row[]} searchable={false} caption="WAPE by demand class (XYZ)" cols={[
                { key: 'k', label: 'Class', value: (r) => r.key }, { key: 'n', label: 'Series', align: 'r', value: (r) => r.series },
                ...['predicted', 'naive', 'snaive', 'sba'].map((k) => ({ key: k, label: k === 'predicted' ? 'Model' : k, align: 'r' as const, value: (r: Row) => r.wape[k], render: (r: Row) => ratioPct(r.wape[k]) })),
              ]} />
              <DataTable name="backtest_by_group" rows={h.byGroup as Row[]} searchable={false} caption="WAPE by material group" cols={[
                { key: 'k', label: 'Group', value: (r) => r.key }, { key: 'n', label: 'Series', align: 'r', value: (r) => r.series },
                ...['predicted', 'naive', 'snaive'].map((k) => ({ key: k, label: k === 'predicted' ? 'Model' : k, align: 'r' as const, value: (r: Row) => r.wape[k], render: (r: Row) => ratioPct(r.wape[k]) })),
              ]} />
            </div>
            <DataTable name="backtest_by_material" rows={h.byMaterial as Row[]} caption="WAPE by material" initialSort={{ key: 'p', desc: true }} cols={[
              { key: 'm', label: 'Material', value: (r) => String(r.materialId) }, { key: 'pl', label: 'Plant', value: (r) => r.plantId }, { key: 'x', label: 'Class', value: (r) => r.xyzClass },
              { key: 'p', label: 'Model WAPE', align: 'r', value: (r) => r.wape.predicted, render: (r) => ratioPct(r.wape.predicted) },
              { key: 'n', label: 'Naive WAPE', align: 'r', value: (r) => r.wape.naive, render: (r) => ratioPct(r.wape.naive) },
              { key: 's', label: 'Seasonal naive', align: 'r', value: (r) => r.wape.snaive, render: (r) => ratioPct(r.wape.snaive) },
            ]} />
            {sdw && (
              <Notice tone="warning">Shutdown days (shaded): backtest WAPE {ratioPct(sdw.wapeShutdown)} on {sdw.days} shutdown days versus {ratioPct(sdw.wapeNonShutdown)} on other days. Average per series-day: actual {num(sdw.actualAvg, 1)} vs predicted {num(sdw.predictedAvg, 1)} on shutdown days; actual {num(sdw.nonShutdownActualAvg, 1)} vs predicted {num(sdw.nonShutdownPredictedAvg, 1)} on other days.</Notice>
            )}
            {cov && (
              <Notice tone="info">P10-P90 band coverage (target {String(cov.target)}): raw {ratioPct((cov.before as Row).all)}, after recalibration {ratioPct((cov.afterOutOfSample as Row).all)} out of sample ({String(cov.testWindow)}), full year in sample {ratioPct(cov.fullYearCoverageAfterInSample as number)}. Y-class coverage after recalibration is {ratioPct((cov.afterOutOfSample as Row).byXyz.Y)}, below the target.</Notice>
            )}
          </>
        )}
      </Gate>
    </Section>
  );
}
