import { InputHTMLAttributes, KeyboardEvent, ReactNode, useState } from 'react';
import { checkEmail, passwordRules, passwordStrength } from '@/lib/validation';
import { FieldShell } from './Field';
import { Icon, IconName } from './Icon';

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'value'>;

interface BaseProps extends InputProps {
  label: string;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  hint?: ReactNode;
  icon?: IconName;
}

export function PasswordField({ label, value, onValue, error, hint, icon = 'lock', ...input }: BaseProps) {
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const detectCaps = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.('CapsLock') ?? false);
  return (
    <FieldShell label={label} error={error} hint={caps ? <span className="caps-warning"><Icon name="alert" size={12} /> Caps Lock is on</span> : hint} tip={false}>
      {(a11y) => (
        <div className="input-affix" data-invalid={error ? 'true' : undefined}>
          <Icon name={icon} size={18} className="input-affix-icon" />
          <input
            className="input"
            {...a11y}
            {...input}
            type={visible ? 'text' : 'password'}
            value={value}
            onChange={(e) => onValue(e.target.value)}
            onKeyUp={detectCaps}
            onKeyDown={detectCaps}
            maxLength={72}
            autoCapitalize="none"
            spellCheck={false}
          />
          <button type="button" className="input-affix-btn" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} title={visible ? 'Hide password' : 'Show password'}>
            <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
          </button>
        </div>
      )}
    </FieldShell>
  );
}

export function EmailField({ label, value, onValue, error, hint, icon = 'mail', ...input }: BaseProps) {
  const suggestion = value ? checkEmail(value).suggestion : undefined;
  return (
    <FieldShell
      label={label}
      error={error}
      tip={false}
      hint={
        suggestion ? (
          <span>
            Did you mean{' '}
            <button type="button" className="link-btn" onClick={() => onValue(suggestion)}>
              {suggestion}
            </button>
            ?
          </span>
        ) : (
          hint
        )
      }
    >
      {(a11y) => (
        <div className="input-affix" data-invalid={error ? 'true' : undefined}>
          <Icon name={icon} size={18} className="input-affix-icon" />
          <input
            className="input"
            {...a11y}
            {...input}
            type="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            value={value}
            onChange={(e) => onValue(e.target.value.replace(/\s/g, ''))}
          />
        </div>
      )}
    </FieldShell>
  );
}

export function IconTextField({ label, value, onValue, error, hint, icon = 'user', ...input }: BaseProps) {
  return (
    <FieldShell label={label} error={error} hint={hint} tip={false}>
      {(a11y) => (
        <div className="input-affix" data-invalid={error ? 'true' : undefined}>
          <Icon name={icon} size={18} className="input-affix-icon" />
          <input className="input" {...a11y} {...input} value={value} onChange={(e) => onValue(e.target.value)} />
        </div>
      )}
    </FieldShell>
  );
}

export function PasswordMeter({ password, email }: { password: string; email?: string }) {
  const { score, label } = passwordStrength(password, email);
  const rules = passwordRules(password, email);
  return (
    <div className="pw-meter" aria-live="polite">
      <div className="pw-bars" data-score={score}>
        {[1, 2, 3, 4].map((i) => (
          <i key={i} data-on={score >= i || undefined} />
        ))}
        <span className="pw-label">{label || 'Password strength'}</span>
      </div>
      <ul className="pw-rules">
        {rules.map((r) => (
          <li key={r.id} data-ok={r.ok || undefined}>
            <Icon name={r.ok ? 'check' : 'minus'} size={12} strokeWidth={3} />
            {r.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
