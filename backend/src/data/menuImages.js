/**
 * Curated food photos (Unsplash) — free to use per Unsplash License.
 * w=400&h=400&fit=crop for consistent POS tiles.
 */
export const MENU_ITEM_IMAGES = {
  'Coastal Signature Latte':
    'https://images.unsplash.com/photo-1461023058943-21bb91ec1df7?w=400&h=400&fit=crop&q=80',
  'Salted Caramel Macchiato':
    'https://images.unsplash.com/photo-1572442388796-11668a67e53d?w=400&h=400&fit=crop&q=80',
  'Cold Brew Reserve':
    'https://images.unsplash.com/photo-1517701557870-88dce005e738?w=400&h=400&fit=crop&q=80',
  'Spanish Latte':
    'https://images.unsplash.com/photo-1534777256707-0eace39707cf?w=400&h=400&fit=crop&q=80',
  'Matcha Cream Frappé':
    'https://images.unsplash.com/photo-1515823064-d6e0fe2bae8f?w=400&h=400&fit=crop&q=80',
  'Mango Passion Cooler':
    'https://images.unsplash.com/photo-1546173159-315724a31696?w=400&h=400&fit=crop&q=80',
  'Dark Chocolate Mocha':
    'https://images.unsplash.com/photo-1577896851233-568f803fb86c?w=400&h=400&fit=crop&q=80',
  'Iced Tea Lemonade':
    'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=400&h=400&fit=crop&q=80',
  'Garlic Butter Rice Bowl':
    'https://images.unsplash.com/photo-1603133872877-684f097fb39b?w=400&h=400&fit=crop&q=80',
  'Grilled Chicken Rice':
    'https://images.unsplash.com/photo-1606755962773-995e607914e6?w=400&h=400&fit=crop&q=80',
  'Beef Tapa Rice':
    'https://images.unsplash.com/photo-1544025162-d766942659ca?w=400&h=400&fit=crop&q=80',
  'Tuna Mayo Rice':
    'https://images.unsplash.com/photo-1512058564366-7d3d99cd975f?w=400&h=400&fit=crop&q=80',
  'Truffle Fries':
    'https://images.unsplash.com/photo-1573080496219-848f584c4d88?w=400&h=400&fit=crop&q=80',
  'Ham & Cheese Croissant':
    'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=400&h=400&fit=crop&q=80',
  'Chocolate Chip Cookie':
    'https://images.unsplash.com/photo-1499636136210-f6dceddaeb1f?w=400&h=400&fit=crop&q=80',
  'Banana Bread Slice':
    'https://images.unsplash.com/photo-1603048298850-0cd47c27da83?w=400&h=400&fit=crop&q=80',
};

export const INVENTORY_ITEM_IMAGES = {
  'Arabica Beans':
    'https://images.unsplash.com/photo-1447933601403-0c6688de566e?w=400&h=400&fit=crop&q=80',
  'Whole Milk':
    'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400&h=400&fit=crop&q=80',
  'Oat Milk':
    'https://images.unsplash.com/photo-1628088062852-d36c253a5805?w=400&h=400&fit=crop&q=80',
  'Vanilla Syrup':
    'https://images.unsplash.com/photo-1558642452-9d2a7deb7f62?w=400&h=400&fit=crop&q=80',
  'Caramel Syrup':
    'https://images.unsplash.com/photo-1471943311424-646cc3ca8faa?w=400&h=400&fit=crop&q=80',
  'Paper Cups (12oz)':
    'https://images.unsplash.com/photo-1511920170033-f8396924c348?w=400&h=400&fit=crop&q=80',
  Rice: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&h=400&fit=crop&q=80',
  'Chicken Fillet':
    'https://images.unsplash.com/photo-1604503468505-a8daa19b8045?w=400&h=400&fit=crop&q=80',
  'Potato Fries':
    'https://images.unsplash.com/photo-1573080496219-848f584c4d88?w=400&h=400&fit=crop&q=80',
  'Pastry Dough':
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&h=400&fit=crop&q=80',
};

export function imageForMenuItem(name) {
  return MENU_ITEM_IMAGES[name] || null;
}

export function imageForInventoryItem(name) {
  return INVENTORY_ITEM_IMAGES[name] || null;
}
