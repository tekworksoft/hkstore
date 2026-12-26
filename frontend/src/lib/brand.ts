import { useEffect } from 'react';
import { isDesignPreview } from './tenant';

const VARS = ['--ember', '--focus', '--ember-soft', '--brand-gradient', '--pink', '--ember-ink'];

export function readableInk(rgb: number[]) {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const contrastWhite = 1.05 / (luminance + 0.05);
  const contrastDark = (luminance + 0.05) / 0.0545;
  return contrastWhite >= contrastDark || contrastWhite >= 3 ? '#ffffff' : '#0b0c1a';
}

export function hexToRgb(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function brandScope(loc: { host: string; pathname: string } = window.location) {
  const slug = /^\/s\/([a-z0-9-]{3,40})(?:\/|$)/.exec(loc.pathname)?.[1];
  return slug ? `hk.brand:s:${slug}` : `hk.brand:h:${loc.host}`;
}

export function brandVars(primary?: string | null, accent?: string | null): Record<string, string> {
  const vars: Record<string, string> = {};
  const rgb = primary ? hexToRgb(primary) : null;
  const accentRgb = accent ? hexToRgb(accent) : null;
  if (rgb) {
    vars['--ember'] = primary!;
    vars['--focus'] = primary!;
    vars['--ember-ink'] = readableInk(rgb);
    vars['--ember-soft'] = `rgb(${rgb.join(' ')} / 0.12)`;
    vars['--brand-gradient'] = accentRgb
      ? `linear-gradient(120deg, ${primary} 0%, color-mix(in srgb, ${primary} 50%, ${accent}) 45%, ${accent} 100%)`
      : `linear-gradient(120deg, ${primary} 0%, rgb(${rgb.join(' ')} / 0.78) 100%)`;
  }
  if (accentRgb) vars['--pink'] = accent!;
  return vars;
}

export function useBrandColors(primary?: string | null, accent?: string | null, ready = true) {
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    const vars = brandVars(primary, accent);
    for (const name of VARS) if (!(name in vars)) root.style.removeProperty(name);
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    try {
      if (isDesignPreview) return;
      if (Object.keys(vars).length) localStorage.setItem(brandScope(), JSON.stringify(vars));
      else localStorage.removeItem(brandScope());
    } catch {
      return;
    } finally {
      if (root.hasAttribute('data-brand-pending')) {
        delete root.dataset.brandPending;
        root.style.transition = 'opacity .25s ease';
        root.style.opacity = '';
      }
    }
  }, [primary, accent, ready]);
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

export const HEADING_FONTS: { name: string; query: string | null; stack: string }[] = [
  { name: 'Plus Jakarta Sans', query: null, stack: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif" },
  { name: 'Playfair Display', query: 'Playfair+Display:wght@500;700', stack: "'Playfair Display', Georgia, serif" },
  { name: 'Cormorant Garamond', query: 'Cormorant+Garamond:wght@500;700', stack: "'Cormorant Garamond', Georgia, serif" },
  { name: 'DM Serif Display', query: 'DM+Serif+Display', stack: "'DM Serif Display', Georgia, serif" },
  { name: 'Poppins', query: 'Poppins:wght@500;700', stack: "'Poppins', ui-sans-serif, system-ui, sans-serif" },
  { name: 'Space Grotesk', query: 'Space+Grotesk:wght@500;700', stack: "'Space Grotesk', ui-sans-serif, system-ui, sans-serif" },
  { name: 'Outfit', query: 'Outfit:wght@500;700', stack: "'Outfit', ui-sans-serif, system-ui, sans-serif" },
];

export function useHeadingFont(name?: string | null) {
  useEffect(() => {
    const font = HEADING_FONTS.find((f) => f.name === name);
    if (!font || !font.query) return;
    const id = `hk-font-${font.query.split(':')[0]}`;
    if (!document.getElementById(id)) {
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?family=${font.query}&display=swap`;
      document.head.appendChild(link);
    }
    const root = document.documentElement;
    root.style.setProperty('--font-display', font.stack);
    return () => {
      root.style.removeProperty('--font-display');
    };
  }, [name]);
}
