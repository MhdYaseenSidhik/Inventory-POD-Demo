import { useMemo, useState } from 'react';
import { Page, Section } from '../components/Page';
import { Gate, Notice } from '../components/Loaded';
import { DataTable } from '../components/DataTable';
import { Tile, TileGrid } from '../components/Tile';
import { Inr } from '../components/Cells';
import { useCore, useDataset } from '../state/DataContext';
import { useKpiPlant } from '../components/KpiTile';
import { payStatement } from '../data/payStatement';
import { NOM_SLABS } from '../data/pay';
import { inr, inrFull, pct } from '../data/format';
import { fiscalYearOf } from '../data/selectors';
import type { Dataset } from '../data/types';

export default function PayPage() {
  const { kpiIndex } = useCore();
  const plant = useKpiPlant();
  const ini = useDataset<Dataset>('initiatives');
  const qEnds = useMemo(() => kpiIndex.months.filter((m) => ['03', '06', '09', '12'].includes(m.slice(5)) && m >= '2023-06'), [kpiIndex]);
  const [q, setQ] = useState(qEnds[qEnds.length - 1]);
  const all = useMemo(() => (ini.data ? qEnds.map((m) => ({ end: m, s: payStatement(kpiIndex, plant, m, ini.data!.rows) })) : []), [ini.data, qEnds, kpiIndex, plant]);
  const cur = all.find((x) => x.end === q)?.s;
  return (
    <Page title="Variable pay (illustrative)" item="16" blurb="Quarterly illustration of the NOM (days on hand) and slow-moving-inventory payout, net of the listed HZL initiatives. Payable only if NOM and SMI both fall. Every rate and average is assumed* and not a commitment.">
      <Notice tone="warning">Illustrative only: not a payroll or entitlement calculation. The slab tables are from the brief; the average-value basis, the 8% holding rate and the reading of the SMI rate as a percentage are assumed*, HZL to confirm. SMI change above 30% is undefined in the slab table and is shown as undefined.</Notice>
      <Gate loading={ini.loading} error={ini.error}>
        <div className="no-print flex items-center gap-2"><label className="label" htmlFor="q">Quarter ending</label>
          <select id="q" className="field" value={q} onChange={(e) => setQ(e.target.value)}>{qEnds.map((m) => <option key={m} value={m}>{m} ({fiscalYearOf(m)})</option>)}</select></div>
        {cur && (
          <>
            <TileGrid>
              <Tile label="NOM days cut*" value={cur.daysCut == null ? 'Not available' : `${cur.daysCut.toFixed(1)} days`} sub={`slab ${cur.slabPct}% · baseline ${cur.nomBaseline?.toFixed(1) ?? '–'} d (prior-FY average)`} definition="Prior-FY average monthly DOH minus this quarter's DOH, net of initiatives." />
              <Tile label="NOM amount" value={inr(cur.nomAmountInr)} full={inrFull(cur.nomAmountInr)} sub="days × (avg value ÷ avg DOH) × 8% × slab" />
              <Tile label="SMI change" value={cur.smiChangePct == null ? 'Not available' : pct(cur.smiChangePct)} sub={`${inr(cur.smiChangeInr)} vs prior quarter end`} full={inrFull(cur.smiChangeInr)} />
              <Tile label="SMI incentive / (penalty)" value={cur.smi == null ? 'Not available' : cur.smi.kind === 'undefined' ? 'Undefined (> 30%)' : inr(cur.smi.amountInr)} sub={cur.smi ? `${cur.smi.kind}, rate ${cur.smi.rate}` : ''} />
            </TileGrid>
            <Section title="Quarter statement" sub={`${cur.quarter}, ${plant === 'ALL_PLANTS' ? 'All plants' : plant}`}>
              <div className="card flex flex-col gap-2 p-4">
                <p><span className="badge badge-warning mr-2">Illustrative</span><strong>{cur.note}</strong></p>
                <p className="text-muted">Average inventory value (net of initiatives) <Inr v={cur.avgValueInr} /> · average DOH {cur.avgDoh?.toFixed(1) ?? '–'} d · NOM {cur.nomAmountInr ? <Inr v={cur.nomAmountInr} /> : '₹0'} · SMI {cur.smi ? <Inr v={cur.smi.amountInr} /> : '–'}</p>
                <p className="num text-lg font-semibold">Total (illustrative): {inr(cur.totalInr)}</p>
              </div>
            </Section>
          </>
        )}
        <Section title="All quarters" sub="Same calculation for every quarter end with data.">
          <DataTable name="variable_pay_quarters" rows={all} searchable={false} cols={[
            { key: 'q', label: 'Quarter end', value: (r) => r.end }, { key: 'c', label: 'NOM days cut', align: 'r', value: (r) => r.s.daysCut, render: (r) => r.s.daysCut?.toFixed(1) ?? '–' },
            { key: 'sl', label: 'Slab', align: 'r', value: (r) => r.s.slabPct, render: (r) => `${r.s.slabPct}%` }, { key: 'n', label: 'NOM amount', align: 'r', value: (r) => r.s.nomAmountInr, render: (r) => <Inr v={r.s.nomAmountInr} /> },
            { key: 'sp', label: 'SMI change', align: 'r', value: (r) => r.s.smiChangePct, render: (r) => (r.s.smiChangePct == null ? '–' : pct(r.s.smiChangePct)) },
            { key: 'si', label: 'SMI amount', align: 'r', value: (r) => r.s.smi?.amountInr ?? null, render: (r) => (r.s.smi?.kind === 'undefined' ? 'Undefined' : <Inr v={r.s.smi?.amountInr} />) },
            { key: 'b', label: 'Both fall?', value: (r) => (r.s.bothFall ? 'Yes' : 'No') }, { key: 't', label: 'Total', align: 'r', value: (r) => r.s.totalInr, render: (r) => <Inr v={r.s.totalInr} /> },
          ]} />
        </Section>
        <Section title="NOM slabs (from the brief)">
          <DataTable name="nom_slabs" rows={NOM_SLABS} searchable={false} cols={[{ key: 'u', label: 'Days cut up to', value: (r) => (Number.isFinite(r.upTo) ? r.upTo : 'above 7') }, { key: 'p', label: 'Slab', align: 'r', value: (r) => `${r.pct}%` }]} />
        </Section>
      </Gate>
    </Page>
  );
}
