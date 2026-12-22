// ------------------------------------------------------------------
// Five Guyz – Mandi & Family Restaurant
// Safe, Repeatable, Idempotent Menu Import Script
//
// - Non-destructive: never drops/resets tables, never deletes legacy
//   categories, table_categories, staff, floors, tables, bills, or orders.
// - Soft-archives the 14 legacy Prakriti seed dishes (is_deleted=1,
//   is_available=0) so past invoices & order_items remain 100% intact.
// - Upserts all 20 Five Guyz categories, 109 unique dishes, 208 base
//   portion variants, and 10 optional "1 by 2 (Split)" (₹10) soup add-ons.
// - Keeps 3 Extra Items with unconfirmed dietary status unpublished
//   (is_available=0, is_veg=NULL) until manually confirmed.
// ------------------------------------------------------------------
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const db = require('./db');
const seedData = require('./seedData');

const SOUP_SPLIT_ADDON = [{ name: '1 by 2 (Split)', price: 10, is_available: true }];

const CATEGORIES = [
  'Veg Soups',
  'Non-Veg Soups',
  'Veg Starters',
  'Veg Specials',
  'Veg Platter',
  'Non-Veg Starters',
  'Non-Veg Platter',
  'Biryani',
  'Special Cooker Pulao',
  'Chicken Mandi',
  'Mutton Mandi',
  'Fish Mandi',
  'Prawns Mandi',
  'Mixed Mandi',
  'Paneer Mandi',
  'Extra Items',
  'Milkshakes',
  'Ice Cream Milkshakes',
  'Mojitos & Mocktails',
  'Desserts'
];

