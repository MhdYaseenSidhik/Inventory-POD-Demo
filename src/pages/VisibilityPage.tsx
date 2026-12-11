import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Page, Section, FilterNote } from '../components/Page';
import { DataTable, type Col } from '../components/DataTable';
import { TileGrid, Tile } from '../components/Tile';
import { Inr, Qty, Tag } from '../components/Cells';
import { Chart, axisStyle } from '../components/Chart';
import { useCore } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { useFilteredMaterials, MAT_KEYS } from '../state/useScoped';
import { stockTiles, groupBy } from '../data/selectors';
import { inr, inrFull, num, pretty } from '../data/format';
import type { Material } from '../data/types';

type By = 'materialType' | 'movementClass' | 'inventoryStatus' | 'criticality' | 'abcClass';
const DIMS: { k: By; t: string }[] = [{ k: 'materialType', t: 'Material type' }, { k: 'movementClass', t: 'Movement class' }, { k: 'inventoryStatus', t: 'Inventory status' }, { k: 'criticality', t: 'Criticality' }, { k: 'abcClass', t: 'ABC class' }];

interface Grp { key: string; lines: number; value: number; excess: number; qtyBy: string }

export default function VisibilityPage() {
  const { dims, warehouse } = useCore();
  const { filters, setFilter } = useRoute();
  const mats = useFilteredMaterials();
  const [by, setBy] = useState<By>('movementClass');
  const t = useMemo(() => stockTiles(mats), [mats]);

  // Drill: plant > warehouse > category > group > material, whichever level the filters have reached.
  const level = filters.material ? 'material' : filters.group ? 'group' : filters.cat ? 'cat' : filters.wh ? 'wh' : filters.plant ? 'plant' : 'all';
  const whOf = useMemo(() => new Map(warehouse.map((w) => [`${w.materialId}|${w.plantId}`, w.warehouseId])), [warehouse]);
  const catOf = useMemo(() => new Map(dims.materialGroups.map((g) => [g.code, g.proposedCategory])), [dims]);
  const next: { label: string; keyOf: (m: Material) => string; set: (v: string) => void } = useMemo(() => {
    if (level === 'all') return { label: 'Plant', keyOf: (m) => m.plantId ?? '', set: (v) => setFilter('plant', v) };
    if (level === 'plant') return { label: 'Warehouse', keyOf: (m) => whOf.get(`${m.materialId}|${m.plantId}`) ?? 'Unassigned', set: (v) => setFilter('wh', v) };
    if (level === 'wh') return { label: 'Category*', keyOf: (m) => catOf.get(m.materialGroup) ?? '', set: (v) => setFilter('cat', v) };
    if (level === 'cat') return { label: 'Material group', keyOf: (m) => m.materialGroup, set: (v) => setFilter('group', v) };
    return { label: 'Material', keyOf: (m) => m.materialId, set: (v) => setFilter('material', v) };
  }, [level, whOf, catOf, setFilter]);

  const drillRows: Grp[] = useMemo(() => [...groupBy(mats, next.keyOf).entries()].map(([key, ms]) => {
    const q = Object.entries(ms.reduce<Record<string, number>>((a, m) => { a[m.uom] = (a[m.uom] ?? 0) + (m.availableQty ?? 0); return a; }, {})).map(([u, v]) => `${num(v)} ${u}`).join(' · ');
    return { key, lines: ms.length, value: ms.reduce((a, m) => a + (m.valueInr ?? 0), 0), excess: ms.reduce((a, m) => a + (m.excessValueInr ?? 0), 0), qtyBy: q };
  }).sort((a, b) => b.value - a.value), [mats, next]);

  const dimRows = useMemo(() => [...groupBy(mats, (m) => String(m[by])).entries()].map(([k, ms]) => ({ key: k, lines: ms.length, value: ms.reduce((a, m) => a + (m.valueInr ?? 0), 0) })).sort((a, b) => b.value - a.value), [mats, by]);

  const crumbs: { label: string; clear: () => void }[] = [];
  if (filters.plant) crumbs.push({ label: filters.plant, clear: () => setFilter('plant', filters.plant) });

  const matCols: Col<Material>[] = [
    { key: 'id', label: 'Material', value: (m) => m.materialId }, { key: 'd', label: 'Description', value: (m) => m.description, clamp: true },
    { key: 'p', label: 'Plant', value: (m) => m.plantId }, { key: 'g', label: 'Group', value: (m) => m.materialGroup },
    { key: 'cl', label: 'Class', value: (m) => m.movementClass, render: (m) => <Tag v={m.movementClass} /> },
    { key: 'st', label: 'Status', value: (m) => m.inventoryStatus, render: (m) => <Tag v={m.inventoryStatus} /> },
    { key: 'cr', label: 'Criticality', value: (m) => m.criticality, render: (m) => <Tag v={m.criticality} /> },
    { key: 'abc', label: 'ABC/XYZ', value: (m) => `${m.abcClass}/${m.xyzClass}` },
    { key: 'av', label: 'Available', align: 'r', value: (m) => m.availableQty, render: (m) => <Qty v={m.availableQty} uom={m.uom} /> },
    { key: 'ss', label: 'Safety stock', align: 'r', value: (m) => m.safetyStockQty, render: (m) => <Qty v={m.safetyStockQty} uom={m.uom} /> },
    { key: 'rop', label: 'ROP', align: 'r', value: (m) => m.reorderPointQty, render: (m) => <Qty v={m.reorderPointQty} uom={m.uom} /> },
    { key: 'mx', label: 'Max', align: 'r', value: (m) => m.maxStockQty, render: (m) => <Qty v={m.maxStockQty} uom={m.uom} /> },
    { key: 'doh', label: 'DOH', align: 'r', value: (m) => m.daysOnHand, render: (m) => num(m.daysOnHand, 0) },
    { key: 'idle', label: 'Idle days', align: 'r', value: (m) => m.daysSinceLastConsumption },
    { key: 'lt', label: 'Lead time (d)', align: 'r', value: (m) => m.leadTimeDays },
    { key: 'ins', label: 'Insurance', value: (m) => (m.insuranceSpare === 'Y' ? 'Yes' : 'No') },
    { key: 'val', label: 'Value', align: 'r', value: (m) => m.valueInr, render: (m) => <Inr v={m.valueInr} /> },
  ];
  const detail = filters.material ? mats : null;

  return (
    <Page title="Visibility" blurb="Where the stock is: drill from all plants to plant, warehouse, category, material group and material; slice by type, movement class, status, criticality and ABC class. Tiles follow every filter.">
      <FilterNote supports={MAT_KEYS} />
      <TileGrid>
        <Tile label="Gross inventory value" value={inr(t.grossValueInr)} full={inrFull(t.grossValueInr)} sub={`${t.lines} stock lines`} />
        <Tile label="Excess (overstock only)" value={inr(t.excessValueInr)} full={inrFull(t.excessValueInr)} sub={`${t.overstock} overstock lines`} />
        <Tile label="Critical shortage / understock" value={`${t.criticalShortage} / ${t.understock}`} sub={`${t.vitalBelowSs} vital below safety stock`} />
        <Tile label="Quantity by unit" value={Object.entries(t.grossQtyByUom).map(([u, v]) => `${num(v)} ${u}`).join(' · ') || '–'} sub="never summed across units" />
      </TileGrid>
      <Section title={`Drill-down: by ${next.label}`} sub={`Breadcrumb: All plants${[filters.plant, filters.wh, filters.cat, filters.group, filters.material].filter(Boolean).map((x) => ` › ${x}`).join('')}. Click a row to go one level down.`}
        actions={<nav aria-label="Breadcrumb" className="no-print flex flex-wrap items-center gap-1 text-muted">
          <button type="button" className="btn" disabled={level === 'all'} onClick={() => window.history.back()}>Back</button>
        </nav>}>
        <div className="flex flex-wrap items-center gap-1 text-muted no-print" role="group" aria-label="Path">
          {['plant', 'wh', 'cat', 'group', 'material'].filter((k) => filters[k as keyof typeof filters]).map((k) => (
            <span key={k} className="inline-flex items-center gap-1"><ChevronRight size={14} aria-hidden /><button type="button" className="btn px-2" onClick={() => setFilter(k as 'plant', '')}>{filters[k as keyof typeof filters]} ×</button></span>
          ))}
        </div>
        {level !== 'material' ? (
          <DataTable name={`visibility_by_${next.label}`} rows={drillRows} initialSort={{ key: 'v', desc: true }} onRowClick={(r) => r.key && next.set(r.key)} empty={{ title: 'No stock lines for these filters', hint: 'Clear a filter above.' }} cols={[
            { key: 'k', label: next.label, value: (r) => r.key }, { key: 'n', label: 'Stock lines', align: 'r', value: (r) => r.lines },
            { key: 'q', label: 'Quantity (per unit)', align: 'r', value: (r) => r.qtyBy },
            { key: 'v', label: 'Value', align: 'r', value: (r) => r.value, render: (r) => <Inr v={r.value} /> },
            { key: 'e', label: 'Excess', align: 'r', value: (r) => r.excess, render: (r) => <Inr v={r.excess} /> },
          ]} />
        ) : null}
        {detail && <DataTable name="visibility_material_detail" rows={detail} cols={matCols} searchable={false} caption="Material detail (open Replenishment, Criticality, ROP and Forecast for this material)" />}
      </Section>
      <Section title="Slice by dimension" sub="Value and stock lines for the current filters.">
        <div role="group" aria-label="Dimension" className="no-print flex flex-wrap gap-2">
          {DIMS.map((d) => <button key={d.k} type="button" aria-pressed={by === d.k} onClick={() => setBy(d.k)} className={`btn ${by === d.k ? 'btn-primary' : ''}`}>{d.t}</button>)}
        </div>
        <div className="card p-4">
          <Chart label={`Value by ${by}`} height={240} deps={[dimRows]} build={(th) => ({ legend: { show: false }, xAxis: { type: 'category', data: dimRows.map((r) => pretty(r.key)), ...axisStyle(th) },
            yAxis: { type: 'value', ...axisStyle(th), axisLabel: { color: th.axis, formatter: (v: number) => inr(v) } }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => inrFull(v) },
            series: [{ type: 'bar', data: dimRows.map((r) => r.value), itemStyle: { color: th.colors[0], borderRadius: [4, 4, 0, 0] } }] })} />
        </div>
        <DataTable name={`visibility_by_${by}`} rows={dimRows} searchable={false} cols={[
          { key: 'k', label: pretty(by), value: (r) => r.key }, { key: 'n', label: 'Stock lines', align: 'r', value: (r) => r.lines }, { key: 'v', label: 'Value', align: 'r', value: (r) => r.value, render: (r) => <Inr v={r.value} /> },
        ]} />
      </Section>
      <Section title="All stock lines" sub="materials.json, one row per material × plant (storage locations summed).">
        <DataTable name="materials" rows={mats} cols={matCols} initialSort={{ key: 'val', desc: true }} />
      </Section>
      {crumbs.length === 0 ? null : null}
    </Page>
  );
}
