import { useMemo, useState } from 'react';
import { Page, Section } from '../components/Page';
import { Gate, Notice } from '../components/Loaded';
import { DataTable } from '../components/DataTable';
import { Chart, axisStyle } from '../components/Chart';
import { UomSelect } from '../components/UomSelect';
import { useDataset } from '../state/DataContext';
import { monthLabel, num } from '../data/format';
import type { Row } from '../data/types';

interface Ms { name: string; window: string; deliverable: string; status: string; evidence: string }
const MILESTONES: Ms[] = [
  { name: 'Integration', window: 'Month 1', deliverable: 'Connect HZL source systems and authentication; first scheduled refresh', status: 'Not started: HZL environment Simulated - not connected', evidence: 'docs/OPERATIONS.md integration plan' },
  { name: 'POC', window: 'Months 1-3', deliverable: 'Oct-Dec 2025 predicted vs actual against 90%; reduction against 10%', status: 'Simulated: demo run on the demo data', evidence: 'POC result screen' },
  { name: 'Q1', window: 'Months 1-3', deliverable: 'Dashboard, daily forecast and alerts live; KPI baselines agreed', status: 'Simulated', evidence: 'Overview, Forecast, Alerts' },
  { name: 'Q2', window: 'Months 4-6', deliverable: 'PR flow in use; ROP review; duplicate clean-up', status: 'Planned*', evidence: 'Replenishment & PR flow, ROP review, Duplicates' },
  { name: 'Q3', window: 'Months 7-9', deliverable: 'Savings and opportunity tracking; variable pay review', status: 'Planned*', evidence: 'Savings, Opportunity, Variable pay' },
  { name: 'Q4', window: 'Months 10-12', deliverable: 'Full-year KPI review against baselines', status: 'Planned*', evidence: 'KPI scorecard' },
  { name: 'Year 1', window: 'Month 12', deliverable: 'Year-1 report: KPIs 1-13, savings, working capital released', status: 'Planned*', evidence: 'Reports' },
];

export default function MilestonesPage() {
  const ho = useDataset<Row>('forecast_holdout');
  const [uom, setUom] = useState('EA');
  const cum = useMemo(() => {
    if (!ho.data) return null;
    const m = new Map<string, { a: number; p: number }>();
    for (const r of ho.data.byPlantMonth as Row[]) { if (r.uom !== uom) continue; const t = m.get(r.month) ?? { a: 0, p: 0 }; t.a += r.actual; t.p += r.chosen ?? r.predicted; m.set(r.month, t); }
    const months = [...m.keys()].sort(); let a = 0; let p = 0;
    return months.map((k) => { a += m.get(k)!.a; p += m.get(k)!.p; return { month: k, a: Math.round(a), p: Math.round(p) }; });
  }, [ho.data, uom]);
  return (
    <Page title="Milestones" backtest blurb="Programme milestones from the statement of work: POC 3 months, Integration 1 month, quarters Q1 to Q4 and Year 1. Dates are relative: no kick-off date is in the data, so calendar dates are Not available.">
      <Notice tone="info">Cumulative predicted versus actual is the backtest on held-out 2025 (the only period with both). It is not a forecast, and it is not a realised saving.</Notice>
      <Section title="Plan"><DataTable name="milestones" rows={MILESTONES} searchable={false} cols={[
        { key: 'n', label: 'Milestone', value: (r) => r.name }, { key: 'w', label: 'Window', value: (r) => r.window }, { key: 'd', label: 'Deliverable', value: (r) => r.deliverable },
        { key: 's', label: 'Status', value: (r) => r.status, render: (r) => <span className={`badge ${r.status.startsWith('Simulated') ? 'badge-info' : r.status.startsWith('Not') ? 'badge-warning' : ''}`}>{r.status}</span> }, { key: 'e', label: 'Evidence', value: (r) => r.evidence },
      ]} /></Section>
      <Gate loading={ho.loading} error={ho.error}>
        <Section title="Cumulative predicted versus actual (backtest, 2025)" sub="Net consumption, cumulative by month, held-out 2025; one unit of measure at a time." actions={<div className="no-print"><UomSelect value={uom} onChange={setUom} /></div>}>
          <span className="badge badge-warning w-fit">Backtest</span>
          {cum && <div className="card p-4"><Chart label="Cumulative predicted versus actual" height={280} deps={[cum]} build={(t) => ({ xAxis: { type: 'category', data: cum.map((c) => monthLabel(c.month)), ...axisStyle(t) }, yAxis: { type: 'value', name: uom, nameTextStyle: { color: t.axis }, ...axisStyle(t) },
            series: [{ name: 'Actual (cumulative)', type: 'line', data: cum.map((c) => c.a), lineStyle: { width: 2 } }, { name: 'Backtest prediction (cumulative)', type: 'line', data: cum.map((c) => c.p), lineStyle: { width: 2, type: 'dashed' } }] })} /></div>}
          {cum && <DataTable name={`milestones_cumulative_${uom}`} rows={cum} searchable={false} cols={[{ key: 'm', label: 'Month', value: (r) => r.month }, { key: 'a', label: 'Cumulative actual', align: 'r', value: (r) => r.a, render: (r) => `${num(r.a)} ${uom}` }, { key: 'p', label: 'Cumulative backtest prediction', align: 'r', value: (r) => r.p, render: (r) => `${num(r.p)} ${uom}` }]} />}
        </Section>
      </Gate>
    </Page>
  );
}
