import { ReactNode } from 'react';
import { Checkbox } from './Field';
import { EmptyState, Skeleton } from './Feedback';
import { Icon } from './Icon';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  sortKey?: string;
  align?: 'left' | 'right';
  primary?: boolean;
  width?: number | string;
  hideOnMobile?: boolean;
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
}

export function DataTable<T>({ rows, columns, rowKey, loading, onRowClick, sort, onSort, selected, onSelect, empty, caption }: DataTableProps<T>) {
  const selectable = Boolean(selected && onSelect);
  const allIds = (rows ?? []).map(rowKey);
  const allSelected = selectable && allIds.length > 0 && allIds.every((id) => selected!.has(id));

  const toggle = (id: string) => {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelect!(next);
  };

  if (!loading && rows && rows.length === 0) return <div className="table-wrap">{empty ?? <EmptyState title="Nothing here yet" />}</div>;

  return (
    <div className="table-wrap table-stack">
      <table className="table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {selectable && (
              <th style={{ width: 44 }}>
                <Checkbox label={<span className="sr-only">Select all</span>} checked={allSelected} onChange={() => onSelect!(allSelected ? new Set() : new Set(allIds))} />
              </th>
            )}
            {columns.map((col) => (
              <th key={col.key} className={col.align === 'right' ? 'num' : undefined} style={{ width: col.width }} aria-sort={sort?.key === col.sortKey && col.sortKey ? (sort!.direction === 'asc' ? 'ascending' : 'descending') : undefined}>
                {col.sortKey && onSort ? (
                  <button onClick={() => onSort(col.sortKey!)}>
                    {col.header}
                    {sort?.key === col.sortKey && <Icon name="chevronDown" size={12} style={{ transform: sort.direction === 'asc' ? 'rotate(180deg)' : undefined }} />}
                  </button>
                ) : (
                  col.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && !rows
            ? Array.from({ length: 6 }, (_, i) => (
                <tr key={i}>
                  {selectable && <td />}
                  {columns.map((col) => (
                    <td key={col.key} data-label={col.header}>
                      <Skeleton height={14} width={col.primary ? '70%' : '50%'} />
                    </td>
                  ))}
                </tr>
              ))
            : rows!.map((row) => {
                const id = rowKey(row);
                return (
                  <tr
                    key={id}
                    data-clickable={onRowClick ? 'true' : undefined}
                    onClick={onRowClick ? (e) => !(e.target as HTMLElement).closest('a,button,input,label') && onRowClick(row) : undefined}
                    onKeyDown={onRowClick ? (e) => e.key === 'Enter' && e.target === e.currentTarget && onRowClick(row) : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                  >
                    {selectable && (
                      <td data-label="">
                        <Checkbox label={<span className="sr-only">Select row</span>} checked={selected!.has(id)} onChange={() => toggle(id)} />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td key={col.key} data-label={col.primary ? '' : col.header} className={[col.align === 'right' && 'num', col.primary && 'primary'].filter(Boolean).join(' ') || undefined}>
                        {col.render ? col.render(row) : String((row as Record<string, unknown>)[col.key] ?? '—')}
                      </td>
                    ))}
                  </tr>
                );
              })}
        </tbody>
      </table>
    </div>
  );
}
