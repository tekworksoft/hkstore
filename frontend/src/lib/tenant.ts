import { useSyncExternalStore } from 'react';

const env = import.meta.env;
const PREVIEW_KEY = 'hk.previewStore';
const ACTIVE_KEY = 'hk.activeStore';

export const ROOT_DOMAIN = (env.VITE_PLATFORM_ROOT_DOMAIN ?? 'localhost').toLowerCase();
export const PLATFORM_URL = (env.VITE_PLATFORM_URL ?? 'http://localhost:5173').replace(/\/$/, '');
export const PLATFORM_NAME = env.VITE_PLATFORM_NAME ?? 'StoreKholo';

const platformHosts = new Set(
  (env.VITE_PLATFORM_HOSTS ?? `localhost,127.0.0.1,${ROOT_DOMAIN},www.${ROOT_DOMAIN},${safeHost(PLATFORM_URL)}`)
    .split(',')
    .map((h: string) => h.trim().toLowerCase())
    .filter(Boolean),
);

function safeHost(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function storage(kind: 'local' | 'session') {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function readPreview() {
  if (typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('store');
  const session = storage('session');
  if (param !== null) {
    if (param && /^[a-z0-9-]{3,40}$/.test(param)) session?.setItem(PREVIEW_KEY, param);
    else session?.removeItem(PREVIEW_KEY);
  }
  return session?.getItem(PREVIEW_KEY) ?? null;
}

const hostname = typeof window === 'undefined' ? 'localhost' : window.location.hostname.toLowerCase();
const pathSlug = typeof window === 'undefined' ? null : /^\/s\/([a-z0-9-]{3,40})(?:\/|$)/.exec(window.location.pathname)?.[1] ?? null;
const previewSlug = pathSlug ?? readPreview();

export const isDesignPreview = typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(window.location.search).has('preview');

export const STORE_BASE = pathSlug ? `/s/${pathSlug}` : '';

export function appPath(pathname = typeof window === 'undefined' ? '/' : window.location.pathname) {
  return STORE_BASE && pathname.startsWith(STORE_BASE) ? pathname.slice(STORE_BASE.length) || '/' : pathname;
}

export const tenant = {
  mode: (previewSlug || !platformHosts.has(hostname) ? 'store' : 'platform') as 'store' | 'platform',
  previewSlug,
  host: typeof window === 'undefined' ? '' : window.location.host.toLowerCase(),
};

export const isPlatform = tenant.mode === 'platform';

const listeners = new Set<() => void>();

export const activeStore = {
  get: () => storage('session')?.getItem(ACTIVE_KEY) ?? storage('local')?.getItem(ACTIVE_KEY) ?? null,
  set: (slug: string | null) => {
    if (slug === activeStore.get()) return;
    for (const s of [storage('session'), storage('local')]) {
      if (slug) s?.setItem(ACTIVE_KEY, slug);
      else s?.removeItem(ACTIVE_KEY);
    }
    listeners.forEach((l) => l());
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function storeKey() {
  return tenant.mode === 'store' ? tenant.previewSlug ?? tenant.host : `platform:${activeStore.get() ?? ''}`;
}

export function storeHeaders(): Record<string, string> {
  if (tenant.mode === 'store') return tenant.previewSlug ? { 'x-store-slug': tenant.previewSlug } : { 'x-store-host': tenant.host };
  const slug = activeStore.get();
  return slug ? { 'x-store-slug': slug } : {};
}

export function dashboardUrl(slug: string, path = '') {
  return `${PLATFORM_URL}/dashboard/${slug}${path ? `/${path.replace(/^\//, '')}` : ''}`;
}

export function exitPreview() {
  storage('session')?.removeItem(PREVIEW_KEY);
}

export function useActiveStore() {
  return useSyncExternalStore(activeStore.subscribe, activeStore.get, () => null);
}

export function storeAddressLabel(slug: string) {
  return storefrontUrl(slug || 'your-store').replace(/^https?:\/\//, '');
}

export function storefrontUrl(slug: string) {
  const template = env.VITE_STORE_URL_TEMPLATE as string | undefined;
  if (template) return template.replace('{slug}', slug).replace(/\/$/, '');
  const url = new URL(PLATFORM_URL);
  return `${url.protocol}//${slug}.${ROOT_DOMAIN}${url.port ? `:${url.port}` : ''}`;
}
