import { escapeHtml } from '../../common/utils/text';

export interface EmailBrand {
  name: string;
  siteUrl: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  supportEmail?: string | null;
  poweredBy?: string | null;
}

const HEX = /^#[0-9a-f]{6}$/i;
const safeColor = (value: string | null | undefined, fallback: string) => (value && HEX.test(value.trim()) ? value.trim() : fallback);
const safeUrl = (value: string | null | undefined) => (value && /^https?:\/\//i.test(value.trim()) ? value.trim() : null);

function tint(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function emailLayout(opts: { brand: EmailBrand; preheader: string; body: string }) {
  const { brand } = opts;
  const name = escapeHtml(brand.name);
  const primary = safeColor(brand.primaryColor, '#6d3bff');
  const accent = safeColor(brand.accentColor, '#ff3d8b');
  const soft = tint(primary, 0.9);
  const site = escapeHtml(brand.siteUrl);
  const logo = safeUrl(brand.logoUrl);
  const host = escapeHtml(brand.siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''));
  const support = brand.supportEmail ? escapeHtml(brand.supportEmail) : null;
  const header = logo
    ? `<a href="${site}"><img src="${escapeHtml(logo)}" alt="${name}" height="44" style="height:44px;width:auto;max-width:220px;border:0;display:inline-block"></a>`
    : `<a href="${site}" class="brand"><span class="mark">${escapeHtml(brand.name.trim().charAt(0).toUpperCase() || 'S')}</span>${name}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(opts.preheader)}</title>
<style>
body{margin:0;padding:0;background:#f3f4f9;color:#15172e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:${primary}}
.wrap{max-width:600px;margin:0 auto;padding:28px 16px 40px}
.top{text-align:center;padding:8px 0 22px}
.brand{display:inline-block;font-size:22px;font-weight:800;letter-spacing:-.02em;color:#15172e;text-decoration:none}
.mark{display:inline-block;width:34px;height:34px;line-height:34px;border-radius:11px;background:${primary};background-image:linear-gradient(135deg,${primary},${accent});color:#fff;font-size:17px;text-align:center;margin-right:10px;vertical-align:middle}
.card{background:#ffffff;border-radius:22px;overflow:hidden;border:1px solid #e7e8f2;box-shadow:0 12px 40px rgba(21,23,46,.06)}
.strip{height:6px;background:${primary};background-image:linear-gradient(90deg,${primary},${accent})}
.inner{padding:34px 32px 30px}
h1{font-weight:800;font-size:26px;line-height:1.25;letter-spacing:-.02em;margin:0 0 12px;color:#15172e}
h2{font-size:17px;margin:24px 0 10px;color:#15172e}
p{margin:0 0 14px;font-size:15px}
.lead{font-size:16px;color:#3d4060}
.muted{color:#6b6f8e}
.small{font-size:13px}
.center{text-align:center}
.pill{display:inline-block;padding:5px 12px;border-radius:999px;background:${soft};color:${primary};font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;margin-bottom:14px}
.btn{display:inline-block;background:${primary};background-image:linear-gradient(120deg,${primary},${accent});color:#ffffff !important;text-decoration:none;padding:14px 28px;border-radius:999px;font-weight:700;font-size:15px}
.btn-wrap{text-align:center;padding:10px 0 6px}
.panel{background:#f7f8fc;border:1px solid #eceef6;border-radius:16px;padding:16px 18px;margin:0 0 16px}
.panel p{margin:0 0 6px;font-size:14px}
.label{font-size:11px !important;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#8a8eac;margin:0 0 6px !important}
blockquote{margin:0 0 16px;padding:14px 18px;background:${soft};border-left:4px solid ${primary};border-radius:10px;font-size:15px}
table.items{width:100%;border-collapse:collapse;margin:6px 0 4px}
table.items th{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#8a8eac;text-align:left;padding:0 0 8px;border-bottom:1px solid #eceef6}
table.items td{padding:12px 0;border-bottom:1px solid #eceef6;font-size:14px;vertical-align:top}
table.items .r{text-align:right;white-space:nowrap}
table.items .q{text-align:center;color:#6b6f8e;width:48px}
table.summary{width:100%;border-collapse:collapse;margin:8px 0 18px}
table.summary td{padding:5px 0;font-size:14px;color:#3d4060}
table.summary td.r{text-align:right}
table.summary tr.total td{padding-top:12px;border-top:2px solid #15172e;font-size:17px;font-weight:800;color:#15172e}
table.steps{width:100%;border-collapse:collapse;margin:4px 0 22px}
table.steps td{text-align:center;font-size:11px;font-weight:700;color:#a3a7c2;padding:0 2px;width:25%}
table.steps .dot{display:block;height:6px;border-radius:999px;background:#e7e8f2;margin-bottom:8px}
table.steps td.done{color:${primary}}
table.steps td.done .dot{background:${primary};background-image:linear-gradient(90deg,${primary},${accent})}
ul.check{padding:0;margin:0 0 16px;list-style:none}
ul.check li{padding:7px 0 7px 30px;position:relative;font-size:15px;border-bottom:1px solid #f0f1f7}
ul.check li:before{content:'';position:absolute;left:4px;top:13px;width:12px;height:12px;border-radius:999px;background:${primary}}
.foot{font-size:12px;color:#8a8eac;text-align:center;padding:22px 12px 0;line-height:1.7}
.foot a{color:#6b6f8e}
.pre{display:none!important;max-height:0;overflow:hidden;mso-hide:all}
@media (max-width:520px){.inner{padding:26px 20px 22px}h1{font-size:22px}.btn{display:block;text-align:center}}
</style>
</head>
<body>
<span class="pre">${escapeHtml(opts.preheader)}</span>
<div class="wrap">
<div class="top">${header}</div>
<div class="card"><div class="strip"></div><div class="inner">${opts.body}</div></div>
<div class="foot">
<strong>${name}</strong> · <a href="${site}">${host}</a>${support ? ` · <a href="mailto:${support}">${support}</a>` : ''}<br>
You are receiving this email because of activity on your account or order.${brand.poweredBy ? `<br>Powered by ${escapeHtml(brand.poweredBy)}` : ''}
</div>
</div>
</body>
</html>`;
}

export function itemsTable(items: { title: string; variantTitle?: string | null; quantity: number; total: string }[]) {
  const rows = items
    .map(
      (i) =>
        `<tr><td><strong>${escapeHtml(i.title)}</strong>${i.variantTitle && i.variantTitle !== 'Default' ? `<br><span style="color:#6b6f8e;font-size:13px">${escapeHtml(i.variantTitle)}</span>` : ''}</td><td class="q">× ${i.quantity}</td><td class="r">${escapeHtml(i.total)}</td></tr>`,
    )
    .join('');
  return `<table class="items" role="presentation"><tr><th>Item</th><th class="q">Qty</th><th class="r">Price</th></tr>${rows}</table>`;
}

export function summaryTable(lines: { label: string; value: string; total?: boolean }[]) {
  const rows = lines.map((l) => `<tr${l.total ? ' class="total"' : ''}><td>${escapeHtml(l.label)}</td><td class="r">${escapeHtml(l.value)}</td></tr>`).join('');
  return `<table class="summary" role="presentation">${rows}</table>`;
}

export function addressBlock(address: Record<string, unknown> | null | undefined) {
  if (!address) return '';
  const parts = [
    address.fullName,
    address.line1,
    address.line2,
    [address.city, address.region, address.postalCode].filter(Boolean).join(', '),
    address.country,
    address.phone,
  ].filter((p) => typeof p === 'string' && p.trim());
  return `<p>${parts.map((p) => escapeHtml(p)).join('<br>')}</p>`;
}

const PROGRESS = ['Placed', 'Confirmed', 'Shipped', 'Delivered'];
const PROGRESS_INDEX: Record<string, number> = { pending: 0, confirmed: 1, processing: 1, shipped: 2, delivered: 3 };

export function orderProgress(status: string) {
  const at = PROGRESS_INDEX[status];
  if (at === undefined) return '';
  return `<table class="steps" role="presentation"><tr>${PROGRESS.map((label, i) => `<td class="${i <= at ? 'done' : ''}"><span class="dot"></span>${label}</td>`).join('')}</tr></table>`;
}
