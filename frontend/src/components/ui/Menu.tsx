import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function Avatar({ name, src, size = 32 }: { name?: string | null; src?: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initials = (name || '?').trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) } as React.CSSProperties;
  if (src && !broken) return <img className="avatar" style={style} src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  return <span className="avatar" style={style} aria-hidden="true">{initials}</span>;
}

export function Dropdown({ trigger, label, children, align = 'right', width, floating = false }: {
  trigger: ReactNode;
  label: string;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
  width?: number;
  floating?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && !menuRef.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onMove = () => floating && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, floating]);
  useLayoutEffect(() => {
    if (!open || !floating || !ref.current) return setPos(null);
    const rect = ref.current.getBoundingClientRect();
    const menuHeight = menuRef.current?.offsetHeight ?? 240;
    const menuWidth = width ?? 220;
    const below = rect.bottom + 8 + menuHeight <= window.innerHeight;
    const left = align === 'left' ? rect.left : rect.right - menuWidth;
    setPos({ position: 'fixed', top: below ? rect.bottom + 8 : Math.max(8, rect.top - 8 - menuHeight), left: Math.max(8, Math.min(left, window.innerWidth - menuWidth - 8)), right: 'auto', width: menuWidth });
  }, [open, floating, align, width]);
  const menu = open && (
    <div
      ref={menuRef}
      className="dropdown-menu"
      role="menu"
      style={floating ? { ...(pos ?? { position: 'fixed', visibility: 'hidden' }), zIndex: 200 } : { ...(align === 'left' ? { left: 0, right: 'auto' } : {}), ...(width ? { width } : {}) }}
    >
      {children(() => setOpen(false))}
    </div>
  );
  return (
    <div className="dropdown" ref={ref}>
      <button type="button" className="dropdown-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen((v) => !v)}>
        {trigger}
      </button>
      {floating && menu ? createPortal(menu, document.body) : menu}
    </div>
  );
}

export function MenuHeader({ children }: { children: ReactNode }) {
  return <div className="dropdown-head">{children}</div>;
}

export function MenuSeparator() {
  return <div className="dropdown-sep" role="separator" />;
}
