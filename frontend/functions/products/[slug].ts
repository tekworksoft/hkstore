interface Env {
  API_ORIGIN?: string;
}

interface Context {
  params: { slug: string };
  env: Env;
  request: Request;
  next: () => Promise<Response>;
}

const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const onRequestGet = async ({ params, env, request, next }: Context) => {
  const page = await next();
  const origin = env.API_ORIGIN ?? 'https://api.storekholo.pk';
  const host = (request.headers.get('x-store-host') ?? new URL(request.url).host).toLowerCase();
  let product: any;
  try {
    const res = await fetch(`${origin}/catalog/products/${encodeURIComponent(params.slug)}`, { headers: { 'x-store-host': host }, cf: { cacheTtl: 300, cacheEverything: true, cacheKey: `${host}/${params.slug}` } } as RequestInit);
    if (!res.ok) return page;
    product = await res.json();
  } catch {
    return page;
  }
  const url = new URL(`https://${host}${new URL(request.url).pathname}`);
  const title = String(product.seo_title || product.title);
  const description = (product.seo_description || product.description || '').slice(0, 170);
  const image = product.images?.[0]?.url ?? `${url.origin}/og-default.png`;
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description,
    image: (product.images ?? []).map((i: { url: string }) => i.url),
    brand: product.brand ? { '@type': 'Brand', name: product.brand } : undefined,
    offers: (product.variants ?? []).map((v: { sku: string; price: number; available: boolean }) => ({
      '@type': 'Offer',
      sku: v.sku,
      price: Number(v.price).toFixed(2),
      priceCurrency: product.currency ?? 'PKR',
      availability: v.available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      url: url.href,
    })),
  }).replace(/</g, '\\u003c');
  const tags = `<meta property="og:type" content="product"><meta property="og:url" content="${escape(url.href)}"><meta property="og:image" content="${escape(image)}"><link rel="canonical" href="${escape(url.origin + url.pathname)}"><script type="application/ld+json">${jsonLd}</script>`;
  return new HTMLRewriter()
    .on('title', { element: (e: any) => e.setInnerContent(title) })
    .on('meta[name="description"]', { element: (e: any) => e.setAttribute('content', description) })
    .on('meta[property="og:title"]', { element: (e: any) => e.setAttribute('content', title) })
    .on('meta[property="og:description"]', { element: (e: any) => e.setAttribute('content', description) })
    .on('meta[property="og:image"]', { element: (e: any) => e.remove() })
    .on('head', { element: (e: any) => e.append(tags, { html: true }) })
    .transform(page);
};
