/** ECharts markArea data for shutdown windows (shaded with the --c-shade token). */
export function shutdownMarkArea(windows: [string, string][], shade: string, label = 'Shutdown') {
  return {
    silent: true, itemStyle: { color: shade },
    label: { show: false },
    data: windows.map(([a, b], i) => [{ xAxis: a, name: i === 0 ? label : '' }, { xAxis: b }]),
  };
}
