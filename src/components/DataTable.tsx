import { useMemo, useRef, useState, type ReactNode } from 'react';
import { flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react';
import { downloadCsv, type CsvCell } from '../lib/csv';
import { EmptyState } from './States';

export interface Col<T> {
  key: string; label: string; align?: 'r'; width?: string;
  /** Raw value used for sorting, search and CSV. */
  value: (r: T) => CsvCell;
  /** Display node; defaults to the raw value. */
  render?: (r: T) => ReactNode;
  /** Truncate long text with a tooltip. */
  clamp?: boolean;
}

interface Props<T> {
  name: string; rows: T[]; cols: Col<T>[]; caption?: string; searchable?: boolean; maxHeight?: string;
  onRowClick?: (r: T) => void; empty?: { title: string; hint?: string }; initialSort?: { key: string; desc?: boolean };
  actions?: ReactNode;
}

const ROW_H = 40;
const VIRTUAL_AFTER = 60;

/** Sortable, searchable table; virtualised past 60 rows; every table exports CSV of the rows currently shown. */
export function DataTable<T>({ name, rows, cols, caption, searchable = true, maxHeight = '28rem', onRowClick, empty, initialSort, actions }: Props<T>) {
  const [q, setQ] = useState('');
  const [sorting, setSorting] = useState<SortingState>(initialSort ? [{ id: initialSort.key, desc: !!initialSort.desc }] : []);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r) => cols.some((c) => String(c.value(r) ?? '').toLowerCase().includes(s)));
  }, [rows, q, cols]);

  const defs = useMemo<ColumnDef<T>[]>(() => cols.map((c) => ({
    id: c.key, header: c.label, accessorFn: (r) => c.value(r) ?? '',
    sortingFn: (a, b, id) => {
      const x = a.getValue(id) as CsvCell; const y = b.getValue(id) as CsvCell;
      if (typeof x === 'number' && typeof y === 'number') return x - y;
      return String(x).localeCompare(String(y), 'en', { numeric: true });
    },
    cell: (ctx) => (c.render ? c.render(ctx.row.original) : String(ctx.getValue() ?? '')),
  })), [cols]);

  const table = useReactTable({ data: shown, columns: defs, state: { sorting }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel() });
  const trs = table.getRowModel().rows;
  const scroller = useRef<HTMLDivElement>(null);
  const virtual = trs.length > VIRTUAL_AFTER;
  const v = useVirtualizer({ count: trs.length, getScrollElement: () => scroller.current, estimateSize: () => ROW_H, overscan: 10 });
  const items = virtual ? v.getVirtualItems() : trs.map((_, i) => ({ index: i, start: 0, end: 0 }));
  const padTop = virtual && items.length ? items[0].start : 0;
  const padBottom = virtual && items.length ? v.getTotalSize() - items[items.length - 1].end : 0;

  const exportCsv = () => downloadCsv(name, cols.map((c) => c.label), trs.map((r) => cols.map((c) => c.value(r.original))));

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="no-print flex flex-wrap items-center gap-2">
        {caption && <p className="mr-auto text-muted">{caption}</p>}
        {!caption && <span className="mr-auto" />}
        <span className="num text-muted" aria-live="polite">{shown.length === rows.length ? `${rows.length} rows` : `${shown.length} of ${rows.length} rows`}</span>
        {searchable && (
          <label className="relative">
            <span className="sr-only">Search {name}</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
            <input className="field w-48 pl-8" placeholder="Search table" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        )}
        {actions}
        <button type="button" className="btn" onClick={exportCsv} disabled={!trs.length} aria-label={`Download ${name} as CSV`}>
          <Download size={16} aria-hidden /> CSV
        </button>
      </div>
      {trs.length === 0 ? (
        <div className="card"><EmptyState title={empty?.title ?? 'No rows match'} hint={empty?.hint ?? 'Clear the search or a filter to see rows here.'} /></div>
      ) : (
        <div ref={scroller} className="card overflow-auto" style={{ maxHeight: virtual ? maxHeight : undefined }} tabIndex={0} role="region" aria-label={caption ?? name}>
          <table className="tbl num">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h, i) => {
                    const c = cols[i]; const dir = h.column.getIsSorted();
                    return (
                      <th key={h.id} className={c.align === 'r' ? 'r' : ''} style={c.width ? { minWidth: c.width } : undefined} aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent font-semibold text-muted hover:text-ink" onClick={h.column.getToggleSortingHandler()}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {dir === 'asc' && <ArrowUp size={12} aria-hidden />}
                          {dir === 'desc' && <ArrowDown size={12} aria-hidden />}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {padTop > 0 && <tr aria-hidden><td colSpan={cols.length} style={{ height: padTop, padding: 0, border: 0 }} /></tr>}
              {items.map((it) => {
                const r = trs[it.index];
                return (
                  <tr key={r.id} style={virtual ? { height: ROW_H } : undefined} className={onRowClick ? 'cursor-pointer' : ''} onClick={onRowClick ? () => onRowClick(r.original) : undefined}
                    tabIndex={onRowClick ? 0 : undefined} onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(r.original); } : undefined}>
                    {r.getVisibleCells().map((cell, i) => {
                      const c = cols[i]; const raw = c.value(r.original);
                      return (
                        <td key={cell.id} className={`${c.align === 'r' ? 'r' : ''} ${c.clamp ? 'max-w-sm truncate' : ''}`} title={c.clamp && raw != null ? String(raw) : undefined}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {padBottom > 0 && <tr aria-hidden><td colSpan={cols.length} style={{ height: padBottom, padding: 0, border: 0 }} /></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
