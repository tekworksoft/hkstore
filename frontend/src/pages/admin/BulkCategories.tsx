import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextArea } from '@/components/ui/Field';
import { Alert } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Overlay';
import { api } from '@/lib/api';
import { useAdminMutation } from './shared';

interface KitTree {
  id: string;
  label: string;
  tree: { name: string; children: string[] }[];
}

const norm = (v: string) => v.trim().toLowerCase();

function suggestionLines(kit: KitTree | undefined, existing: Set<string>) {
  if (!kit) return [];
  const lines: string[] = [];
  for (const parent of kit.tree) {
    const missingChildren = parent.children.filter((c) => !existing.has(norm(c)));
    if (!existing.has(norm(parent.name))) lines.push(parent.name);
    for (const child of missingChildren) lines.push(`${parent.name} > ${child}`);
  }
  return lines;
}

function guessKit(kits: KitTree[], existing: Set<string>) {
  let best: KitTree | undefined;
  let score = 0;
  for (const kit of kits) {
    const names = kit.tree.flatMap((c) => [c.name, ...c.children]);
    const hits = names.filter((n) => existing.has(norm(n))).length;
    if (hits > score) {
      score = hits;
      best = kit;
    }
  }
  return best;
}

export function BulkCategories() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [kitId, setKitId] = useState<string>('');
  const [result, setResult] = useState<{ created: number; names: string[] } | null>(null);
  const kits = useQuery({ queryKey: ['admin', 'setup-kits'], queryFn: () => api<{ kits: KitTree[]; current: string | null }>('/admin/setup/kits'), enabled: open });
  const categories = useQuery({ queryKey: ['admin', '/admin/categories', 'bulk-names'], queryFn: () => api<{ items: { name: string }[] }>('/admin/categories', { query: { pageSize: 100 } }), enabled: open });
  const existing = useMemo(() => new Set((categories.data?.items ?? []).map((c) => norm(c.name))), [categories.data]);
  const list = kits.data?.kits ?? [];

  useEffect(() => {
    if (!open || kitId || !kits.data || !categories.data) return;
    const picked = list.find((k) => k.id === kits.data!.current) ?? guessKit(list, existing) ?? list[0];
    if (picked) setKitId(picked.id);
  }, [open, kits.data, categories.data, kitId, list, existing]);

  const kit = list.find((k) => k.id === kitId);
  const suggestions = suggestionLines(kit, existing);
  const example = suggestions.length ? suggestions.slice(0, 6).join('\n') : 'Main category\nMain category > Sub category';

  const add = useAdminMutation<void, { created: number; names: string[] }>(() => ({ path: '/admin/setup/categories', method: 'POST', body: { text } }), {
    invalidate: ['/admin/categories', 'setup'],
    onSuccess: (r) => setResult(r),
  });
  const close = () => {
    setOpen(false);
    setResult(null);
    setText('');
    setKitId('');
  };
  const lines = text.split('\n').filter((l) => l.trim()).length;

  return (
    <>
      <Button variant="outline" icon="list" onClick={() => setOpen(true)}>Add many</Button>
      <Modal
        open={open}
        onClose={close}
        title="Add many categories at once"
        width={600}
        footer={result ? <Button onClick={close}>Done</Button> : <Button icon="plus" onClick={() => add.mutate()} loading={add.isPending} disabled={!lines}>Add {lines || ''} {lines === 1 ? 'category' : 'categories'}</Button>}
      >
        {result ? (
          <Alert kind="success">{result.created ? `Added ${result.created}: ${result.names.join(', ')}.` : 'All of these categories already exist.'}</Alert>
        ) : (
          <div className="stack">
            <p className="small muted">Type one category per line. To put a category inside another, write <span className="mono">Parent &gt; Child</span>. Categories that already exist are skipped.</p>
            {list.length > 0 && (
              <div className="bulk-kit">
                <label className="field-label" htmlFor="bulk-kit">Suggestions for</label>
                <select id="bulk-kit" className="select select-sm" value={kitId} onChange={(e) => setKitId(e.target.value)}>
                  {list.map((k) => (
                    <option key={k.id} value={k.id}>{k.label}</option>
                  ))}
                </select>
                {suggestions.length > 0 ? (
                  <Button size="sm" variant="outline" icon="sparkle" onClick={() => setText(suggestions.join('\n'))}>Use all {suggestions.length} suggestions</Button>
                ) : (
                  kit && <span className="tiny muted">You already have every {kit.label.toLowerCase()} category.</span>
                )}
              </div>
            )}
            <TextArea label="Categories" rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={example} tip={false} />
            {suggestions.length > 0 && (
              <div className="bulk-chips">
                <span className="tiny muted">Tap to add one:</span>
                {suggestions.slice(0, 24).map((line) => {
                  const added = text.split('\n').some((l) => norm(l) === norm(line));
                  return (
                    <button key={line} type="button" className="chip bulk-chip" aria-pressed={added} onClick={() => setText((t) => (added ? t.split('\n').filter((l) => norm(l) !== norm(line)).join('\n') : [t.trim(), line].filter(Boolean).join('\n')))}>
                      {line.includes(' > ') ? line.split(' > ')[1] : line}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
