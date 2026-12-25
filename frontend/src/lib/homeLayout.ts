export const PREVIEW_MESSAGE = 'hk-design-preview';

export interface LayoutItem {
  key: string;
  hidden?: boolean;
}

export const HOME_SECTIONS: Record<string, { label: string; description: string }> = {
  categories: { label: 'Shop by category', description: 'Round tiles for your main categories' },
  marquee: { label: 'Moving tagline strip', description: 'Your values and tagline scrolling across' },
  featured: { label: 'Featured products', description: 'Products you mark as featured' },
  collections: { label: 'Collections', description: 'Up to 3 featured collections' },
  new: { label: 'New arrivals', description: 'Your newest products' },
  bestsellers: { label: 'Best sellers', description: 'Products that sell the most' },
  values: { label: 'Why shop with us', description: 'Your promises to customers' },
  promo: { label: 'Offer band', description: 'Your offer banner or a sign-up invite' },
};

export const DEFAULT_LAYOUT: LayoutItem[] = ['categories', 'marquee', 'featured', 'collections', 'new', 'bestsellers', 'values', 'promo'].map((key) => ({ key }));

export function resolveLayout(home: { layout?: LayoutItem[]; sections?: string[] } | undefined): LayoutItem[] {
  const known = Object.keys(HOME_SECTIONS);
  if (home?.layout?.length) {
    const seen = new Set<string>();
    const items = home.layout.filter((i) => known.includes(i.key) && !seen.has(i.key) && seen.add(i.key));
    for (const key of known) if (!seen.has(key)) items.push({ key, hidden: true });
    return items;
  }
  const middle = (home?.sections?.length ? home.sections : ['featured', 'collections', 'new', 'bestsellers', 'values']).filter((k) => known.includes(k) && !['categories', 'marquee', 'promo'].includes(k));
  const unique = [...new Set(middle)];
  const items: LayoutItem[] = [{ key: 'categories' }, { key: 'marquee' }, ...unique.map((key) => ({ key })), { key: 'promo' }];
  for (const key of known) if (!items.some((i) => i.key === key)) items.push({ key, hidden: true });
  return items;
}

export function visibleSections(layout: LayoutItem[]) {
  return layout.filter((i) => !i.hidden).map((i) => i.key);
}

export function moveItem<T>(list: T[], from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= list.length || to > list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to > from ? to - 1 : to, 0, item!);
  return next;
}

export const LANDING_SECTIONS: Record<string, { label: string; description: string; flag?: string }> = {
  features: { label: 'Features', description: 'What the platform includes', flag: 'showFeatures' },
  kits: { label: 'Starter kits', description: 'Ready-made stores by business type' },
  compare: { label: 'Selling in DMs vs a store', description: 'Side by side comparison' },
  steps: { label: 'How it works', description: 'The steps to open a store', flag: 'showSteps' },
  pricing: { label: 'Pricing', description: 'Your plans and prices', flag: 'showPricing' },
  services: { label: 'Done-for-you services', description: 'Paid help from your team' },
  trust: { label: 'Safe and made for Pakistan', description: 'Trust and payment promises' },
  cta: { label: 'Final call to action', description: 'Big button at the end', flag: 'showCta' },
};

export function resolveLanding(settings: { landingLayout?: LayoutItem[] } & Record<string, unknown>): LayoutItem[] {
  const known = Object.keys(LANDING_SECTIONS);
  const seen = new Set<string>();
  const base = (settings.landingLayout?.length ? settings.landingLayout : known.map((key): LayoutItem => ({ key })))
    .filter((i) => known.includes(i.key) && !seen.has(i.key) && seen.add(i.key))
    .map((i) => {
      const flag = LANDING_SECTIONS[i.key]!.flag;
      return { key: i.key, hidden: Boolean(i.hidden) || (flag ? settings[flag] === false : false) };
    });
  for (const key of known) if (!seen.has(key)) base.push({ key, hidden: true });
  return base;
}

export function landingFlags(layout: LayoutItem[]) {
  const flags: Record<string, boolean> = {};
  for (const item of layout) {
    const flag = LANDING_SECTIONS[item.key]?.flag;
    if (flag) flags[flag] = !item.hidden;
  }
  return flags;
}
