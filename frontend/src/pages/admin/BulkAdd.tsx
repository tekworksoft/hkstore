import { useQueryClient } from '@tanstack/react-query';
import { ClipboardEvent, KeyboardEvent, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Field';
import { Alert, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { buildImportRows, COLUMNS, emptyRow, parsePasted, rowProblems, SheetRow } from '@/lib/bulkSheet';
import { AdminPageHead } from './shared';

const START_ROWS = 8;

export function BulkAdd() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<SheetRow[]>(() => Array.from({ length: START_ROWS }, emptyRow));
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ created: number; updated: number; errors: string[] } | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  const filled = rows.filter((r) => COLUMNS.some((c) => r[c.key].trim()));
  const problems = useMemo(() => rows.map(rowProblems), [rows]);
  const blocking = filled.some((r) => rowProblems(r).length);
  const products = new Set(filled.map((r) => r.name.trim().toLowerCase())).size;

  const setCell = (index: number, key: keyof SheetRow, value: string) => setRows((list) => list.map((r, i) => (i === index ? { ...r, [key]: value } : r)));

  const onPaste = (e: ClipboardEvent<HTMLInputElement>, rowIndex: number, colIndex: number) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text.includes('\t') && !text.includes('\n')) return;
    e.preventDefault();
    const grid = parsePasted(text);
    setRows((list) => {
      const next = [...list];
      while (next.length < rowIndex + grid.length) next.push(emptyRow());
      grid.forEach((cells, r) => {
        const row = { ...next[rowIndex + r]! };
        cells.forEach((value, c) => {
          const col = COLUMNS[colIndex + c];
          if (col) row[col.key] = value;
        });
        next[rowIndex + r] = row;
      });
      return next;
    });
    toast(`Pasted ${grid.length} row${grid.length === 1 ? '' : 's'}`);
  };

  const move = (e: KeyboardEvent<HTMLInputElement>, row: number, col: number) => {
    const go = (r: number, c: number) => tableRef.current?.querySelector<HTMLInputElement>(`[data-cell="${r}-${c}"]`)?.focus();
    if (e.key === 'Enter' || (e.key === 'ArrowDown' && !e.altKey)) {
      e.preventDefault();
      if (row === rows.length - 1) setRows((l) => [...l, emptyRow()]);
      requestAnimationFrame(() => go(row + 1, col));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      go(row - 1, col);
    }
  };

  const save = async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await api<{ created: number; updated: number; errors: string[] }>('/admin/products/import-rows', { method: 'POST', body: { rows: buildImportRows(filled, active) } });
      setResult(res);
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      if (!res.errors.length) {
        toast(`${res.created} added, ${res.updated} updated`);
        setRows(Array.from({ length: START_ROWS }, emptyRow));
      }
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AdminPageHead
        title="Add many products"
        back={<Link to="/admin/products" className="small cluster" style={{ textDecoration: 'none' }}><Icon name="chevronLeft" size={16} />Products</Link>}
        description="Type here like a spreadsheet, or copy rows from Excel or Google Sheets and paste them into the first cell."
        actions={<Button onClick={save} loading={busy} disabled={!filled.length || blocking}>{filled.length ? `Save ${products} product${products === 1 ? '' : 's'}` : 'Save'}</Button>}
      />
      <div className="stack">
        <div className="bulk-tips">
          <span><Icon name="clipboard" size={16} /><strong>Paste from Excel:</strong> select your rows there, copy, click a cell here and paste.</span>
          <span><Icon name="layers" size={16} /><strong>Sizes or colours:</strong> repeat the name on a new row and fill in Option, like <span className="mono">Size: M</span>.</span>
          <span><Icon name="image" size={16} /><strong>Photos:</strong> paste an image link. Google Drive and Dropbox links work.</span>
        </div>
        {result && result.errors.length > 0 && (
          <Alert kind="warning">
            <strong>{result.created} added, {result.updated} updated, {result.errors.length} could not be saved.</strong>
            <ul className="small" style={{ margin: '6px 0 0' }}>{result.errors.slice(0, 10).map((e) => <li key={e}>{e}</li>)}</ul>
          </Alert>
        )}
        <div className="sheet-wrap">
          <table className="sheet" ref={tableRef}>
            <thead>
              <tr>
                <th className="sheet-num">#</th>
                {COLUMNS.map((c) => <th key={c.key} style={{ minWidth: c.width }}>{c.label}{c.required && <span className="sheet-req" aria-label="required"> *</span>}</th>)}
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => {
                const issues = problems[r]!;
                const hasData = COLUMNS.some((c) => row[c.key].trim());
                return (
                  <tr key={r} data-invalid={hasData && issues.length ? 'true' : undefined}>
                    <td className="sheet-num" title={issues.join(' ')}>{hasData && issues.length ? <Icon name="alert" size={14} /> : r + 1}</td>
                    {COLUMNS.map((c, ci) => (
                      <td key={c.key}>
                        <input
                          className="sheet-cell"
                          data-cell={`${r}-${ci}`}
                          aria-label={`${c.label}, row ${r + 1}`}
                          value={row[c.key]}
                          inputMode={c.numeric ? 'decimal' : undefined}
                          placeholder={r === 0 ? c.example : undefined}
                          data-bad={hasData && issues.some((i) => i.startsWith(c.label)) ? 'true' : undefined}
                          onChange={(e) => setCell(r, c.key, e.target.value)}
                          onPaste={(e) => onPaste(e, r, ci)}
                          onKeyDown={(e) => move(e, r, ci)}
                        />
                      </td>
                    ))}
                    <td>
                      <button type="button" className="icon-btn" aria-label={`Clear row ${r + 1}`} onClick={() => setRows((l) => (l.length > 1 ? l.filter((_, i) => i !== r) : [emptyRow()]))}><Icon name="close" size={14} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="spread">
          <span className="cluster">
            <Button variant="outline" size="sm" icon="plus" onClick={() => setRows((l) => [...l, ...Array.from({ length: 10 }, emptyRow)])}>Add 10 rows</Button>
            <Checkbox label="Show in the store straight away" checked={active} onChange={(e) => setActive(e.target.checked)} />
          </span>
          <span className="small muted">{filled.length} row{filled.length === 1 ? '' : 's'} filled · {products} product{products === 1 ? '' : 's'}{blocking ? ' · fix the rows marked in red' : ''}</span>
        </div>
        <p className="tiny muted">Leave SKU empty and we make one for you. A name that already exists updates that product instead of adding a copy. For thousands of products, use Import with a CSV file on the Products page.</p>
      </div>
    </>
  );
}
