import { useQuery } from '@tanstack/react-query';
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useBrandColors, useFavicon, useHeadingFont } from '@/lib/brand';
import { PREVIEW_MESSAGE } from '@/lib/homeLayout';
import { configureLocale } from '@/lib/format';
import { isDesignPreview, isPlatform, PLATFORM_NAME, storeKey, useActiveStore } from '@/lib/tenant';
import { Bootstrap, Category, StoreSettings } from '@/lib/types';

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

function useBranding(source: Bootstrap | undefined, ready: boolean) {
  const primary = source?.settings.store.primaryColor;
  useBrandColors(primary, primary ? (source?.settings.store as { accentColor?: string } | undefined)?.accentColor || primary : undefined, ready);
  useFavicon(source?.settings.store.faviconUrl);
  useHeadingFont(source?.settings.store.headingFont);
}


function usePreviewOverride() {
  const [override, setOverride] = useState<Partial<StoreSettings> | null>(null);
  useEffect(() => {
    if (!isDesignPreview) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const data = event.data as { type?: string; settings?: Partial<StoreSettings> } | null;
      if (data?.type === PREVIEW_MESSAGE && data.settings && typeof data.settings === 'object') setOverride(data.settings);
    };
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ type: `${PREVIEW_MESSAGE}-ready` }, window.location.origin);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  return override;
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
  const override = usePreviewOverride();
  const merged = useMemo<Bootstrap | undefined>(() => (data && override ? {
    ...data,
    settings: { ...data.settings, ...override, store: { ...data.settings.store, ...(override.store ?? {}) }, homepage: { ...data.settings.homepage, ...(override.homepage ?? {}) } },
  } : data), [data, override]);
  useBranding(isPlatform ? undefined : merged, !isPlatform && (Boolean(data) || Boolean(error)));

  const value = useMemo<StoreContextValue>(() => {
    const source = merged ?? FALLBACK;
    const settings = { ...FALLBACK.settings, ...source.settings };
    configureLocale({ currency: settings.store.currency, locale: settings.store.locale });
    const roots = source.categories.filter((c) => !c.parent_id);
    const categoryTree = roots.map((root) => ({ ...root, children: source.categories.filter((c) => c.parent_id === root.id) }));
    const missing = error instanceof ApiError && error.status === 404;
    return { ...source, settings, ready: Boolean(data) || missing, missing, categoryTree };
  }, [merged, data, error]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
