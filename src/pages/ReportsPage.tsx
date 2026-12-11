import { useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { Page, Section } from '../components/Page';
import { Notice } from '../components/Loaded';
import { useCore } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { loadDataset } from '../data/loader';
import { downloadCsv } from '../lib/csv';
import { ROUTES } from '../routes';
import { toSearch } from '../data/filters';
import { inr, num } from '../data/format';
import { stockTiles } from '../data/selectors';
import type { Row } from '../data/types';

const PROCESSES: { process: string; item: string; file: string; screen: string }[] = [
  { process: 'Inventory forecast', item: '1', file: 'inventory_forecast', screen: '/inventory-forecast' }, { process: 'Stock health flags', item: '2', file: 'stock_flags', screen: '/stock-health' },
  { process: 'SM / NM / obsolete value', item: '3', file: 'idle_value', screen: '/idle-value' }, { process: 'Future slow-moving', item: '4', file: 'future_slow_moving', screen: '/future-idle' },
  { process: 'PR recommendations', item: '5', file: 'pr_recommendations', screen: '/replenishment' }, { process: 'Criticality score', item: '6', file: 'criticality_score', screen: '/criticality' },
  { process: 'Alerts', item: '7', file: 'alerts', screen: '/alerts' }, { process: 'MRP eligibility', item: '8', file: 'mrp_eligibility', screen: '/mrp' }, { process: 'ROP review', item: '9', file: 'rop_review', screen: '/rop' },
  { process: 'Duplicate materials', item: '10', file: 'duplicates', screen: '/duplicates' }, { process: 'Savings', item: '11', file: 'savings', screen: '/savings' }, { process: 'Opportunity', item: '12', file: 'opportunity', screen: '/opportunity' },
  { process: 'Budgets', item: '13', file: 'budgets', screen: '/budget' }, { process: 'Plan vs PO vs GR', item: '13', file: 'plan_vs_actual', screen: '/plan-vs-actual' },
  { process: 'Requirement forecast', item: 'T2', file: 'requirement_forecast', screen: '/requirements' }, { process: 'Forecast adjustment', item: 'T2', file: 'forecast_adjustment', screen: '/forecast' },
  { process: 'Stock position (materials)', item: 'T1', file: 'materials', screen: '/visibility' },
];

function flat(v: unknown): string | number | boolean | null {
  if (v == null) return null;
  if (typeof v === 'object') return JSON.stringify(v);
  return v as string | number | boolean;
}

export default function ReportsPage() {
  const { manifest, materials } = useCore();
  const { filters } = useRoute();
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const t = stockTiles(materials.filter((m) => m.stockLine));
  const csv = async (file: string) => {
    setBusy(file); setErr('');
    try {
      const d = await loadDataset<{ rows: Row[] }>(file);
      const rows = d.rows ?? [];
      const heads = [...new Set(rows.flatMap((r) => Object.keys(r)))];
      downloadCsv(file, heads, rows.map((r) => heads.map((h) => flat(r[h]))));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(''); }
  };
  const summaryCsv = () => downloadCsv('summary_report', ['metric', 'value', 'as_of'], [
    ['Gross inventory value (INR)', Math.round(t.grossValueInr), manifest.asOf], ['Stock lines', t.lines, manifest.asOf], ['Critical shortage lines', t.criticalShortage, manifest.asOf],
    ['Understock lines', t.understock, manifest.asOf], ['Overstock lines', t.overstock, manifest.asOf], ['Excess value, overstock items (INR)', Math.round(t.excessValueInr), manifest.asOf],
    ['Data label', manifest.dataLabel, manifest.asOf],
  ]);
  return (
    <Page title="Reports" blurb="One CSV and one print view for every process, and a summary report. CSV exports hold the full published rows; every table on every screen also has its own CSV button for the rows currently shown.">
      <Notice tone="info">Reports contain simulated data and no personal data or credentials. They are generated in your browser from the published files; nothing is sent anywhere.</Notice>
      <Section title="Summary report" sub={`Data as of ${manifest.asOf}. Print includes the as-of date and disclaimer.`}>
        <div className="card flex flex-col gap-3 p-4">
          <dl className="m-0 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[['Gross inventory value', inr(t.grossValueInr)], ['Stock lines', num(t.lines)], ['Critical shortage / understock', `${t.criticalShortage} / ${t.understock}`], ['Excess (overstock items)', inr(t.excessValueInr)]].map(([k, v]) => (
              <div key={k}><dt className="label">{k}</dt><dd className="num m-0 text-lg font-semibold">{v}</dd></div>
            ))}
          </dl>
          <div className="no-print flex gap-2"><button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={16} aria-hidden /> Print summary</button><button type="button" className="btn" onClick={summaryCsv}><Download size={16} aria-hidden /> Summary CSV</button></div>
        </div>
      </Section>
      <Section title="Reports by process" sub="CSV = full file; Open = the screen, ready to print with the same filters.">
        {err && <Notice tone="danger">{err}</Notice>}
        <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
          {PROCESSES.map((p) => (
            <li key={p.file} className="card flex flex-wrap items-center gap-2 p-3">
              <FileText size={16} className="text-faint" aria-hidden />
              <span className="mr-auto min-w-0"><strong>{p.process}</strong><br /><span className="text-xs text-faint">SoW item {p.item} · {p.file}.json</span></span>
              <button type="button" className="btn" disabled={busy === p.file} onClick={() => csv(p.file)} aria-label={`Download ${p.process} CSV`}><Download size={16} aria-hidden /> {busy === p.file ? 'Preparing' : 'CSV'}</button>
              <a className="btn no-underline hover:no-underline" href={`#${p.screen}${toSearch(filters)}`} aria-label={`Open ${p.process} to print`}><Printer size={16} aria-hidden /> Open</a>
            </li>
          ))}
        </ul>
        <p className="text-xs text-faint">{ROUTES.length} screens in all.</p>
      </Section>
    </Page>
  );
}
