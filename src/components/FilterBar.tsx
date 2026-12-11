import { useState } from 'react';
import { ChevronDown, FilterX, SlidersHorizontal } from 'lucide-react';
import { useCore } from '../state/DataContext';
import { useRoute } from '../state/FilterContext';
import { activeKeys, FILTER_LABEL, type FilterKey } from '../data/filters';
import { pretty } from '../data/format';

function Sel({ k, label, value, options, onChange }: { k: FilterKey; label: string; value: string; options: { v: string; t: string }[]; onChange: (v: string) => void }) {
  return (
    <label className="flex min-w-0 flex-col gap-1" htmlFor={`f-${k}`}>
      <span className="label">{label}</span>
      <select id={`f-${k}`} className="field w-full" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All</option>
        {options.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
      </select>
    </label>
  );
}

/** Global filters: plant > warehouse > category > group > material, plus type, criticality, class, shutdown, PR type. In the URL. */
export function FilterBar() {
  const { dims, materials, warehouse } = useCore();
  const { filters: f, setFilter, reset } = useRoute();
  const [open, setOpen] = useState(false);
  const n = activeKeys(f).length;

  const whs = dims.warehouses.filter((w) => !f.plant || w.plantId === f.plant);
  const cats = [...new Set(dims.materialGroups.map((g) => g.proposedCategory))];
  const groups = dims.materialGroups.filter((g) => !f.cat || g.proposedCategory === f.cat);
  const whMats = f.wh ? new Set(warehouse.filter((w) => w.warehouseId === f.wh).map((w) => `${w.materialId}|${w.plantId}`)) : null;
  const mats = materials.filter((m) => m.stockLine && (!f.plant || m.plantId === f.plant) && (!f.group || m.materialGroup === f.group)
    && (!f.cat || dims.materialGroups.find((g) => g.code === m.materialGroup)?.proposedCategory === f.cat) && (!whMats || whMats.has(`${m.materialId}|${m.plantId}`)));
  const uniqueMats = [...new Map(mats.map((m) => [m.materialId, m])).values()];
  const prTypes = (dims.prTypes as unknown[]).map((x) => (typeof x === 'string' ? x : String((x as { prType?: string; code?: string }).prType ?? (x as { code?: string }).code)));

  return (
    <section aria-label="Filters" className="no-print card p-3">
      <div className="flex items-center gap-2">
        <button type="button" className="btn lg:hidden" aria-expanded={open} aria-controls="filter-grid" onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={16} aria-hidden /> Filters{n ? ` (${n})` : ''} <ChevronDown size={16} aria-hidden className={open ? 'rotate-180' : ''} />
        </button>
        <p className="hidden text-muted lg:block"><SlidersHorizontal size={16} className="mr-2 inline" aria-hidden />Filters apply across screens; each screen says which tiles they do not reach.</p>
        <button type="button" className="btn ml-auto" onClick={reset} disabled={!n}><FilterX size={16} aria-hidden /> Clear{n ? ` (${n})` : ''}</button>
      </div>
      <div id="filter-grid" className={`${open ? 'grid' : 'hidden'} mt-3 grid-cols-2 gap-3 md:grid-cols-4 lg:grid xl:grid-cols-5`}>
        <Sel k="plant" label="Plant" value={f.plant} onChange={(v) => setFilter('plant', v)} options={dims.plants.map((p) => ({ v: p.plantId, t: p.plantId }))} />
        <Sel k="wh" label="Warehouse" value={f.wh} onChange={(v) => setFilter('wh', v)} options={whs.map((w) => ({ v: w.warehouseId, t: `${w.plantId.replace('HZL_DEMO_', 'P')} · ${w.code}` }))} />
        <Sel k="cat" label="Category*" value={f.cat} onChange={(v) => setFilter('cat', v)} options={cats.map((c) => ({ v: c, t: c }))} />
        <Sel k="group" label="Material group" value={f.group} onChange={(v) => setFilter('group', v)} options={groups.map((g) => ({ v: g.code, t: g.name }))} />
        <Sel k="material" label="Material" value={f.material} onChange={(v) => setFilter('material', v)} options={uniqueMats.map((m) => ({ v: m.materialId, t: `${m.materialId} · ${m.description}` }))} />
        <Sel k="type" label="Material type" value={f.type} onChange={(v) => setFilter('type', v)} options={dims.materialTypes.map((t) => ({ v: t.code, t: t.code }))} />
        <Sel k="crit" label="Criticality" value={f.crit} onChange={(v) => setFilter('crit', v)} options={dims.criticality.map((c) => ({ v: c.code, t: c.name }))} />
        <Sel k="cls" label="Movement class" value={f.cls} onChange={(v) => setFilter('cls', v)} options={dims.movementClasses.map((c) => ({ v: c, t: pretty(c) }))} />
        <Sel k="shutdown" label="Shutdown-linked" value={f.shutdown} onChange={(v) => setFilter('shutdown', v)} options={[{ v: 'yes', t: 'Shutdown-linked' }, { v: 'no', t: 'Not shutdown-linked' }]} />
        <Sel k="prType" label="PR type*" value={f.prType} onChange={(v) => setFilter('prType', v)} options={prTypes.map((t) => ({ v: t, t }))} />
      </div>
      {n > 0 && (
        <p className="mt-3 flex flex-wrap gap-2" aria-label="Active filters">
          {activeKeys(f).map((k) => <span key={k} className="badge badge-accent">{FILTER_LABEL[k]}: {f[k]}</span>)}
        </p>
      )}
    </section>
  );
}
