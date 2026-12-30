export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export interface ImageRef {
  url: string;
  alt: string;
  width?: number | null;
  height?: number | null;
}

export interface ProductCard {
  id: string;
  slug: string;
  title: string;
  brand: string | null;
  price: number;
  compare_at_price: number | null;
  rating_avg: number;
  rating_count: number;
  tags: string[];
  is_featured: boolean;
  is_bestseller: boolean;
  is_new: boolean;
  images: ImageRef[];
  in_stock: boolean;
  variant_count: number;
  min_price: number;
  max_price: number;
  default_variant_id: string | null;
}

export interface Variant {
  id: string;
  sku: string;
  title: string;
  options: Record<string, string>;
  price: number;
  compare_at_price: number | null;
  available: boolean;
  max_quantity: number;
}

export interface CategoryRef {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
}

export interface ProductDetail {
  id: string;
  slug: string;
  title: string;
  description: string;
  brand: string | null;
  price: number;
  compare_at_price: number | null;
  tags: string[];
  option_names: string[];
  rating_avg: number;
  rating_count: number;
  seo_title: string | null;
  seo_description: string | null;
  category: CategoryRef | null;
  parent_category: CategoryRef | null;
  images: (ImageRef & { id: string })[];
  variants: Variant[];
  collections: { id: string; title: string; slug: string }[];
  related: ProductCard[];
}

export interface Category extends CategoryRef {
  description: string | null;
  image_url: string | null;
  product_count: number;
}

export interface Collection {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  cover_url: string | null;
  is_featured: boolean;
  product_count: number;
}

export interface NavLink {
  label: string;
  href: string;
}

export interface StoreSettings {
  store: { name: string; tagline: string; email: string; supportEmail: string; phone?: string; address?: string; currency: string; locale: string; country: string; social?: Record<string, string>; logoUrl?: string; faviconUrl?: string; primaryColor?: string; headingFont?: string };
  homepage: { heroEyebrow: string; heroTitle: string; heroSubtitle: string; heroCtaLabel: string; heroCtaLink: string; sections: string[]; layout?: { key: string; hidden?: boolean }[]; values: { title: string; body: string }[] };
  navigation: { main: NavLink[]; footer: { title: string; links: NavLink[] }[] };
  seo: { title: string; titleTemplate: string; description: string; ogImage: string };
  content: { about: string; faq: { q: string; a: string }[] };
  policies: Record<string, { title: string; body: string }>;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  link_url: string | null;
  cta_label: string | null;
  placement: string;
  theme: string;
}

export interface Bootstrap {
  store?: { id: string; slug: string; name: string; status: StoreStatus };
  settings: StoreSettings;
  banners: Banner[];
  categories: Category[];
  collections: Collection[];
}

export interface CartLine {
  variantId: string;
  productId: string;
  slug: string;
  title: string;
  variantTitle: string;
  sku: string;
  image: string | null;
  unitPrice: number;
  compareAtPrice: number | null;
  quantity: number;
  lineTotal: number;
  stock: number;
  available: boolean;
  issue: string | null;
}

export interface ShippingOption {
  id: string;
  name: string;
  description: string | null;
  minDays: number;
  maxDays: number;
  cost: number;
}

export interface Cart {
  id: string | null;
  token: string | null;
  currency: string;
  lines: CartLine[];
  itemCount: number;
  subtotal: number;
  groupDiscount: number;
  codeDiscount: number;
  discountTotal: number;
  shippingTotal: number;
  taxTotal: number;
  total: number;
  discount: { code: string; valid: boolean; message: string } | null;
  shippingMethod: ShippingOption | null;
  shippingOptions: ShippingOption[];
  issues: string[];
}

export interface Address {
  id?: string;
  label?: string | null;
  fullName: string;
  line1: string;
  line2?: string | null;
  city: string;
  region?: string | null;
  postalCode?: string | null;
  country: string;
  phone?: string | null;
  isDefault?: boolean;
}

export interface OrderItem {
  id: string;
  product_id: string | null;
  title: string;
  variant_title: string | null;
  sku: string | null;
  image_url: string | null;
  unit_price: number;
  quantity: number;
  total: number;
}

export interface OrderView {
  id: string;
  number: number;
  email: string;
  status: string;
  payment_status: string;
  fulfillment_status: string;
  currency: string;
  subtotal: number;
  discount_total: number;
  shipping_total: number;
  tax_total: number;
  total: number;
  refunded_total: number;
  discount_code: string | null;
  shipping_method_name: string | null;
  shipping_address: Address;
  payment_provider: string;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  access_token: string;
  placed_at: string;
  items: OrderItem[];
  events: { type: string; message: string; created_at: string }[];
  payment_method?: string | null;
  paymentMethodLabel?: string | null;
  paymentAccounts?: PaymentAccount[];
  receipt_status?: 'none' | 'submitted' | 'approved' | 'rejected';
  receipt_reference?: string | null;
  receipt_note?: string | null;
  receipt_uploaded_at?: string | null;
}

export interface PaymentAccount {
  id: string;
  type: 'bank' | 'easypaisa' | 'jazzcash';
  title?: string;
  accountName?: string;
  accountNumber?: string;
  iban?: string;
  bank?: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  role: 'customer' | 'staff' | 'admin';
  platform_role: 'user' | 'super_admin';
  status: string;
  marketing_opt_in: boolean;
  group_name: string | null;
  group_discount: number | null;
  created_at: string;
  stores: { id: string; slug: string; name: string; status: StoreStatus; role: 'owner' | 'staff'; is_owner?: boolean; permissions?: string[] | null }[];
}

export type StoreStatus = 'pending_payment' | 'pending_review' | 'active' | 'suspended' | 'cancelled';

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  duration_days: number;
  max_products: number | null;
  max_staff: number | null;
  custom_domain: boolean;
  is_trial?: boolean;
  features: string[];
}

export interface PaymentMethod {
  id: string;
  type: 'bank' | 'easypaisa' | 'jazzcash' | 'other';
  title: string;
  accountName?: string;
  accountNumber?: string;
  iban?: string;
  bank?: string;
  qrUrl?: string;
  note?: string;
}

export interface OwnedStore {
  id: string;
  slug: string;
  name: string;
  status: StoreStatus;
  current_period_end: string | null;
  custom_domain: string | null;
  domain_status: string;
  role: 'owner' | 'staff';
  plan_name: string | null;
  product_count: number;
  order_count: number;
  storefrontUrl: string;
  dashboardUrl: string;
}
