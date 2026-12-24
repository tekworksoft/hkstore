import { useEffect } from 'react';

const VARS = ['--ember', '--focus', '--ember-soft', '--brand-gradient', '--pink'];

export function hexToRgb(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function useBrandColors(primary?: string | null, accent?: string | null) {
  useEffect(() => {
    const root = document.documentElement;
    const rgb = primary ? hexToRgb(primary) : null;
    const accentRgb = accent ? hexToRgb(accent) : null;
    if (rgb) {
      root.style.setProperty('--ember', primary!);
      root.style.setProperty('--focus', primary!);
      root.style.setProperty('--ember-soft', `rgb(${rgb.join(' ')} / 0.12)`);
      root.style.setProperty(
        '--brand-gradient',
        accentRgb
          ? `linear-gradient(120deg, ${primary} 0%, color-mix(in srgb, ${primary} 50%, ${accent}) 45%, ${accent} 100%)`
          : `linear-gradient(120deg, ${primary} 0%, rgb(${rgb.join(' ')} / 0.78) 100%)`,
      );
    }
    if (accentRgb) root.style.setProperty('--pink', accent!);
    return () => {
      for (const name of VARS) root.style.removeProperty(name);
    };
  }, [primary, accent]);
}

export function useFavicon(href?: string | null) {
  useEffect(() => {
    if (!href) return;
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')];
    if (!links.length) return;
    const previous = links.map((l) => ({ href: l.href, type: l.type }));
    links.forEach((l) => {
      l.href = href;
      l.removeAttribute('type');
    });
    return () => {
      links.forEach((l, i) => {
        l.href = previous[i].href;
        if (previous[i].type) l.type = previous[i].type;
      });
    };
  }, [href]);
}
