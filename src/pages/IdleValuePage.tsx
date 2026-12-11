import { useMemo } from 'react';
import { Page, Section, FilterNote } from '../components/Page';
import { TileGrid, Tile } from '../components/Tile';
import { Gate, Notice } from '../components/Loaded';
import { DataTable, type Col } from '../components/DataTable';
import { Chart, axisStyle } from '../components/Chart';
import { Inr, Tag } from '../components/Cells';
import { useDataset } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { useFilteredMaterials } from '../state/useScoped';
import { stockTiles } from '../data/selectors';
import { inr, inrFull, num } from '../data/format';
import type { Dataset, Row } from '../data/types';

const CLS = ['ACTIVE', 'SLOW_MOVING', 'NON_MOVING', 'OBSOLETE'];

export default function IdleValuePage() {
  const ds = useDataset<Dataset>('idle_value');
  const { filters } = useRoute();
  const mats = useFilteredMaterials();
  const t = useMemo(() => stockTiles(mats), [mats]);
  const rows = (ds.data?.rows ?? []).filter((r) => r.plantId !== 'ALL_PLANTS' && (!filters.plant || r.plantId === filters.plant));
  const conv = (ds.data?.obsoleteConversionByFY as Row[]) ?? [];
  const na = (ds.data?.notAvailable as Row[]) ?? [];
  const idle = (t.valueByClass.SLOW_MOVING ?? 0) + (t.valueByClass.NON_MOVING ?? 0) + (t.valueByClass.OBSOLETE ?? 0);
  return (
    <Page title="Slow-moving, non-moving and obsolete" item="3" blurb="Stock value and item counts by idle-day class (Active 0-90, SM 91-180, NM 181-365, Obsolete >365 days since last consumption), and the value of items that became obsolete in each fiscal year (Apr-Mar*).">
      <FilterNote supports={['plant', 'wh', 'cat', 'group', 'material', 'type', 'crit', 'cls']} extra="The fiscal-year conversion table is a portfolio view (value at as-of stock) and does not follow filters." />
      <Gate loading={ds.loading} error={ds.error}>
        <TileGrid>
          {CLS.map((c) => <Tile key={c} label={c.replace('_', ' ').toLowerCase().replace(/^\w/, (x) => x.toUpperCase())} value={inr(t.valueByClass[c] ?? 0)} full={inrFull(t.valueByClass[c] ?? 0)} sub={`${t.itemsByClass[c] ?? 0} items`} />)}
        </TileGrid>
        <Tile label="SM + NM + obsolete" value={inr(idle)} full={inrFull(idle)} sub={`${t.grossValueInr ? ((idle / t.grossValueInr) * 100).toFixed(1) : '0.0'}% of selected gross value`} />
        <Section title="Value by class and plant" sub="idle_value.json, by the idle-day rule (rules beat flags).">
          <div className="card p-4">
            <Chart label="Value by class and plant" deps={[rows]} build={(th) => {
              const plants = [...new Set(rows.map((r) => r.plantId))];
              return { xAxis: { type: 'category', data: CLS.map((c) => c.replace('_', ' ')), ...axisStyle(th) },
                yAxis: { type: 'value', ...axisStyle(th), axisLabel: { color: th.axis, formatter: (v: number) => inr(v) } },
                tooltip: { trigger: 'axis', valueFormatter: (v: number) => inrFull(v) },
                series: plants.map((p) => ({ name: p, type: 'bar', data: CLS.map((c) => rows.find((r) => r.plantId === p && r.class === c)?.valueInr ?? 0) })) };
            }} />
          </div>
          <DataTable name="idle_value" rows={rows} searchable={false} cols={[
            { key: 'p', label: 'Plant', value: (r) => r.plantId }, { key: 'c', label: 'Class', value: (r) => r.class, render: (r) => <Tag v={r.class} /> },
            { key: 'i', label: 'Items', align: 'r', value: (r) => r.items }, { key: 'v', label: 'Value', align: 'r', value: (r) => r.valueInr, render: (r) => <Inr v={r.valueInr} /> },
          ]} />
        </Section>
        <Section title="Obsolete conversion by fiscal year*" sub="Newly obsolete value by FY of the obsolete-since date. Value is at as-of stock because value history is not stored.">
          <DataTable name="obsolete_conversion" rows={conv} searchable={false} cols={[
            { key: 'fy', label: 'FY*', value: (r) => r.fy }, { key: 'n', label: 'Newly obsolete items', align: 'r', value: (r) => r.newlyObsoleteItems },
            { key: 'v', label: 'Value', align: 'r', value: (r) => r.newlyObsoleteValueInr, render: (r) => <Inr v={r.newlyObsoleteValueInr} /> },
            { key: 'm', label: 'Materials', value: (r) => (r.materials as string[]).join(' ') },
          ]} />
          {na.map((r) => <Notice key={r.materialId} tone="info">{r.materialId}: {String(r.value)}. {r.reason}</Notice>)}
          <p className="text-xs text-faint">{num(conv.length)} fiscal years listed.</p>
        </Section>
      </Gate>
    </Page>
  );
}
