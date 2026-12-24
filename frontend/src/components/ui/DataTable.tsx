import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  Row,
  SortingState,
  useReactTable,
  VisibilityState,
} from '@tanstack/react-table';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Checkbox } from './Field';
import { EmptyState, Skeleton } from './Feedback';
import { Icon } from './Icon';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  sortKey?: string;
  sortValue?: (row: T) => string | number | null | undefined;
  sortable?: boolean;
  exportValue?: (row: T) => string | number | null | undefined;
  align?: 'left' | 'right';
  primary?: boolean;
  width?: number | string;
  hideOnMobile?: boolean;
  hidden?: boolean;
}

export interface PageInfo {
  page: number;
  pageCount: number;
  pageSize?: number;
  total?: number;
}

interface ListControl {
  set: (patch: Record<string, string | null>) => void;
  sort: { key?: string; direction?: 'asc' | 'desc' };
  toggleSort: (key: string) => void;
}

interface DataTableProps<T> {
  rows: T[] | undefined;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  loading?: boolean;
  onRowClick?: (row: T) => void;
  sort?: { key?: string; direction?: 'asc' | 'desc' };
  onSort?: (key: string) => void;
  selected?: Set<string>;
  onSelect?: (next: Set<string>) => void;
  empty?: ReactNode;
  caption?: string;
  pageInfo?: PageInfo;
  onPage?: (page: number) => void;
  onPageSize?: (size: number) => void;
  list?: ListControl;
  id?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  exportName?: string;
  toolbar?: ReactNode;
  clientPageSize?: number;
}

const PAGE_SIZES = [10, 25, 50, 100];

const NUMERIC = /^-?\d+(\.\d+)?$/;

function smartSort<T>(a: Row<T>, b: Row<T>, columnId: string) {
  const x = a.getValue(columnId);
  const y = b.getValue(columnId);
  if (x === y) return 0;
  if (x === null || x === undefined || x === '') return 1;
  if (y === null || y === undefined || y === '') return -1;
  const xs = String(x);
  const ys = String(y);
  if (NUMERIC.test(xs) && NUMERIC.test(ys)) return Number(xs) - Number(ys);
  if (typeof x === 'boolean' || typeof y === 'boolean') return Number(Boolean(x)) - Number(Boolean(y));
  return xs.localeCompare(ys, undefined, { numeric: true, sensitivity: 'base' });
}

