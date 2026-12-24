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
      { name: 'Rice and grains', children: ['Rice', 'Daal and lentils', 'Beans and chickpeas', 'Oats and cereals'] },
      { name: 'Flour and baking', children: ['Atta', 'Maida and besan', 'Sugar and sweeteners', 'Baking needs'] },
      { name: 'Oil and ghee', children: ['Cooking oil', 'Desi ghee', 'Banaspati'] },
      { name: 'Tea and beverages', children: ['Tea', 'Coffee', 'Juices', 'Soft drinks', 'Water'] },
      { name: 'Spices and masala', children: ['Whole spices', 'Ground spices', 'Recipe masala', 'Salt'] },
      { name: 'Dairy and eggs', children: ['Milk', 'Yogurt', 'Butter and cheese', 'Eggs'] },
      { name: 'Snacks', children: ['Biscuits', 'Chips and nimko', 'Chocolates and sweets'] },
      { name: 'Sauces and pickles', children: ['Ketchup and sauces', 'Achar', 'Jams and honey'] },
      { name: 'Household', children: ['Detergent', 'Dishwash', 'Cleaners', 'Tissues'] },
      { name: 'Personal care', children: ['Soap and body wash', 'Shampoo', 'Oral care'] },
    ],
    products: [
      { title: 'Super Kernel Basmati Rice', category: 'Rice', brand: 'Guard', price: 1150, compareAtPrice: 1300, description: 'Long-grain aged basmati rice with a rich aroma. Cooks fluffy and separate, perfect for biryani and pulao.', tags: ['rice', 'basmati', 'chawal'], featured: true, bestseller: true, optionNames: ['Size'], variants: [
        { sku: 'RICE-BAS-1KG', title: '1 kg', options: { Size: '1 kg' }, price: 1150, stock: 40 },
        { sku: 'RICE-BAS-5KG', title: '5 kg', options: { Size: '5 kg' }, price: 5400, stock: 25 },
      ] },
      { title: 'Chakki Atta', category: 'Atta', brand: 'Sunridge', price: 1350, description: 'Stone-ground whole wheat flour for soft rotis and parathas.', tags: ['atta', 'flour', 'roti'], featured: true, optionNames: ['Size'], variants: [
        { sku: 'ATTA-CHK-5KG', title: '5 kg', options: { Size: '5 kg' }, price: 1350, stock: 30 },
        { sku: 'ATTA-CHK-10KG', title: '10 kg', options: { Size: '10 kg' }, price: 2650, stock: 15 },
      ] },
      { title: 'Cooking Oil 1 Litre Pouch', category: 'Cooking oil', brand: 'Dalda', price: 620, description: 'Fortified cooking oil with vitamins A and D, light and good for frying and daily cooking.', tags: ['oil', 'cooking oil'], bestseller: true, variants: [{ sku: 'OIL-DAL-1L', stock: 60 }] },
      { title: 'Danedar Black Tea', category: 'Tea', brand: 'Tapal', price: 450, description: 'Strong black tea with bold colour and taste, great for doodh patti.', tags: ['tea', 'chai'], featured: true, optionNames: ['Weight'], variants: [
        { sku: 'TEA-TAP-190G', title: '190 g', options: { Weight: '190 g' }, price: 450, stock: 50 },
        { sku: 'TEA-TAP-430G', title: '430 g', options: { Weight: '430 g' }, price: 980, stock: 30 },
      ] },
      { title: 'Masoor Daal', category: 'Daal and lentils', price: 340, description: 'Clean, sorted red lentils that cook quickly.', tags: ['daal', 'lentils'], variants: [{ sku: 'DAAL-MAS-1KG', title: '1 kg', stock: 35 }] },
      { title: 'Biryani Masala', category: 'Recipe masala', brand: 'Shan', price: 140, description: 'Ready spice mix for perfect biryani every time.', tags: ['masala', 'spices', 'biryani'], variants: [{ sku: 'MSL-BIR-60G', title: '60 g', stock: 80 }] },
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
      { name: 'Women', children: ['Lawn', 'Unstitched', 'Ready to wear', 'Kurtas', 'Dupattas', 'Trousers', 'Formal wear'] },
      { name: 'Men', children: ['Shalwar kameez', 'Kurtas for men', 'Waistcoats', 'Shirts', 'Trousers for men'] },
      { name: 'Kids', children: ['Girls', 'Boys', 'Babies'] },
      { name: 'Footwear', children: ['Khussa', 'Chappal', 'Sandals', 'Sneakers'] },
      { name: 'Accessories', children: ['Bags', 'Shawls', 'Jewellery', 'Belts and wallets'] },
      { name: 'Wedding collection' },
      { name: 'Sale' },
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
      { title: 'Leather Khussa', category: 'Khussa', price: 2200, description: 'Handmade leather khussa with traditional embroidery.', tags: ['khussa', 'shoes'], optionNames: ['Size'], variants: [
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
      { name: 'Mobile accessories', children: ['Chargers and cables', 'Covers', 'Screen protectors', 'Car accessories', 'Holders and stands'] },
      { name: 'Audio', children: ['Earbuds', 'Headphones', 'Bluetooth speakers', 'Handsfree'] },
      { name: 'Power banks' },
      { name: 'Smart watches and bands' },
      { name: 'Computer accessories', children: ['Keyboards and mice', 'USB drives and memory cards', 'Laptop bags', 'Cables and adapters'] },
      { name: 'Gaming', children: ['Controllers', 'Gaming headsets'] },
      { name: 'Home electronics', children: ['Smart plugs and bulbs', 'Trimmers and shavers', 'Kitchen appliances'] },
    ],
    products: [
      { title: '20W Fast Charger with Type-C Cable', category: 'Chargers and cables', price: 1800, compareAtPrice: 2200, description: 'Fast charging adapter with a 1 metre Type-C cable.', tags: ['charger', 'type-c'], featured: true, bestseller: true, variants: [{ sku: 'CHG-20W-TC', stock: 40 }] },
      { title: 'Wireless Earbuds', category: 'Earbuds', price: 4500, description: 'Bluetooth 5.3 earbuds with charging case and up to 24 hours of playback.', tags: ['earbuds', 'bluetooth'], featured: true, optionNames: ['Colour'], variants: [
        { sku: 'EAR-WL-BLK', title: 'Black', options: { Colour: 'Black' }, stock: 20 },
        { sku: 'EAR-WL-WHT', title: 'White', options: { Colour: 'White' }, stock: 20 },
      ] },
      { title: '10000 mAh Power Bank', category: 'Power banks', price: 3500, description: 'Slim power bank with two USB outputs and fast charging.', tags: ['power bank'], bestseller: true, variants: [{ sku: 'PB-10K', stock: 25 }] },
      { title: 'Silicone Phone Cover', category: 'Covers', price: 650, description: 'Soft silicone cover with a microfibre lining.', tags: ['cover', 'case'], optionNames: ['Model'], variants: [
        { sku: 'CVR-SIL-IP15', title: 'iPhone 15', options: { Model: 'iPhone 15' }, stock: 15 },
        { sku: 'CVR-SIL-A55', title: 'Galaxy A55', options: { Model: 'Galaxy A55' }, stock: 15 },
      ] },
      { title: 'Smart Watch with Calling', category: 'Smart watches and bands', price: 6500, description: 'Bluetooth calling, heart rate and sleep tracking, 7 day battery.', tags: ['smart watch'], featured: true, variants: [{ sku: 'SW-CALL-01', stock: 10 }] },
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
      { name: 'Skincare', children: ['Face wash', 'Moisturisers', 'Serums', 'Sunscreen', 'Masks'] },
      { name: 'Makeup', children: ['Face', 'Eyes', 'Lips', 'Nails', 'Makeup tools'] },
      { name: 'Hair care', children: ['Shampoo', 'Conditioner', 'Hair oil', 'Hair colour', 'Styling'] },
      { name: 'Fragrances', children: ['Perfumes', 'Attar', 'Body mist'] },
      { name: 'Bath and body', children: ['Body wash', 'Lotions', 'Deodorants'] },
      { name: 'Men grooming', children: ['Beard care', 'Shaving', 'Face care for men'] },
      { name: 'Gift sets' },
    ],
    products: [
      { title: 'Vitamin C Face Wash', category: 'Face wash', price: 950, description: 'Gentle daily cleanser with vitamin C for brighter skin.', tags: ['face wash', 'vitamin c'], featured: true, bestseller: true, variants: [{ sku: 'FW-VITC-100', title: '100 ml', stock: 40 }] },
      { title: 'Hydrating Moisturiser', category: 'Moisturisers', price: 1450, description: 'Lightweight, non-greasy moisturiser with hyaluronic acid.', tags: ['moisturiser'], featured: true, variants: [{ sku: 'MST-HYD-50', title: '50 ml', stock: 30 }] },
      { title: 'Matte Lipstick', category: 'Lips', price: 850, description: 'Long-lasting matte finish that does not dry your lips.', tags: ['lipstick', 'makeup'], optionNames: ['Shade'], variants: [
        { sku: 'LIP-MAT-RED', title: 'Classic red', options: { Shade: 'Classic red' }, stock: 20 },
        { sku: 'LIP-MAT-NUD', title: 'Nude', options: { Shade: 'Nude' }, stock: 20 },
      ] },
      { title: 'Argan Oil Shampoo', category: 'Shampoo', price: 1100, description: 'Nourishing shampoo with argan oil for soft, shiny hair.', tags: ['shampoo', 'hair'], bestseller: true, variants: [{ sku: 'SHP-ARG-300', title: '300 ml', stock: 25 }] },
      { title: 'Oud Attar', category: 'Attar', price: 1800, description: 'Alcohol-free long-lasting oud attar.', tags: ['attar', 'fragrance'], variants: [{ sku: 'ATR-OUD-12', title: '12 ml', stock: 15 }] },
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
      { name: 'Kitchen', children: ['Cookware', 'Storage', 'Dinnerware', 'Cutlery', 'Kitchen tools', 'Bakeware'] },
      { name: 'Bedding', children: ['Bedsheets', 'Pillows', 'Comforters and quilts', 'Blankets'] },
      { name: 'Bath', children: ['Towels', 'Bath accessories', 'Bath mats'] },
      { name: 'Home decor', children: ['Lamps and lighting', 'Wall decor', 'Vases', 'Candles', 'Cushions'] },
      { name: 'Cleaning', children: ['Mops and brooms', 'Cleaning supplies'] },
      { name: 'Organisation', children: ['Baskets and boxes', 'Hangers', 'Shoe racks'] },
    ],
    products: [
      { title: 'Non-Stick Frying Pan', category: 'Cookware', price: 2900, compareAtPrice: 3400, description: 'Granite-coated non-stick pan with a heat-safe handle.', tags: ['pan', 'cookware'], featured: true, bestseller: true, optionNames: ['Size'], variants: [
        { sku: 'PAN-NS-24', title: '24 cm', options: { Size: '24 cm' }, price: 2900, stock: 15 },
        { sku: 'PAN-NS-28', title: '28 cm', options: { Size: '28 cm' }, price: 3400, stock: 10 },
      ] },
      { title: 'Airtight Storage Jar Set', category: 'Storage', price: 1800, description: 'Set of 6 airtight jars for daal, rice and spices.', tags: ['jars', 'storage'], featured: true, variants: [{ sku: 'JAR-SET-6', stock: 20 }] },
      { title: 'Cotton Bedsheet Set', category: 'Bedsheets', price: 3500, description: 'King size cotton bedsheet with two pillow covers.', tags: ['bedsheet', 'cotton'], bestseller: true, optionNames: ['Colour'], variants: [
        { sku: 'BED-COT-WHT', title: 'White', options: { Colour: 'White' }, stock: 10 },
        { sku: 'BED-COT-GRY', title: 'Grey', options: { Colour: 'Grey' }, stock: 10 },
      ] },
      { title: 'Ceramic Table Lamp', category: 'Lamps and lighting', price: 4200, description: 'Hand-glazed ceramic lamp with a linen shade.', tags: ['lamp', 'decor'], variants: [{ sku: 'LAMP-CER-01', stock: 8 }] },
    ],
    shipping: PK_SHIPPING(5000),
  },
  {
    id: 'bakery',
    label: 'Bakery and sweets',
    description: 'Cakes, bread, rusks, cookies and mithai.',
    tagline: 'Freshly baked, every single day.',
    hero: { eyebrow: 'Baked fresh today', title: 'Fresh from our oven to your door.', subtitle: 'Cakes, bread, cookies and mithai made fresh every morning.', cta: 'Order now' },
    values: [
      { title: 'Baked daily', body: 'Everything is made fresh every morning.' },
      { title: 'Custom cakes', body: 'Birthday and wedding cakes made to order.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Cakes', children: ['Birthday cakes', 'Custom cakes', 'Cupcakes', 'Pastries'] },
      { name: 'Bread and buns', children: ['Bread', 'Buns and rolls', 'Pizza base'] },
      { name: 'Rusk and biscuits', children: ['Rusk', 'Cookies', 'Nankhatai'] },
      { name: 'Mithai', children: ['Gulab jamun', 'Barfi', 'Ladoo', 'Mixed mithai boxes'] },
      { name: 'Savoury', children: ['Patties', 'Sandwiches', 'Samosa and rolls'] },
      { name: 'Party orders' },
    ],
    products: [
      { title: 'Chocolate Fudge Cake', category: 'Birthday cakes', price: 2200, description: 'Moist chocolate sponge layered with rich fudge frosting. Order a day in advance for custom writing.', tags: ['cake', 'chocolate', 'birthday'], featured: true, bestseller: true, optionNames: ['Size'], variants: [
        { sku: 'CAKE-CHF-1LB', title: '1 lb', options: { Size: '1 lb' }, price: 1200, stock: 10 },
        { sku: 'CAKE-CHF-2LB', title: '2 lb', options: { Size: '2 lb' }, price: 2200, stock: 8 },
      ] },
      { title: 'Red Velvet Cupcakes (Box of 6)', category: 'Cupcakes', price: 1100, description: 'Soft red velvet cupcakes topped with cream cheese frosting.', tags: ['cupcakes', 'red velvet'], featured: true, variants: [{ sku: 'CUP-RV-6', stock: 15 }] },
      { title: 'Milky Bread Large', category: 'Bread', price: 220, description: 'Soft, fresh milky bread baked every morning.', tags: ['bread'], bestseller: true, variants: [{ sku: 'BRD-MLK-L', stock: 40 }] },
      { title: 'Cake Rusk', category: 'Rusk', price: 450, description: 'Crunchy, buttery cake rusk, perfect with chai.', tags: ['rusk', 'tea time'], variants: [{ sku: 'RSK-CAKE-400', title: '400 g', stock: 30 }] },
      { title: 'Mixed Mithai Box', category: 'Mixed mithai boxes', price: 1600, description: 'Assorted fresh mithai: gulab jamun, barfi, ladoo and more.', tags: ['mithai', 'sweets', 'gift'], featured: true, optionNames: ['Weight'], variants: [
        { sku: 'MTH-MIX-500', title: '500 g', options: { Weight: '500 g' }, price: 900, stock: 20 },
        { sku: 'MTH-MIX-1KG', title: '1 kg', options: { Weight: '1 kg' }, price: 1600, stock: 15 },
      ] },
      { title: 'Chicken Patties (Pack of 4)', category: 'Patties', price: 520, description: 'Flaky puff pastry filled with spiced chicken.', tags: ['patties', 'chicken'], variants: [{ sku: 'PAT-CHK-4', stock: 25 }] },
    ],
    shipping: [
      { name: 'Same-day delivery in the city', description: 'Fresh items delivered the same day within the city.', rate: 150, freeOver: 3000, minDays: 0, maxDays: 1 },
      { name: 'Pick up from store', description: 'Collect your order from our bakery. We will message you when it is ready.', rate: 0, freeOver: null, minDays: 0, maxDays: 1 },
    ],
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy and health',
    description: 'Vitamins, first aid, baby care and personal health. Over-the-counter items only.',
    tagline: 'Your trusted neighbourhood pharmacy, online.',
    hero: { eyebrow: 'Genuine products', title: 'Health and wellness, delivered.', subtitle: 'Vitamins, first aid, baby care and health devices from a pharmacy you trust.', cta: 'Shop health' },
    values: [
      { title: 'Genuine products', body: 'Sourced only from authorised distributors.' },
      { title: 'Stored properly', body: 'Kept at the right temperature, checked for expiry.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Vitamins and supplements', children: ['Multivitamins', 'Vitamin C and D', 'Calcium and iron', 'Protein'] },
      { name: 'First aid', children: ['Bandages and plasters', 'Antiseptics', 'Thermometers'] },
      { name: 'Health devices', children: ['Blood pressure monitors', 'Glucose meters', 'Nebulisers'] },
      { name: 'Baby care', children: ['Diapers', 'Baby food', 'Baby skincare'] },
      { name: 'Personal care', children: ['Oral care', 'Feminine care', 'Skin care'] },
      { name: 'Masks and sanitisers' },
    ],
    products: [
      { title: 'Daily Multivitamin Tablets', category: 'Multivitamins', price: 1250, description: 'A daily multivitamin and mineral supplement for adults. Read the label before use.', tags: ['multivitamin', 'supplement'], featured: true, bestseller: true, variants: [{ sku: 'VIT-MULTI-30', title: '30 tablets', stock: 30 }] },
      { title: 'Vitamin D3 Drops', category: 'Vitamin C and D', price: 650, description: 'Vitamin D3 supplement drops. Follow the dosage on the pack.', tags: ['vitamin d'], variants: [{ sku: 'VIT-D3-DRP', stock: 25 }] },
      { title: 'Digital Thermometer', category: 'Thermometers', price: 550, description: 'Fast-reading digital thermometer with a fever alarm.', tags: ['thermometer', 'fever'], featured: true, variants: [{ sku: 'THERM-DIG', stock: 40 }] },
      { title: 'Automatic Blood Pressure Monitor', category: 'Blood pressure monitors', price: 6500, description: 'Upper-arm automatic BP monitor with memory and an irregular heartbeat indicator.', tags: ['bp monitor', 'health device'], featured: true, variants: [{ sku: 'BPM-AUTO', stock: 10 }] },
      { title: 'Baby Diapers', category: 'Diapers', price: 2400, description: 'Soft, absorbent diapers with up to 12 hours of dryness.', tags: ['diapers', 'baby'], bestseller: true, optionNames: ['Size'], variants: [
        { sku: 'DIA-S-56', title: 'Small (56)', options: { Size: 'Small' }, stock: 20 },
        { sku: 'DIA-M-48', title: 'Medium (48)', options: { Size: 'Medium' }, stock: 20 },
        { sku: 'DIA-L-42', title: 'Large (42)', options: { Size: 'Large' }, stock: 15 },
      ] },
      { title: 'Hand Sanitiser 500 ml', category: 'Masks and sanitisers', price: 480, description: 'Alcohol-based hand sanitiser with aloe vera.', tags: ['sanitiser'], variants: [{ sku: 'SAN-500', stock: 50 }] },
    ],
    shipping: [
      { name: 'Same-day delivery in the city', description: 'Order before 4 pm for same-day delivery within the city.', rate: 150, freeOver: 2500, minDays: 0, maxDays: 1 },
      ...PK_SHIPPING(3000),
    ],
  },
  {
    id: 'fresh',
    label: 'Fruits, vegetables and meat',
    description: 'Fresh produce, meat, chicken and seafood.',
    tagline: 'Farm fresh, every morning.',
    hero: { eyebrow: 'Picked this morning', title: 'Fresh food, straight to your kitchen.', subtitle: 'Fruits, vegetables, chicken and meat delivered fresh every day.', cta: 'Shop fresh' },
    values: [
      { title: 'Fresh daily', body: 'Sourced from the mandi every morning.' },
      { title: 'Clean and packed', body: 'Washed, weighed and packed hygienically.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Fruits', children: ['Seasonal fruits', 'Imported fruits', 'Dry fruits'] },
      { name: 'Vegetables', children: ['Daily vegetables', 'Leafy greens', 'Herbs'] },
      { name: 'Meat and chicken', children: ['Chicken', 'Mutton', 'Beef', 'Marinated'] },
      { name: 'Seafood' },
      { name: 'Eggs and dairy' },
    ],
    products: [
      { title: 'Fresh Tomatoes', category: 'Daily vegetables', price: 180, description: 'Firm, red tomatoes picked fresh.', tags: ['tomato', 'vegetables'], bestseller: true, variants: [{ sku: 'VEG-TOM-1KG', title: '1 kg', stock: 50 }] },
      { title: 'Onions', category: 'Daily vegetables', price: 160, description: 'Fresh onions for daily cooking.', tags: ['onion'], bestseller: true, variants: [{ sku: 'VEG-ONI-1KG', title: '1 kg', stock: 60 }] },
      { title: 'Bananas (Dozen)', category: 'Seasonal fruits', price: 220, description: 'Sweet, ripe bananas.', tags: ['banana', 'fruit'], featured: true, variants: [{ sku: 'FRT-BAN-12', stock: 40 }] },
      { title: 'Chicken Boneless', category: 'Chicken', price: 1250, description: 'Fresh boneless chicken, cleaned and cut.', tags: ['chicken', 'boneless'], featured: true, optionNames: ['Weight'], variants: [
        { sku: 'CHK-BNL-500', title: '500 g', options: { Weight: '500 g' }, price: 650, stock: 30 },
        { sku: 'CHK-BNL-1KG', title: '1 kg', options: { Weight: '1 kg' }, price: 1250, stock: 25 },
      ] },
      { title: 'Mutton Mix Cut', category: 'Mutton', price: 2600, description: 'Fresh mutton, mixed cuts with bone.', tags: ['mutton'], variants: [{ sku: 'MTN-MIX-1KG', title: '1 kg', stock: 15 }] },
      { title: 'Almonds', category: 'Dry fruits', price: 1400, description: 'Premium crunchy almonds.', tags: ['almonds', 'dry fruit'], variants: [{ sku: 'DRY-ALM-500', title: '500 g', stock: 20 }] },
    ],
    shipping: [
      { name: 'Same-day delivery in the city', description: 'Order before 12 pm for same-day delivery.', rate: 150, freeOver: 3000, minDays: 0, maxDays: 1 },
      { name: 'Pick up from store', description: 'Collect your order from our shop.', rate: 0, freeOver: null, minDays: 0, maxDays: 1 },
    ],
  },
  {
    id: 'books',
    label: 'Books and stationery',
    description: 'Books, school supplies, art and office stationery.',
    tagline: 'Read more, write more, learn more.',
    hero: { eyebrow: 'Back to school', title: 'Books and stationery for every student.', subtitle: 'Textbooks, novels, notebooks and art supplies delivered fast.', cta: 'Shop books' },
    values: [
      { title: 'Huge range', body: 'From school books to bestsellers.' },
      { title: 'School lists', body: 'Send us your list and we pack it all.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Books', children: ['Fiction', 'Non-fiction', 'Urdu books', 'Islamic books', 'Children books'] },
      { name: 'School books', children: ['Matric', 'O and A levels', 'Entry test prep'] },
      { name: 'Stationery', children: ['Notebooks and registers', 'Pens and pencils', 'Geometry and maths', 'Bags'] },
      { name: 'Art supplies', children: ['Colours', 'Sketchbooks', 'Brushes'] },
      { name: 'Office supplies' },
    ],
    products: [
      { title: 'A4 Ruled Notebook (Pack of 5)', category: 'Notebooks and registers', price: 950, description: '200-page ruled notebooks with a sturdy cover.', tags: ['notebook', 'school'], bestseller: true, variants: [{ sku: 'NB-A4-5', stock: 40 }] },
      { title: 'Gel Pens (Pack of 10)', category: 'Pens and pencils', price: 450, description: 'Smooth-writing gel pens in blue and black.', tags: ['pens'], featured: true, variants: [{ sku: 'PEN-GEL-10', stock: 60 }] },
      { title: 'Geometry Box', category: 'Geometry and maths', price: 650, description: 'Complete geometry set with compass, protractor and rulers.', tags: ['geometry', 'school'], variants: [{ sku: 'GEO-BOX', stock: 30 }] },
      { title: 'Water Colours Set (24)', category: 'Colours', price: 1200, description: '24 bright water colours with a brush.', tags: ['colours', 'art'], featured: true, variants: [{ sku: 'ART-WC-24', stock: 20 }] },
      { title: 'School Backpack', category: 'Bags', price: 2800, description: 'Lightweight backpack with padded straps and two compartments.', tags: ['bag', 'school'], optionNames: ['Colour'], variants: [
        { sku: 'BAG-SCH-BLU', title: 'Blue', options: { Colour: 'Blue' }, stock: 12 },
        { sku: 'BAG-SCH-PNK', title: 'Pink', options: { Colour: 'Pink' }, stock: 12 },
      ] },
    ],
    shipping: PK_SHIPPING(3000),
  },
  {
    id: 'kids',
    label: 'Kids, toys and baby',
    description: 'Toys, games, baby gear and kids clothing.',
    tagline: 'Little things that make big smiles.',
    hero: { eyebrow: 'Fun for every age', title: 'Toys and gifts kids love.', subtitle: 'Educational toys, games and baby essentials, safely delivered.', cta: 'Shop toys' },
    values: [
      { title: 'Safe toys', body: 'Child-safe materials for every age.' },
      { title: 'Gift wrapping', body: 'Free gift wrap on request.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Toys', children: ['Educational toys', 'Cars and remote control', 'Dolls', 'Soft toys', 'Building blocks'] },
      { name: 'Games and puzzles' },
      { name: 'Baby gear', children: ['Feeding', 'Strollers and walkers', 'Baby bath'] },
      { name: 'Kids clothing', children: ['Girls clothing', 'Boys clothing'] },
      { name: 'School and party', children: ['Lunch boxes and bottles', 'Party supplies'] },
    ],
    products: [
      { title: 'Building Blocks Set (100 pcs)', category: 'Building blocks', price: 2200, description: 'Colourful building blocks that build creativity. Ages 3+.', tags: ['blocks', 'educational'], featured: true, bestseller: true, variants: [{ sku: 'TOY-BLK-100', stock: 20 }] },
      { title: 'Remote Control Car', category: 'Cars and remote control', price: 3500, description: 'Rechargeable RC car with full-function remote. Ages 6+.', tags: ['rc car'], featured: true, variants: [{ sku: 'TOY-RC-CAR', stock: 12 }] },
      { title: 'Teddy Bear (Large)', category: 'Soft toys', price: 2500, description: 'Super soft teddy bear, 60 cm.', tags: ['teddy', 'gift'], variants: [{ sku: 'TOY-TED-60', stock: 15 }] },
      { title: 'Kids Lunch Box with Bottle', category: 'Lunch boxes and bottles', price: 1300, description: 'Leak-proof lunch box with a matching water bottle.', tags: ['lunch box', 'school'], bestseller: true, optionNames: ['Colour'], variants: [
        { sku: 'LB-KID-BLU', title: 'Blue', options: { Colour: 'Blue' }, stock: 20 },
        { sku: 'LB-KID-PNK', title: 'Pink', options: { Colour: 'Pink' }, stock: 20 },
      ] },
      { title: 'Jigsaw Puzzle (500 pcs)', category: 'Games and puzzles', price: 1500, description: 'Family jigsaw puzzle with a scenic picture.', tags: ['puzzle', 'family'], variants: [{ sku: 'PZL-500', stock: 15 }] },
    ],
    shipping: PK_SHIPPING(4000),
  },
  {
    id: 'sports',
    label: 'Sports and fitness',
    description: 'Cricket, gym gear, sportswear and outdoor.',
    tagline: 'Gear up and play your best.',
    hero: { eyebrow: 'Game on', title: 'Gear for every game.', subtitle: 'Cricket, football, gym and fitness gear at the right price.', cta: 'Shop sports' },
    values: [
      { title: 'Quality gear', body: 'Tested by players, built to last.' },
      { title: 'Easy exchanges', body: 'Wrong size? Exchange within 7 days.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Cricket', children: ['Bats', 'Balls', 'Pads and gloves', 'Kit bags'] },
      { name: 'Football' },
      { name: 'Gym and fitness', children: ['Dumbbells and weights', 'Yoga mats', 'Resistance bands', 'Skipping ropes'] },
      { name: 'Sportswear', children: ['T-shirts', 'Tracksuits', 'Shoes'] },
      { name: 'Badminton and racquet sports' },
      { name: 'Outdoor and cycling' },
    ],
    products: [
      { title: 'English Willow Cricket Bat', category: 'Bats', price: 9500, description: 'Grade 3 English willow bat with a cane handle.', tags: ['cricket', 'bat'], featured: true, bestseller: true, variants: [{ sku: 'CRK-BAT-EW', stock: 8 }] },
      { title: 'Tape Ball (Pack of 6)', category: 'Balls', price: 600, description: 'Tennis balls for tape-ball cricket.', tags: ['tape ball', 'cricket'], bestseller: true, variants: [{ sku: 'CRK-TAPE-6', stock: 40 }] },
      { title: 'Football Size 5', category: 'Football', price: 2500, description: 'Machine-stitched match football.', tags: ['football'], featured: true, variants: [{ sku: 'FB-S5', stock: 20 }] },
      { title: 'Adjustable Dumbbells Set', category: 'Dumbbells and weights', price: 7500, description: '20 kg adjustable dumbbell set with case.', tags: ['dumbbells', 'gym'], variants: [{ sku: 'GYM-DB-20', stock: 6 }] },
      { title: 'Yoga Mat 6 mm', category: 'Yoga mats', price: 1800, description: 'Non-slip yoga and exercise mat with a strap.', tags: ['yoga', 'fitness'], featured: true, optionNames: ['Colour'], variants: [
        { sku: 'YOGA-6-PUR', title: 'Purple', options: { Colour: 'Purple' }, stock: 15 },
        { sku: 'YOGA-6-BLK', title: 'Black', options: { Colour: 'Black' }, stock: 15 },
      ] },
    ],
    shipping: PK_SHIPPING(5000),
  },
  {
    id: 'pets',
    label: 'Pet supplies',
    description: 'Food, toys and care for cats, dogs and birds.',
    tagline: 'Everything your pet needs.',
    hero: { eyebrow: 'For happy pets', title: 'Food and care your pets will love.', subtitle: 'Cat and dog food, litter, toys and accessories delivered.', cta: 'Shop pet supplies' },
    values: [
      { title: 'Trusted brands', body: 'Quality food and care products.' },
      { title: 'Fast delivery', body: 'Never run out of food again.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Cats', children: ['Cat food', 'Cat litter', 'Cat toys'] },
      { name: 'Dogs', children: ['Dog food', 'Leashes and collars', 'Dog toys'] },
      { name: 'Birds', children: ['Bird food', 'Cages'] },
      { name: 'Fish and aquarium' },
      { name: 'Grooming and health' },
    ],
    products: [
      { title: 'Adult Cat Food', category: 'Cat food', price: 1900, description: 'Complete dry food for adult cats with chicken.', tags: ['cat food'], featured: true, bestseller: true, optionNames: ['Weight'], variants: [
        { sku: 'CAT-FD-1KG', title: '1.2 kg', options: { Weight: '1.2 kg' }, price: 1900, stock: 20 },
        { sku: 'CAT-FD-3KG', title: '3 kg', options: { Weight: '3 kg' }, price: 4400, stock: 10 },
      ] },
      { title: 'Clumping Cat Litter 10 L', category: 'Cat litter', price: 1600, description: 'Odour-control clumping litter.', tags: ['cat litter'], bestseller: true, variants: [{ sku: 'CAT-LIT-10', stock: 25 }] },
      { title: 'Dog Leash and Collar Set', category: 'Leashes and collars', price: 1400, description: 'Adjustable nylon collar with a matching leash.', tags: ['dog', 'leash'], variants: [{ sku: 'DOG-LSH-SET', stock: 15 }] },
      { title: 'Bird Seed Mix 1 kg', category: 'Bird food', price: 550, description: 'Nutritious seed mix for parrots and budgies.', tags: ['bird food'], variants: [{ sku: 'BRD-SEED-1KG', stock: 30 }] },
    ],
    shipping: PK_SHIPPING(4000),
  },
  {
    id: 'jewellery',
    label: 'Jewellery and watches',
    description: 'Artificial jewellery, bangles, watches and gifts.',
    tagline: 'Little luxuries for every occasion.',
    hero: { eyebrow: 'New arrivals', title: 'Sparkle for every occasion.', subtitle: 'Jewellery, bangles and watches for weddings, Eid and every day.', cta: 'Shop jewellery' },
    values: [
      { title: 'Gift ready', body: 'Every piece comes in a gift box.' },
      { title: 'Anti-tarnish', body: 'Coated to keep its shine longer.' },
      { title: 'Cash on delivery', body: 'Pay when your order arrives.' },
    ],
    categories: [
      { name: 'Jewellery', children: ['Earrings', 'Necklaces', 'Rings', 'Bangles and bracelets', 'Bridal sets'] },
      { name: 'Watches', children: ['Women watches', 'Men watches'] },
      { name: 'Hair accessories' },
      { name: 'Gift boxes' },
    ],
    products: [
      { title: 'Kundan Earrings', category: 'Earrings', price: 1500, description: 'Traditional kundan earrings with pearl drops.', tags: ['earrings', 'kundan'], featured: true, bestseller: true, variants: [{ sku: 'EAR-KUN-01', stock: 15 }] },
      { title: 'Glass Bangles Set', category: 'Bangles and bracelets', price: 800, description: 'Colourful glass bangles, a set of 24.', tags: ['bangles', 'eid'], bestseller: true, optionNames: ['Size'], variants: [
        { sku: 'BNG-GLS-24', title: '2.4', options: { Size: '2.4' }, stock: 20 },
        { sku: 'BNG-GLS-26', title: '2.6', options: { Size: '2.6' }, stock: 20 },
      ] },
      { title: 'Bridal Jewellery Set', category: 'Bridal sets', price: 9500, description: 'Necklace, earrings and tikka set for brides.', tags: ['bridal', 'wedding'], featured: true, variants: [{ sku: 'BRD-SET-01', stock: 5 }] },
      { title: "Women's Rose Gold Watch", category: 'Women watches', price: 4500, description: 'Elegant rose gold watch with a mesh strap.', tags: ['watch', 'women'], featured: true, variants: [{ sku: 'WCH-W-RG', stock: 10 }] },
      { title: "Men's Chronograph Watch", category: 'Men watches', price: 6500, description: 'Stainless steel chronograph watch.', tags: ['watch', 'men'], variants: [{ sku: 'WCH-M-CHR', stock: 8 }] },
    ],
    shipping: PK_SHIPPING(3000),
  },
];

export function kitById(id: string) {
  return STARTER_KITS.find((k) => k.id === id);
}
