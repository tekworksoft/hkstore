import { useQueryClient } from '@tanstack/react-query';
import { FormEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { Alert, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { ImageUrlAdder } from '@/components/ui/ImageUrl';
import { Modal } from '@/components/ui/Overlay';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useOptions } from './shared';

export function QuickCell({ value, onSave, format, disabled, title }: { value: number; onSave: (v: number) => Promise<unknown>; format: (v: number) => string; disabled?: string; title: string }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  if (disabled) return <span title={disabled}>{format(value)}</span>;
  const commit = async () => {
    const next = Number(text);
    setEditing(false);
    if (text.trim() === '' || !Number.isFinite(next) || next < 0 || next === Number(value)) return;
    setBusy(true);
    try {
      await onSave(next);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  if (editing) {
    return (
      <input
        className="input input-sm quick-input"
        type="number"
        min={0}
        step="any"
        autoFocus
        aria-label={title}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') setEditing(false);
        }}
      />
    );
  }
  return (
    <button type="button" className="quick-cell" title={`Click to change ${title.toLowerCase()}`} onClick={() => { setText(String(Number(value))); setEditing(true); }} disabled={busy}>
      {busy ? <span className="spinner" aria-hidden="true" /> : format(value)}
      <Icon name="edit" size={12} />
    </button>
  );
}

const BLANK = { title: '', price: '', stock: '10', categoryId: '', status: 'active' };

export function QuickAddProduct({ open, onClose }: { open: boolean; onClose: () => void }) {
  const categories = useOptions('/admin/categories');
  const queryClient = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState(BLANK);
  const [images, setImages] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const titleRef = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent, keepOpen: boolean) => {
    e.preventDefault();
    setError(null);
    if (form.title.trim().length < 2) return setError('Type the product name.');
    if (form.price === '' || Number(form.price) < 0) return setError('Type the price, for example 1200.');
    setBusy(true);
    try {
      const base = form.title.replace(/[^A-Za-z0-9 ]+/g, '').trim().split(/\s+/).map((w) => w.slice(0, 4)).join('-').toUpperCase().slice(0, 24) || 'ITEM';
      await api('/admin/products', {
        method: 'POST',
        body: {
          title: form.title.trim(),
          price: Number(form.price),
          status: form.status,
          categoryId: form.categoryId || null,
          imageUrls: images,
          variants: [{ sku: `${base}-${Date.now().toString(36).slice(-4).toUpperCase()}`, stock: Math.max(0, Number(form.stock) || 0), lowStockThreshold: 5 }],
        },
      });
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      setAdded((list) => [form.title.trim(), ...list].slice(0, 6));
      toast(`${form.title.trim()} added`);
      if (keepOpen) {
        setForm({ ...BLANK, categoryId: form.categoryId, status: form.status, stock: form.stock });
        setImages([]);
        requestAnimationFrame(() => titleRef.current?.focus());
      } else {
        close();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setForm(BLANK);
    setImages([]);
    setAdded([]);
    setError(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Quick add product"
      width={620}
      footer={
        <div className="cluster" style={{ justifyContent: 'flex-end' }}>
          <Button variant="outline" onClick={(e) => submit(e as unknown as FormEvent, false)} loading={busy}>Add and close</Button>
          <Button icon="plus" onClick={(e) => submit(e as unknown as FormEvent, true)} loading={busy}>Add and next</Button>
        </div>
      }
    >
      <form className="stack" onSubmit={(e) => submit(e, true)}>
        <p className="small muted">The basics only. You can add sizes, colours and more details later. Press Enter to add and start the next one.</p>
        {error && <Alert kind="danger">{error}</Alert>}
        <TextField ref={titleRef} label="Product name" placeholder="Basmati Rice 5 kg" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus tip={false} />
        <div className="quick-grid">
          <TextField label="Price (Rs)" type="number" min={0} placeholder="1200" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} tip={false} />
          <TextField label="Stock" type="number" min={0} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} tip={false} />
          <SelectField label="Category" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} options={categories} placeholder="No category" tip={false} />
          <SelectField label="Show in store" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} options={[{ value: 'active', label: 'Yes, show now' }, { value: 'draft', label: 'No, save as draft' }]} tip={false} />
        </div>
        <div className="quick-images">
          {images.map((url) => (
            <span key={url} className="quick-thumb">
              <img src={url} alt="" referrerPolicy="no-referrer" />
              <button type="button" aria-label="Remove image" onClick={() => setImages(images.filter((u) => u !== url))}><Icon name="close" size={12} /></button>
            </span>
          ))}
        </div>
        <ImageUrlAdder label="Picture link (optional)" onAdd={(url) => { if (images.includes(url)) throw new Error('Already added.'); setImages([...images, url].slice(0, 6)); }} />
        <button type="submit" hidden />
        {added.length > 0 && (
          <div className="quick-added">
            <span className="tiny muted">Added just now:</span>
            {added.map((t, i) => <span key={`${t}-${i}`} className="badge badge-success"><Icon name="check" size={12} /> {t}</span>)}
          </div>
        )}
        {form.price && Number(form.price) > 0 && <p className="tiny muted">Shoppers will see {money(Number(form.price))}.</p>}
      </form>
    </Modal>
  );
}
