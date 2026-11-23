/**
 * Seed Coastal Cup with menu, inventory, and sample loyalty customer.
 * Run: npm run seed  (from backend/)
 * Use --force to replace existing menu/inventory data.
 */
import { v4 as uuidv4 } from 'uuid';
import { loadStore, saveStore, mutateStore } from './utils/localStore.js';
import { isSupabaseConfigured } from './config/supabase.js';
import { dbSelect, dbInsert } from './services/db.js';
import { MENU_ITEM_IMAGES, INVENTORY_ITEM_IMAGES } from './data/menuImages.js';

const force = process.argv.includes('--force');

const INVENTORY = [
  { name: 'Arabica Beans', category: 'Ingredients', quantity: 50, unit: 'kg', low_stock_threshold: 10, supplier: 'Bean Bros Co.' },
  { name: 'Whole Milk', category: 'Dairy', quantity: 80, unit: 'L', low_stock_threshold: 20, supplier: 'Fresh Farm Dairy' },
  { name: 'Oat Milk', category: 'Dairy', quantity: 40, unit: 'L', low_stock_threshold: 15, supplier: 'Fresh Farm Dairy' },
  { name: 'Vanilla Syrup', category: 'Syrups', quantity: 30, unit: 'bottles', low_stock_threshold: 8, supplier: 'Flavor House' },
  { name: 'Caramel Syrup', category: 'Syrups', quantity: 25, unit: 'bottles', low_stock_threshold: 8, supplier: 'Flavor House' },
  { name: 'Paper Cups (12oz)', category: 'Supplies', quantity: 500, unit: 'pcs', low_stock_threshold: 100, supplier: 'PackRight Supplies' },
  { name: 'Rice', category: 'Ingredients', quantity: 100, unit: 'kg', low_stock_threshold: 25, supplier: 'Local Grain Co.' },
  { name: 'Chicken Fillet', category: 'Protein', quantity: 40, unit: 'kg', low_stock_threshold: 10, supplier: 'Coastal Poultry' },
  { name: 'Potato Fries', category: 'Frozen', quantity: 60, unit: 'kg', low_stock_threshold: 15, supplier: 'Frozen Foods PH' },
  { name: 'Pastry Dough', category: 'Bakery', quantity: 35, unit: 'kg', low_stock_threshold: 10, supplier: 'BakeMaster' },
];

function buildMenu(inventoryMap) {
  return [
    { name: 'Coastal Signature Latte', description: 'House blend espresso with steamed milk', category: 'Premium Coffee', price: 165, has_temperature: true, stock_count: 100, inv: 'Arabica Beans' },
    { name: 'Salted Caramel Macchiato', description: 'Espresso, vanilla, caramel drizzle', category: 'Premium Coffee', price: 185, has_temperature: true, stock_count: 80, inv: 'Caramel Syrup' },
    { name: 'Cold Brew Reserve', description: '18-hour steeped cold brew', category: 'Premium Coffee', price: 175, has_temperature: true, stock_count: 60, inv: 'Arabica Beans' },
    { name: 'Spanish Latte', description: 'Condensed milk and bold espresso', category: 'Premium Coffee', price: 155, has_temperature: true, stock_count: 90, inv: 'Arabica Beans' },
    { name: 'Matcha Cream Frappé', description: 'Ceremonial grade matcha blend', category: 'Non-Coffee', price: 195, has_temperature: true, stock_count: 50, inv: 'Whole Milk' },
    { name: 'Mango Passion Cooler', description: 'Tropical fruit refresher', category: 'Non-Coffee', price: 145, has_temperature: true, stock_count: 70, inv: 'Whole Milk' },
    { name: 'Dark Chocolate Mocha', description: 'Rich cocoa and espresso', category: 'Non-Coffee', price: 175, has_temperature: true, stock_count: 65, inv: 'Whole Milk' },
    { name: 'Iced Tea Lemonade', description: 'House-brewed tea with fresh lemon', category: 'Non-Coffee', price: 120, has_temperature: true, stock_count: 100, inv: null },
    { name: 'Garlic Butter Rice Bowl', description: 'Garlic rice with butter and herbs', category: 'Rice Meals', price: 89, has_temperature: false, stock_count: 40, inv: 'Rice' },
    { name: 'Grilled Chicken Rice', description: 'Char-grilled chicken over garlic rice', category: 'Rice Meals', price: 149, has_temperature: false, stock_count: 35, inv: 'Chicken Fillet' },
    { name: 'Beef Tapa Rice', description: 'Sweet cured beef with sunny egg', category: 'Rice Meals', price: 159, has_temperature: false, stock_count: 30, inv: 'Rice' },
    { name: 'Tuna Mayo Rice', description: 'Flaked tuna with Japanese mayo', category: 'Rice Meals', price: 129, has_temperature: false, stock_count: 45, inv: 'Rice' },
    { name: 'Truffle Fries', description: 'Crispy fries with truffle salt', category: 'Snacks', price: 129, has_temperature: false, stock_count: 50, inv: 'Potato Fries' },
    { name: 'Ham & Cheese Croissant', description: 'Buttery croissant, baked fresh', category: 'Snacks', price: 115, has_temperature: false, stock_count: 40, inv: 'Pastry Dough' },
    { name: 'Chocolate Chip Cookie', description: 'Warm-baked jumbo cookie', category: 'Snacks', price: 75, has_temperature: false, stock_count: 80, inv: 'Pastry Dough' },
    { name: 'Banana Bread Slice', description: 'Moist house banana bread', category: 'Snacks', price: 85, has_temperature: false, stock_count: 55, inv: 'Pastry Dough' },
  ].map((m) => ({
    ...m,
    inventory_item_id: m.inv ? inventoryMap[m.inv] : null,
    is_available: true,
    image_url: MENU_ITEM_IMAGES[m.name] || null,
  }));
}

