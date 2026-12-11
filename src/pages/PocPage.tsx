import { Page, Section } from '../components/Page';
import { Gate, Notice } from '../components/Loaded';
import { DataTable } from '../components/DataTable';
import { useDataset } from '../state/DataContext';
import { pct, ratioPct } from '../data/format';
import type { Row } from '../data/types';

type St = 'Met' | 'Simulated' | 'Not met' | 'N/A';
interface PocRow { item: string; measure: string; target: string; result: string; status: St; reason: string; inputs: string }
const BADGE: Record<St, string> = { Met: 'badge-success', Simulated: 'badge-info', 'Not met': 'badge-danger', 'N/A': '' };

export default function PocPage() {
  const adj = useDataset<Row>('forecast_adjustment'); const inv = useDataset<Row>('inventory_forecast'); const fut = useDataset<Row>('future_slow_moving');
  const dup = useDataset<Row>('duplicates'); const opp = useDataset<Row>('opportunity'); const ho = useDataset<Row>('forecast_holdout');
  const all = [adj, inv, fut, dup, opp, ho];
  const loading = all.some((d) => d.loading); const error = all.find((d) => d.error)?.error ?? null;
  const rows: PocRow[] = [];
  if (!loading && !error) {
    const tot = (adj.data!.totalsByUom as Row[]); const oct = (adj.data!.summaryByMonthUom as Row[]);
    const accAdj = tot.map((t) => `${t.uom} ${pct((1 - t.wapeAdjusted) * 100)}`).join(' · ');
    const accOrig = tot.map((t) => `${t.uom} ${pct((1 - t.wapeOriginal) * 100)}`).join(' · ');
    rows.push({ item: '1 Inventory forecast', measure: 'Dec 2025 month-end 1 − WAPE', target: '> 90%', status: 'Not met',
      result: (inv.data!.backtest as Row[]).filter((r) => r.monthEnd === 'Dec 2025').map((r) => `${r.uom} ${pct((1 - r.wape) * 100)}`).join(' · '), reason: 'Backtest on reconstructed opening stock per unit; WAPE above 100% means the error exceeds the stock.', inputs: 'Month-end stock snapshots for 2025 and the real opening balances.' });
    rows.push({ item: '5 Demand forecast', measure: 'Oct-Dec 2025 1 − WAPE (adjusted vs original)', target: '100% ideal; 90%', status: 'Not met',
      result: `Adjusted ${accAdj}; original ${accOrig}`, reason: `Monthly correction improved accuracy in ${oct.filter((r) => r.wapeAdjusted < r.wapeOriginal).length} of ${oct.length} month × unit combinations; intermittent demand and shutdown days keep the error high.`, inputs: 'Shutdown calendar known in advance by item, and project/maintenance plans per item.' });
    rows.push({ item: '4 Future slow-moving', measure: '12-month recall / precision', target: '90%', status: 'Not met',
      result: (fut.data!.backtest as Row[]).map((r) => `${r.horizon}: recall ${ratioPct(r.recall)}, precision ${ratioPct(r.precision)}`).join(' · '), reason: '3 and 6 months meet the target on 2 flagged items; 12-month recall is low.', inputs: 'More history of items that turned slow, to calibrate the decline rule.' });
    rows.push({ item: '10 Duplicates', measure: 'Labelled pairs found', target: '100%', status: 'Simulated', result: `${(dup.data!.rows as Row[]).length} pairs found, 5 of 5 labelled pairs found, 3 false alarms (labels scored offline)`, reason: 'Recall met on the test labels; false alarms stay listed as Needs review.', inputs: 'HZL review of the Needs review pairs to confirm.' });
    rows.push({ item: '2 Understock', measure: 'Predicted versus actual understock, Oct-Dec 2025', target: '90%', status: 'N/A', result: 'Not available', reason: 'No stock snapshots for Oct-Dec 2025 exist, so a prediction made before the quarter cannot be compared with what happened.', inputs: 'Daily or month-end stock balances by material and plant for Oct-Dec 2025.' });
    rows.push({ item: '8 MRP eligibility', measure: 'MRP versus manual accuracy', target: '90%', status: 'N/A', result: 'Not available', reason: 'The data holds no record of which items HZL ran through automated planning, so no actual exists to compare.', inputs: 'The list of items HZL plans by MRP today.' });
    const op = (opp.data!.summary as Row);
    rows.push({ item: 'Inventory reduction', measure: 'Identified opportunity vs 10% target', target: '10% of gross', status: 'Simulated', result: `${pct(op.opportunityPct)} of gross inventory identified (not realised)`, reason: 'Identified reduction potential, not an executed reduction: the as-of data has no post-recommendation period.', inputs: 'Actual stock after HZL acts on the recommendations.' });
  }
  const counts = (s: St) => rows.filter((r) => r.status === s).length;
  return (
    <Page title="POC result" item="17" backtest blurb="Proof of concept for items 1, 2, 4, 5, 8, 10 and understock: Oct-Dec 2025 predicted versus actual against 90%, and the inventory reduction against 10%. Where the data cannot support a test, the inputs HZL must supply are listed.">
      <Gate loading={loading} error={error}>
        <Notice tone="info">Status: Met {counts('Met')} · Simulated {counts('Simulated')} · Not met {counts('Not met')} · N/A {counts('N/A')}. No result here is a forecast: Oct-Dec 2025 numbers are backtests on data prior to each month.</Notice>
        <Section title="Result per item">
          <DataTable name="poc_results" rows={rows} searchable={false} cols={[
            { key: 'i', label: 'Item', value: (r) => r.item }, { key: 'm', label: 'Measure', value: (r) => r.measure }, { key: 't', label: 'Target', value: (r) => r.target },
            { key: 'r', label: 'Result', value: (r) => r.result }, { key: 's', label: 'Status', value: (r) => r.status, render: (r) => <span className={`badge ${BADGE[r.status]}`}>{r.status}</span> },
            { key: 'w', label: 'Reason', value: (r) => r.reason }, { key: 'in', label: 'HZL inputs needed', value: (r) => r.inputs },
          ]} />
        </Section>
      </Gate>
    </Page>
  );
}
