// jsdom cannot draw on a canvas: render a labelled placeholder instead of ECharts.
export const Chart = ({ label }: { label: string }) => <div role="img" aria-label={label}>{label}</div>;
export const axisStyle = () => ({});
export const palette = () => [];
export const chartTheme = () => ({});
