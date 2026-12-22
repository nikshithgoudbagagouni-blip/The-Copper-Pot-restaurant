const bcrypt = require('bcryptjs');

const categories = [
  { id: 1, name: 'Soups' },
  { id: 2, name: 'Starters' },
  { id: 3, name: 'Main Course' },
  { id: 4, name: 'Breads' },
  { id: 5, name: 'Rice & Biryani' },
  { id: 6, name: 'Beverages' },
  { id: 7, name: 'Desserts' }
];

const menuItems = [
  {
    id: 1,
    name: 'Tomato Basil Soup',
    description: 'Creamy tomato soup flavored with fresh basil, served with crunchy croutons.',
    category_id: 1,
    price: 120.00,
    image_url: 'https://images.unsplash.com/photo-1547592165-e1d17fed6005?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 2,
    name: 'Hot & Sour Manchow Soup',
    description: 'A spicy Indo-Chinese soup with vegetables, ginger, garlic, and crispy noodles.',
    category_id: 1,
    price: 130.00,
    image_url: 'https://images.unsplash.com/photo-1607532941433-304659e8198a?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 3,
    name: 'Tandoori Paneer Tikka',
    description: 'Cottage cheese cubes marinated in spiced yogurt and grilled to perfection in clay oven.',
    category_id: 2,
    price: 240.00,
    image_url: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 4,
    name: 'Hara Bhara Kabab',
    description: 'Pan-fried spiced patties made with spinach, green peas, potatoes, and cottage cheese.',
    category_id: 2,
    price: 210.00,
    image_url: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 5,
    name: 'Murgh Malai Tikka',
    description: 'Boneless chicken pieces marinated in cream, cheese, and mild spices, chargrilled.',
    category_id: 2,
    price: 290.00,
    image_url: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 6,
    name: 'Paneer Butter Masala',
    description: 'Soft cottage cheese cubes cooked in a rich, creamy, and mildly sweet tomato-onion gravy.',
    category_id: 3,
    price: 260.00,
    image_url: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 7,
    name: 'Kadai Chicken (Peshawari)',
    description: 'Tender chicken cooked with bell peppers, onions, tomatoes, and freshly ground spices.',
    category_id: 3,
    price: 310.00,
    image_url: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 8,
    name: 'Dal Makhani (24-Hour Cook)',
    description: 'Black lentils and red kidney beans slow-cooked overnight with butter and fresh cream.',
    category_id: 3,
    price: 220.00,
    image_url: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 9,
    name: 'Garlic Butter Naan',
    description: 'Leavened clay-oven flatbread topped with minced garlic and brushed with premium butter.',
    category_id: 4,
    price: 55.00,
    image_url: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 10,
    name: 'Tandoori Roti',
    description: 'Whole wheat flatbread baked in a traditional clay oven.',
    category_id: 4,
    price: 25.00,
    image_url: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 11,
    name: 'Peshawari Mutton Biryani',
    description: 'Fragrant Basmati rice layered with succulent mutton pieces, saffron, and aromatic spices.',
    category_id: 5,
    price: 340.00,
    image_url: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 12,
    name: 'Subz Dum Biryani',
    description: 'Slow-cooked Basmati rice with fresh seasonal vegetables, mint, and saffron.',
    category_id: 5,
    price: 240.00,
    image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 13,
    name: 'Mango Cardamom Lassi',
    description: 'Thick, creamy yogurt drink blended with sweet mango pulp and a touch of cardamom.',
    category_id: 6,
    price: 90.00,
    image_url: 'https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=500&q=80',
    is_available: true
  },
  {
    id: 14,
    name: 'Elachi Gulab Jamun (2 Pcs)',
    description: 'Deep-fried milk dumplings soaked in a hot, cardamom-scented sugar syrup.',
    category_id: 7,
    price: 80.00,
    image_url: 'https://images.unsplash.com/photo-1589135306090-e555e64f8a09?auto=format&fit=crop&w=500&q=80',
    is_available: true
  }
];

const floors = [
  { id: 1, name: 'Ground Floor', status: 'active' },
  { id: 2, name: 'First Floor', status: 'active' },
  { id: 3, name: 'Rooftop Lounge', status: 'active' }
];

const tables = [
  { id: 1, floor_id: 1, table_number: '1', name: 'Table 1', status: 'active', qr_code_key: 'gf-1' },
  { id: 2, floor_id: 1, table_number: '2', name: 'Table 2', status: 'active', qr_code_key: 'gf-2' },
  { id: 3, floor_id: 1, table_number: '3', name: 'Table 3', status: 'active', qr_code_key: 'gf-3' },
  { id: 4, floor_id: 2, table_number: '4', name: 'Table 4', status: 'active', qr_code_key: 'f1-4' },
  { id: 5, floor_id: 2, table_number: '5', name: 'Table 5', status: 'active', qr_code_key: 'f1-5' },
  { id: 6, floor_id: 3, table_number: '6', name: 'Table 6', status: 'active', qr_code_key: 'rt-6' },
  { id: 7, floor_id: 3, table_number: '7', name: 'Table 7', status: 'active', qr_code_key: 'rt-7' }
];

const getStaff = () => [
  {
    id: 1,
    name: 'Administrator',
    username: 'admin',
    password_hash: bcrypt.hashSync('admin123', 10),
    pin: null,
    role: 'admin',
    status: 'active'
  },
  {
    id: 2,
    name: 'Ravi Kumar',
    username: null,
    password_hash: null,
    pin: '1111',
    role: 'waiter',
    status: 'active'
  },
  {
    id: 3,
    name: 'Arun Singh',
    username: null,
    password_hash: null,
    pin: '2222',
    role: 'waiter',
    status: 'active'
  },
  {
    id: 4,
    name: 'Kiran Sharma',
    username: null,
    password_hash: null,
    pin: '3333',
    role: 'waiter',
    status: 'active'
  },
  {
    id: 5,
    name: 'Chef Sanjay',
    username: null,
    password_hash: null,
    pin: '5555',
    role: 'kitchen',
    status: 'active'
  }
];

const waiterTables = [
  { waiter_id: 2, table_id: 1 },
  { waiter_id: 2, table_id: 2 },
  { waiter_id: 2, table_id: 3 },
  { waiter_id: 3, table_id: 4 },
  { waiter_id: 3, table_id: 5 },
  { waiter_id: 4, table_id: 6 },
  { waiter_id: 4, table_id: 7 }
];

// Non-vegetarian dishes (all others are vegetarian)
const NON_VEG_IDS = [5, 7, 11];

module.exports = {
  categories,
  menuItems: menuItems.map(m => ({ ...m, is_veg: !NON_VEG_IDS.includes(m.id) })),
  floors,
  tables,
  getStaff,
  waiterTables
};
