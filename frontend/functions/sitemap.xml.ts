interface Env {
  API_ORIGIN?: string;
}

export const onRequestGet = async ({ env, request }: { env: Env; request: Request }) => {
  const origin = env.API_ORIGIN ?? 'https://api.storekholo.pk';
  const host = (request.headers.get('x-store-host') ?? new URL(request.url).host).toLowerCase();
  const upstream = await fetch(`${origin}/sitemap.xml`, { headers: { 'x-store-host': host }, cf: { cacheTtl: 3600, cacheEverything: true, cacheKey: `${host}/sitemap` } } as RequestInit);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
};
