import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

const STEPS = ['Dusting the shelves', 'Hanging your signboard', 'Printing the price tags', 'Rolling up the shutter', 'Unlocking the front door'];
const rand = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const CONFETTI = Array.from({ length: 36 }, (_, i) => ({
  '--x': `${Math.round(rand(i + 1) * 100)}%`,
  '--dx': `${Math.round((rand(i + 50) - 0.5) * 120)}px`,
  '--d': `${Math.round(rand(i + 100) * 600)}ms`,
  '--t': `${1400 + Math.round(rand(i + 150) * 1100)}ms`,
  '--r': `${Math.round((rand(i + 200) - 0.5) * 900)}deg`,
  '--h': Math.round(rand(i + 250) * 360),
}) as React.CSSProperties);

export function splitAddress(address: string) {
  return address.split(/(?<=[/.])/).filter(Boolean);
}

function AddressPill({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address.startsWith('http') ? address : `https://${address}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="so-address">
      <Icon name="globe" size={16} />
      <span className="so-url">{splitAddress(address).map((part, i) => <span key={i}>{part}<wbr /></span>)}</span>
      <button type="button" className="so-copy" onClick={copy} aria-label="Copy store link">
        <Icon name={copied ? 'check' : 'clipboard'} size={14} />{copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

export function StoreOpening({ name, address, done, paid, onDashboard, storeUrl }: {
  name: string;
  address: string;
  done: boolean;
  paid: boolean;
  onDashboard: () => void;
  storeUrl: string | null;
}) {
  const [left, setLeft] = useState(5);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const ready = left <= 0 && done;
  useEffect(() => {
    if (ready) document.querySelector<HTMLElement>('.so-modal [data-autofocus]')?.focus();
  }, [ready]);
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);
  const step = Math.min(5 - left, STEPS.length - 1);

  return createPortal(
    <>
      <div className="overlay so-overlay" />
      <div className="modal so-modal" role="dialog" aria-modal="true" aria-labelledby="so-title" aria-live="polite">
        {!ready ? (
          <div className="so-body" key="count">
            <span className="so-eyebrow">Opening {name}</span>
            <div className="so-ring" aria-hidden="true">
              <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" className="so-track" /><circle cx="60" cy="60" r="52" className="so-fill" style={{ strokeDashoffset: 327 * (Math.max(left, 0) / 5) }} /></svg>
              <span className="so-num" key={left}>{left > 0 ? left : <span className="spinner" />}</span>
            </div>
            <h2 id="so-title" className="h3">Your shop is getting its keys</h2>
            <p className="muted small">Five seconds, not five days.</p>
            <ol className="so-steps">
              {STEPS.map((label, i) => (
                <li key={label} data-state={i < step || (left <= 0 && i === step) ? 'done' : i === step ? 'now' : 'next'}>
                  <span className="so-dot">{i < step || (left <= 0 && i === step) ? <Icon name="check" size={12} /> : null}</span>
                  {label}
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <div className="so-body" key="ready">
            <div className="so-confetti" aria-hidden="true">{CONFETTI.map((style, i) => <i key={i} style={style} />)}</div>
            <div className="so-badge"><Icon name="check" size={30} /></div>
            <h2 id="so-title" className="h2">Shutter up! {name} {paid ? 'is ready.' : 'is open.'}</h2>
            <p className="muted">{paid ? 'Pay for your plan and we open it to shoppers as soon as the payment is checked.' : 'Your shop is live. Add a few products and share the link.'}</p>
            <AddressPill address={address} />
            <div className="so-actions">
              <Button variant="accent" size="lg" onClick={onDashboard} data-autofocus>{paid ? 'Pay and finish setup' : 'Set up my store'}</Button>
              {storeUrl && <a className="btn btn-outline btn-lg" href={storeUrl} target="_blank" rel="noreferrer"><Icon name="external" size={16} />See my store</a>}
            </div>
          </div>
        )}
      </div>
    </>,
    document.body,
  );
}
