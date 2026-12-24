import { ReactNode } from 'react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Checkbox, FieldShell, Option, SelectField, TextArea, TextField } from './Field';
import { useToast } from './Feedback';
import { Icon } from './Icon';
import { IMAGE_LINK_HELP, normaliseImageUrl } from './ImageUrl';
import { PALETTES } from '@/lib/palettes';

function ImageField({ def, value, onChange, error }: { def: FieldDef; value: string; onChange: (v: string) => void; error?: string }) {
  const [busy, setBusy] = useState(false);
  const [broken, setBroken] = useState<string | null>(null);
  const toast = useToast();
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.set('file', file);
      const result = await api<{ url: string }>(def.uploadPath ?? '/admin/media', { method: 'POST', body: form });
      onChange(result.url);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <FieldShell label={def.label} hint={value && broken === value ? <span className="field-error">This link does not show a picture. {IMAGE_LINK_HELP}</span> : def.hint ?? 'Upload a picture, or paste a direct image link.'} tip={def.tip} error={error} className="span-all">
      {() => (
      <div className="image-field">
        <div className="image-field-preview" data-broken={value && broken === value ? 'true' : undefined}>{value && broken !== value ? <img src={value} alt="" referrerPolicy="no-referrer" onError={() => setBroken(value)} onLoad={() => setBroken(null)} /> : <Icon name={value ? 'alert' : 'image'} />}</div>
        <div className="stack" style={{ '--stack-gap': '8px', flex: 1, minWidth: 0 } as React.CSSProperties}>
          <input className="input input-sm" value={value} placeholder="Paste an image link: https://…" onChange={(e) => onChange(e.target.value)} onBlur={(e) => e.target.value && onChange(normaliseImageUrl(e.target.value))} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t) { e.preventDefault(); onChange(normaliseImageUrl(t)); } }} aria-label={`${def.label} URL`} />
          <div className="cluster" style={{ '--cluster-gap': '8px' } as React.CSSProperties}>
            <label className="btn btn-outline btn-sm" aria-busy={busy}>
              {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="upload" size={16} />}
              Upload
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => upload(e.target.files?.[0])} />
            </label>
            {value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange('')}>Remove</button>}
          </div>
        </div>
      </div>
      )}
    </FieldShell>
  );
}

export type FieldType = 'text' | 'textarea' | 'number' | 'money' | 'percent' | 'checkbox' | 'select' | 'datetime' | 'tags' | 'email' | 'url' | 'code' | 'image' | 'color';

export interface FieldDef {
  name: string;
  label: string;
  type?: FieldType;
  options?: Option[] | (() => Option[]);
  required?: boolean;
  hint?: ReactNode;
  tip?: ReactNode | false;
  placeholder?: string;
  span?: boolean;
  min?: number;
  max?: number;
  step?: number;
  nullable?: boolean;
  uploadPath?: string;
}

export type FormValues = Record<string, unknown>;

