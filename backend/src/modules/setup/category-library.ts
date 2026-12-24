import { STARTER_KITS } from './starter-kits';

export interface LibraryGroup {
  id: string;
  label: string;
  keywords: string[];
  tree: { name: string; children: string[] }[];
}

const g = (id: string, label: string, keywords: string[], tree: [string, string[]][]): LibraryGroup => ({
  id,
  label,
  keywords,
  tree: tree.map(([name, children]) => ({ name, children })),
});

const EXTRA: LibraryGroup[] = [
  g('mobiles', 'Mobile phones and tablets', ['mobile', 'phone', 'smartphone', 'iphone', 'samsung', 'tablet', 'ipad'], [
    ['Mobile phones', ['Android phones', 'iPhones', 'Keypad phones', 'Used phones']],
    ['Tablets', ['Android tablets', 'iPads', 'Kids tablets']],
    ['Mobile accessories', ['Chargers and cables', 'Covers and cases', 'Screen protectors', 'Power banks', 'Handsfree']],
    ['Repair parts', ['Screens and LCDs', 'Batteries', 'Charging ports']],
  ]),
  g('computers', 'Laptops and computers', ['laptop', 'computer', 'pc', 'desktop', 'printer', 'monitor', 'it'], [
    ['Laptops', ['New laptops', 'Used laptops', 'Gaming laptops', 'MacBooks']],
    ['Desktop computers', ['All-in-one', 'Gaming PCs', 'Mini PCs']],
    ['Computer parts', ['Processors', 'RAM', 'Hard drives and SSD', 'Graphics cards', 'Motherboards', 'Power supplies']],
    ['Monitors and printers', ['Monitors', 'Printers', 'Ink and toner', 'Scanners']],
    ['Networking', ['Routers', 'Cables', 'Switches']],
    ['Computer accessories', ['Keyboards', 'Mice', 'Webcams', 'Laptop bags', 'USB drives']],
  ]),
  g('shoes', 'Shoes and bags', ['shoes', 'joote', 'jootay', 'chappal', 'sandal', 'sneaker', 'bag', 'purse', 'footwear'], [
    ['Women shoes', ['Heels', 'Flats', 'Khussa', 'Sandals', 'Sneakers for women']],
    ['Men shoes', ['Formal shoes', 'Peshawari chappal', 'Sandals for men', 'Sneakers for men', 'Loafers']],
    ['Kids shoes', ['School shoes', 'Kids sandals', 'Kids sneakers']],
    ['Bags', ['Handbags', 'Clutches', 'Backpacks', 'Travel bags', 'Wallets']],
    ['Shoe care', ['Polish', 'Insoles', 'Socks']],
  ]),
  g('mens', "Men's fashion", ['men', 'gents', 'mard', 'shalwar', 'kurta', 'shirt', 'waistcoat'], [
    ['Eastern wear', ['Shalwar kameez', 'Kurtas', 'Waistcoats', 'Sherwani', 'Unstitched fabric']],
    ['Western wear', ['Shirts', 'T-shirts', 'Polo shirts', 'Jeans', 'Trousers', 'Jackets']],
    ['Winter wear', ['Sweaters', 'Hoodies', 'Shawls for men']],
    ['Accessories for men', ['Caps', 'Belts', 'Wallets', 'Sunglasses', 'Watches']],
  ]),
  g('womens', "Women's fashion", ['women', 'ladies', 'lawn', 'unstitched', 'kapray', 'kapre', 'suit', 'abaya', 'dupatta'], [
    ['Unstitched', ['Lawn', 'Cambric', 'Khaddar', 'Linen', 'Chiffon', 'Velvet']],
    ['Ready to wear', ['Kurtis', '2-piece', '3-piece', 'Co-ord sets', 'Formal wear']],
    ['Bottoms', ['Trousers', 'Shalwar', 'Tights', 'Palazzo']],
    ['Modest wear', ['Abayas', 'Hijabs', 'Scarves']],
    ['Dupattas and shawls', ['Dupattas', 'Shawls', 'Stoles']],
    ['Bridal and party', ['Bridal dresses', 'Mehndi dresses', 'Party wear']],
  ]),
  g('textiles', 'Fabric and home textiles', ['fabric', 'cloth', 'kapra', 'textile', 'bedsheet', 'towel', 'curtain'], [
    ['Fabric by metre', ['Cotton', 'Lawn fabric', 'Wash and wear', 'Silk', 'Velvet fabric']],
    ['Bedding', ['Bedsheets', 'Duvet covers', 'Pillows', 'Quilts and razai', 'Mattress covers']],
    ['Bath linen', ['Towels', 'Bathrobes']],
    ['Curtains and cushions', ['Curtains', 'Cushion covers', 'Table covers']],
  ]),
  g('furniture', 'Furniture', ['furniture', 'sofa', 'bed', 'table', 'chair', 'wardrobe'], [
    ['Living room', ['Sofas', 'Coffee tables', 'TV units', 'Chairs']],
    ['Bedroom', ['Beds', 'Wardrobes', 'Dressing tables', 'Side tables']],
    ['Dining', ['Dining tables', 'Dining chairs']],
    ['Office furniture', ['Office chairs', 'Office desks', 'Bookshelves']],
    ['Outdoor furniture', ['Garden chairs', 'Swings']],
  ]),
  g('appliances', 'Home appliances', ['appliance', 'fridge', 'ac', 'washing machine', 'microwave', 'fan', 'iron', 'blender'], [
    ['Kitchen appliances', ['Blenders and juicers', 'Microwaves and ovens', 'Air fryers', 'Kettles', 'Toasters', 'Food processors']],
    ['Large appliances', ['Refrigerators', 'Washing machines', 'Air conditioners', 'Water dispensers']],
    ['Home comfort', ['Fans', 'Room heaters', 'Air coolers', 'Geysers']],
    ['Personal appliances', ['Irons', 'Hair dryers', 'Trimmers']],
  ]),
  g('electrical', 'Lighting, electrical and solar', ['light', 'bulb', 'led', 'wire', 'switch', 'solar', 'ups', 'battery', 'bijli'], [
    ['Lighting', ['LED bulbs', 'Tube lights', 'Decorative lights', 'Emergency lights']],
    ['Electrical', ['Wires and cables', 'Switches and sockets', 'Extension boards', 'Circuit breakers']],
    ['Solar and backup', ['Solar panels', 'Inverters', 'UPS', 'Batteries']],
  ]),
  g('hardware', 'Hardware and tools', ['hardware', 'tools', 'drill', 'paint', 'plumbing', 'sanitary', 'construction'], [
    ['Hand tools', ['Screwdrivers', 'Spanners', 'Hammers', 'Measuring tapes']],
    ['Power tools', ['Drills', 'Grinders', 'Saws']],
    ['Plumbing and sanitary', ['Taps', 'Pipes and fittings', 'Showers', 'Bathroom accessories']],
    ['Paint and supplies', ['Wall paint', 'Brushes and rollers', 'Wood polish']],
    ['Fasteners', ['Screws', 'Nails', 'Locks and hinges']],
  ]),
  g('auto', 'Car and bike accessories', ['car', 'bike', 'motorcycle', 'auto', 'tyre', 'oil', 'gaari'], [
    ['Car accessories', ['Seat covers', 'Floor mats', 'Car care', 'Car electronics', 'Air fresheners']],
    ['Car parts', ['Lights', 'Filters', 'Brakes', 'Wipers']],
    ['Bike accessories', ['Helmets', 'Bike covers', 'Bike parts']],
    ['Oils and lubricants', ['Engine oil', 'Coolants']],
    ['Tyres', ['Car tyres', 'Bike tyres']],
  ]),
  g('gifts', 'Gifts and flowers', ['gift', 'flowers', 'bouquet', 'hamper', 'birthday', 'eid gift', 'tohfa'], [
    ['Flowers', ['Bouquets', 'Flower baskets', 'Artificial flowers']],
    ['Gift hampers', ['Chocolate hampers', 'Eid hampers', 'Corporate gifts']],
    ['Occasions', ['Birthday gifts', 'Anniversary gifts', 'Wedding gifts']],
    ['Personalised gifts', ['Mugs', 'Frames', 'Keychains']],
    ['Cards and wrapping', ['Greeting cards', 'Gift wrap']],
  ]),
  g('handicrafts', 'Handicrafts and decor', ['handicraft', 'handmade', 'craft', 'truck art', 'pottery', 'ajrak', 'decor'], [
    ['Handicrafts', ['Truck art', 'Wooden crafts', 'Onyx and marble', 'Pottery', 'Camel skin lamps']],
    ['Traditional textiles', ['Ajrak', 'Sindhi caps', 'Embroidered pieces', 'Rilli']],
    ['Wall decor', ['Paintings', 'Calligraphy', 'Mirrors']],
  ]),
  g('islamic', 'Islamic products', ['islamic', 'quran', 'prayer', 'tasbeeh', 'janamaz', 'attar', 'hijab', 'ramadan'], [
    ['Holy Quran', ['Quran with translation', 'Pocket Quran', 'Quran stands']],
    ['Prayer essentials', ['Prayer mats', 'Tasbeeh', 'Topi', 'Miswak']],
    ['Islamic books', ['Hadith', 'Seerat', 'Kids Islamic books']],
    ['Attar and oud', ['Attar', 'Bakhoor and oud']],
    ['Islamic decor', ['Calligraphy frames', 'Wall hangings']],
  ]),
  g('organic', 'Organic and health food', ['organic', 'healthy', 'honey', 'shahad', 'desi', 'herbal', 'keto', 'dry fruit'], [
    ['Honey', ['Sidr honey', 'Acacia honey', 'Raw honey']],
    ['Dry fruits and nuts', ['Almonds', 'Walnuts', 'Pistachios', 'Dates', 'Mixed dry fruit']],
    ['Organic staples', ['Organic flour', 'Desi ghee', 'Jaggery', 'Cold-pressed oils']],
    ['Herbal', ['Herbal tea', 'Seeds', 'Superfoods']],
    ['Healthy snacks', ['Granola', 'Protein bars']],
  ]),
  g('food', 'Restaurant and home food', ['restaurant', 'food', 'khana', 'biryani', 'pizza', 'burger', 'home chef', 'catering', 'tiffin'], [
    ['Mains', ['Biryani and rice', 'Karahi and handi', 'BBQ', 'Daal and vegetables']],
    ['Fast food', ['Burgers', 'Pizza', 'Rolls and wraps', 'Fries and sides']],
    ['Breakfast', ['Paratha', 'Halwa puri', 'Omelette']],
    ['Desserts and drinks', ['Desserts', 'Shakes', 'Soft drinks']],
    ['Frozen and ready to cook', ['Frozen kebabs', 'Samosas', 'Nuggets']],
    ['Deals and catering', ['Family deals', 'Party orders', 'Tiffin service']],
  ]),
  g('frozen', 'Frozen food', ['frozen', 'nuggets', 'kebab', 'paratha', 'ice cream'], [
    ['Frozen snacks', ['Nuggets', 'Kebabs', 'Samosas', 'Spring rolls']],
    ['Frozen breads', ['Parathas', 'Naan']],
    ['Frozen meat', ['Chicken', 'Burger patties', 'Sausages']],
    ['Ice cream and desserts', ['Ice cream tubs', 'Kulfi']],
  ]),
  g('beverages', 'Tea, coffee and drinks', ['tea', 'coffee', 'chai', 'juice', 'drinks', 'cafe', 'water'], [
    ['Tea', ['Black tea', 'Green tea', 'Kashmiri chai', 'Tea bags']],
    ['Coffee', ['Instant coffee', 'Ground coffee', 'Coffee beans']],
    ['Drinks', ['Juices', 'Soft drinks', 'Energy drinks', 'Mineral water']],
    ['Syrups and powders', ['Sharbat', 'Drink powders']],
  ]),
  g('optical', 'Eyewear and optical', ['glasses', 'eyewear', 'sunglasses', 'lens', 'optical', 'chashma'], [
    ['Sunglasses', ['Men sunglasses', 'Women sunglasses']],
    ['Eyeglasses', ['Frames', 'Blue light glasses', 'Reading glasses']],
    ['Contact lenses', ['Clear lenses', 'Coloured lenses', 'Lens solution']],
  ]),
  g('medical', 'Medical equipment', ['medical', 'hospital', 'surgical', 'wheelchair', 'clinic'], [
    ['Diagnostic devices', ['BP monitors', 'Glucose meters', 'Pulse oximeters', 'Thermometers']],
    ['Mobility', ['Wheelchairs', 'Walkers', 'Crutches']],
    ['Surgical supplies', ['Gloves', 'Masks', 'Dressings', 'Syringes']],
    ['Respiratory', ['Nebulisers', 'Oxygen supplies']],
  ]),
  g('cosmetics', 'Cosmetics and makeup', ['makeup', 'cosmetics', 'lipstick', 'foundation', 'nail', 'eyeliner'], [
    ['Face makeup', ['Foundation', 'Concealer', 'Compact powder', 'Blush', 'Highlighter']],
    ['Eye makeup', ['Kajal and eyeliner', 'Mascara', 'Eyeshadow']],
    ['Lip makeup', ['Lipstick', 'Lip gloss', 'Lip liner']],
    ['Nails', ['Nail polish', 'Nail care']],
    ['Tools', ['Brushes', 'Sponges']],
  ]),
  g('garden', 'Plants and gardening', ['plants', 'garden', 'seeds', 'pots', 'nursery', 'fertiliser', 'paudhay'], [
    ['Plants', ['Indoor plants', 'Outdoor plants', 'Succulents', 'Fruit plants']],
    ['Seeds', ['Vegetable seeds', 'Flower seeds']],
    ['Pots and planters', ['Clay pots', 'Plastic pots', 'Hanging planters']],
    ['Garden care', ['Soil and fertiliser', 'Garden tools', 'Pesticides']],
  ]),
  g('agri', 'Agriculture and livestock', ['agriculture', 'farm', 'livestock', 'poultry', 'feed', 'tractor', 'kisan'], [
    ['Seeds and fertiliser', ['Crop seeds', 'Fertilisers', 'Pesticides']],
    ['Animal feed', ['Cattle feed', 'Poultry feed', 'Bird feed']],
    ['Farm tools', ['Sprayers', 'Hand tools', 'Irrigation']],
    ['Poultry supplies', ['Feeders and drinkers', 'Cages']],
  ]),
  g('music', 'Music and instruments', ['music', 'guitar', 'keyboard', 'tabla', 'harmonium', 'instrument'], [
    ['String instruments', ['Guitars', 'Violins', 'Ukuleles']],
    ['Keyboards', ['Keyboards and pianos', 'Harmonium']],
    ['Percussion', ['Tabla', 'Dholak', 'Drums']],
    ['Audio gear', ['Microphones', 'Speakers', 'Cables and stands']],
  ]),
  g('art', 'Art and craft supplies', ['art', 'craft', 'paint', 'canvas', 'resin', 'diy'], [
    ['Painting', ['Acrylic paints', 'Oil paints', 'Canvas', 'Brushes']],
    ['Drawing', ['Sketchbooks', 'Pencils and charcoal', 'Markers']],
    ['Craft', ['Resin art', 'Clay', 'Beads', 'Glue and tapes']],
  ]),
  g('party', 'Wedding and party supplies', ['wedding', 'shaadi', 'party', 'mehndi', 'balloons', 'decoration'], [
    ['Wedding', ['Mehndi items', 'Wedding favours', 'Invitation cards', 'Stage decor']],
    ['Party supplies', ['Balloons', 'Banners', 'Disposable plates and cups', 'Candles']],
    ['Costumes', ['Kids costumes', 'Party wear accessories']],
  ]),
  g('cleaning', 'Cleaning and household', ['cleaning', 'detergent', 'mop', 'household', 'safai'], [
    ['Laundry', ['Detergent powder', 'Liquid detergent', 'Fabric softener']],
    ['Cleaners', ['Floor cleaners', 'Glass cleaners', 'Toilet cleaners', 'Dishwash']],
    ['Cleaning tools', ['Mops', 'Brooms', 'Sponges and cloths']],
    ['Paper and disposables', ['Tissues', 'Kitchen rolls', 'Garbage bags']],
  ]),
  g('cycles', 'Bicycles and outdoor', ['cycle', 'bicycle', 'scooter', 'camping', 'outdoor', 'hiking'], [
    ['Bicycles', ['Kids cycles', 'Mountain bikes', 'Road bikes']],
    ['Scooters', ['Kids scooters', 'Electric scooters']],
    ['Camping', ['Tents', 'Sleeping bags', 'Torches']],
    ['Cycling accessories', ['Helmets', 'Locks', 'Lights']],
  ]),
];

export const CATEGORY_LIBRARY: LibraryGroup[] = [
  ...STARTER_KITS.map((k) => ({
    id: `kit-${k.id}`,
    label: k.label,
    keywords: [k.id, ...k.description.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2)],
    tree: k.categories.map((c) => ({ name: c.name, children: c.children ?? [] })),
  })),
  ...EXTRA,
];
