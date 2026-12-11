import type { ReactNode } from 'react';
import { Page, Section, FilterNote, ReasonNote } from './Page';
import { DataTable, type Col } from './DataTable';
import { Gate, Notice } from './Loaded';
import { useScoped } from '../state/useScoped';
import type { FilterKey } from '../data/filters';
import type { Dataset, Row } from '../data/types';

interface Props {
  title: string; item?: string; blurb: string; dataset: string; cols: Col<Row>[]; supports?: FilterKey[];
  tiles?: (rows: Row[], ds: Dataset) => ReactNode; extra?: (rows: Row[], ds: Dataset) => ReactNode; backtest?: boolean;
  initialSort?: { key: string; desc?: boolean }; pick?: (d: Dataset) => Row[]; tableTitle?: string; actions?: ReactNode;
  prefilter?: (r: Row) => boolean;
}

/** Standard screen for one T3 output: tiles + extras follow filters, table with CSV, reason from the file, empty/error states. */
export function TablePage({ title, item, blurb, dataset, cols, supports, tiles, extra, backtest, initialSort, pick, tableTitle, actions, prefilter }: Props) {
  const sc = useScoped(dataset, supports, pick);
  const rows = prefilter ? sc.rows.filter(prefilter) : sc.rows;
  const ds = sc.data;
  return (
    <Page title={title} item={item} blurb={blurb} backtest={backtest} actions={actions}>
      <FilterNote supports={sc.supports} />
      <Gate loading={sc.loading} error={sc.error}>
        {ds && (
          <>
            {tiles && tiles(rows, ds)}
            {extra && extra(rows, ds)}
            <Section title={tableTitle ?? 'Rows'} sub={(ds.reason as string | undefined) ?? (ds.note as string | undefined)}>
              <DataTable name={dataset} rows={rows} cols={cols} initialSort={initialSort} empty={{ title: 'No rows for these filters', hint: 'Clear a filter, or pick a different plant or group.' }} />
              <ReasonNote text={ds.note as string | undefined} />
            </Section>
            {rows.length === 0 && <Notice tone="info">Nothing in this output matches the current filters.</Notice>}
          </>
        )}
      </Gate>
    </Page>
  );
}
