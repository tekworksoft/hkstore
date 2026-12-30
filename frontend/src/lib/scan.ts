export function codeFromScan(raw: string) {
  const text = raw.trim();
  const product = /\/products\/([^/?#]+)/.exec(text);
  if (/^https?:\/\//i.test(text) && product) return { slug: decodeURIComponent(product[1]!) };
  return { code: text };
}
