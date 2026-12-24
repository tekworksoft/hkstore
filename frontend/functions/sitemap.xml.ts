interface Env {
  API_ORIGIN?: string;
}

export const onRequestGet = async ({ env }: { env: Env }) => {
  const origin = env.API_ORIGIN ?? 'https://api.storekholo.pk';
  const upstream = await fetch(`${origin}/sitemap.xml`, { cf: { cacheTtl: 3600, cacheEverything: true } } as RequestInit);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
};
