import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextArea } from '@/components/ui/Field';
import { Alert } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Overlay';
import { useAdminMutation } from './shared';

const EXAMPLE = 'Rice and grains\nRice and grains > Rice\nRice and grains > Daal and lentils\nOil and ghee\nTea and beverages';

export function BulkCategories() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ created: number; names: string[] } | null>(null);
  const add = useAdminMutation<void, { created: number; names: string[] }>(() => ({ path: '/admin/setup/categories', method: 'POST', body: { text } }), {
    invalidate: ['/admin/categories', '/admin/categories/options'],
    onSuccess: (r) => setResult(r),
  });
  const close = () => {
    setOpen(false);
    setResult(null);
    setText('');
  };
  const lines = text.split('\n').filter((l) => l.trim()).length;
  return (
    <>
      <Button variant="outline" icon="list" onClick={() => setOpen(true)}>Add many</Button>
      <Modal
        open={open}
        onClose={close}
        title="Add many categories at once"
        width={560}
        footer={result ? <Button onClick={close}>Done</Button> : <Button icon="plus" onClick={() => add.mutate()} loading={add.isPending} disabled={!lines}>Add {lines || ''} {lines === 1 ? 'category' : 'categories'}</Button>}
      >
        {result ? (
          <Alert kind="success">{result.created ? `Added ${result.created}: ${result.names.join(', ')}.` : 'All of these categories already exist.'}</Alert>
        ) : (
          <div className="stack">
            <p className="small muted">Type one category per line. To put a category inside another, write <span className="mono">Parent &gt; Child</span>. Categories that already exist are skipped.</p>
            <TextArea label="Categories" rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} tip={false} />
            <button type="button" className="link-btn small" style={{ justifySelf: 'start' }} onClick={() => setText(EXAMPLE)}>Use the example</button>
          </div>
        )}
      </Modal>
    </>
  );
}
