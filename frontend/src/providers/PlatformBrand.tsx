import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { IconName } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { useBrandColors, useFavicon } from '@/lib/brand';
import { isDesignPreview, PLATFORM_NAME, ROOT_DOMAIN } from '@/lib/tenant';
import { PREVIEW_MESSAGE } from '@/lib/homeLayout';
import { Plan } from '@/lib/types';

export interface LandingItem {
  icon?: IconName;
  title: string;
  body: string;
}

export interface PlatformSettings {
  landingLayout?: { key: string; hidden?: boolean }[];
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
  authEyebrow?: string;
  authTitle?: string;
  authHighlight?: string;
  authPoints?: string[];
  showAuthMock?: boolean;
  facebookUrl?: string;
  instagramUrl?: string;
  tiktokUrl?: string;
  youtubeUrl?: string;
  termsText?: string;
  privacyText?: string;
  graceDays?: number;
}

export interface PublicInfo {
  platform: PlatformSettings;
  plans: Plan[];
  rootDomain: string;
}

export const LANDING_DEFAULTS: Required<Omit<PlatformSettings, 'graceDays' | 'supportEmail' | 'phone' | 'whatsapp' | 'logoUrl' | 'faviconUrl' | 'announcement' | 'facebookUrl' | 'instagramUrl' | 'tiktokUrl' | 'youtubeUrl' | 'landingLayout'>> = {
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
  authEyebrow: '',
  authTitle: 'Your store,',
  authHighlight: 'live today.',
  authPoints: ['Your own store with a free address', 'Pay by bank transfer, Easypaisa or JazzCash', 'Order emails sent to you and your customers'],
  showAuthMock: true,
  termsText: `## Using the service
By creating an account or a store you agree to these terms. You must give correct information and keep your password safe. You are responsible for everything done with your account.

## Your store
You own your store, your products and your customer data. You must only sell products you are allowed to sell under the laws of Pakistan and the country you ship to, and you are responsible for your prices, delivery, returns and customer service.

## Plans and payments
Plans are paid in advance by bank transfer, Easypaisa or JazzCash. A store opens after we verify the payment. If a plan is not renewed, the store is paused; your data is kept so you can renew later. Payments are not refundable once the plan period has started, unless the law requires it.

## Acceptable use
Do not use the service for illegal, harmful, misleading or fake products, for spam, or to attack or overload our systems. We may pause or close stores that break these rules.

## Availability and liability
We work hard to keep the service online but cannot promise it will never be interrupted. As far as the law allows, we are not liable for indirect losses such as lost sales or profits.

## Changes
We may update these terms. We will tell you about important changes by email or in your dashboard.`,
  privacyText: `## What we collect
Your name, email address, phone number and the details you add to your store, such as products, orders and customers. We also keep basic technical logs to keep the service secure.

## How we use it
To run your account and store, send order and account emails, verify plan payments, prevent fraud and improve the service. We do not sell your personal data.

## Who we share it with
Only with services we need to run the platform, such as hosting, database and email delivery providers, and only for that purpose. We may share information when the law requires it.

## Shoppers
Store owners decide what they do with their customers' data and are responsible for it. Shoppers can contact the store directly about their data.

## Keeping your data safe
Passwords are encrypted, connections use HTTPS and only authorised people can access the systems.

## Your choices
You can update your details at any time and ask us to delete your account by contacting us.`,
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

let previewOverride: PlatformSettings | null = null;
const previewListeners = new Set<() => void>();

function subscribePreview(listener: () => void) {
  previewListeners.add(listener);
  return () => previewListeners.delete(listener);
}

function usePlatformPreviewListener() {
  useEffect(() => {
    if (!isDesignPreview) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const data = event.data as { type?: string; settings?: PlatformSettings } | null;
      if (data?.type !== PREVIEW_MESSAGE || !data.settings || typeof data.settings !== 'object') return;
      previewOverride = data.settings;
      previewListeners.forEach((l) => l());
    };
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ type: `${PREVIEW_MESSAGE}-ready` }, window.location.origin);
    return () => window.removeEventListener('message', onMessage);
  }, []);
}

export function usePlatformBrand() {
  const { data } = usePlatformInfo();
  const override = useSyncExternalStore(subscribePreview, () => previewOverride, () => null);
  return useMemo(() => withLandingDefaults(override ? { ...data?.platform, ...override } : data?.platform), [data, override]);
}

export function PlatformTheme() {
  usePlatformPreviewListener();
  const brand = usePlatformBrand();
  const { data, isError } = usePlatformInfo();
  useBrandColors(brand.primaryColor, brand.accentColor, Boolean(data) || isError);
  useFavicon(brand.faviconUrl);
  return null;
}
