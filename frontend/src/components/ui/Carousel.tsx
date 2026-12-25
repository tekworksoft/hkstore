import { Children, useCallback, useEffect, useRef, useState, type ElementType, type ReactNode } from 'react';

export function Carousel({ as: Tag = 'div', className = '', label, children }: { as?: ElementType; className?: string; label?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement | null>(null);
  const count = Children.toArray(children).filter(Boolean).length;
  const [active, setActive] = useState(0);
  const [scrollable, setScrollable] = useState(false);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setScrollable(el.scrollWidth > el.clientWidth + 4);
    const items = Array.from(el.children) as HTMLElement[];
    const left = el.getBoundingClientRect().left;
    let best = 0;
    let bestDist = Infinity;
    items.forEach((item, i) => {
      const d = Math.abs(item.getBoundingClientRect().left - left - parseFloat(getComputedStyle(el).scrollPaddingLeft || '0'));
      if (d < bestDist) { bestDist = d; best = i; }
    });
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) best = items.length - 1;
    setActive(best);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    let frame = 0;
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    el.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', onScroll); ro.disconnect(); cancelAnimationFrame(frame); };
  }, [measure, count]);

  const go = (i: number) => {
    const el = ref.current;
    const item = el?.children[i] as HTMLElement | undefined;
    if (!el || !item) return;
    el.scrollTo({ left: item.offsetLeft - el.offsetLeft - parseFloat(getComputedStyle(el).scrollPaddingLeft || '0'), behavior: 'smooth' });
  };

  return (
    <>
      <Tag ref={ref} className={`${className} m-carousel`.trim()} aria-label={label}>{children}</Tag>
      {scrollable && count > 1 && (
        <div className="m-carousel-dots" role="tablist" aria-label={label ? `${label} slides` : 'Slides'}>
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === active} aria-label={`Show item ${i + 1} of ${count}`} onClick={() => go(i)} />
          ))}
        </div>
      )}
    </>
  );
}
