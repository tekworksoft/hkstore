const CODES = [
  'US', 'CA', 'GB', 'IE', 'AU', 'NZ', 'DE', 'FR', 'NL', 'BE', 'LU', 'ES', 'PT', 'IT', 'AT', 'CH', 'DK', 'SE', 'NO', 'FI', 'PL', 'CZ',
  'HK', 'SG', 'JP', 'KR', 'TW', 'MY', 'TH', 'PH', 'ID', 'VN', 'IN', 'PK', 'BD', 'LK', 'AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'IL', 'TR',
  'ZA', 'NG', 'KE', 'EG', 'MA', 'BR', 'MX', 'AR', 'CL', 'CO', 'PE',
];

let cached: { code: string; name: string }[] | null = null;

export function countries() {
  if (cached) return cached;
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  cached = CODES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name));
  return cached;
}

export function countryName(code: string | null | undefined) {
  if (!code) return '';
  return countries().find((c) => c.code === code)?.name ?? code;
}
