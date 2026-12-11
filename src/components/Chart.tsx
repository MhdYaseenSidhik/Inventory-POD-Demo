import { useMemo } from 'react';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, MarkAreaComponent, DataZoomComponent, MarkLineComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { useTheme, token } from '../state/ThemeContext';

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, LegendComponent, MarkAreaComponent, DataZoomComponent, MarkLineComponent, CanvasRenderer]);

export function palette(): string[] {
  return [1, 2, 3, 4, 5, 6, 7, 8].map((i) => token(`--series-${i}`));
}

export interface ChartTheme { axis: string; grid: string; ink: string; surface: string; line: string; band: string; shade: string; colors: string[]; font: string }
export function chartTheme(): ChartTheme {
  return { axis: token('--chart-axis'), grid: token('--chart-grid'), ink: token('--c-ink'), surface: token('--c-raised'), line: token('--c-line'),
    band: token('--chart-band'), shade: token('--c-shade'), colors: palette(), font: token('--font-sans') };
}

type Opt = Record<string, unknown>;

/** ECharts wrapper: reads colours from design tokens, so both themes follow. `build` receives the theme and returns the option. */
export function Chart({ build, height = 280, label, deps }: { build: (t: ChartTheme) => Opt; height?: number; label: string; deps: unknown[] }) {
  const { theme } = useTheme();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const option = useMemo(() => {
    const t = chartTheme();
    const base: Opt = {
      color: t.colors, textStyle: { fontFamily: t.font, color: t.axis }, animation: false,
      grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis', backgroundColor: t.surface, borderColor: t.line, textStyle: { color: t.ink, fontSize: 12 } },
      legend: { textStyle: { color: t.axis }, top: 0, type: 'scroll' },
    };
    return { ...base, ...build(t) };
  }, [theme, ...deps]);
  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full">
      <ReactEChartsCore echarts={echarts} option={option} notMerge style={{ height }} opts={{ renderer: 'canvas' }} />
    </div>
  );
}

export function axisStyle(t: ChartTheme) {
  return { axisLine: { lineStyle: { color: t.line } }, axisLabel: { color: t.axis, fontSize: 12 }, splitLine: { lineStyle: { color: t.grid } } };
}
