import { useMemo } from 'react';
import { Page, Section, FilterNote } from '../components/Page';
import { Gate } from '../components/Loaded';
import { DataTable, type Col } from '../components/DataTable';
import { useCore, useDataset } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { MAT_KEYS } from '../state/useScoped';
import { applyFilters } from '../data/filters';
import { mtdYtd, windows, withAllPlants, type PlantUomTotal } from '../data/period';
import { dateLabel, num } from '../data/format';
import type { ConsumptionFile, Dataset } from '../data/types';

export default function MtdYtdPage() {
  const { attrs, manifest } = useCore();
  const { filters } = useRoute();
  const cons = useDataset<ConsumptionFile>('consumption_daily');
  const gr = useDataset<Dataset>('goods_receipts');
  const w = windows(manifest.asOf);

  const allowed = useMemo(() => new Set(applyFilters([...attrs.byKey.values()].map((a) => ({ plantId: a.plant, materialId: a.material })), filters, attrs, MAT_KEYS).map((r) => `${r.materialId}|${r.plantId}`)), [attrs, filters]);
  const consRows = useMemo(() => cons.data ? withAllPlants(mtdYtd(cons.data.rows.filter((r) => allowed.has(`${r[1]}|${r[0]}`)).map((r) => ({ plantId: r[0], uom: r[2], date: r[3], qty: r[4] })), w)) : [], [cons.data, allowed, w.asOf]);
  const grRows = useMemo(() => gr.data ? withAllPlants(mtdYtd(gr.data.rows.filter((r) => allowed.has(`${r.materialId}|${r.plantId}`)).map((r) => ({ plantId: r.plantId, uom: r.uom, date: r.postingDate, qty: r.receivedQty })), w)) : [], [gr.data, allowed, w.asOf]);

  const cols = (what: string): Col<PlantUomTotal>[] => [
    { key: 'u', label: 'Unit', value: (r) => r.uom },
    { key: 'p', label: 'Plant', value: (r) => r.plantId, render: (r) => (r.plantId === 'All plants' ? <strong>{r.plantId}</strong> : r.plantId) },
    { key: 'm', label: `MTD ${what}`, align: 'r', value: (r) => r.mtd, render: (r) => `${num(r.mtd)} ${r.uom}` },
    { key: 'y', label: `YTD ${what} (FY)`, align: 'r', value: (r) => r.ytd, render: (r) => `${num(r.ytd)} ${r.uom}` },
  ];
  return (
    <Page title="MTD / YTD by plant" blurb={`Quantities for the month to date (${dateLabel(w.mtdFrom)} to ${dateLabel(w.asOf)}) and the fiscal year to date (from ${dateLabel(w.ytdFrom)}; FY Apr-Mar*). One row per plant and unit of measure; All plants sums plants within a unit only.`}>
      <FilterNote supports={MAT_KEYS} />
      <Gate loading={cons.loading || gr.loading} error={cons.error ?? gr.error}>
        <Section title="Net consumption" sub="consumption_daily.json: issues 261 minus reversals 262.">
          <DataTable name="mtd_ytd_consumption" rows={consRows} cols={cols('consumption')} searchable={false} empty={{ title: 'No consumption for these filters' }} />
        </Section>
        <Section title="Goods receipts" sub="goods_receipts.json: received quantity by posting date.">
          <DataTable name="mtd_ytd_receipts" rows={grRows} cols={cols('receipts')} searchable={false} empty={{ title: 'No receipts for these filters' }} />
        </Section>
      </Gate>
    </Page>
  );
}
