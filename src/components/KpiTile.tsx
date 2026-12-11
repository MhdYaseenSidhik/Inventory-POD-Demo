import { useCore } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { dateLabel, inr, inrFull, num, pct, signed, monthLabel } from '../data/format';
import { kpiValueText, toneFor } from '../data/selectors';
import { Chart, axisStyle } from './Chart';
import { Tile } from './Tile';

/** The portfolio ("All plants") view reads the ALL_PLANTS rows of kpis.json as published; plants are never summed here. */
export function useKpiPlant(): string {
  const { filters } = useRoute();
  const { dims } = useCore();
  return filters.plant || dims.allPlantsId;
}

function deltaText(code: string, uom: string, d: number | null): string {
  if (d == null) return '–';
  if (uom === 'INR') return signed(d, inr);
  if (uom === 'PCT') return `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d).toFixed(1)} pp`;
  if (uom === 'DAYS') return `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d).toFixed(1)} d`;
  return signed(d, (n) => num(n, uom === 'RATIO' ? 2 : 0));
}

export function Spark({ values, labels }: { values: (number | null)[]; labels: string[] }) {
  return (
    <Chart label="Trend" height={56} deps={[values.join(',')]} build={(t) => ({
      grid: { left: 0, right: 0, top: 4, bottom: 0 }, legend: { show: false }, tooltip: { show: false },
      xAxis: { type: 'category', data: labels, show: false }, yAxis: { type: 'value', show: false, scale: true },
      series: [{ type: 'line', data: values, showSymbol: false, smooth: true, lineStyle: { width: 2, color: t.colors[0] }, areaStyle: { color: t.band } }],
    })} />
  );
}

export function KpiTile({ code, plant, spark = true }: { code: string; plant?: string; spark?: boolean }) {
  const { kpis, kpiIndex, manifest } = useCore();
  const kp = useKpiPlant();
  const item = kpis.catalog.find((c) => c.code === code);
  if (!item) return null;
  const s = kpiIndex.snapshot(plant ?? kp, code);
  const fmt = { inr, pct, num };
  const text = kpiValueText(item, s.value, fmt);
  const tone = toneFor(item.direction, s.deltaMoM);
  const dir = item.direction === 'neutral' ? 'neutral: no good/bad colour' : item.direction.replace(/_/g, ' ');
  return (
    <Tile label={item.label.replace(/ Inr$/i, '').replace(/ Pct$/i, ' %')} value={text} full={item.uom === 'INR' ? inrFull(s.value) : undefined}
      delta={s.deltaMoM == null ? undefined : { text: deltaText(code, item.uom, s.deltaMoM), tone, title: `Change versus ${monthLabel(s.month)} prior month; ${dir}` }}
      sub={<>vs prior month · {dir}</>} definition={item.definition} asOf={`${dateLabel(manifest.asOf)} (${monthLabel(s.month)})`}
      note={item.mixedUom ? 'mixed UoM: not comparable' : undefined}
      spark={spark ? <Spark values={s.series.slice(-24).map((x) => x.value)} labels={s.series.slice(-24).map((x) => x.month)} /> : undefined} />
  );
}

export { axisStyle };
