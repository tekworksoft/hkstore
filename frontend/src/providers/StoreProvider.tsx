import { useQuery } from '@tanstack/react-query';
import { createContext, ReactNode, useContext, useEffect, useMemo } from 'react';
import { api, ApiError } from '@/lib/api';
import { configureLocale } from '@/lib/format';
import { isPlatform, PLATFORM_NAME, storeKey, useActiveStore } from '@/lib/tenant';
import { Bootstrap, Category } from '@/lib/types';

interface StoreContextValue extends Bootstrap {
  ready: boolean;
  missing: boolean;
  categoryTree: (Category & { children: Category[] })[];
}

const FALLBACK: Bootstrap = {
  settings: {
    store: { name: PLATFORM_NAME, tagline: '', email: '', supportEmail: '', currency: 'PKR', locale: 'en-PK', country: 'PK' },
    homepage: { heroEyebrow: '', heroTitle: '', heroSubtitle: '', heroCtaLabel: 'Shop now', heroCtaLink: '/shop', sections: ['featured', 'collections', 'new', 'bestsellers', 'values'], values: [] },
    navigation: { main: [{ label: 'Shop all', href: '/shop' }], footer: [] },
    seo: { title: PLATFORM_NAME, titleTemplate: `%s · ${PLATFORM_NAME}`, description: 'Create your online store in minutes.', ogImage: '/og-default.png' },
    content: { about: '', faq: [] },
    policies: {},
  },
  banners: [],
  categories: [],
  collections: [],
};

const StoreContext = createContext<StoreContextValue>({ ...FALLBACK, ready: false, missing: false, categoryTree: [] });

function hexToRgb(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function useBranding(source: Bootstrap | undefined) {
  const color = source?.settings.store.primaryColor;
  const favicon = source?.settings.store.faviconUrl;
  useEffect(() => {
    const root = document.documentElement;
    const rgb = color ? hexToRgb(color) : null;
    if (rgb) {
      root.style.setProperty('--ember', color!);
      root.style.setProperty('--focus', color!);
      root.style.setProperty('--ember-soft', `rgb(${rgb.join(' ')} / 0.12)`);
      root.style.setProperty('--brand-gradient', `linear-gradient(120deg, ${color} 0%, rgb(${rgb.join(' ')} / 0.78) 100%)`);
    }
    return () => {
      for (const name of ['--ember', '--focus', '--ember-soft', '--brand-gradient']) root.style.removeProperty(name);
    };
  }, [color]);
  useEffect(() => {
    if (!favicon) return;
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) return;
    const previous = link.href;
    link.href = favicon;
    return () => {
      link.href = previous;
    };
  }, [favicon]);
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const active = useActiveStore();
  const enabled = !isPlatform || Boolean(active);
  const { data, error } = useQuery({
    queryKey: ['bootstrap', storeKey(), active],
    queryFn: () => api<Bootstrap>('/store/bootstrap'),
    staleTime: 5 * 60_000,
    enabled,
  });
  useBranding(isPlatform ? undefined : data);

  const value = useMemo<StoreContextValue>(() => {
    const source = data ?? FALLBACK;
    const settings = { ...FALLBACK.settings, ...source.settings };
    configureLocale({ currency: settings.store.currency, locale: settings.store.locale });
    const roots = source.categories.filter((c) => !c.parent_id);
    const categoryTree = roots.map((root) => ({ ...root, children: source.categories.filter((c) => c.parent_id === root.id) }));
    const missing = error instanceof ApiError && error.status === 404;
    return { ...source, settings, ready: Boolean(data) || missing, missing, categoryTree };
  }, [data, error]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
