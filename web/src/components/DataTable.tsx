import { useId, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, ChevronsUpDown, Eye, Search } from 'lucide-react';
import { EmptyState } from './EmptyState';

type SortValue = string | number | Date | null | undefined;

export interface Column<T> {
  key: string;
  header: string;
  /** Cell content; defaults to String(sortValue(row)). */
  cell?: (row: T) => ReactNode;
  /** Value used for sorting. A column is sortable when this is provided (unless sortable === false). */
  sortValue?: (row: T) => SortValue;
  sortable?: boolean;
  /** Right-aligned tabular numerals. */
  numeric?: boolean;
}

export interface TableFilter<T> {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  predicate: (row: T, value: string) => boolean;
  allLabel?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  /** Visually hidden caption; names the table for assistive tech. */
  caption: string;
  /** Text to search for a row; providing it enables the global search box. */
  searchText?: (row: T) => string;
  searchLabel?: string;
  filters?: TableFilter<T>[];
  /** Adds a trailing "View" button column (keyboard access) and makes the row clickable. */
  onRowClick?: (row: T) => void;
  rowActionLabel?: (row: T) => string;
  /** Singular/plural noun for messages, e.g. "purchase orders". */
  entityLabel?: string;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyAction?: ReactNode;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  pageSizeOptions?: number[];
  initialPageSize?: number;
  /** Pre-selected filter values by filter id (e.g. from URL params); re-mount with a new `key` to apply changes. */
  initialFilters?: Record<string, string>;
}

function compare(a: SortValue, b: SortValue): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

export function DataTable<T>({
  columns, rows, getRowKey, caption, searchText, searchLabel = 'Search', filters = [], onRowClick, rowActionLabel,
  entityLabel = 'records', emptyTitle, emptyMessage, emptyAction, loading = false, error = null, onRetry,
  pageSizeOptions = [10, 25, 50], initialPageSize, initialFilters,
}: DataTableProps<T>) {
  const uid = useId();
  const [query, setQuery] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>(initialFilters ?? {});
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize ?? pageSizeOptions[0] ?? 10);

  const activeFilters = filters.filter((f) => (filterValues[f.id] ?? '') !== '');
  const hasActive = query.trim() !== '' || activeFilters.length > 0;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (!q || !searchText || searchText(row).toLowerCase().includes(q)) &&
        activeFilters.every((f) => f.predicate(row, filterValues[f.id] ?? '')),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, query, searchText, filterValues, filters]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return filtered;
    const get = col.sortValue;
    const factor = sort.dir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => factor * compare(get(a), get(b)));
  }, [filtered, sort, columns]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * pageSize;
  const visible = sorted.slice(start, start + pageSize);

  const clear = () => {
    setQuery('');
    setFilterValues({});
    setPage(1);
  };
  const toggleSort = (key: string) => {
    setSort((s) => (!s || s.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null));
  };
  const isSortable = (c: Column<T>) => c.sortable ?? c.sortValue !== undefined;
  const colCount = columns.length + (onRowClick ? 1 : 0);
  const hasToolbar = Boolean(searchText) || filters.length > 0;

  let tbody: ReactNode;
  if (loading) {
    tbody = Array.from({ length: 5 }, (_, i) => (
      <tr key={`sk-${i}`} aria-hidden="true">
        {Array.from({ length: colCount }, (_, j) => (
          <td key={j}><span className="skeleton" /></td>
        ))}
      </tr>
    ));
  } else if (visible.length > 0) {
    tbody = visible.map((row) => (
      // Mouse convenience only; keyboard and screen-reader users use the "View" button in the last column.
      <tr
        key={getRowKey(row)}
        data-clickable={onRowClick ? 'true' : undefined}
        onClick={onRowClick ? (e) => { if (!(e.target as HTMLElement).closest('a,button,input,select')) onRowClick(row); } : undefined}
      >
        {columns.map((c) => (
          <td key={c.key} className={c.numeric ? 'num' : undefined}>
            {c.cell ? c.cell(row) : String(c.sortValue?.(row) ?? '')}
          </td>
        ))}
        {onRowClick && (
          <td>
            <button type="button" className="icon-btn" aria-label={rowActionLabel?.(row) ?? 'View'} onClick={() => onRowClick(row)}>
              <Eye size={16} aria-hidden="true" />
            </button>
          </td>
        )}
      </tr>
    ));
  }

  const noData = !loading && !error && rows.length === 0;
  const noMatch = !loading && !error && rows.length > 0 && sorted.length === 0;

  return (
    <div className="data-table-block">
      {hasToolbar && (
        <div className="table-toolbar">
          {searchText && (
            <div className="search">
              <label htmlFor={`${uid}-search`} className="field-label">{searchLabel}</label>
              <Search size={16} aria-hidden="true" />
              <input id={`${uid}-search`} type="search" className="input" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
            </div>
          )}
          {filters.map((f) => (
            <label key={f.id} className="table-filter">
              {f.label}
              <select
                className="select"
                value={filterValues[f.id] ?? ''}
                onChange={(e) => { setFilterValues((v) => ({ ...v, [f.id]: e.target.value })); setPage(1); }}
              >
                <option value="">{f.allLabel ?? 'All'}</option>
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          ))}
          {hasActive && <button type="button" className="btn-link" onClick={clear}>Clear filters</button>}
        </div>
      )}
      {/* Scrollable region must be keyboard focusable (WCAG 2.1.1). */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="table-wrap" tabIndex={0} role="region" aria-label={`${caption} (scrollable)`}>
        <table className="data-table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => {
                const ariaSort = sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : isSortable(c) ? 'none' : undefined;
                return (
                  <th key={c.key} scope="col" className={c.numeric ? 'num' : undefined} aria-sort={ariaSort}>
                    {isSortable(c) ? (
                      <button type="button" className="sort-btn" onClick={() => toggleSort(c.key)}>
                        {c.header}
                        {sort?.key === c.key ? (sort.dir === 'asc' ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />) : <ChevronsUpDown size={14} aria-hidden="true" />}
                      </button>
                    ) : c.header}
                  </th>
                );
              })}
              {onRowClick && <th scope="col"><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody>{tbody}</tbody>
        </table>
        {error && (
          <div className="table-error" role="alert">
            <span>{error}</span>
            {onRetry && <button type="button" className="btn" onClick={onRetry}>Retry</button>}
          </div>
        )}
        {noData && <EmptyState title={emptyTitle ?? `No ${entityLabel} yet`} message={emptyMessage} action={emptyAction} />}
        {noMatch && (
          <EmptyState
            title={`No ${entityLabel} match your filters`}
            message="Try a different search or clear the filters."
            action={<button type="button" className="btn" onClick={clear}>Clear filters</button>}
          />
        )}
      </div>
      {!loading && !error && sorted.length > 0 && (
        <div className="table-footer">
          <span role="status">
            Showing {start + 1}–{Math.min(start + pageSize, sorted.length)} of {sorted.length}
            {sorted.length !== rows.length ? ` (filtered from ${rows.length})` : ''}
          </span>
          <div className="table-pager">
            <label>
              Rows per page{' '}
              <select className="select" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
                {pageSizeOptions.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <button type="button" className="btn" disabled={current <= 1} onClick={() => setPage(current - 1)}>Previous</button>
            <button type="button" className="btn" disabled={current >= pageCount} onClick={() => setPage(current + 1)}>Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
