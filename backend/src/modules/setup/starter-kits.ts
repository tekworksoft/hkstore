export interface KitVariant {
  sku: string;
  title?: string;
  options?: Record<string, string>;
  price?: number;
  stock: number;
}

export interface KitProduct {
  title: string;
  category: string;
  brand?: string;
  price: number;
  compareAtPrice?: number;
  description: string;
  tags: string[];
  featured?: boolean;
  bestseller?: boolean;
  optionNames?: string[];
  variants: KitVariant[];
}

export interface KitCategory {
  name: string;
  children?: string[];
}

export interface KitShipping {
  name: string;
  description: string;
  rate: number;
  freeOver: number | null;
  minDays: number;
  maxDays: number;
}

export interface StarterKit {
  id: string;
  label: string;
  description: string;
  tagline: string;
  hero: { eyebrow: string; title: string; subtitle: string; cta: string };
  values: { title: string; body: string }[];
  categories: KitCategory[];
  products: KitProduct[];
  shipping: KitShipping[];
}

const PK_SHIPPING = (freeOver: number): KitShipping[] => [
  { name: 'Standard delivery', description: `Courier delivery anywhere in Pakistan. Free on orders over Rs ${freeOver.toLocaleString('en-PK')}.`, rate: 250, freeOver, minDays: 2, maxDays: 4 },
  { name: 'Express delivery', description: 'Priority courier to major cities in 1 to 2 working days.', rate: 450, freeOver: null, minDays: 1, maxDays: 2 },
  { name: 'Pick up from store', description: 'Collect your order from our shop. We will message you when it is ready.', rate: 0, freeOver: null, minDays: 0, maxDays: 1 },
];