function plain(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function useStoredState<V>(key: string | undefined, initial: V) {
  const [value, setValue] = useState<V>(() => {
    if (!key || typeof localStorage === 'undefined') return initial;
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as V) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    if (key && typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);
  return [value, setValue] as const;
}

function useClickOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return ref;
}

function pageWindow(page: number, count: number) {
  const pages = Array.from({ length: count }, (_, i) => i + 1).filter((p) => p === 1 || p === count || Math.abs(p - page) <= 1);
  return pages.flatMap((p, i) => (i > 0 && p - pages[i - 1] > 1 ? (['gap', p] as const) : ([p] as const)));
}

export function DataTable<T>(props: DataTableProps<T>) {
  const { rows, columns, rowKey, loading, onRowClick, selected, onSelect, empty, caption, list, id, toolbar } = props;
  const sort = props.sort ?? list?.sort;
  const onSort = props.onSort ?? list?.toggleSort;
  const onPage = props.onPage ?? (list ? (p: number) => list.set({ page: String(p) }) : undefined);
  const onPageSize = props.onPageSize ?? (list ? (s: number) => list.set({ pageSize: String(s) }) : undefined);
  const server = Boolean(props.pageInfo);
  const serverSort = Boolean(onSort);
  const selectable = Boolean(selected && onSelect);

  const storageKey = id ? `dt:${id}` : undefined;
  const [visibility, setVisibility] = useStoredState<VisibilityState>(storageKey && `${storageKey}:cols`, Object.fromEntries(columns.filter((c) => c.hidden).map((c) => [c.key, false])));
  const [dense, setDense] = useStoredState<boolean>(storageKey && `${storageKey}:dense`, false);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filter, setFilter] = useState('');
  const [menu, setMenu] = useState(false);
  const menuRef = useClickOutside(menu, () => setMenu(false));
  const [clientPage, setClientPage] = useState({ pageIndex: 0, pageSize: props.clientPageSize ?? 25 });

  const data = useMemo(() => rows ?? [], [rows]);
  const searchable = props.searchable ?? (!server && !toolbar && data.length > 8);
  const clientPaging = !server && data.length > (props.clientPageSize ?? 25);

  const defs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((col) => ({
        id: col.key,
        header: col.header,
        accessorFn: (row: T) => (col.sortValue ? col.sortValue(row) : (row as Record<string, unknown>)[col.key]),
        enableSorting: serverSort ? Boolean(col.sortKey) : col.sortable ?? Boolean(col.header),
        sortingFn: smartSort,
        enableHiding: Boolean(col.header) && !col.primary,
        sortUndefined: 'last',
        meta: col,
      })),
    [columns, serverSort],
  );

  const table = useReactTable({
    data,
    columns: defs,
    getRowId: (row) => rowKey(row),
    state: { columnVisibility: visibility, sorting: serverSort ? [] : sorting, globalFilter: filter, pagination: clientPage },
    onColumnVisibilityChange: setVisibility,
    onSortingChange: setSorting,
    onGlobalFilterChange: setFilter,
    onPaginationChange: setClientPage,
    globalFilterFn: (row, _id, value: string) => {
      const needle = value.trim().toLowerCase();
      if (!needle) return true;
      return Object.values(row.original as Record<string, unknown>).some((v) => plain(v).toLowerCase().includes(needle));
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: serverSort ? undefined : getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: clientPaging ? getPaginationRowModel() : undefined,
    manualSorting: serverSort,
    autoResetPageIndex: true,
  });

  const visibleColumns = table.getVisibleLeafColumns();
  const visibleRows = table.getRowModel().rows;
  const filteredCount = table.getFilteredRowModel().rows.length;
  const allIds = visibleRows.map((r) => r.id);
  const allSelected = selectable && allIds.length > 0 && allIds.every((rid) => selected!.has(rid));
  const someSelected = selectable && !allSelected && allIds.some((rid) => selected!.has(rid));
  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide());

  const toggle = (rid: string) => {
    const next = new Set(selected);
    next.has(rid) ? next.delete(rid) : next.add(rid);
    onSelect!(next);
  };

  const exportCsv = () => {
    const cols = visibleColumns.map((c) => c.columnDef.meta as Column<T>).filter((c) => c.header);
    const source = table.getFilteredRowModel().rows.map((r) => r.original);
    const cell = (c: Column<T>, row: T) => {
      const raw = c.exportValue ? c.exportValue(row) : (row as Record<string, unknown>)[c.key];
      const text = plain(raw).replace(/"/g, '""');
      return /[",\n]/.test(text) ? `"${text}"` : text;
    };
    const csv = [cols.map((c) => c.header).join(','), ...source.map((row) => cols.map((c) => cell(c, row)).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${props.exportName ?? id ?? 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sortState = (col: Column<T>, canSort: boolean, clientDir: false | 'asc' | 'desc') => {
    if (!canSort) return undefined;
    if (serverSort) return sort?.key === col.sortKey ? sort?.direction ?? 'desc' : false;
    return clientDir;
  };

  const info = props.pageInfo;
  const pageSize = info?.pageSize ?? clientPage.pageSize;
  const total = info?.total ?? filteredCount;
  const page = info ? info.page : clientPage.pageIndex + 1;
  const pageCount = info ? info.pageCount : Math.max(1, table.getPageCount());
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = info ? Math.min(total, from + data.length - 1) : Math.min(total, from + visibleRows.length - 1);
  const goTo = (p: number) => (info ? onPage?.(p) : table.setPageIndex(p - 1));
  const showFooter = (info && (info.pageCount > 1 || (info.total ?? 0) > PAGE_SIZES[0])) || clientPaging;

  const isEmpty = !loading && rows && rows.length === 0;
  const showBar = !isEmpty && (searchable || hideable.length > 1 || data.length > 0);

  return (
    <div className={`dt${dense ? ' dt-dense' : ''}`}>
      {showBar && (
        <div className="dt-bar">
          <div className="dt-bar-start">
            {searchable && (
              <div className="dt-search">
                <Icon name="search" size={16} />
                <input type="search" className="input input-sm" placeholder={props.searchPlaceholder ?? 'Search this list'} aria-label={props.searchPlaceholder ?? 'Search this list'} value={filter} onChange={(e) => setFilter(e.target.value)} />
              </div>
            )}
            {(info?.total !== undefined || data.length > 0) && (
              <span className="dt-count">
                {loading && !rows ? 'Loading…' : `${total.toLocaleString()} ${total === 1 ? 'result' : 'results'}`}
                {selectable && selected!.size > 0 && <strong> · {selected!.size} selected</strong>}
              </span>
            )}
          </div>
          <div className="dt-bar-end">
            <button type="button" className="dt-tool" onClick={() => setDense(!dense)} aria-pressed={dense} title={dense ? 'Comfortable rows' : 'Compact rows'}>
              <Icon name="list" size={16} />
              <span>{dense ? 'Comfortable' : 'Compact'}</span>
            </button>
            {hideable.length > 1 && (
              <div className="dt-menu" ref={menuRef}>
                <button type="button" className="dt-tool" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-haspopup="true">
                  <Icon name="grid" size={16} />
                  <span>Columns</span>
                </button>
                {menu && (
                  <div className="dt-menu-panel" role="menu">
                    <p className="dt-menu-title">Show columns</p>
                    {hideable.map((c) => (
                      <label key={c.id} className="dt-menu-item">
                        <input type="checkbox" checked={c.getIsVisible()} onChange={c.getToggleVisibilityHandler()} />
                        <span>{(c.columnDef.meta as Column<T>).header}</span>
                      </label>
                    ))}
                    <button type="button" className="dt-menu-reset" onClick={() => table.resetColumnVisibility()}>
                      Reset
                    </button>
                  </div>
                )}
              </div>
            )}
            {data.length > 0 && (
              <button type="button" className="dt-tool" onClick={exportCsv} title="Download these rows as a CSV file">
                <Icon name="download" size={16} />
                <span>Export</span>
              </button>
            )}
          </div>
        </div>
      )}

      {isEmpty ? (
        <div className="table-wrap dt-card">{empty ?? <EmptyState title="Nothing here yet" />}</div>
      ) : (
        <div className="table-wrap table-stack dt-card" aria-busy={loading || undefined}>
          <table className="table">
            {caption && <caption className="sr-only">{caption}</caption>}
            <thead>
              <tr>
                {selectable && (
                  <th style={{ width: 44 }}>
                    <Checkbox
                      label={<span className="sr-only">Select all</span>}
                      checked={allSelected}
                      ref={(el: HTMLInputElement | null) => { if (el) el.indeterminate = Boolean(someSelected); }}
                      onChange={() => onSelect!(allSelected ? new Set() : new Set(allIds))}
                    />
                  </th>
                )}
                {table.getHeaderGroups()[0].headers.map((header) => {
                  const col = header.column.columnDef.meta as Column<T>;
                  const canSort = header.column.getCanSort();
                  const state = sortState(col, canSort, header.column.getIsSorted());
                  const click = () => (serverSort ? onSort?.(col.sortKey!) : header.column.toggleSorting(header.column.getIsSorted() === 'asc'));
                  return (
                    <th
                      key={header.id}
                      className={[col.align === 'right' && 'num', col.hideOnMobile && 'hide-mobile'].filter(Boolean).join(' ') || undefined}
                      style={{ width: col.width }}
                      aria-sort={state ? (state === 'asc' ? 'ascending' : 'descending') : undefined}
                    >
                      {canSort ? (
                        <button type="button" className="dt-sort" data-active={state ? 'true' : undefined} onClick={click}>
                          {col.header}
                          <span className="dt-sort-icon" data-dir={state || undefined} aria-hidden="true">
                            <svg width="10" height="14" viewBox="0 0 10 14"><path d="M5 1 9 5H1z" /><path d="M5 13 1 9h8z" /></svg>
                          </span>
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {loading && !rows
                ? Array.from({ length: 6 }, (_, i) => (
                    <tr key={i}>
                      {selectable && <td />}
                      {visibleColumns.map((c) => {
                        const col = c.columnDef.meta as Column<T>;
                        return (
                          <td key={c.id} data-label={col.header}>
                            <Skeleton height={14} width={col.primary ? '70%' : '50%'} />
                          </td>
                        );
                      })}
                    </tr>
                  ))
                : visibleRows.map((row, index) => (
                    <tr
                      key={row.id}
                      style={{ '--i': Math.min(index, 12) } as React.CSSProperties}
                      data-clickable={onRowClick ? 'true' : undefined}
                      data-selected={selectable && selected!.has(row.id) ? 'true' : undefined}
                      onClick={onRowClick ? (e) => !(e.target as HTMLElement).closest('a,button,input,label,select') && onRowClick(row.original) : undefined}
                      onKeyDown={onRowClick ? (e) => e.key === 'Enter' && e.target === e.currentTarget && onRowClick(row.original) : undefined}
                      tabIndex={onRowClick ? 0 : undefined}
                    >
                      {selectable && (
                        <td data-label="">
                          <Checkbox label={<span className="sr-only">Select row</span>} checked={selected!.has(row.id)} onChange={() => toggle(row.id)} />
                        </td>
                      )}
                      {row.getVisibleCells().map((cell) => {
                        const col = cell.column.columnDef.meta as Column<T>;
                        return (
                          <td
                            key={cell.id}
                            data-label={col.primary ? '' : col.header}
                            className={[col.align === 'right' && 'num', col.primary && 'primary', col.hideOnMobile && 'hide-mobile'].filter(Boolean).join(' ') || undefined}
                          >
                            {col.render ? col.render(row.original) : plain((row.original as Record<string, unknown>)[col.key]) || '—'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              {!loading && rows && rows.length > 0 && visibleRows.length === 0 && (
                <tr>
                  <td colSpan={visibleColumns.length + (selectable ? 1 : 0)} className="dt-nomatch">
                    No rows match “{filter}”.{' '}
                    <button type="button" className="link-btn" onClick={() => setFilter('')}>
                      Clear search
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showFooter && !isEmpty && (
        <div className="dt-foot">
          <span className="dt-range">
            Showing <strong>{from.toLocaleString()}</strong>–<strong>{to.toLocaleString()}</strong> of <strong>{total.toLocaleString()}</strong>
          </span>
          <div className="dt-foot-end">
            {(onPageSize || !info) && (
              <label className="dt-size">
                <span>Rows</span>
                <select
                  className="select"
                  value={pageSize}
                  onChange={(e) => (info ? onPageSize?.(Number(e.target.value)) : setClientPage({ pageIndex: 0, pageSize: Number(e.target.value) }))}
                >
                  {PAGE_SIZES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
            {pageCount > 1 && (
              <nav className="dt-pager" aria-label="Pagination">
                <button type="button" onClick={() => goTo(page - 1)} disabled={page <= 1} aria-label="Previous page">
                  <Icon name="chevronLeft" size={16} />
                </button>
                {pageWindow(page, pageCount).map((p, i) =>
                  p === 'gap' ? (
                    <span key={`g${i}`} className="dt-gap">…</span>
                  ) : (
                    <button type="button" key={p} aria-current={p === page ? 'page' : undefined} onClick={() => goTo(p)}>
                      {p}
                    </button>
                  ),
                )}
                <button type="button" onClick={() => goTo(page + 1)} disabled={page >= pageCount} aria-label="Next page">
                  <Icon name="chevronRight" size={16} />
                </button>
              </nav>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
