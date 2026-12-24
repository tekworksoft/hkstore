import { useQuery } from '@tanstack/react-query';
import { KeyboardEvent, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextArea } from '@/components/ui/Field';
import { Alert, PageLoader } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Overlay';
import { api } from '@/lib/api';
import { useAdminMutation } from './shared';

interface Group {
  id: string;
  label: string;
  keywords: string[];
  tree: { name: string; children: string[] }[];
}

type Hit = { kind: 'group'; group: Group; count: number } | { kind: 'category'; group: Group; parent: string; name: string };

const norm = (v: string) => v.trim().toLowerCase();
const lineOf = (parent: string, child?: string) => (child ? `${parent} > ${child}` : parent);

function search(groups: Group[], query: string): Hit[] {
  const q = norm(query);
  if (q.length < 2) return groups.slice(0, 8).map((group) => ({ kind: 'group', group, count: group.tree.reduce((n, t) => n + 1 + t.children.length, 0) }));
  const words = q.split(/\s+/);
  const groupHits: { hit: Hit; score: number }[] = [];
  const catHits: Hit[] = [];
  for (const group of groups) {
    const label = norm(group.label);
    const count = group.tree.reduce((n, t) => n + 1 + t.children.length, 0);
    let score = 0;
    if (label.startsWith(q)) score += 10;
    if (words.every((w) => label.includes(w))) score += 6;
    if (group.keywords.some((k) => k.startsWith(q) || q.startsWith(k))) score += 8;
    for (const node of group.tree) {
      if (norm(node.name).includes(q)) {
        score += 2;
        catHits.push({ kind: 'category', group, parent: node.name, name: '' });
      }
      for (const child of node.children) {
        if (norm(child).includes(q)) {
          score += 1;
          catHits.push({ kind: 'category', group, parent: node.name, name: child });
        }
      }
    }
    if (score > 0) groupHits.push({ hit: { kind: 'group', group, count }, score });
  }
  groupHits.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const uniqueCats = catHits.filter((h) => {
    const key = h.kind === 'category' ? norm(h.name || h.parent) : '';
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...groupHits.slice(0, 6).map((g) => g.hit), ...uniqueCats.slice(0, 8)];
}

function guessGroup(groups: Group[], existing: Set<string>, current: string | null) {
  const byKit = current ? groups.find((g) => g.id === `kit-${current}`) : undefined;
  if (byKit) return byKit;
  let best: Group | undefined;
  let score = 0;
  for (const group of groups) {
    const hits = group.tree.flatMap((t) => [t.name, ...t.children]).filter((n) => existing.has(norm(n))).length;
    if (hits > score) {
      score = hits;
      best = group;
    }
  }
  return best;
}

export function BulkCategories() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<Group[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [custom, setCustom] = useState('');
  const [result, setResult] = useState<{ created: number; names: string[] } | null>(null);
  const [seeded, setSeeded] = useState(false);

  const library = useQuery({ queryKey: ['admin', 'category-library'], queryFn: () => api<{ groups: Group[] }>('/admin/setup/library'), enabled: open, staleTime: Infinity });
  const kits = useQuery({ queryKey: ['admin', 'setup-kits'], queryFn: () => api<{ current: string | null }>('/admin/setup/kits'), enabled: open });
  const categories = useQuery({ queryKey: ['admin', '/admin/categories', 'bulk-names'], queryFn: () => api<{ items: { name: string }[] }>('/admin/categories', { query: { pageSize: 100 } }), enabled: open });
  const existing = useMemo(() => new Set((categories.data?.items ?? []).map((c) => norm(c.name))), [categories.data]);
  const groups = library.data?.groups ?? [];
  const hits = useMemo(() => search(groups, query), [groups, query]);

  const selectGroup = (group: Group) => {
    setPicked((list) => (list.some((g) => g.id === group.id) ? list : [group, ...list]));
    setChecked((set) => {
      const next = new Set(set);
      for (const node of group.tree) {
        if (!existing.has(norm(node.name))) next.add(lineOf(node.name));
        for (const child of node.children) if (!existing.has(norm(child))) next.add(lineOf(node.name, child));
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open || seeded || !library.data || !kits.data || !categories.data) return;
    const guess = guessGroup(groups, existing, kits.data.current);
    if (guess) selectGroup(guess);
    setSeeded(true);
  }, [open, seeded, library.data, kits.data, categories.data]);

  const choose = (hit: Hit) => {
    if (hit.kind === 'group') selectGroup(hit.group);
    else {
      setPicked((list) => (list.some((g) => g.id === hit.group.id) ? list : [hit.group, ...list]));
      setChecked((set) => new Set([...set, ...(existing.has(norm(hit.parent)) ? [] : [lineOf(hit.parent)]), ...(hit.name ? [lineOf(hit.parent, hit.name)] : [])]));
    }
    setQuery('');
    setActive(0);
    setFocused(false);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(hits.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter' && hits[active]) {
      e.preventDefault();
      choose(hits[active]);
    } else if (e.key === 'Escape') {
      setFocused(false);
    }
  };

  const toggle = (line: string) => setChecked((set) => {
    const next = new Set(set);
    next.has(line) ? next.delete(line) : next.add(line);
    return next;
  });

  const toggleParent = (group: Group['tree'][number], on: boolean) => setChecked((set) => {
    const next = new Set(set);
    const lines = [lineOf(group.name), ...group.children.map((c) => lineOf(group.name, c))].filter((l) => !existing.has(norm(l.split(' > ').pop()!)));
    for (const l of lines) on ? next.add(l) : next.delete(l);
    return next;
  });

  const customLines = custom.split('\n').map((l) => l.trim()).filter(Boolean);
  const allLines = [...new Set([...checked, ...customLines])];
  const add = useAdminMutation<void, { created: number; names: string[] }>(() => ({ path: '/admin/setup/categories', method: 'POST', body: { text: allLines.join('\n') } }), {
    invalidate: ['/admin/categories', 'setup'],
    onSuccess: (r) => setResult(r),
  });

  const close = () => {
    setOpen(false);
    setResult(null);
    setQuery('');
    setPicked([]);
    setChecked(new Set());
    setCustom('');
    setSeeded(false);
  };

  const showList = focused && hits.length > 0;

  return (
    <>
      <Button variant="outline" icon="list" onClick={() => setOpen(true)}>Add many</Button>
      <Modal
        open={open}
        onClose={close}
        title="Add categories"
        width={720}
        footer={result ? <Button onClick={close}>Done</Button> : <Button icon="plus" onClick={() => add.mutate()} loading={add.isPending} disabled={!allLines.length}>Add {allLines.length || ''} {allLines.length === 1 ? 'category' : 'categories'}</Button>}
      >
        {result ? (
          <Alert kind="success">{result.created ? `Added ${result.created} categories: ${result.names.slice(0, 12).join(', ')}${result.names.length > 12 ? '…' : ''}.` : 'All of these categories already exist.'}</Alert>
        ) : !library.data || !categories.data ? (
          <PageLoader />
        ) : (
          <div className="stack">
            <div className="cat-search" role="combobox" aria-expanded={showList} aria-haspopup="listbox" aria-owns="cat-search-list">
              <label className="field-label" htmlFor="cat-search-input">What do you sell?</label>
              <div className="cat-search-box">
              <div className="input-affix">
                <Icon name="search" size={18} className="input-affix-icon" />
                <input
                  id="cat-search-input"
                  className="input"
                  autoComplete="off"
                  placeholder="Type: shoes, mobile, mithai, kapray, medicine…"
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setActive(0); setFocused(true); }}
                  onFocus={() => setFocused(true)}
                  onClick={() => setFocused(true)}
                  onBlur={() => setTimeout(() => setFocused(false), 150)}
                  onKeyDown={onKey}
                  aria-autocomplete="list"
                  aria-controls="cat-search-list"
                  autoFocus
                />
              </div>
              {showList && (
                <ul className="cat-search-list" id="cat-search-list" role="listbox">
                  {hits.map((hit, i) => (
                    <li
                      key={hit.kind === 'group' ? `g-${hit.group.id}` : `c-${hit.group.id}-${hit.parent}-${hit.name}`}
                      role="option"
                      aria-selected={i === active}
                      onMouseDown={(e) => { e.preventDefault(); choose(hit); }}
                      onMouseEnter={() => setActive(i)}
                    >
                      {hit.kind === 'group' ? (
                        <>
                          <span className="cat-hit-icon"><Icon name="grid" size={14} /></span>
                          <span className="cat-hit-text"><strong>{hit.group.label}</strong><span className="tiny muted">{hit.count} categories · {hit.group.tree.slice(0, 3).map((t) => t.name).join(', ')}…</span></span>
                          <span className="tiny cat-hit-kind">Business type</span>
                        </>
                      ) : (
                        <>
                          <span className="cat-hit-icon is-cat"><Icon name="tag" size={14} /></span>
                          <span className="cat-hit-text"><strong>{hit.name || hit.parent}</strong><span className="tiny muted">{hit.name ? `in ${hit.parent} · ` : ''}{hit.group.label}</span></span>
                          <span className="tiny cat-hit-kind">Category</span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              </div>
              <span className="field-hint">Pick a business type to tick all its categories, or pick a single category.</span>
            </div>

            {picked.map((group) => (
              <div key={group.id} className="cat-group">
                <div className="cat-group-head">
                  <strong>{group.label}</strong>
                  <span className="cluster" style={{ '--cluster-gap': '6px' } as React.CSSProperties}>
                    <button type="button" className="link-btn tiny" onClick={() => group.tree.forEach((t) => toggleParent(t, true))}>Select all</button>
                    <button type="button" className="link-btn tiny" onClick={() => group.tree.forEach((t) => toggleParent(t, false))}>Clear</button>
                    <button type="button" className="icon-btn" aria-label={`Remove ${group.label}`} onClick={() => { group.tree.forEach((t) => toggleParent(t, false)); setPicked((l) => l.filter((g) => g.id !== group.id)); }}><Icon name="close" size={14} /></button>
                  </span>
                </div>
                <div className="cat-tree">
                  {group.tree.map((node) => {
                    const parentExists = existing.has(norm(node.name));
                    return (
                      <div key={node.name} className="cat-node">
                        <label className="cat-check is-parent" data-exists={parentExists || undefined}>
                          <input type="checkbox" checked={parentExists || checked.has(lineOf(node.name))} disabled={parentExists} onChange={(e) => toggleParent(node, e.target.checked)} />
                          <span>{node.name}</span>
                          {parentExists && <em>added</em>}
                        </label>
                        <div className="cat-children">
                          {node.children.map((child) => {
                            const exists = existing.has(norm(child));
                            const line = lineOf(node.name, child);
                            return (
                              <label key={child} className="cat-check" data-exists={exists || undefined}>
                                <input type="checkbox" checked={exists || checked.has(line)} disabled={exists} onChange={() => toggle(line)} />
                                <span>{child}</span>
                                {exists && <em>added</em>}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            <details className="cat-custom" open={!picked.length}>
              <summary>Type your own categories</summary>
              <TextArea label="One per line. Use Parent > Child for sub-categories." rows={4} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={'Imported chocolates\nImported chocolates > Belgian'} tip={false} />
            </details>
          </div>
        )}
      </Modal>
    </>
  );
}