export const STARTER_KITS: StarterKit[] = [
  {
    id: 'groceries',
    label: 'Groceries and kirana',
    description: 'Rice, flour, oil, tea, spices and daily essentials.',
    tagline: 'Fresh groceries and daily essentials, delivered.',
    hero: { eyebrow: 'Monthly ration made easy', title: 'Your kirana store, now online.', subtitle: 'Rice, atta, oil, tea and spices at fair prices, delivered to your door.', cta: 'Shop groceries' },
    values: [
      { title: 'Fair prices', body: 'Market rates on everyday essentials, with offers every week.' },
      { title: 'Fast delivery', body: 'Same-day or next-day delivery in the city.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Rice and grains', children: ['Rice', 'Daal and lentils'] },
      { name: 'Flour and baking' },
      { name: 'Oil and ghee' },
      { name: 'Tea and beverages' },
      { name: 'Spices and masala' },
      { name: 'Snacks' },
    ],
    products: [
      { title: 'Super Kernel Basmati Rice', category: 'Rice', brand: 'Guard', price: 1150, compareAtPrice: 1300, description: 'Long-grain aged basmati rice with a rich aroma. Cooks fluffy and separate, perfect for biryani and pulao.', tags: ['rice', 'basmati', 'chawal'], featured: true, bestseller: true, optionNames: ['Size'], variants: [
        { sku: 'RICE-BAS-1KG', title: '1 kg', options: { Size: '1 kg' }, price: 1150, stock: 40 },
        { sku: 'RICE-BAS-5KG', title: '5 kg', options: { Size: '5 kg' }, price: 5400, stock: 25 },
      ] },
      { title: 'Chakki Atta', category: 'Flour and baking', brand: 'Sunridge', price: 1350, description: 'Stone-ground whole wheat flour for soft rotis and parathas.', tags: ['atta', 'flour', 'roti'], featured: true, optionNames: ['Size'], variants: [
        { sku: 'ATTA-CHK-5KG', title: '5 kg', options: { Size: '5 kg' }, price: 1350, stock: 30 },
        { sku: 'ATTA-CHK-10KG', title: '10 kg', options: { Size: '10 kg' }, price: 2650, stock: 15 },
      ] },
      { title: 'Cooking Oil 1 Litre Pouch', category: 'Oil and ghee', brand: 'Dalda', price: 620, description: 'Fortified cooking oil with vitamins A and D, light and good for frying and daily cooking.', tags: ['oil', 'cooking oil'], bestseller: true, variants: [{ sku: 'OIL-DAL-1L', stock: 60 }] },
      { title: 'Danedar Black Tea', category: 'Tea and beverages', brand: 'Tapal', price: 450, description: 'Strong black tea with bold colour and taste, great for doodh patti.', tags: ['tea', 'chai'], featured: true, optionNames: ['Weight'], variants: [
        { sku: 'TEA-TAP-190G', title: '190 g', options: { Weight: '190 g' }, price: 450, stock: 50 },
        { sku: 'TEA-TAP-430G', title: '430 g', options: { Weight: '430 g' }, price: 980, stock: 30 },
      ] },
      { title: 'Masoor Daal', category: 'Daal and lentils', price: 340, description: 'Clean, sorted red lentils that cook quickly.', tags: ['daal', 'lentils'], variants: [{ sku: 'DAAL-MAS-1KG', title: '1 kg', stock: 35 }] },
      { title: 'Biryani Masala', category: 'Spices and masala', brand: 'Shan', price: 140, description: 'Ready spice mix for perfect biryani every time.', tags: ['masala', 'spices', 'biryani'], variants: [{ sku: 'MSL-BIR-60G', title: '60 g', stock: 80 }] },
    ],
    shipping: [
      { name: 'Same-day delivery in the city', description: 'Order before 2 pm for same-day delivery within the city.', rate: 150, freeOver: 3000, minDays: 0, maxDays: 1 },
      ...PK_SHIPPING(5000),
    ],
  },
  {
    id: 'fashion',
    label: 'Clothing and fashion',
    description: 'Lawn, kurtas, shalwar kameez, dupattas and accessories.',
    tagline: 'Everyday style, made to feel good.',
    hero: { eyebrow: 'New season', title: 'Style that feels like you.', subtitle: 'Lawn, kurtas and ready-to-wear for every occasion.', cta: 'Shop the collection' },
    values: [
      { title: 'Easy exchanges', body: 'Wrong size? Exchange within 7 days.' },
      { title: 'Quality fabric', body: 'Soft, breathable fabrics chosen for our weather.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Women', children: ['Lawn', 'Kurtas', 'Dupattas'] },
      { name: 'Men', children: ['Shalwar kameez', 'Kurtas for men'] },
      { name: 'Accessories' },
    ],
    products: [
      { title: 'Printed Lawn 3-Piece Suit', category: 'Lawn', price: 4500, compareAtPrice: 5500, description: 'Unstitched printed lawn shirt, dyed trouser and chiffon dupatta.', tags: ['lawn', 'unstitched', 'summer'], featured: true, bestseller: true, optionNames: ['Colour'], variants: [
        { sku: 'LAWN-3PC-BLU', title: 'Blue', options: { Colour: 'Blue' }, stock: 15 },
        { sku: 'LAWN-3PC-PNK', title: 'Pink', options: { Colour: 'Pink' }, stock: 12 },
      ] },
      { title: 'Embroidered Cotton Kurta', category: 'Kurtas', price: 2800, description: 'Ready-to-wear cotton kurta with neckline embroidery.', tags: ['kurta', 'pret', 'cotton'], featured: true, optionNames: ['Size'], variants: [
        { sku: 'KRT-EMB-S', title: 'S', options: { Size: 'S' }, stock: 8 },
        { sku: 'KRT-EMB-M', title: 'M', options: { Size: 'M' }, stock: 10 },
        { sku: 'KRT-EMB-L', title: 'L', options: { Size: 'L' }, stock: 8 },
      ] },
      { title: 'Chiffon Dupatta', category: 'Dupattas', price: 1200, description: 'Lightweight chiffon dupatta with a soft finish.', tags: ['dupatta', 'chiffon'], variants: [{ sku: 'DUP-CHF-01', stock: 25 }] },
      { title: "Men's Wash and Wear Shalwar Kameez", category: 'Shalwar kameez', price: 3900, description: 'Easy-care wash and wear fabric that stays crisp all day.', tags: ['shalwar kameez', 'men'], bestseller: true, optionNames: ['Size'], variants: [
        { sku: 'SK-WW-M', title: 'M', options: { Size: 'M' }, stock: 10 },
        { sku: 'SK-WW-L', title: 'L', options: { Size: 'L' }, stock: 10 },
        { sku: 'SK-WW-XL', title: 'XL', options: { Size: 'XL' }, stock: 6 },
      ] },
      { title: 'Leather Khussa', category: 'Accessories', price: 2200, description: 'Handmade leather khussa with traditional embroidery.', tags: ['khussa', 'shoes'], optionNames: ['Size'], variants: [
        { sku: 'KHU-LTH-38', title: '38', options: { Size: '38' }, stock: 5 },
        { sku: 'KHU-LTH-40', title: '40', options: { Size: '40' }, stock: 5 },
      ] },
    ],
    shipping: PK_SHIPPING(5000),
  },
  {
    id: 'electronics',
    label: 'Mobiles and electronics',
    description: 'Phone accessories, chargers, earbuds and gadgets.',
    tagline: 'Gadgets and accessories you can trust.',
    hero: { eyebrow: 'Genuine products', title: 'Tech that just works.', subtitle: 'Chargers, earbuds, power banks and accessories with warranty.', cta: 'Shop gadgets' },
    values: [
      { title: 'Warranty', body: 'Replacement warranty on every product.' },
      { title: 'Tested before dispatch', body: 'We check every item before it ships.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Mobile accessories', children: ['Chargers and cables', 'Covers'] },
      { name: 'Audio' },
      { name: 'Power banks' },
      { name: 'Smart watches' },
    ],
    products: [
      { title: '20W Fast Charger with Type-C Cable', category: 'Chargers and cables', price: 1800, compareAtPrice: 2200, description: 'Fast charging adapter with a 1 metre Type-C cable.', tags: ['charger', 'type-c'], featured: true, bestseller: true, variants: [{ sku: 'CHG-20W-TC', stock: 40 }] },
      { title: 'Wireless Earbuds', category: 'Audio', price: 4500, description: 'Bluetooth 5.3 earbuds with charging case and up to 24 hours of playback.', tags: ['earbuds', 'bluetooth'], featured: true, optionNames: ['Colour'], variants: [
        { sku: 'EAR-WL-BLK', title: 'Black', options: { Colour: 'Black' }, stock: 20 },
        { sku: 'EAR-WL-WHT', title: 'White', options: { Colour: 'White' }, stock: 20 },
      ] },
      { title: '10000 mAh Power Bank', category: 'Power banks', price: 3500, description: 'Slim power bank with two USB outputs and fast charging.', tags: ['power bank'], bestseller: true, variants: [{ sku: 'PB-10K', stock: 25 }] },
      { title: 'Silicone Phone Cover', category: 'Covers', price: 650, description: 'Soft silicone cover with a microfibre lining.', tags: ['cover', 'case'], optionNames: ['Model'], variants: [
        { sku: 'CVR-SIL-IP15', title: 'iPhone 15', options: { Model: 'iPhone 15' }, stock: 15 },
        { sku: 'CVR-SIL-A55', title: 'Galaxy A55', options: { Model: 'Galaxy A55' }, stock: 15 },
      ] },
      { title: 'Smart Watch with Calling', category: 'Smart watches', price: 6500, description: 'Bluetooth calling, heart rate and sleep tracking, 7 day battery.', tags: ['smart watch'], featured: true, variants: [{ sku: 'SW-CALL-01', stock: 10 }] },
    ],
    shipping: PK_SHIPPING(3000),
  },
  {
    id: 'beauty',
    label: 'Beauty and personal care',
    description: 'Skincare, makeup, hair care and fragrances.',
    tagline: 'Beauty and care, picked with love.',
    hero: { eyebrow: '100% original', title: 'Glow every day.', subtitle: 'Original skincare, makeup and hair care delivered to you.', cta: 'Shop beauty' },
    values: [
      { title: 'Original products', body: 'Sourced from authorised distributors.' },
      { title: 'Careful packing', body: 'Bubble-wrapped so nothing breaks.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Skincare', children: ['Face wash', 'Moisturisers'] },
      { name: 'Makeup' },
      { name: 'Hair care' },
      { name: 'Fragrances' },
    ],
    products: [
      { title: 'Vitamin C Face Wash', category: 'Face wash', price: 950, description: 'Gentle daily cleanser with vitamin C for brighter skin.', tags: ['face wash', 'vitamin c'], featured: true, bestseller: true, variants: [{ sku: 'FW-VITC-100', title: '100 ml', stock: 40 }] },
      { title: 'Hydrating Moisturiser', category: 'Moisturisers', price: 1450, description: 'Lightweight, non-greasy moisturiser with hyaluronic acid.', tags: ['moisturiser'], featured: true, variants: [{ sku: 'MST-HYD-50', title: '50 ml', stock: 30 }] },
      { title: 'Matte Lipstick', category: 'Makeup', price: 850, description: 'Long-lasting matte finish that does not dry your lips.', tags: ['lipstick', 'makeup'], optionNames: ['Shade'], variants: [
        { sku: 'LIP-MAT-RED', title: 'Classic red', options: { Shade: 'Classic red' }, stock: 20 },
        { sku: 'LIP-MAT-NUD', title: 'Nude', options: { Shade: 'Nude' }, stock: 20 },
      ] },
      { title: 'Argan Oil Shampoo', category: 'Hair care', price: 1100, description: 'Nourishing shampoo with argan oil for soft, shiny hair.', tags: ['shampoo', 'hair'], bestseller: true, variants: [{ sku: 'SHP-ARG-300', title: '300 ml', stock: 25 }] },
      { title: 'Oud Attar', category: 'Fragrances', price: 1800, description: 'Alcohol-free long-lasting oud attar.', tags: ['attar', 'fragrance'], variants: [{ sku: 'ATR-OUD-12', title: '12 ml', stock: 15 }] },
    ],
    shipping: PK_SHIPPING(3000),
  },
  {
    id: 'home',
    label: 'Home and kitchen',
    description: 'Cookware, storage, bedding and home decor.',
    tagline: 'Make your home a little nicer.',
    hero: { eyebrow: 'For every home', title: 'Home essentials, done right.', subtitle: 'Cookware, storage and decor that last.', cta: 'Shop home' },
    values: [
      { title: 'Built to last', body: 'Durable products tested for daily use.' },
      { title: 'Safe delivery', body: 'Packed carefully for fragile items.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Kitchen', children: ['Cookware', 'Storage'] },
      { name: 'Bedding' },
      { name: 'Home decor' },
    ],
    products: [
      { title: 'Non-Stick Frying Pan', category: 'Cookware', price: 2900, compareAtPrice: 3400, description: 'Granite-coated non-stick pan with a heat-safe handle.', tags: ['pan', 'cookware'], featured: true, bestseller: true, optionNames: ['Size'], variants: [
        { sku: 'PAN-NS-24', title: '24 cm', options: { Size: '24 cm' }, price: 2900, stock: 15 },
        { sku: 'PAN-NS-28', title: '28 cm', options: { Size: '28 cm' }, price: 3400, stock: 10 },
      ] },
      { title: 'Airtight Storage Jar Set', category: 'Storage', price: 1800, description: 'Set of 6 airtight jars for daal, rice and spices.', tags: ['jars', 'storage'], featured: true, variants: [{ sku: 'JAR-SET-6', stock: 20 }] },
      { title: 'Cotton Bedsheet Set', category: 'Bedding', price: 3500, description: 'King size cotton bedsheet with two pillow covers.', tags: ['bedsheet', 'cotton'], bestseller: true, optionNames: ['Colour'], variants: [
        { sku: 'BED-COT-WHT', title: 'White', options: { Colour: 'White' }, stock: 10 },
        { sku: 'BED-COT-GRY', title: 'Grey', options: { Colour: 'Grey' }, stock: 10 },
      ] },
      { title: 'Ceramic Table Lamp', category: 'Home decor', price: 4200, description: 'Hand-glazed ceramic lamp with a linen shade.', tags: ['lamp', 'decor'], variants: [{ sku: 'LAMP-CER-01', stock: 8 }] },
    ],
    shipping: PK_SHIPPING(5000),
  },
];

export function kitById(id: string) {
  return STARTER_KITS.find((k) => k.id === id);
}