const MENU_CATALOG = [
  // ================= 1. VEG SOUPS (Page 1) =================
  {
    category: 'Veg Soups',
    name: 'Sweet Corn Soup',
    originalName: 'Sweet Corn',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Classic sweet corn vegetarian soup. Optional 1 by 2 (Split) available for ₹10 extra.',
    variants: [{ label: 'Regular', price: 100 }],
    addons: SOUP_SPLIT_ADDON
  },
  {
    category: 'Veg Soups',
    name: 'Hot and Sour Soup',
    originalName: 'Hot and Sour',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Tangy and spicy vegetarian hot and sour soup. Optional 1 by 2 (Split) available for ₹10 extra.',
    variants: [{ label: 'Regular', price: 100 }],
    addons: SOUP_SPLIT_ADDON
  },
  {
    category: 'Veg Soups',
    name: 'Veg Manchow Soup',
    originalName: 'Veg Manchow',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Savory Indo-Chinese vegetable Manchow soup. Optional 1 by 2 (Split) available for ₹10 extra.',
    variants: [{ label: 'Regular', price: 100 }],
    addons: SOUP_SPLIT_ADDON
  },
  {
    category: 'Veg Soups',
    name: 'Lemon Coriander Soup',
    originalName: 'Lemon Coriander',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Refreshing lemon and fresh coriander vegetable soup. Optional 1 by 2 (Split) available for ₹10 extra.',
    variants: [{ label: 'Regular', price: 100 }],
    addons: SOUP_SPLIT_ADDON
  },
  {
    category: 'Veg Soups',
    name: 'Veg Clear Soup',
    originalName: 'Veg Clear Soup',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Light aromatic vegetable clear soup. Optional 1 by 2 (Split) available for ₹10 extra.',
    variants: [{ label: 'Regular', price: 100 }],
    addons: SOUP_SPLIT_ADDON
  },

  // ================= 2. NON-VEG SOUPS (Page 1) =================
  {
    category: 'Non-Veg Soups',
    name: 'Chicken Manchow Soup',
    originalName: 'Chicken Manchow Soup',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: false,
    is_available: true,
    description: 'Rich spicy chicken Manchow soup. Optional 1 by 2 (Split) available for ₹10 extra.',
    variants: [{ label: 'Regular', price: 120 }],
    addons: SOUP_SPLIT_ADDON
  },
  {
    category: 'Non-Veg Soups',
    name: 'Chicken Hot and Sour Soup',
    originalName: 'Chicken Hot and Sour',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: false,
    is_available: true,
    description: 'Spicy and tangy chicken hot and sour soup. Optional 1 by 2 (Split) available for ₹10 extra.',
    variants: [{ label: 'Regular', price: 120 }],
    addons: SOUP_SPLIT_ADDON
  },
  {
    category: 'Non-Veg Soups',
    name: 'Chicken Corn Soup',
    originalName: 'Chicken Corn Soup',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: false,
    is_available: true,
    description: 'Comforting sweet corn and tender chicken soup. Optional 1 by 2 (Split) available for ₹10 extra.',
    variants: [{ label: 'Regular', price: 120 }],
    addons: SOUP_SPLIT_ADDON
  },
  {
    category: 'Non-Veg Soups',
    name: 'Chicken Clear Soup',
    originalName: 'Chicken Clear Soup',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: false,
    is_available: true,
    description: 'Light seasoned chicken clear broth soup. Optional 1 by 2 (Split) available for ₹10 extra.',
    variants: [{ label: 'Regular', price: 120 }],
    addons: SOUP_SPLIT_ADDON
  },
  {
    category: 'Non-Veg Soups',
    name: 'Chicken Lemon Coriander Soup',
    originalName: 'Chicken Lemon Coriander Soup',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: false,
    is_available: true,
    description: 'Zesty lemon and coriander chicken soup. Optional 1 by 2 (Split) available for ₹10 extra.',
    variants: [{ label: 'Regular', price: 120 }],
    addons: SOUP_SPLIT_ADDON
  },

  // ================= 3. VEG STARTERS (Page 1: Our Manchuria's & Our 65's) =================
  {
    category: 'Veg Starters',
    name: 'Veg Manchuria',
    originalName: 'Veg Manchuria',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'House special crispy vegetable Manchuria tossed in savory garlic-soy sauce.',
    variants: [{ label: 'Single', price: 100 }, { label: 'Full', price: 150 }]
  },
  {
    category: 'Veg Starters',
    name: 'Gobi Manchuria',
    originalName: 'Gobi Manchuria',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Crispy cauliflower florets tossed in signature Manchuria glaze.',
    variants: [{ label: 'Single', price: 120 }, { label: 'Full', price: 160 }]
  },
  {
    category: 'Veg Starters',
    name: 'Mushroom Manchuria',
    originalName: 'Mushrm Manchuria',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Golden-fried mushrooms tossed in aromatic Manchuria sauce.',
    variants: [{ label: 'Single', price: 140 }, { label: 'Full', price: 200 }]
  },
  {
    category: 'Veg Starters',
    name: 'Baby Corn Manchuria',
    originalName: 'B-Corn Manchuria',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Crispy baby corn tossed in house-style Manchuria spices.',
    variants: [{ label: 'Single', price: 140 }, { label: 'Full', price: 200 }]
  },
  {
    category: 'Veg Starters',
    name: 'Paneer Manchuria',
    originalName: 'Paneer Manchuria',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Soft paneer cubes tossed in rich Indo-Chinese Manchuria sauce.',
    variants: [{ label: 'Single', price: 140 }, { label: 'Full', price: 200 }]
  },
  {
    category: 'Veg Starters',
    name: 'Veg 65',
    originalName: 'Veg 65',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Spicy South-Indian style crispy Veg 65 tempered with curry leaves.',
    variants: [{ label: 'Single', price: 110 }, { label: 'Full', price: 150 }]
  },
  {
    category: 'Veg Starters',
    name: 'Gobi 65',
    originalName: 'Gobi 65',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Spiced crispy cauliflower florets in signature 65 seasoning.',
    variants: [{ label: 'Single', price: 120 }, { label: 'Full', price: 160 }]
  },
  {
    category: 'Veg Starters',
    name: 'Mushroom 65',
    originalName: 'Mushroom 65',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Crisp fried mushrooms tossed in fiery 65 masala.',
    variants: [{ label: 'Single', price: 150 }, { label: 'Full', price: 200 }]
  },
  {
    category: 'Veg Starters',
    name: 'Baby Corn 65',
    originalName: 'Baby Corn 65',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Crunchy spiced baby corn prepared in classic 65 style.',
    variants: [{ label: 'Single', price: 150 }, { label: 'Full', price: 200 }]
  },
  {
    category: 'Veg Starters',
    name: 'Paneer 65',
    originalName: 'Paneer 65',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Tender spiced paneer cubes fried crisp with curry leaves and chilies.',
    variants: [{ label: 'Single', price: 150 }, { label: 'Full', price: 200 }]
  },

  // ================= 4. VEG SPECIALS (Page 1) =================
  {
    category: 'Veg Specials',
    name: 'Paneer Majestic',
    originalName: 'Paneer Majestic',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Hyderabadi-style spiced paneer strips tossed in creamy, aromatic masala.',
    variants: [{ label: 'Single', price: 160 }, { label: 'Full', price: 220 }]
  },
  {
    category: 'Veg Specials',
    name: 'Diamond Paneer',
    originalName: 'Diamond Paneer',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Chef special Diamond Paneer starter with signature spice blend.',
    variants: [{ label: 'Single', price: 160 }, { label: 'Full', price: 220 }]
  },
  {
    category: 'Veg Specials',
    name: 'American Paneer',
    originalName: 'America Paneer',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Five Guyz house special American Paneer starter.',
    variants: [{ label: 'Single', price: 160 }, { label: 'Full', price: 220 }]
  },
  {
    category: 'Veg Specials',
    name: 'Crunchy Paneer',
    originalName: 'Crunchi Paneer',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Extra-crisp seasoned cottage cheese bites served hot.',
    variants: [{ label: 'Single', price: 160 }, { label: 'Full', price: 220 }]
  },
  {
    category: 'Veg Specials',
    name: 'Butter Garlic Paneer',
    originalName: 'Butr G-Paneer',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Soft paneer tossed in rich butter and roasted garlic glaze.',
    variants: [{ label: 'Single', price: 160 }, { label: 'Full', price: 220 }]
  },
  {
    category: 'Veg Specials',
    name: 'Paneer 555',
    originalName: 'Paneer 555',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Crispy fried paneer tossed in bold 555 spice tempering.',
    variants: [{ label: 'Single', price: 160 }, { label: 'Full', price: 220 }]
  },
  {
    category: 'Veg Specials',
    name: 'Butter Garlic Mushroom',
    originalName: 'B-Garlic Mushrm',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Button mushrooms sautéed in rich butter and fragrant garlic.',
    variants: [{ label: 'Single', price: 160 }, { label: 'Full', price: 220 }]
  },
  {
    category: 'Veg Specials',
    name: 'Crispy Corn CPP',
    originalName: 'Crispy Corn CPP',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Crispy golden corn specialty (exact PDF name Crispy Corn CPP preserved).',
    variants: [{ label: 'Single', price: 160 }, { label: 'Full', price: 220 }]
  },
  {
    category: 'Veg Specials',
    name: 'Dragon Paneer',
    originalName: 'Dragon Paneer',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Wok-tossed crispy paneer in fiery sweet-chili dragon sauce.',
    variants: [{ label: 'Single', price: 160 }, { label: 'Full', price: 220 }]
  },

  // ================= 5. VEG PLATTER (Page 1) =================
  {
    category: 'Veg Platter',
    name: 'Veg Platter',
    originalName: 'Veg Platter',
    sourcePdf: 'DocScanner Nov 29, 2026 11-58 AM.pdf',
    is_veg: true,
    is_available: true,
    description: 'Assorted vegetarian starter platter curated by our chef for sharing.',
    variants: [{ label: 'Regular', price: 340 }]
  },

  // ================= 6. NON-VEG STARTERS (Page 2) =================
  {
    category: 'Non-Veg Starters',
    name: 'Chicken Manchuria',
    originalName: 'Chicken Manchuria',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Juicy chicken morsels tossed in bold garlic-soy Manchuria sauce.',
    variants: [{ label: 'Single', price: 180 }, { label: 'Full', price: 270 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Chicken 65',
    originalName: 'Chicken 65',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Classic fiery boneless Chicken 65 with curry leaves and green chilies.',
    variants: [{ label: 'Single', price: 180 }, { label: 'Full', price: 270 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Chicken Chilli',
    originalName: 'Chicken Chilli',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Wok-tossed chicken with bell peppers, onions, and chili sauce.',
    variants: [{ label: 'Single', price: 180 }, { label: 'Full', price: 270 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Chicken Fry',
    originalName: 'Chicken Fry',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Aromatic spiced South-Indian style pan-fried chicken.',
    variants: [{ label: 'Single', price: 180 }, { label: 'Full', price: 280 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Chicken Majestic',
    originalName: 'Chicken Majestic',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Signature Hyderabadi spiced chicken strips coated in creamy yogurt-spice glaze.',
    variants: [{ label: 'Single', price: 190 }, { label: 'Full', price: 290 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Pepper Chicken',
    originalName: 'Pepper Chicken',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Tender chicken sautéed with freshly crushed black pepper and aromatics.',
    variants: [{ label: 'Single', price: 190 }, { label: 'Full', price: 290 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Salt & Pepper Chicken',
    originalName: 'Salt & Pepper Chk',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Crisp fried chicken tossed with cracked black pepper, sea salt, and scallions.',
    variants: [{ label: 'Single', price: 190 }, { label: 'Full', price: 290 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Butter Garlic Chicken',
    originalName: 'Butter Garlic Chk',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Succulent chicken glazed in melted butter and roasted garlic.',
    variants: [{ label: 'Single', price: 190 }, { label: 'Full', price: 290 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Kaju Chicken',
    originalName: 'Kaju Chicken',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Rich spiced chicken starter finished with roasted cashew nuts.',
    variants: [{ label: 'Single', price: 190 }, { label: 'Full', price: 290 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Chicken 555',
    originalName: 'Chicken 555',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Crispy fried chicken strips tossed in signature spicy 555 masala.',
    variants: [{ label: 'Single', price: 190 }, { label: 'Full', price: 290 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Apollo Chicken',
    originalName: 'Appollo Chicken',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Popular Hyderabadi boneless Apollo Chicken tossed with curry leaves and chilies.',
    variants: [{ label: 'Single', price: 190 }, { label: 'Full', price: 290 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Chicken Mongolia',
    originalName: 'Chicken Mangolia',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Tender chicken wok-tossed in rich savory Mongolian-style sauce.',
    variants: [{ label: 'Single', price: 190 }, { label: 'Full', price: 290 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Dragon Chicken',
    originalName: 'Dragon Chicken',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Crispy chicken strips tossed in bold sweet-and-spicy dragon sauce.',
    variants: [{ label: 'Single', price: 190 }, { label: 'Full', price: 290 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Chicken Drumstick (Dry)',
    originalName: 'Chk Drumstick (Dry)',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Crispy spiced chicken drumsticks served dry (Single: 4 Pcs / Full: 8 Pcs).',
    variants: [{ label: 'Single (4 Pcs)', price: 190 }, { label: 'Full (8 Pcs)', price: 300 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Chicken Lollipop (Wet)',
    originalName: 'Chk Lolipop (Wet)',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Juicy chicken lollipops coated in glossy spiced sauce (Single: 4 Pcs / Full: 8 Pcs).',
    variants: [{ label: 'Single (4 Pcs)', price: 200 }, { label: 'Full (8 Pcs)', price: 300 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Chicken Wings (Wet)',
    originalName: 'Chicken Wings (Wet)',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Succulent chicken wings tossed in tangy house sauce (Single: 4 Pcs / Full: 8 Pcs).',
    variants: [{ label: 'Single (4 Pcs)', price: 160 }, { label: 'Full (8 Pcs)', price: 280 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Apollo Fish',
    originalName: 'Appollo Fish',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Boneless fish fillets tossed in signature Hyderabadi Apollo spices.',
    variants: [{ label: 'Single', price: 240 }, { label: 'Full', price: 340 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Chilli Fish',
    originalName: 'Chilli Fish',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Crispy fish fillets wok-tossed with green chilies, capsicum, and soy glaze.',
    variants: [{ label: 'Single', price: 240 }, { label: 'Full', price: 340 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Pepper Prawns',
    originalName: 'Pepper Prawns',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Juicy prawns stir-fried with freshly cracked black pepper and spices.',
    variants: [{ label: 'Single', price: 250 }, { label: 'Full', price: 360 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Loose Prawns',
    originalName: 'Loose Prawns',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Crispy fried prawns seasoned with garlic, chilies, and aromatic spices.',
    variants: [{ label: 'Single', price: 250 }, { label: 'Full', price: 360 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Schezwan Prawns',
    originalName: 'Schezwan Prawns',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Succulent prawns tossed in bold fiery Schezwan sauce.',
    variants: [{ label: 'Single', price: 250 }, { label: 'Full', price: 360 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Salt & Pepper Prawns',
    originalName: 'Salt & Pepper Prn',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Crisp prawns finished with coarse black pepper, salt, and spring onions.',
    variants: [{ label: 'Single', price: 250 }, { label: 'Full', price: 360 }]
  },
  {
    category: 'Non-Veg Starters',
    name: 'Butter Garlic Prawns',
    originalName: 'Butter Garlic Prn',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Tender prawns glazed in fragrant butter and golden garlic.',
    variants: [{ label: 'Single', price: 250 }, { label: 'Full', price: 360 }]
  },

  // ================= 7. NON-VEG PLATTER (Page 2) =================
  {
    category: 'Non-Veg Platter',
    name: 'Non-Veg Platter',
    originalName: 'Non-Veg Platter',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Chef curated grand assortment of signature non-vegetarian starters.',
    variants: [{ label: 'Regular', price: 489 }]
  },

  // ================= 8. BIRYANI (Page 2) =================
  {
    category: 'Biryani',
    name: 'Veg Biryani',
    originalName: 'Veg Biryani',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Royal aromatic basmati rice dum-cooked with garden vegetables and saffron.',
    variants: [
      { label: 'Single', price: 149 },
      { label: 'Full', price: 289 },
      { label: 'Family', price: 549 },
      { label: 'Jumbo', price: 749 }
    ]
  },
  {
    category: 'Biryani',
    name: 'Paneer Biryani',
    originalName: 'Paneer Biryani',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Fragrant dum biryani layered with spiced cottage cheese cubes.',
    variants: [
      { label: 'Single', price: 149 },
      { label: 'Full', price: 289 },
      { label: 'Family', price: 549 },
      { label: 'Jumbo', price: 749 }
    ]
  },
  {
    category: 'Biryani',
    name: 'Mushroom Biryani',
    originalName: 'Mushroom Biryani',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Flavorful basmati biryani layered with spiced button mushrooms.',
    variants: [
      { label: 'Single', price: 149 },
      { label: 'Full', price: 289 },
      { label: 'Family', price: 549 },
      { label: 'Jumbo', price: 749 }
    ]
  },
  {
    category: 'Biryani',
    name: 'Chicken Biryani',
    originalName: 'Chicken Biryani',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Traditional royal Hyderabadi chicken dum biryani infused with whole spices.',
    variants: [
      { label: 'Single', price: 169 },
      { label: 'Full', price: 309 },
      { label: 'Family', price: 599 },
      { label: 'Jumbo', price: 799 }
    ]
  },
  {
    category: 'Biryani',
    name: 'Chicken 65 Biryani',
    originalName: 'Chicken 65 Biryani',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Aromatic biryani topped with crispy, spicy Chicken 65 pieces.',
    variants: [
      { label: 'Single', price: 179 },
      { label: 'Full', price: 329 },
      { label: 'Family', price: 659 },
      { label: 'Jumbo', price: 859 }
    ]
  },
  {
    category: 'Biryani',
    name: 'Chicken Fry Piece Biryani',
    originalName: 'Chicken Fry Piece',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Spiced basmati biryani served with richly roasted fry-piece chicken.',
    variants: [
      { label: 'Single', price: 189 },
      { label: 'Full', price: 339 },
      { label: 'Family', price: 679 },
      { label: 'Jumbo', price: 899 }
    ]
  },
  {
    category: 'Biryani',
    name: 'Mutton Fry Piece Biryani',
    originalName: 'Mutton Fry Piece',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Royal biryani paired with slow-cooked spiced mutton fry pieces.',
    variants: [
      { label: 'Single', price: 229 },
      { label: 'Full', price: 389 },
      { label: 'Family', price: 749 },
      { label: 'Jumbo', price: 949 }
    ]
  },
  {
    category: 'Biryani',
    name: 'Mutton Keema Biryani',
    originalName: 'Mutton Keema Biryani',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Aromatic biryani layered with richly spiced minced mutton keema.',
    variants: [
      { label: 'Single', price: 259 },
      { label: 'Full', price: 459 }
    ]
  },
  {
    category: 'Biryani',
    name: 'Fish Biryani',
    originalName: 'Fish Biryani',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Delicately spiced fish pieces layered with fragrant long-grain basmati rice.',
    variants: [
      { label: 'Single', price: 209 },
      { label: 'Full', price: 369 },
      { label: 'Family', price: 749 },
      { label: 'Jumbo', price: 969 }
    ]
  },
  {
    category: 'Biryani',
    name: 'Prawns Biryani',
    originalName: 'Prawns Biryani',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Succulent coastal spiced prawns dum-cooked with saffron basmati rice.',
    variants: [
      { label: 'Single', price: 229 },
      { label: 'Full', price: 399 },
      { label: 'Family', price: 769 },
      { label: 'Jumbo', price: 999 }
    ]
  },
  {
    category: 'Biryani',
    name: 'Chicken Lollipop Biryani',
    originalName: 'Chicken Lollypop Biryani',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Flavorful biryani served with crispy spiced chicken lollipops.',
    variants: [
      { label: 'Single', price: 229 },
      { label: 'Full', price: 399 }
    ]
  },

  // ================= 9. SPECIAL COOKER PULAO (Page 2) =================
  {
    category: 'Special Cooker Pulao',
    name: 'Mix Veg Juicy Pulao',
    originalName: 'Mix Veg Juicy Pulao',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Signature cooker-style juicy pulao cooked with assorted vegetables and house spices.',
    variants: [{ label: 'Regular', price: 399 }]
  },
  {
    category: 'Special Cooker Pulao',
    name: 'Paneer Juicy Pulao',
    originalName: 'Paneer Juicy Pulao',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Rich cooker-style juicy pulao infused with tender spiced paneer.',
    variants: [{ label: 'Regular', price: 429 }]
  },
  {
    category: 'Special Cooker Pulao',
    name: 'Chicken Juicy Pulao',
    originalName: 'Chicken Juicy Pulao',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Flavor-packed cooker-style juicy chicken pulao finished with aromatic masala.',
    variants: [{ label: 'Regular', price: 459 }]
  },
  {
    category: 'Special Cooker Pulao',
    name: 'Mutton Juicy Pulao',
    originalName: 'Mutton Juicy Pulao',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Slow-cooked tender mutton juicy pulao crafted in traditional cooker style.',
    variants: [{ label: 'Regular', price: 599 }]
  },

  // ================= 10. CHICKEN MANDI (Mandi Right/Chicken-Mutton Panel) =================
  {
    category: 'Chicken Mandi',
    name: 'Chicken Fry Mandi',
    originalName: 'Chicken Fry Mandi',
    sourcePdf: 'mandi_menu_right_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Authentic Arabian Mandi rice topped with crispy spiced fry chicken pieces.',
    variants: [
      { label: '1 Pc', price: 259 },
      { label: '2 Pc', price: 459 },
      { label: '3 Pc', price: 669 },
      { label: '4 Pc', price: 929 }
    ]
  },
  {
    category: 'Chicken Mandi',
    name: 'Chicken Juicy Mandi',
    originalName: 'Chicken Juicy Mandi',
    sourcePdf: 'mandi_menu_right_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Fragrant Mandi rice paired with succulent slow-simmered juicy chicken.',
    variants: [
      { label: '1 Pc', price: 299 },
      { label: '2 Pc', price: 569 },
      { label: '3 Pc', price: 839 },
      { label: '4 Pc', price: 969 }
    ]
  },

  // ================= 11. MUTTON MANDI (Mandi Right/Chicken-Mutton Panel) =================
  {
    category: 'Mutton Mandi',
    name: 'Mutton Fry Mandi',
    originalName: 'Mutton Fry Mandi',
    sourcePdf: 'mandi_menu_right_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Aromatic Mandi platter served with tender roasted mutton fry pieces.',
    variants: [
      { label: '1 Pc', price: 329 },
      { label: '2 Pc', price: 599 },
      { label: '3 Pc', price: 869 },
      { label: '4 Pc', price: 1059 }
    ]
  },
  {
    category: 'Mutton Mandi',
    name: 'Mutton Juicy Mandi',
    originalName: 'Mutton Juicy Mandi',
    sourcePdf: 'mandi_menu_right_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Signature Mandi rice crowned with richly braised juicy mutton pieces.',
    variants: [
      { label: '1 Pc', price: 349 },
      { label: '2 Pc', price: 629 },
      { label: '3 Pc', price: 899 },
      { label: '4 Pc', price: 1159 }
    ]
  },
  {
    category: 'Mutton Mandi',
    name: 'Mutton Ghee Roast Mandi',
    originalName: 'Mutton Ghee Roast',
    sourcePdf: 'mandi_menu_right_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Fragrant Mandi rice paired with aromatic pure-ghee roasted mutton.',
    variants: [
      { label: '1 Pc', price: 359 },
      { label: '2 Pc', price: 639 },
      { label: '3 Pc', price: 929 },
      { label: '4 Pc', price: 1149 }
    ]
  },

  // ================= 12. FISH MANDI (Mandi Left/Fish-Prawns-Mixed-Extra Panel) =================
  {
    category: 'Fish Mandi',
    name: 'Fish Fry Mandi',
    originalName: 'Fish Fry Mandi',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Traditional Mandi rice served with golden-spiced whole fish fry.',
    variants: [
      { label: '1 Pc', price: 399 },
      { label: '2 Pc', price: 609 },
      { label: '3 Pc', price: 899 },
      { label: '4 Pc', price: 1149 }
    ]
  },

  // ================= 13. PRAWNS MANDI (Mandi Left/Fish-Prawns-Mixed-Extra Panel) =================
  {
    category: 'Prawns Mandi',
    name: 'Fried Prawns Mandi',
    originalName: 'Fried Prawns Mandi',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Fragrant Mandi platter topped with crisp golden fried prawns.',
    variants: [{ label: 'Single', price: 269 }, { label: 'Full', price: 399 }]
  },
  {
    category: 'Prawns Mandi',
    name: 'Chilli Prawns Mandi',
    originalName: 'Chilli prawns Mandi',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Aromatic Mandi rice topped with spicy wok-tossed chilli prawns.',
    variants: [{ label: 'Single', price: 269 }, { label: 'Full', price: 409 }]
  },

  // ================= 14. MIXED MANDI (Mandi Left/Fish-Prawns-Mixed-Extra Panel) =================
  {
    category: 'Mixed Mandi',
    name: 'Chicken Fry & Juicy Mandi',
    originalName: 'Chicken Fry & Juicy Mandi',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Combo Mandi platter pairing both crispy fry chicken and juicy chicken.',
    variants: [{ label: '2 Pc', price: 559 }, { label: '4 Pc', price: 979 }]
  },
  {
    category: 'Mixed Mandi',
    name: 'Mutton Fry & Juicy Mandi',
    originalName: 'Mutton Fry & Juicy Mandi',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Royal combo Mandi platter pairing mutton fry and mutton juicy pieces.',
    variants: [{ label: '2 Pc', price: 629 }, { label: '4 Pc', price: 1129 }]
  },
  {
    category: 'Mixed Mandi',
    name: 'Chicken & Mutton Fry Mandi',
    originalName: 'Chicken & Mutton Fry Mandi',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Feast platter combining crispy chicken fry and tender mutton fry over Mandi rice.',
    variants: [{ label: '2 Pc', price: 579 }, { label: '4 Pc', price: 1009 }]
  },
  {
    category: 'Mixed Mandi',
    name: 'Chicken & Mutton Juicy Mandi',
    originalName: 'Chicken & Mutton Juicy Mandi',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Feast platter combining slow-braised juicy chicken and juicy mutton.',
    variants: [{ label: '2 Pc', price: 609 }, { label: '4 Pc', price: 1099 }]
  },
  {
    category: 'Mixed Mandi',
    name: 'Mixed Non-Veg Mandi',
    originalName: 'Mixed Non-Veg Mandi Family',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Grand family feast Mandi featuring our assorted signature non-veg cuts.',
    variants: [{ label: 'Family', price: 1299 }]
  },

  // ================= 15. PANEER MANDI (Page 2) =================
  {
    category: 'Paneer Mandi',
    name: 'Paneer Fry Mandi',
    originalName: 'Paneer Fry Mandi',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Vegetarian Mandi rice topped with spiced golden-fried paneer cubes.',
    variants: [
      { label: 'Single', price: 239 },
      { label: 'Full', price: 429 },
      { label: 'Family', price: 799 }
    ]
  },
  {
    category: 'Paneer Mandi',
    name: 'Paneer Juicy Mandi',
    originalName: 'Paneer Juicy Mandi',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Vegetarian Mandi rice paired with richly spiced juicy paneer.',
    variants: [
      { label: 'Single', price: 289 },
      { label: 'Full', price: 469 },
      { label: 'Family', price: 849 }
    ]
  },

  // ================= 16. EXTRA ITEMS (Mandi Left/Fish-Prawns-Mixed-Extra Panel) =================
  {
    category: 'Extra Items',
    name: 'Extra Fry Chicken',
    originalName: 'Extra Fry Chicken (1pc)',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Additional single piece of crispy Mandi fry chicken.',
    variants: [{ label: '1 Pc', price: 149 }]
  },
  {
    category: 'Extra Items',
    name: 'Extra Chicken Juicy',
    originalName: 'Extra Chicken Juicy (1pc)',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Additional single piece of juicy Mandi chicken.',
    variants: [{ label: '1 Pc', price: 189 }]
  },
  {
    category: 'Extra Items',
    name: 'Extra Fry Mutton',
    originalName: 'Extra Fry Mutton (1pc)',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Additional single piece of roasted Mandi fry mutton.',
    variants: [{ label: '1 Pc', price: 219 }]
  },
  {
    category: 'Extra Items',
    name: 'Extra Mutton Juicy',
    originalName: 'Extra Mutton Juicy (1pc)',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Additional single piece of braised juicy Mandi mutton.',
    variants: [{ label: '1 Pc', price: 229 }]
  },
  {
    category: 'Extra Items',
    name: 'Extra Fish Fry',
    originalName: 'Extra Fish Fry (1pc)',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: false,
    is_available: true,
    description: 'Additional single piece of spiced Mandi fish fry.',
    variants: [{ label: '1 Pc', price: 199 }]
  },
  {
    category: 'Extra Items',
    name: 'Extra Mandi Rice',
    originalName: 'Extra Mandi Rice',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: null,
    is_available: false,
    description: 'Unpublished pending confirmation of vegetarian preparation.',
    variants: [{ label: 'Regular', price: 149 }]
  },
  {
    category: 'Extra Items',
    name: 'Extra Mayonnaise',
    originalName: 'Extra Mayonnaise',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: null,
    is_available: false,
    description: 'Unpublished pending confirmation of whether eggless or contains egg.',
    variants: [{ label: 'Regular', price: 20 }]
  },
  {
    category: 'Extra Items',
    name: 'Extra Onions',
    originalName: 'Extra Onions',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Freshly sliced onions served on the side.',
    variants: [{ label: 'Regular', price: 20 }]
  },
  {
    category: 'Extra Items',
    name: 'Extra Gravy',
    originalName: 'Extra Gravy',
    sourcePdf: 'mandi_menu_left_panel (1)(1).pdf',
    is_veg: null,
    is_available: false,
    description: 'Unpublished pending confirmation of vegetarian or non-vegetarian preparation.',
    variants: [{ label: 'Regular', price: 40 }]
  },

  // ================= 17. MILKSHAKES (Page 2) =================
  {
    category: 'Milkshakes',
    name: 'Mango Milkshake',
    originalName: 'Mango Milkshake',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Chilled creamy mango milkshake.',
    variants: [{ label: 'Regular', price: 110 }]
  },
  {
    category: 'Milkshakes',
    name: 'Strawberry Milkshake',
    originalName: 'Strawberry Milkshake',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Sweet chilled strawberry milkshake.',
    variants: [{ label: 'Regular', price: 110 }]
  },
  {
    category: 'Milkshakes',
    name: 'Chocolate Milkshake',
    originalName: 'Chocolate Milkshake',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Rich thick chocolate milkshake.',
    variants: [{ label: 'Regular', price: 120 }]
  },
  {
    category: 'Milkshakes',
    name: 'Oreo Milkshake',
    originalName: 'Oreo Milkshake',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Creamy milkshake blended with crunchy Oreo cookies.',
    variants: [{ label: 'Regular', price: 130 }]
  },
  {
    category: 'Milkshakes',
    name: 'Blueberry Milkshake',
    originalName: 'Blueberry Milkshake',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Refreshing chilled blueberry milkshake.',
    variants: [{ label: 'Regular', price: 130 }]
  },

  // ================= 18. ICE CREAM MILKSHAKES (Page 2) =================
  {
    category: 'Ice Cream Milkshakes',
    name: 'Butterscotch Ice Cream Milkshake',
    originalName: 'Butterscotch',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Creamy butterscotch ice cream milkshake.',
    variants: [{ label: 'Regular', price: 65 }]
  },
  {
    category: 'Ice Cream Milkshakes',
    name: 'Mango Ice Cream Milkshake',
    originalName: 'Mango',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Sweet mango ice cream milkshake.',
    variants: [{ label: 'Regular', price: 65 }]
  },
  {
    category: 'Ice Cream Milkshakes',
    name: 'Strawberry Ice Cream Milkshake',
    originalName: 'Strawberry',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Chilled strawberry ice cream milkshake.',
    variants: [{ label: 'Regular', price: 65 }]
  },
  {
    category: 'Ice Cream Milkshakes',
    name: 'Chocolate Ice Cream Milkshake',
    originalName: 'Chocolate',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Rich chocolate ice cream milkshake.',
    variants: [{ label: 'Regular', price: 65 }]
  },
  {
    category: 'Ice Cream Milkshakes',
    name: 'Vanilla Ice Cream Milkshake',
    originalName: 'Vanilla',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Classic smooth vanilla ice cream milkshake.',
    variants: [{ label: 'Regular', price: 65 }]
  },

  // ================= 19. MOJITOS & MOCKTAILS (Page 2) =================
  {
    category: 'Mojitos & Mocktails',
    name: 'Lemon Mojito',
    originalName: 'Lemon Mojito',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Chilled sparkling lemon mojito refresher.',
    variants: [{ label: 'Regular', price: 90 }]
  },
  {
    category: 'Mojitos & Mocktails',
    name: 'Lemon & Mint Mojito',
    originalName: 'Lemon & Mint Mojito',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Refreshing muddled mint and fresh lemon mojito.',
    variants: [{ label: 'Regular', price: 90 }]
  },
  {
    category: 'Mojitos & Mocktails',
    name: 'Blueberry Mojito',
    originalName: 'Blueberry Mojito',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Chilled sparkling blueberry mojito.',
    variants: [{ label: 'Regular', price: 90 }]
  },
  {
    category: 'Mojitos & Mocktails',
    name: 'Mocktail Mojito',
    originalName: 'Mocktail Mojito',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'House signature non-alcoholic mocktail mojito.',
    variants: [{ label: 'Regular', price: 100 }]
  },
  {
    category: 'Mojitos & Mocktails',
    name: 'Cocktail Mojito',
    originalName: 'Cocktail Mojito',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'House special blended mojito cooler.',
    variants: [{ label: 'Regular', price: 100 }]
  },

  // ================= 20. DESSERTS (Page 2) =================
  {
    category: 'Desserts',
    name: 'Gulab Jamun',
    originalName: 'Gulab Jamun',
    sourcePdf: 'Five_Guys_Menu_Page_2(1).pdf',
    is_veg: true,
    is_available: true,
    description: 'Warm traditional milk-solid gulab jamun soaked in cardamom sugar syrup.',
    variants: [{ label: 'Regular', price: 30 }]
  }
];

function validateCatalogBeforeImport() {
  const catSet = new Set(CATEGORIES);
  if (CATEGORIES.length !== 20 || catSet.size !== 20) {
    throw new Error(`Expected 20 unique categories, found ${CATEGORIES.length}/${catSet.size}`);
  }
  if (MENU_CATALOG.length !== 109) {
    throw new Error(`Expected 109 unique dishes, found ${MENU_CATALOG.length}`);
  }

  const seenDishKeys = new Set();
  let totalVariants = 0;
  let totalAddons = 0;
  let unpublishedCount = 0;

  for (const item of MENU_CATALOG) {
    if (!catSet.has(item.category)) {
      throw new Error(`Unknown category "${item.category}" for dish "${item.name}"`);
    }
    const key = `${item.category.toLowerCase()}::${item.name.toLowerCase()}`;
    if (seenDishKeys.has(key)) {
      throw new Error(`Duplicate dish detected in catalog: ${item.category} -> ${item.name}`);
    }
    seenDishKeys.add(key);

    if (!Array.isArray(item.variants) || item.variants.length === 0) {
      throw new Error(`Dish "${item.name}" has no variants`);
    }
    const seenLabels = new Set();
    for (const v of item.variants) {
      if (!v.label || !Number.isFinite(v.price) || v.price <= 0) {
        throw new Error(`Invalid variant on "${item.name}": ${JSON.stringify(v)}`);
      }
      const lk = v.label.toLowerCase();
      if (seenLabels.has(lk)) throw new Error(`Duplicate variant "${v.label}" on "${item.name}"`);
      seenLabels.add(lk);
      totalVariants++;
    }

    if (Array.isArray(item.addons)) {
      for (const a of item.addons) {
        if (!a.name || !Number.isFinite(a.price) || a.price < 0) {
          throw new Error(`Invalid add-on on "${item.name}": ${JSON.stringify(a)}`);
        }
        totalAddons++;
      }
    }

    if (item.is_available === false) unpublishedCount++;
  }

  if (totalVariants !== 208) {
    throw new Error(`Expected 208 base variants, found ${totalVariants}`);
  }
  if (totalAddons !== 10) {
    throw new Error(`Expected 10 soup split add-ons, found ${totalAddons}`);
  }
  if (unpublishedCount !== 3) {
    throw new Error(`Expected 3 unpublished unconfirmed Extra items, found ${unpublishedCount}`);
  }

  return { categories: CATEGORIES.length, dishes: MENU_CATALOG.length, totalVariants, totalAddons, unpublishedCount };
}

async function runImport() {
  const precheck = validateCatalogBeforeImport();
  console.log('[IMPORT PRECHECK OK]', precheck);

  await db.initDb();

  const legacyNames = seedData.menuItems.map(m => m.name);

  const summary = await db.withTransaction(async (conn) => {
    // 1. Soft-archive the 14 legacy Prakriti dishes safely (preserve all FKs, order_items, bills, categories, table_categories)
    const [archRes] = await conn.query(
      'UPDATE menu_items SET is_deleted = 1, is_available = 0 WHERE name IN (?) AND is_deleted = 0',
      [legacyNames]
    );
    const archivedLegacyNow = archRes.affectedRows;

    const [[{ totalArchivedLegacy }]] = await conn.query(
      'SELECT COUNT(*) AS totalArchivedLegacy FROM menu_items WHERE name IN (?) AND is_deleted = 1 AND is_available = 0',
      [legacyNames]
    );

    // 2. Upsert all 20 Five Guyz categories safely (reuses existing "Desserts" without deleting any legacy category)
    const categoryIdByName = new Map();
    let categoriesInserted = 0;
    let categoriesReused = 0;

    for (const catName of CATEGORIES) {
      const [found] = await conn.query('SELECT id FROM categories WHERE LOWER(name) = LOWER(?) LIMIT 1', [catName]);
      if (found.length > 0) {
        categoryIdByName.set(catName, found[0].id);
        categoriesReused++;
      } else {
        const [ins] = await conn.query('INSERT INTO categories (name) VALUES (?)', [catName]);
        categoryIdByName.set(catName, ins.insertId);
        categoriesInserted++;
      }
    }

    // 3. Upsert all 109 Five Guyz dishes, 208 variants, and 10 optional soup add-ons idempotently
    let dishesInserted = 0;
    let dishesUpdated = 0;

    for (const item of MENU_CATALOG) {
      const categoryId = categoryIdByName.get(item.category);
      const basePrice = db.round2(Math.min(...item.variants.map(v => v.price)));
      const vegVal = item.is_veg === null ? null : (item.is_veg ? 1 : 0);
      const availVal = item.is_available ? 1 : 0;

      const [existing] = await conn.query(
        'SELECT id FROM menu_items WHERE category_id = ? AND LOWER(name) = LOWER(?) AND is_deleted = 0 LIMIT 1',
        [categoryId, item.name]
      );

      let menuItemId;
      if (existing.length > 0) {
        menuItemId = existing[0].id;
        await conn.query(
          'UPDATE menu_items SET name = ?, description = ?, price = ?, is_available = ?, is_veg = ? WHERE id = ?',
          [item.name, item.description || '', basePrice, availVal, vegVal, menuItemId]
        );
        dishesUpdated++;
      } else {
        const [ins] = await conn.query(
          'INSERT INTO menu_items (name, description, category_id, price, image_url, is_available, is_veg, is_deleted) VALUES (?, ?, ?, ?, NULL, ?, ?, 0)',
          [item.name, item.description || '', categoryId, basePrice, availVal, vegVal]
        );
        menuItemId = ins.insertId;
        dishesInserted++;
      }

      await db.syncMenuItemVariants(
        conn,
        menuItemId,
        item.variants.map((v, idx) => ({
          label: v.label,
          price: db.round2(v.price),
          is_available: true,
          sort_order: idx
        }))
      );

      await db.syncMenuItemAddons(
        conn,
        menuItemId,
        (item.addons || []).map((a, idx) => ({
          name: a.name,
          price: db.round2(a.price),
          is_available: a.is_available !== false,
          sort_order: idx
        }))
      );
    }

    // 4. Collect final verification counts inside transaction
    const [[{ activeDishes }]] = await conn.query('SELECT COUNT(*) AS activeDishes FROM menu_items WHERE is_deleted = 0');
    const [[{ publishedDishes }]] = await conn.query('SELECT COUNT(*) AS publishedDishes FROM menu_items WHERE is_deleted = 0 AND is_available = 1');
    const [[{ unpublishedDishes }]] = await conn.query('SELECT COUNT(*) AS unpublishedDishes FROM menu_items WHERE is_deleted = 0 AND is_available = 0');
    const [[{ totalVariantsInDb }]] = await conn.query('SELECT COUNT(*) AS totalVariantsInDb FROM menu_item_variants');
    const [[{ totalAddonsInDb }]] = await conn.query('SELECT COUNT(*) AS totalAddonsInDb FROM menu_item_addons');
    const [[{ totalCategoriesInDb }]] = await conn.query('SELECT COUNT(*) AS totalCategoriesInDb FROM categories');
    const [[{ totalTableCategories }]] = await conn.query('SELECT COUNT(*) AS totalTableCategories FROM table_categories');
    const [[{ totalBills }]] = await conn.query('SELECT COUNT(*) AS totalBills FROM bills');
    const [[{ totalOrders }]] = await conn.query('SELECT COUNT(*) AS totalOrders FROM orders');
    const [[{ totalOrderItems }]] = await conn.query('SELECT COUNT(*) AS totalOrderItems FROM order_items');

    return {
      archivedLegacyNow,
      totalArchivedLegacy,
      categoriesInserted,
      categoriesReused,
      totalCategoriesInDb,
      dishesInserted,
      dishesUpdated,
      activeDishes,
      publishedDishes,
      unpublishedDishes,
      totalVariantsInDb,
      totalAddonsInDb,
      totalTableCategories,
      totalBills,
      totalOrders,
      totalOrderItems
    };
  });

  console.log('[IMPORT COMPLETE]', JSON.stringify(summary, null, 2));
  await db.closePool();
  return summary;
}

if (require.main === module) {
  runImport()
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error('[IMPORT FAILED]', err);
      try { await db.closePool(); } catch {}
      process.exit(1);
    });
}

module.exports = { CATEGORIES, MENU_CATALOG, validateCatalogBeforeImport, runImport };
