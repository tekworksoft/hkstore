import { ReactNode, useEffect, useRef, useState } from 'react';

export function Avatar({ name, src, size = 32 }: { name?: string | null; src?: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initials = (name || '?').trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) } as React.CSSProperties;
  if (src && !broken) return <img className="avatar" style={style} src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  return <span className="avatar" style={style} aria-hidden="true">{initials}</span>;
}

export function Dropdown({ trigger, label, children, align = 'right', width }: {
  trigger: ReactNode;
  label: string;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div className="dropdown" ref={ref}>
      <button type="button" className="dropdown-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen((v) => !v)}>
        {trigger}
      </button>
      {open && (
        <div className="dropdown-menu" role="menu" style={{ ...(align === 'left' ? { left: 0, right: 'auto' } : {}), ...(width ? { width } : {}) }}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuHeader({ children }: { children: ReactNode }) {
  return <div className="dropdown-head">{children}</div>;
}

export function MenuSeparator() {
  return <div className="dropdown-sep" role="separator" />;
}
