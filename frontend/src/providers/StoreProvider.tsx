import { useQuery } from '@tanstack/react-query';
import { createContext, ReactNode, useContext, useMemo } from 'react';
import { api } from '@/lib/api';
import { configureLocale } from '@/lib/format';
import { Bootstrap, Category } from '@/lib/types';

interface StoreContextValue extends Bootstrap {
  ready: boolean;
  categoryTree: (Category & { children: Category[] })[];
}

const FALLBACK: Bootstrap = {
  settings: {
    store: { name: 'Halkon', tagline: 'Made to be kept.', email: '', supportEmail: '', currency: 'USD', locale: 'en-US', country: 'US' },
    homepage: { heroEyebrow: '', heroTitle: 'Objects of quiet confidence.', heroSubtitle: '', heroCtaLabel: 'Shop now', heroCtaLink: '/shop', sections: ['featured', 'collections', 'new', 'bestsellers', 'values'], values: [] },
    navigation: { main: [{ label: 'Shop all', href: '/shop' }], footer: [] },
    seo: { title: 'Halkon', titleTemplate: '%s · Halkon', description: '', ogImage: '/og-default.png' },
    content: { about: '', faq: [] },
    policies: {},
  },
  banners: [],
  categories: [],
  collections: [],
};

const StoreContext = createContext<StoreContextValue>({ ...FALLBACK, ready: false, categoryTree: [] });

export function StoreProvider({ children }: { children: ReactNode }) {
  const { data } = useQuery({
    queryKey: ['bootstrap'],
    queryFn: () => api<Bootstrap>('/store/bootstrap'),
    staleTime: 5 * 60_000,
  });

  const value = useMemo<StoreContextValue>(() => {
    const source = data ?? FALLBACK;
    const settings = { ...FALLBACK.settings, ...source.settings };
    configureLocale({ currency: settings.store.currency, locale: settings.store.locale });
    const roots = source.categories.filter((c) => !c.parent_id);
    const categoryTree = roots.map((root) => ({ ...root, children: source.categories.filter((c) => c.parent_id === root.id) }));
    return { ...source, settings, ready: Boolean(data), categoryTree };
  }, [data]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
