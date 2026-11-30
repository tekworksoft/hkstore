import { ReactNode } from 'react';
import { Checkbox, Option, SelectField, TextArea, TextField } from './Field';

export type FieldType = 'text' | 'textarea' | 'number' | 'money' | 'percent' | 'checkbox' | 'select' | 'datetime' | 'tags' | 'email' | 'url' | 'code';

export interface FieldDef {
  name: string;
  label: string;
  type?: FieldType;
  options?: Option[] | (() => Option[]);
  required?: boolean;
  hint?: ReactNode;
  placeholder?: string;
  span?: boolean;
  min?: number;
  max?: number;
  step?: number;
  nullable?: boolean;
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
        const common = { label: def.label, hint: def.hint, error: errors[def.name], className: def.span || def.type === 'textarea' || def.type === 'code' ? 'span-all' : undefined };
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
