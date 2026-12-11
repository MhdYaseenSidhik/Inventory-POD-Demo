import { Chart, axisStyle } from './Chart';
import { shutdownMarkArea } from './shutdown';
import { addDays, type DayPoint } from '../data/forecastSel';

export interface BandPoint { date: string; lower: number; upper: number }

interface Props {
  uom: string; actuals: DayPoint[]; forecast: DayPoint[]; band?: BandPoint[]; windows: [string, string][]; forecastFrom: string; label: string;
}

/** Last 90 days of actuals followed by forecast days; shutdown days shaded; optional lower-upper band (single series only). */
export function ForecastChart({ uom, actuals, forecast, band, windows, forecastFrom, label }: Props) {
  const dates = [...actuals.map((a) => a.date), ...forecast.map((f) => f.date)];
  const aMap = new Map(actuals.map((a) => [a.date, a.value]));
  const fMap = new Map(forecast.map((f) => [f.date, f.value]));
  const bMap = new Map((band ?? []).map((b) => [b.date, b]));
  const r = (v: number | undefined) => (v == null ? null : Math.round(v * 10) / 10);
  return (
    <Chart label={label} height={340} deps={[dates.length, uom, forecast, actuals, band, windows]} build={(t) => ({
      xAxis: { type: 'category', data: dates, boundaryGap: false, ...axisStyle(t) },
      yAxis: { type: 'value', scale: true, name: uom, nameTextStyle: { color: t.axis }, ...axisStyle(t) },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 24, bottom: 0, borderColor: t.line, textStyle: { color: t.axis } }],
      grid: { left: 8, right: 16, top: 40, bottom: 48, containLabel: true },
      series: [
        { name: 'Actual (last 90 days)', type: 'line', showSymbol: false, data: dates.map((d) => r(aMap.get(d))), lineStyle: { width: 2 } },
        { name: 'Forecast', type: 'line', showSymbol: false, data: dates.map((d) => r(fMap.get(d))), lineStyle: { width: 2, type: 'dashed' },
          markArea: shutdownMarkArea(windows, t.shade), markLine: { silent: true, symbol: 'none', label: { formatter: 'Forecast starts', color: t.axis }, lineStyle: { color: t.axis, type: 'dotted' }, data: [{ xAxis: forecastFrom }] } },
        ...(band && band.length ? [
          { name: 'Lower (P10)', type: 'line', showSymbol: false, data: dates.map((d) => r(bMap.get(d)?.lower)), lineStyle: { width: 1, opacity: 0.5 } },
          { name: 'Upper (P90)', type: 'line', showSymbol: false, data: dates.map((d) => r(bMap.get(d)?.upper)), lineStyle: { width: 1, opacity: 0.5 } },
        ] : []),
      ],
    })} />
  );
}

export { addDays };