async function seedLocal() {
  const store = loadStore();
  if (!force && store.menu_items?.length > 0) {
    console.log('Menu already seeded. Use --force to replace.');
    return;
  }

  const invIds = {};
  const inventoryRows = INVENTORY.map((inv) => {
    const id = uuidv4();
    invIds[inv.name] = id;
    const qty = inv.quantity;
    const threshold = inv.low_stock_threshold;
    let status = 'in_stock';
    if (qty <= 0) status = 'out_of_stock';
    else if (qty <= threshold) status = 'low_stock';
    return {
      id,
      ...inv,
      status,
      image_url: INVENTORY_ITEM_IMAGES[inv.name] || null,
      last_updated: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
  });

  const menuRows = buildMenu(invIds).map((m) => {
    const { inv, ...rest } = m;
    return {
      id: uuidv4(),
      ...rest,
      image_url: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  });

  const customer = {
    id: uuidv4(),
    name: 'Maria Santos',
    email: 'maria@example.com',
    phone: '09171234567',
    loyalty_code: 'CC-MARIA001',
    points: 0,
    total_spent: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  mutateStore((s) => {
    if (force) {
      s.inventory_items = inventoryRows;
      s.menu_items = menuRows;
      if (!s.customers?.length) s.customers = [customer];
    } else {
      s.inventory_items = [...(s.inventory_items || []), ...inventoryRows];
      s.menu_items = [...(s.menu_items || []), ...menuRows];
      if (!s.customers?.length) s.customers = [customer];
    }
    return true;
  });

  console.log(`Seeded ${inventoryRows.length} inventory items, ${menuRows.length} menu items`);
  console.log('Sample loyalty customer: CC-MARIA001 (Maria Santos)');
}

async function seedSupabase() {
  const { data: existing } = await dbSelect('menu_items');
  if (!force && existing?.length > 0) {
    console.log('Menu already seeded in Supabase. Use --force to add more.');
    return;
  }

  const invIds = {};
  for (const inv of INVENTORY) {
    const qty = inv.quantity;
    const threshold = inv.low_stock_threshold;
    let status = 'in_stock';
    if (qty <= threshold) status = 'low_stock';
    const { data } = await dbInsert('inventory_items', {
      ...inv,
      status,
      image_url: INVENTORY_ITEM_IMAGES[inv.name] || null,
      last_updated: new Date().toISOString(),
    });
    invIds[inv.name] = data.id;
  }

  for (const m of buildMenu(invIds)) {
    const { inv, ...rest } = m;
    await dbInsert('menu_items', rest);
  }

  await dbInsert('customers', {
    name: 'Maria Santos',
    email: 'maria@example.com',
    phone: '09171234567',
    loyalty_code: 'CC-MARIA001',
    points: 0,
    total_spent: 0,
  });

  console.log('Supabase seed complete');
}

async function main() {
  console.log('Coastal Cup — Database Seed');
  if (isSupabaseConfigured()) {
    await seedSupabase();
  } else {
    await seedLocal();
  }
  console.log('Done. Sales analytics start at zero until real transactions.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
