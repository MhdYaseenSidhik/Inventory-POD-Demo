export function UomSelect({ value, onChange, uoms = ['EA', 'SET', 'L'] }: { value: string; onChange: (u: string) => void; uoms?: string[] }) {
  return (
    <div role="group" aria-label="Unit of measure" className="flex flex-wrap items-center gap-2">
      <span className="label">Unit</span>
      <div className="inline-flex overflow-hidden rounded-sm border border-line">
        {uoms.map((u) => (
          <button key={u} type="button" aria-pressed={value === u} onClick={() => onChange(u)}
            className={`h-ctl min-w-12 cursor-pointer border-0 px-3 font-medium transition-colors ${value === u ? 'bg-accent text-accent-ink' : 'bg-surface text-ink hover:bg-sunken'}`}>{u}</button>
        ))}
      </div>
      <span className="text-xs text-faint">quantities are never summed across units</span>
    </div>
  );
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { v: T; t: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full flex-wrap items-center gap-2">
      <span className="label">{label}</span>
      <div className="inline-flex max-w-full flex-wrap overflow-hidden rounded-sm border border-line">
        {options.map((o) => (
          <button key={String(o.v)} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)}
            className={`h-ctl cursor-pointer border-0 px-3 font-medium transition-colors ${value === o.v ? 'bg-accent text-accent-ink' : 'bg-surface text-ink hover:bg-sunken'}`}>{o.t}</button>
        ))}
      </div>
    </div>
  );
}
