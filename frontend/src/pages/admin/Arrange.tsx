import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Alert, PageLoader, useToast } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Overlay';
import { ReorderList, ReorderResult, ReorderSource } from '@/components/ui/Reorder';
import { api } from '@/lib/api';
import { Page } from '@/lib/types';

async function fetchAll(endpoint: string) {
  const rows: Record<string, any>[] = [];
  for (let page = 1; page <= 20; page++) {
    const res = await api<Page<Record<string, any>>>(endpoint, { query: { page, pageSize: 100, sort: 'sort', direction: 'asc' } });
    rows.push(...res.items);
    if (rows.length >= res.total || res.items.length === 0) break;
  }
  return rows;
}

export function ArrangeButton({ endpoint, title, tree = false, describe, label = 'Arrange', hint }: {
  endpoint: string;
  title: string;
  tree?: boolean;
  describe: (row: Record<string, any>) => { label: string; sub?: React.ReactNode };
  label?: string;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" icon="list" onClick={() => setOpen(true)}>{label}</Button>
      {open && <ArrangeDialog endpoint={endpoint} title={title} tree={tree} describe={describe} hint={hint} onClose={() => setOpen(false)} />}
    </>
  );
}

function ArrangeDialog({ endpoint, title, tree, describe, hint, onClose }: {
  endpoint: string;
  title: string;
  tree: boolean;
  describe: (row: Record<string, any>) => { label: string; sub?: React.ReactNode };
  hint?: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isPending, error } = useQuery({ queryKey: ['arrange', endpoint], queryFn: () => fetchAll(endpoint), staleTime: 0 });
  const items = useMemo<ReorderSource[]>(() => (data ?? []).map((r) => ({ id: r.id, parentId: r.parent_id ?? null, sortOrder: r.sort_order ?? 0, ...describe(r) })), [data, describe]);
  const [result, setResult] = useState<ReorderResult[] | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!result) return onClose();
    setSaving(true);
    try {
      await api(`${endpoint}/reorder`, { method: 'POST', body: { items: result } });
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      queryClient.invalidateQueries({ queryKey: ['platform'] });
      queryClient.invalidateQueries({ queryKey: ['arrange', endpoint] });
      toast('New order saved');
      onClose();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      width={620}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving} disabled={!result}>Save order</Button></>}
    >
      <p className="small muted" style={{ marginTop: 0 }}>{hint ?? 'Drag rows to change the order, or use the arrow buttons.'}</p>
      {isPending ? <PageLoader /> : error ? <Alert kind="danger">{(error as Error).message}</Alert> : items.length ? <ReorderList items={items} tree={tree} onChange={setResult} /> : <p className="small muted">Nothing to arrange yet.</p>}
    </Modal>
  );
}