function toInputDate(value: unknown) {
  if (!value) return '';
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

export function parseField(def: FieldDef, raw: string | boolean): unknown {
  switch (def.type) {
    case 'checkbox':
      return Boolean(raw);
    case 'number':
    case 'money':
    case 'percent':
      return raw === '' ? (def.nullable ? null : undefined) : Number(raw);
    case 'datetime':
      return raw ? new Date(String(raw)).toISOString() : null;
    case 'tags':
      return String(raw).split(',').map((t) => t.trim()).filter(Boolean);
    case 'select':
      return raw === '' && def.nullable ? null : raw;
    default:
      return raw === '' && def.nullable ? null : raw;
  }
}

export function FormFields({ fields, values, onChange, errors = {} }: {
  fields: FieldDef[];
  values: FormValues;
  onChange: (name: string, value: unknown) => void;
  errors?: Record<string, string>;
}) {
  return (
    <div className="form-grid">
      {fields.map((def) => {
        const value = values[def.name];
        const common = { label: def.label, hint: def.hint, tip: def.tip, error: errors[def.name], className: def.span || def.type === 'textarea' || def.type === 'code' ? 'span-all' : undefined };
        const set = (raw: string | boolean) => onChange(def.name, parseField(def, raw));
        switch (def.type) {
          case 'checkbox':
            return (
              <div key={def.name} className={common.className} style={{ alignSelf: 'end', paddingBottom: 10 }}>
                <Checkbox label={def.label} checked={Boolean(value)} onChange={(e) => set(e.target.checked)} />
              </div>
            );
          case 'textarea':
          case 'code':
            return <TextArea key={def.name} {...common} className={['span-all', def.type === 'code' && 'code-field'].filter(Boolean).join(' ')} value={String(value ?? '')} required={def.required} placeholder={def.placeholder} onChange={(e) => set(e.target.value)} rows={def.type === 'code' ? 14 : 4} spellCheck={def.type !== 'code'} />;
          case 'select': {
            const options = typeof def.options === 'function' ? def.options() : def.options ?? [];
            return <SelectField key={def.name} {...common} value={String(value ?? '')} required={def.required} options={options} placeholder={def.nullable || !def.required ? def.placeholder ?? '—' : undefined} onChange={(e) => set(e.target.value)} />;
          }
          case 'image':
            return <ImageField key={def.name} def={def} value={String(value ?? '')} onChange={(v) => onChange(def.name, v)} error={errors[def.name]} />;
          case 'color':
            return (
              <FieldShell key={def.name} label={def.label} hint={def.hint} tip={def.tip} error={errors[def.name]}>
                {(a11y) => (
                  <>
                  <div className="cluster" style={{ '--cluster-gap': '10px', flexWrap: 'nowrap' } as React.CSSProperties}>
                    <input type="color" className="color-swatch" value={/^#[0-9a-f]{6}$/i.test(String(value ?? '')) ? String(value) : '#6d3bff'} onChange={(e) => onChange(def.name, e.target.value)} aria-label={def.label} />
                    <input className="input" {...a11y} value={String(value ?? '')} placeholder="#6d3bff" onChange={(e) => onChange(def.name, e.target.value)} />
                  </div>
                  <div className="swatches" role="group" aria-label={`${def.label} suggestions`}>
                    {PALETTES.map((p) => (
                      <button key={p.name} type="button" className="swatch" title={p.name} aria-label={p.name} aria-pressed={String(value ?? '').toLowerCase() === p.primary} style={{ background: p.primary }} onClick={() => onChange(def.name, p.primary)} />
                    ))}
                  </div>
                  </>
                )}
              </FieldShell>
            );
          case 'datetime':
            return <TextField key={def.name} {...common} type="datetime-local" value={toInputDate(value)} onChange={(e) => set(e.target.value)} />;
          case 'tags':
            return <TextField key={def.name} {...common} value={Array.isArray(value) ? value.join(', ') : String(value ?? '')} placeholder={def.placeholder ?? 'Comma separated'} onChange={(e) => onChange(def.name, e.target.value.split(',').map((t) => t.trimStart()))} onBlur={(e) => set(e.target.value)} />;
          case 'number':
          case 'money':
          case 'percent':
            return (
              <TextField
                key={def.name}
                {...common}
                type="number"
                inputMode="decimal"
                min={def.min ?? 0}
                max={def.max}
                step={def.step ?? (def.type === 'number' ? 1 : 0.01)}
                value={value === null || value === undefined ? '' : String(value)}
                required={def.required}
                placeholder={def.placeholder}
                onChange={(e) => set(e.target.value)}
              />
            );
          default:
            return <TextField key={def.name} {...common} type={def.type === 'email' ? 'email' : def.type === 'url' ? 'url' : 'text'} value={String(value ?? '')} required={def.required} placeholder={def.placeholder} onChange={(e) => set(e.target.value)} />;
        }
      })}
    </div>
  );
}
