import { DragEvent, ReactNode, useEffect, useState } from 'react';
import { Icon } from './Icon';

export interface ReorderSource {
  id: string;
  label: string;
  sub?: ReactNode;
  parentId?: string | null;
  sortOrder?: number;
}

export interface ReorderResult {
  id: string;
  sortOrder: number;
  parentId?: string | null;
}

interface Row extends ReorderSource {
  depth: number;
}

const MAX_DEPTH = 3;

export function flattenTree(items: ReorderSource[], tree: boolean): Row[] {
  const bySort = (a: ReorderSource, b: ReorderSource) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.label.localeCompare(b.label);
  if (!tree) return [...items].sort(bySort).map((i) => ({ ...i, depth: 0 }));
  const ids = new Set(items.map((i) => i.id));
  const children = new Map<string | null, ReorderSource[]>();
  for (const item of items) {
    const parent = item.parentId && ids.has(item.parentId) ? item.parentId : null;
    children.set(parent, [...(children.get(parent) ?? []), item]);
  }
  const out: Row[] = [];
  const seen = new Set<string>();
  const walk = (parent: string | null, depth: number) => {
    for (const item of (children.get(parent) ?? []).sort(bySort)) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push({ ...item, depth: Math.min(depth, MAX_DEPTH) });
      walk(item.id, depth + 1);
    }
  };
  walk(null, 0);
  for (const item of items) if (!seen.has(item.id)) out.push({ ...item, depth: 0 });
  return out;
}

export function normalizeDepths(rows: Row[]): Row[] {
  let previous = -1;
  return rows.map((row) => {
    const depth = Math.max(0, Math.min(row.depth, previous + 1, MAX_DEPTH));
    previous = depth;
    return depth === row.depth ? row : { ...row, depth };
  });
}

export function blockEnd(rows: Row[], index: number) {
  let end = index + 1;
  while (end < rows.length && rows[end]!.depth > rows[index]!.depth) end++;
  return end;
}

export function moveBlock(rows: Row[], from: number, to: number, depth?: number): Row[] {
  const end = blockEnd(rows, from);
  if (to >= from && to < end) return rows;
  const block = rows.slice(from, end);
  const rest = [...rows.slice(0, from), ...rows.slice(end)];
  const insertAt = to > from ? to - block.length : to;
  const shift = depth === undefined ? 0 : depth - block[0]!.depth;
  const moved = block.map((r) => ({ ...r, depth: r.depth + shift }));
  return normalizeDepths([...rest.slice(0, insertAt), ...moved, ...rest.slice(insertAt)]);
}

export function shiftDepth(rows: Row[], index: number, delta: number): Row[] {
  const end = blockEnd(rows, index);
  const target = rows[index]!.depth + delta;
  const max = index === 0 ? 0 : Math.min(rows[index - 1]!.depth + 1, MAX_DEPTH);
  if (target < 0 || target > max) return rows;
  return normalizeDepths(rows.map((r, i) => (i >= index && i < end ? { ...r, depth: r.depth + delta } : r)));
}

export function toResult(rows: Row[], tree: boolean): ReorderResult[] {
  const stack: string[] = [];
  const counters = new Map<string, number>();
  return rows.map((row) => {
    stack.length = row.depth;
    const parentId = tree ? (row.depth > 0 ? stack[row.depth - 1] ?? null : null) : undefined;
    const key = parentId ?? '';
    const sortOrder = counters.get(key) ?? 0;
    counters.set(key, sortOrder + 1);
    stack[row.depth] = row.id;
    return tree ? { id: row.id, sortOrder, parentId } : { id: row.id, sortOrder };
  });
}

export function ReorderList({ items, tree = false, onChange }: { items: ReorderSource[]; tree?: boolean; onChange: (result: ReorderResult[]) => void }) {
  const [rows, setRows] = useState<Row[]>(() => flattenTree(items, tree));
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<{ index: number; after: boolean } | null>(null);

  useEffect(() => setRows(flattenTree(items, tree)), [items, tree]);

  const update = (next: Row[]) => {
    setRows(next);
    onChange(toResult(next, tree));
  };

  const onDragOver = (e: DragEvent<HTMLLIElement>, index: number) => {
    if (dragging === null) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    setOver({ index, after: e.clientY > rect.top + rect.height / 2 });
  };

  const onDrop = (e: DragEvent<HTMLLIElement>) => {
    e.preventDefault();
    if (dragging === null || !over) return;
    const target = over.after ? blockEnd(rows, over.index) : over.index;
    update(moveBlock(rows, dragging, target, rows[over.index]!.depth));
    setDragging(null);
    setOver(null);
  };

  const step = (index: number, dir: -1 | 1) => {
    if (dir === -1) {
      let prev = index - 1;
      while (prev >= 0 && rows[prev]!.depth > rows[index]!.depth) prev--;
      if (prev < 0 || rows[prev]!.depth < rows[index]!.depth) return;
      update(moveBlock(rows, index, prev, rows[index]!.depth));
    } else {
      const end = blockEnd(rows, index);
      if (end >= rows.length || rows[end]!.depth < rows[index]!.depth) return;
      update(moveBlock(rows, index, blockEnd(rows, end), rows[index]!.depth));
    }
  };

  return (
    <ul className="reorder" role="list">
      {rows.map((row, index) => (
        <li
          key={row.id}
          className="reorder-row"
          style={{ '--depth': row.depth } as React.CSSProperties}
          draggable
          data-dragging={dragging !== null && index >= dragging && index < blockEnd(rows, dragging) ? 'true' : undefined}
          data-drop={over?.index === index ? (over.after ? 'after' : 'before') : undefined}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', row.id);
            setDragging(index);
          }}
          onDragOver={(e) => onDragOver(e, index)}
          onDragLeave={() => setOver((o) => (o?.index === index ? null : o))}
          onDrop={onDrop}
          onDragEnd={() => {
            setDragging(null);
            setOver(null);
          }}
        >
          <span className="reorder-grip" aria-hidden="true"><Icon name="grip" size={16} /></span>
          <span className="reorder-label">
            <strong>{row.label}</strong>
            {row.sub && <span className="tiny muted">{row.sub}</span>}
          </span>
          <span className="reorder-actions">
            <button type="button" className="icon-btn" onClick={() => step(index, -1)} aria-label={`Move ${row.label} up`}><Icon name="chevronUp" size={16} /></button>
            <button type="button" className="icon-btn" onClick={() => step(index, 1)} aria-label={`Move ${row.label} down`}><Icon name="chevronDown" size={16} /></button>
            {tree && <button type="button" className="icon-btn" onClick={() => update(shiftDepth(rows, index, -1))} disabled={row.depth === 0} aria-label={`Move ${row.label} out of its parent`}><Icon name="chevronLeft" size={16} /></button>}
            {tree && <button type="button" className="icon-btn" onClick={() => update(shiftDepth(rows, index, 1))} disabled={index === 0 || row.depth > rows[index - 1]!.depth || row.depth >= MAX_DEPTH} aria-label={`Put ${row.label} inside the one above`}><Icon name="chevronRight" size={16} /></button>}
          </span>
        </li>
      ))}
    </ul>
  );
}
