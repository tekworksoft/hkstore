import { useQuery } from '@tanstack/react-query';
import { IconName } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { useBrandColors, useFavicon } from '@/lib/brand';
import { PLATFORM_NAME, ROOT_DOMAIN } from '@/lib/tenant';
import { Plan } from '@/lib/types';

export interface LandingItem {
  icon?: IconName;
  title: string;
  body: string;
}

export interface PlatformSettings {
  name?: string;
  tagline?: string;
  supportEmail?: string;
  phone?: string;
  whatsapp?: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  announcement?: string;
  heroBadge?: string;
  heroTitle?: string;
  heroHighlight?: string;
  heroText?: string;
  heroCta?: string;
  showMockup?: boolean;
  featuresEyebrow?: string;
  featuresTitle?: string;
  features?: LandingItem[];
  showFeatures?: boolean;
  stepsEyebrow?: string;
  stepsTitle?: string;
  steps?: LandingItem[];
  showSteps?: boolean;
  pricingEyebrow?: string;
  pricingTitle?: string;
  pricingText?: string;
  showPricing?: boolean;
  ctaTitle?: string;
  ctaText?: string;
  ctaButton?: string;
  showCta?: boolean;
  footerText?: string;
  graceDays?: number;
}

export interface PublicInfo {
  platform: PlatformSettings;
  plans: Plan[];
  rootDomain: string;
}

export const LANDING_DEFAULTS: Required<Omit<PlatformSettings, 'graceDays' | 'supportEmail' | 'phone' | 'whatsapp' | 'logoUrl' | 'faviconUrl' | 'announcement'>> = {
  name: PLATFORM_NAME,
  tagline: 'Apna online store kholo, minutes mein.',
  primaryColor: '#6d3bff',
  accentColor: '#ff3d8b',
  heroBadge: 'Online stores for Pakistan and beyond',
  heroTitle: 'Your online store,',
  heroHighlight: 'live today.',
  heroText: 'Create a store, add your products and start taking orders. Pay for your plan with bank transfer, Easypaisa or JazzCash.',
  heroCta: 'Create store',
  showMockup: true,
  featuresEyebrow: 'Everything included',
  featuresTitle: 'Run your whole store from one dashboard',
  features: [
    { icon: 'tag', title: 'Products and stock', body: 'Variants, images, collections, CSV import and low-stock alerts.' },
    { icon: 'box', title: 'Orders and shipping', body: 'Cash on delivery, order tracking, refunds and customer emails.' },
    { icon: 'sparkle', title: 'Your brand', body: 'Your logo, colours, homepage, menus and policies, all editable.' },
    { icon: 'globe', title: 'Your own domain', body: `Free yourname.${ROOT_DOMAIN} address, or connect a domain you own.` },
    { icon: 'users', title: 'Customers and staff', body: 'Customer accounts, groups, discounts and staff access.' },
    { icon: 'chart', title: 'Reports', body: 'Sales, best sellers and conversion at a glance.' },
  ],
  showFeatures: true,
  stepsEyebrow: 'How it works',
  stepsTitle: 'Open your store in four steps',
  steps: [
    { title: 'Create your account', body: 'Sign up and pick a name and address for your store.' },
    { title: 'Choose a plan and pay', body: 'Send the amount by bank transfer, Easypaisa or JazzCash and upload the receipt.' },
    { title: 'We verify', body: 'Our team checks your payment and opens your store, usually within a few hours.' },
    { title: 'Start selling', body: 'Add products, set your logo and connect your own domain.' },
  ],
  showSteps: true,
  pricingEyebrow: 'Pricing',
  pricingTitle: 'Simple plans, no hidden fees',
  pricingText: '',
  showPricing: true,
  ctaTitle: 'Ready to open your store?',
  ctaText: 'It takes two minutes to get started.',
  ctaButton: 'Start now',
  showCta: true,
  footerText: 'Online stores made simple.',
};

export type LandingSettings = typeof LANDING_DEFAULTS & PlatformSettings;

const filled = (value: unknown) => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0);

export function withLandingDefaults(settings: PlatformSettings | undefined): LandingSettings {
  const result: Record<string, unknown> = { ...LANDING_DEFAULTS };
  for (const [key, value] of Object.entries(settings ?? {})) if (filled(value)) result[key] = value;
  return result as unknown as LandingSettings;
}

export function usePlatformInfo() {
  return useQuery({ queryKey: ['platform', 'public'], queryFn: () => api<PublicInfo>('/platform/public'), staleTime: 5 * 60_000 });
}

export function usePlatformBrand() {
  const { data } = usePlatformInfo();
  return withLandingDefaults(data?.platform);
}

export function PlatformTheme() {
  const brand = usePlatformBrand();
  useBrandColors(brand.primaryColor, brand.accentColor);
  useFavicon(brand.faviconUrl);
  return null;
}
