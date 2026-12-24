export function defaultStoreSettings(name: string, currency: string, email: string) {
  return {
    store: {
      name,
      tagline: 'Quality products, delivered to your door.',
      email,
      supportEmail: email,
      phone: '',
      address: '',
      currency,
      locale: currency === 'PKR' ? 'en-PK' : 'en-US',
      country: currency === 'PKR' ? 'PK' : 'US',
      logoUrl: '',
      faviconUrl: '',
      primaryColor: '',
      social: { instagram: '', facebook: '', whatsapp: '' },
    },
    homepage: {
      heroEyebrow: 'New collection',
      heroTitle: `Welcome to ${name}.`,
      heroSubtitle: 'Discover our latest products, chosen with care and delivered fast.',
      heroCtaLabel: 'Shop now',
      heroCtaLink: '/shop',
      sections: ['featured', 'collections', 'new', 'bestsellers', 'values'],
      values: [
        { title: 'Fast delivery', body: 'Orders are packed quickly and shipped with tracking.' },
        { title: 'Easy returns', body: 'Changed your mind? Return unused items within 14 days.' },
        { title: 'Secure checkout', body: 'Pay with confidence using cash on delivery or a trusted method.' },
      ],
    },
    navigation: {
      main: [
        { label: 'Shop all', href: '/shop' },
        { label: 'New arrivals', href: '/shop?sort=newest' },
        { label: 'Sale', href: '/shop?onSale=true' },
      ],
      footer: [
        { title: 'Shop', links: [{ label: 'All products', href: '/shop' }, { label: 'Sale', href: '/shop?onSale=true' }] },
        { title: 'Help', links: [{ label: 'Track an order', href: '/track' }, { label: 'Contact', href: '/contact' }, { label: 'FAQ', href: '/faq' }, { label: 'Returns', href: '/policies/returns' }] },
        { title: name, links: [{ label: 'About', href: '/about' }, { label: 'Privacy', href: '/policies/privacy' }, { label: 'Terms', href: '/policies/terms' }] },
      ],
    },
    seo: { title: name, titleTemplate: `%s · ${name}`, description: `Shop online at ${name}.`, ogImage: '' },
    content: {
      about: `${name} is an online store. Tell your customers your story here: who you are, what you sell and why they will love it.`,
      faq: [
        { q: 'How long does delivery take?', a: 'Most orders arrive within 3–5 working days.' },
        { q: 'Can I pay on delivery?', a: 'Yes. Cash on delivery is available at checkout.' },
        { q: 'How do I track my order?', a: 'Use the Track an order page with your order number and email.' },
      ],
    },
    policies: {
      privacy: { title: 'Privacy policy', body: `${name} only collects the information needed to process your orders and support requests. We never sell your personal data.` },
      terms: { title: 'Terms and conditions', body: `By placing an order with ${name} you agree to these terms. Prices and availability may change without notice.` },
      returns: { title: 'Return and refund policy', body: 'Unused items in original packaging can be returned within 14 days of delivery. Contact us with your order number to start a return.' },
      shipping: { title: 'Shipping policy', body: 'Orders are processed within 1–2 working days and shipped with tracking. Delivery times depend on your location.' },
    },
    checkout: { guestCheckout: true, lowStockAlertEmail: email },
  } as Record<string, Record<string, unknown>>;
}

export const PRIVATE_SETTINGS = new Set(['checkout']);
