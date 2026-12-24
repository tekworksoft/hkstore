import { useLocation } from 'react-router';
import { useStore } from '@/providers/StoreProvider';

const SITE_URL = (import.meta.env.VITE_SITE_URL ?? 'https://storekholo.pk').replace(/\/$/, '');

interface SeoProps {
  title?: string;
  description?: string | null;
  image?: string | null;
  type?: 'website' | 'product' | 'article';
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

export function Seo({ title, description, image, type = 'website', noindex, jsonLd }: SeoProps) {
  const { settings } = useStore();
  const { pathname } = useLocation();
  const seo = settings.seo;
  const fullTitle = title ? seo.titleTemplate.replace('%s', title) : seo.title;
  const desc = (description || seo.description || '').slice(0, 170);
  const canonical = `${SITE_URL}${pathname === '/' ? '' : pathname}`;
  const og = image || seo.ogImage;
  const ogUrl = og?.startsWith('http') ? og : `${SITE_URL}${og}`;

  return (
    <>
      <title>{fullTitle}</title>
      <meta name="description" content={desc} />
      <link rel="canonical" href={canonical} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={desc} />
      <meta property="og:type" content={type} />
      <meta property="og:url" content={canonical} />
      {og && <meta property="og:image" content={ogUrl} />}
      {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
    </>
  );
}

export const siteUrl = SITE_URL;
