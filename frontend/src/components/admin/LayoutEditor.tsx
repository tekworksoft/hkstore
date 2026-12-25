import { DragEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { Dropdown } from '@/components/ui/Menu';
import { LayoutItem, moveItem, PREVIEW_MESSAGE } from '@/lib/homeLayout';

export function LayoutList({ layout, meta, onChange, selected, onSelect, top, note }: {
  layout: LayoutItem[];
  meta: Record<string, { label: string; description: string }>;
  onChange: (next: LayoutItem[]) => void;
  selected: string | null;
  onSelect: (key: string) => void;
  top?: { label: string; description: string };
  note?: ReactNode;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const hidden = layout.filter((i) => i.hidden);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    if (dragging !== null && over !== null) onChange(moveItem(layout, dragging, over));
    setDragging(null);
    setOver(null);
  };
  return (
    <aside className="design-sections" aria-label="Sections">
      {top && (
        <div className="design-hero-row" data-selected={selected === 'hero' || undefined}>
          <Icon name="image" size={16} />
          <button type="button" className="design-row-label" onClick={() => onSelect('hero')}><strong>{top.label}</strong><span className="tiny muted">{top.description}</span></button>
        </div>
      )}
      <ul className="design-list" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
        {layout.map((item, index) => {
          const m = meta[item.key]!;
          return (
            <li
              key={item.key}
              className="design-row"
              draggable
              data-hidden={item.hidden || undefined}
              data-dragging={dragging === index || undefined}
              data-drop={over === index && dragging !== null && dragging !== index ? 'true' : undefined}
              data-selected={selected === item.key || undefined}
              onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', item.key); setDragging(index); }}
              onDragOver={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setOver(e.clientY > r.top + r.height / 2 ? index + 1 : index); }}
              onDragEnd={() => { setDragging(null); setOver(null); }}
            >
              <span className="reorder-grip" aria-hidden="true"><Icon name="grip" size={16} /></span>
              <button type="button" className="design-row-label" onClick={() => onSelect(item.key)}>
                <strong>{m.label}</strong>
                <span className="tiny muted">{item.hidden ? 'Hidden' : m.description}</span>
              </button>
              <span className="design-row-actions">
                <button type="button" className="icon-btn" aria-label={`Move ${m.label} up`} disabled={index === 0} onClick={() => onChange(moveItem(layout, index, index - 1))}><Icon name="chevronUp" size={15} /></button>
                <button type="button" className="icon-btn" aria-label={`Move ${m.label} down`} disabled={index === layout.length - 1} onClick={() => onChange(moveItem(layout, index, index + 2))}><Icon name="chevronDown" size={15} /></button>
                <button type="button" className="icon-btn" aria-pressed={!item.hidden} aria-label={item.hidden ? `Show ${m.label}` : `Hide ${m.label}`} onClick={() => onChange(layout.map((x, i) => (i === index ? { ...x, hidden: !x.hidden } : x)))}><Icon name={item.hidden ? 'eyeOff' : 'eye'} size={15} /></button>
              </span>
            </li>
          );
        })}
      </ul>
      {hidden.length > 0 && (
        <Dropdown label="Add a section" trigger={<span className="btn btn-outline btn-sm design-add"><Icon name="plus" size={14} />Add section</span>} align="left" width={260}>
          {(close) => hidden.map((h) => (
            <button key={h.key} type="button" onClick={() => { onChange(layout.map((x) => (x.key === h.key ? { ...x, hidden: false } : x))); onSelect(h.key); close(); }}>
              <span><strong className="small">{meta[h.key]!.label}</strong><br /><span className="tiny muted">{meta[h.key]!.description}</span></span>
            </button>
          ))}
        </Dropdown>
      )}
      {note && <p className="tiny muted">{note}</p>}
    </aside>
  );
}

export function PreviewStage({ url, payload, title }: { url: string | null; payload: unknown; title: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [device, setDevice] = useState<'desktop' | 'phone'>('desktop');
  const [scale, setScale] = useState(1);

  const post = useCallback(() => {
    if (payload) frameRef.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGE, settings: payload }, window.location.origin);
  }, [payload]);

  useEffect(() => {
    const t = setTimeout(post, 120);
    return () => clearTimeout(t);
  }, [post]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === frameRef.current?.contentWindow && event.data?.type === `${PREVIEW_MESSAGE}-ready`) post();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [post]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setScale(device === 'desktop' ? Math.min(1, (el.clientWidth - 24) / 1280) : 1);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [device]);

  return (
    <section className="design-stage" aria-label="Live preview">
      <div className="design-toolbar">
        <div className="seg" role="group" aria-label="Preview size">
          <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}><Icon name="grid" size={13} />Desktop</button>
          <button type="button" aria-pressed={device === 'phone'} onClick={() => setDevice('phone')}><Icon name="phone" size={13} />Phone</button>
        </div>
        <span className="tiny muted">Live preview · changes show here before you publish</span>
      </div>
      <div className="design-canvas" ref={stageRef} data-device={device}>
        {url ? (
          <div className="design-frame" style={device === 'desktop' ? { width: 1280, height: Math.round(760 / scale), transform: `scale(${scale})` } : undefined}>
            <iframe ref={frameRef} title={title} src={url} onLoad={post} />
          </div>
        ) : <Alert kind="warning">Nothing to preview yet.</Alert>}
      </div>
    </section>
  );
}

export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
