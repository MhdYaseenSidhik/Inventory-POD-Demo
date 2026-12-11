import { useMemo } from 'react';
import { Section } from './Page';
import { Gate, Notice } from './Loaded';
import { DataTable } from './DataTable';
import { useDataset } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { useCore } from '../state/DataContext';
import { applyFilters } from '../data/filters';
import { FC_KEYS } from '../data/forecastSel';
import { monthLabel, num, ratioPct } from '../data/format';
import type { Row } from '../data/types';

/** Oct-Dec 2025 correction (backtest) and the 2026 corrections list. */
export function AdjustmentPanel() {
  const { attrs } = useCore();
  const { filters } = useRoute();
  const adj = useDataset<Row>('forecast_adjustment');
  const a = adj.data;
  const rows = useMemo(() => (a ? applyFilters(a.rows as Row[], filters, attrs, FC_KEYS) : []), [a, filters, attrs]);
  const c26 = useMemo(() => (a ? applyFilters(a.corrections2026 as Row[], filters, attrs, FC_KEYS) : []), [a, filters, attrs]);
  return (
    <Section title="Monthly correction: Oct-Dec 2025 backtest and 2026" sub="Original forecast, actual, deviation, adjusted forecast and gain per series-month. Prior data only: a month more than 20% off corrects the next month.">
      <span className="badge badge-warning w-fit">Oct-Dec 2025 is a backtest</span>
      <Gate loading={adj.loading} error={adj.error}>
        {a && (
          <>
            <Notice tone="info">{String(a.rule)}</Notice>
            <DataTable name="adjustment_summary" rows={a.summaryByMonthUom as Row[]} searchable={false} caption="Summary by month and unit (backtest, tables are not filtered)" cols={[
              { key: 'm', label: 'Month', value: (r) => r.month, render: (r) => monthLabel(r.month) }, { key: 'u', label: 'Unit', value: (r) => r.uom },
              { key: 'c', label: 'Corrected / series', align: 'r', value: (r) => r.corrected, render: (r) => `${r.corrected} / ${r.series}` },
              { key: 'o', label: 'Original', align: 'r', value: (r) => Math.round(r.original), render: (r) => num(r.original) },
              { key: 'a', label: 'Actual', align: 'r', value: (r) => Math.round(r.actual), render: (r) => num(r.actual) },
              { key: 'j', label: 'Adjusted', align: 'r', value: (r) => Math.round(r.adjusted), render: (r) => num(r.adjusted) },
              { key: 'wo', label: 'WAPE original', align: 'r', value: (r) => r.wapeOriginal, render: (r) => ratioPct(r.wapeOriginal) },
              { key: 'wa', label: 'WAPE adjusted', align: 'r', value: (r) => r.wapeAdjusted, render: (r) => ratioPct(r.wapeAdjusted) },
              { key: 'g', label: 'Gain (abs qty)', align: 'r', value: (r) => Math.round(r.gainAbsQty), render: (r) => num(r.gainAbsQty) },
            ]} />
            <DataTable name="adjustment_totals" rows={a.totalsByUom as Row[]} searchable={false} caption="Oct-Dec totals per unit" cols={[
              { key: 'u', label: 'Unit', value: (r) => r.uom }, { key: 'wo', label: 'WAPE original', align: 'r', value: (r) => r.wapeOriginal, render: (r) => ratioPct(r.wapeOriginal) },
              { key: 'wa', label: 'WAPE adjusted', align: 'r', value: (r) => r.wapeAdjusted, render: (r) => ratioPct(r.wapeAdjusted) },
              { key: 'g', label: 'Gain (abs qty)', align: 'r', value: (r) => Math.round(r.gainAbsQty), render: (r) => num(r.gainAbsQty) },
              { key: 'cs', label: 'Corrected series-months', align: 'r', value: (r) => r.correctedSeriesMonths, render: (r) => `${r.correctedSeriesMonths} / ${r.seriesMonths}` },
            ]} />
            <DataTable name="adjustment_series_months" rows={rows} caption="Per series-month, Oct-Dec 2025 (backtest)" initialSort={{ key: 'gain', desc: true }} cols={[
              { key: 'm', label: 'Material', value: (r) => r.materialId }, { key: 'p', label: 'Plant', value: (r) => r.plantId }, { key: 'mo', label: 'Month', value: (r) => r.month },
              { key: 'o', label: 'Original', align: 'r', value: (r) => r.original, render: (r) => `${num(r.original, 0)} ${r.uom}` },
              { key: 'a', label: 'Actual', align: 'r', value: (r) => r.actual, render: (r) => num(r.actual, 0) },
              { key: 'd', label: 'Prior-month deviation', align: 'r', value: (r) => r.prevMonthDeviation, render: (r) => ratioPct(r.prevMonthDeviation) },
              { key: 'f', label: 'Factor', align: 'r', value: (r) => r.factor, render: (r) => r.factor.toFixed(2) },
              { key: 'j', label: 'Adjusted', align: 'r', value: (r) => r.adjusted, render: (r) => num(r.adjusted, 0) },
              { key: 'gain', label: 'Gain', align: 'r', value: (r) => r.gain, render: (r) => num(r.gain, 0) },
            ]} />
            <DataTable name="corrections_2026" rows={c26} caption="2026 corrections applied (adjusted forecast feeds requirements, inventory forecast and PRs)" cols={[
              { key: 'm', label: 'Material', value: (r) => r.materialId }, { key: 'p', label: 'Plant', value: (r) => r.plantId }, { key: 'mo', label: 'Month', value: (r) => r.month },
              { key: 'o', label: 'Original', align: 'r', value: (r) => r.original, render: (r) => `${num(r.original, 0)} ${r.uom}` },
              { key: 'd', label: 'Prior-month deviation', align: 'r', value: (r) => r.prevMonthDeviation, render: (r) => ratioPct(r.prevMonthDeviation) },
              { key: 'f', label: 'Factor', align: 'r', value: (r) => r.factor, render: (r) => r.factor.toFixed(2) },
              { key: 'j', label: 'Adjusted', align: 'r', value: (r) => r.adjusted, render: (r) => num(r.adjusted, 0) },
            ]} />
            <p className="text-xs text-faint">{String(a.repeat)}</p>
          </>
        )}
      </Gate>
    </Section>
  );
}
