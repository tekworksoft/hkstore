import { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes, useId, useState } from 'react';
import { tipFor } from '@/lib/tips';

interface FieldShellProps {
  label?: ReactNode;
  hint?: ReactNode;
  tip?: ReactNode | false;
  error?: string | null;
  className?: string;
  hideLabel?: boolean;
  children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode;
}

export function FieldTip({ tip, label }: { tip: ReactNode; label?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="field-tip" data-open={open || undefined} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="field-tip-btn" aria-label={typeof label === 'string' ? `What is ${label}?` : 'More information'} aria-expanded={open} onClick={() => setOpen(!open)} onBlur={() => setOpen(false)}>
        ?
      </button>
      {open && (
        <span className="field-tip-pop" role="tooltip">
          {tip}
        </span>
      )}
    </span>
  );
}

export function FieldShell({ label, hint, tip, error, className, hideLabel, children }: FieldShellProps) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const help = tip === false ? undefined : tip ?? tipFor(label);
  return (
    <div className={['field', className].filter(Boolean).join(' ')}>
      {label && hideLabel && <label className="sr-only" htmlFor={id}>{label}</label>}
      {label && !hideLabel && (
        <span className="field-label-row">
          <label className="field-label" htmlFor={id}>
            {label}
          </label>
          {help && <FieldTip tip={help} label={label} />}
        </span>
      )}
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {hint && !error && (
        <span className="field-hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
      {error && (
        <span className="field-error" id={`${id}-error`} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

type Shell = Omit<FieldShellProps, 'children'>;

export function TextField({ label, hint, tip, error, className, hideLabel, ref, ...input }: Shell & InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }) {
  return (
    <FieldShell label={label} hint={hint} tip={tip} error={error} className={className} hideLabel={hideLabel}>
      {(a11y) => <input className="input" ref={ref} {...a11y} {...input} />}
    </FieldShell>
  );
}

export function TextArea({ label, hint, tip, error, className, hideLabel, ref, ...input }: Shell & TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: React.Ref<HTMLTextAreaElement> }) {
  return (
    <FieldShell label={label} hint={hint} tip={tip} error={error} className={className} hideLabel={hideLabel}>
      {(a11y) => <textarea className="textarea" ref={ref} {...a11y} {...input} />}
    </FieldShell>
  );
}

export interface Option {
  value: string;
  label: string;
}

export function SelectField({ label, hint, tip, error, className, options, placeholder, ...input }: Shell & SelectHTMLAttributes<HTMLSelectElement> & { options: Option[]; placeholder?: string }) {
  return (
    <FieldShell label={label} hint={hint} tip={tip} error={error} className={className}>
      {(a11y) => (
        <select className="select" {...a11y} {...input}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

export function Checkbox({ label, className, ref, ...input }: { label: ReactNode; ref?: React.Ref<HTMLInputElement> } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={['check', className].filter(Boolean).join(' ')}>
      <input type="checkbox" ref={ref} {...input} />
      <span>{label}</span>
    </label>
  );
}

export function Radio({ label, className, ...input }: { label: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={['check', className].filter(Boolean).join(' ')}>
      <input type="radio" {...input} />
      <span>{label}</span>
    </label>
  );
}
