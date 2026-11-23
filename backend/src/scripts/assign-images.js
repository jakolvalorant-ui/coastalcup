/**
 * Assign product photos to existing menu & inventory items.
 * Run: node src/scripts/assign-images.js
 */
import { loadStore, saveStore, mutateStore } from '../utils/localStore.js';
import { isSupabaseConfigured } from '../config/supabase.js';
import { dbSelect, dbUpdate } from '../services/db.js';
import { MENU_ITEM_IMAGES, INVENTORY_ITEM_IMAGES } from '../data/menuImages.js';

async function assignLocal() {
  const store = loadStore();
  let menuCount = 0;
  let invCount = 0;

  for (const item of store.menu_items || []) {
    const url = MENU_ITEM_IMAGES[item.name];
    if (url) {
      item.image_url = url;
      menuCount++;
    }
  }

  for (const item of store.inventory_items || []) {
    const url = INVENTORY_ITEM_IMAGES[item.name];
    if (url) {
      item.image_url = url;
      invCount++;
    }
  }

  saveStore(store);
  console.log(`Updated ${menuCount} menu images, ${invCount} inventory images (local JSON).`);
}

async function assignSupabase() {
  const { data: menuItems } = await dbSelect('menu_items');
  let menuCount = 0;
  for (const item of menuItems || []) {
    const url = MENU_ITEM_IMAGES[item.name];
    if (url && item.image_url !== url) {
      await dbUpdate('menu_items', item.id, { image_url: url });
      menuCount++;
    }
  }

  const { data: invItems } = await dbSelect('inventory_items');
  let invCount = 0;
  for (const item of invItems || []) {
    const url = INVENTORY_ITEM_IMAGES[item.name];
    if (url && item.image_url !== url) {
      await dbUpdate('inventory_items', item.id, { image_url: url });
      invCount++;
    }
  }

  console.log(`Updated ${menuCount} menu images, ${invCount} inventory images (Supabase).`);
}

async function main() {
  if (isSupabaseConfigured()) await assignSupabase();
  else await assignLocal();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
