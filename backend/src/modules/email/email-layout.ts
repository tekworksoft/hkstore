import { escapeHtml } from '../../common/utils/text';

export function emailLayout(opts: { storeName: string; siteUrl: string; preheader: string; body: string; footer: string }) {
  const name = escapeHtml(opts.storeName);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(opts.preheader)}</title>
<style>
body{margin:0;background:#f4f1ec;color:#16181c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;line-height:1.6}
.wrap{max-width:560px;margin:0 auto;padding:32px 20px}
.card{background:#ffffff;border-radius:14px;padding:32px;border:1px solid #e6e0d6}
.brand{font-family:Georgia,'Times New Roman',serif;font-size:22px;letter-spacing:.18em;text-transform:uppercase;color:#16181c;text-decoration:none}
h1{font-family:Georgia,'Times New Roman',serif;font-weight:500;font-size:26px;line-height:1.25;margin:0 0 16px}
p{margin:0 0 14px}
.btn{display:inline-block;background:#16181c;color:#f4f1ec !important;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600}
blockquote{margin:0 0 14px;padding:12px 16px;background:#f4f1ec;border-left:3px solid #b5523b;border-radius:6px}
table.items{width:100%;border-collapse:collapse;margin:8px 0 16px}
table.items td{padding:8px 0;border-bottom:1px solid #eee7dc;font-size:14px}
table.items td.r{text-align:right;white-space:nowrap}
.foot{font-size:12px;color:#6b6760;text-align:center;padding-top:20px}
.pre{display:none;max-height:0;overflow:hidden}
</style>
</head>
<body>
<span class="pre">${escapeHtml(opts.preheader)}</span>
<div class="wrap">
<p style="text-align:center;margin-bottom:24px"><a class="brand" href="${escapeHtml(opts.siteUrl)}">${name}</a></p>
<div class="card">${opts.body}</div>
<p class="foot">${escapeHtml(opts.footer)}</p>
</div>
</body>
</html>`;
}

export function itemsTable(items: { title: string; variantTitle?: string | null; quantity: number; total: string }[]) {
  const rows = items
    .map((i) => `<tr><td>${escapeHtml(i.title)}${i.variantTitle && i.variantTitle !== 'Default' ? ` <span style="color:#6b6760">· ${escapeHtml(i.variantTitle)}</span>` : ''} × ${i.quantity}</td><td class="r">${escapeHtml(i.total)}</td></tr>`)
    .join('');
  return `<table class="items" role="presentation">${rows}</table>`;
}
