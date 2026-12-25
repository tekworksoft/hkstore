const PAGES_HOST = 'storekholo.pages.dev';
const PASS_THROUGH = ['api.', 'www.'];

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (PASS_THROUGH.some((prefix) => url.hostname.startsWith(prefix))) return fetch(request);
    const storeHost = url.host;
    url.hostname = PAGES_HOST;
    const proxied = new Request(url, request);
    proxied.headers.set('x-store-host', storeHost);
    const response = await fetch(proxied);
    const headers = new Headers(response.headers);
    headers.delete('x-robots-tag');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};
