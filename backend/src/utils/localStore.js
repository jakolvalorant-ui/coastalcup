import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { normalizeEmail } from './email.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = process.env.LOCAL_DB_FILE || path.join(__dirname, '../../data/store.json');
const DATA_DIR = path.dirname(DATA_FILE);

const defaultStore = () => ({
  users: [],
  menu_items: [],
  inventory_items: [],
  customers: [],
  orders: [],
  order_items: [],
  receipts: [],
  receipt_reprints: [],
  loyalty_transactions: [],
  notifications: [],
  audit_logs: [],
  activity_logs: [],
  backups: [],
  system_settings: {
    loyalty_points_per_peso: 1,
    loyalty_redeem_rate: 100,
    currency: 'PHP',
    business_name: 'Coastal Cup',
    business_tagline: 'Café & Snack Shop',
    address: '123 Coastal Drive, Bay Area, Philippines',
    phone: '+63 912 345 6789',
    email: 'hello@coastalcup.com',
    logo_url: null,
    service_charge_rate: 0,
    tax_rate: 0,
    thank_you_message: 'Thank you for visiting Coastal Cup!',
    return_policy: 'Returns accepted within 7 days with original receipt. Perishable items are non-refundable.',
    receipt_footer: 'Follow us @coastalcup',
  },
  _orderCounter: 0,
  _receiptCounter: 0,
});

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function loadStore() {
  ensureDataDir();
  if (!fs.existsSync(DATA_FILE)) {
    const store = defaultStore();
    saveStore(store);
    return store;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
}

export function saveStore(store) {
  ensureDataDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

export function mutateStore(fn) {
  const store = loadStore();
  const result = fn(store);
  saveStore(store);
  return result;
}

export async function ensureDefaultAdmin() {
  const store = loadStore();
  const hasAdmin = store.users.some((u) => u.role === 'admin');
  if (!hasAdmin) {
    const hash = await bcrypt.hash('admin123', 12);
    store.users.push({
      id: uuidv4(),
      email: 'admin@coastalcup.com',
      username: 'admin',
      password_hash: hash,
      role: 'admin',
      profile_picture: null,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    saveStore(store);
    console.log('Default admin created: admin@coastalcup.com / admin123');
  }
}

export class LocalDB {
  constructor(table) {
    this.table = table;
  }

  async select(query = {}) {
    const store = loadStore();
    let rows = [...(store[this.table] || [])];
    if (query.eq) {
      for (const [key, val] of Object.entries(query.eq)) {
        rows = rows.filter((r) => r[key] === val);
      }
    }
    if (query.order) {
      const [col, dir] = query.order.split('.');
      rows.sort((a, b) => {
        const av = a[col], bv = b[col];
        if (av < bv) return dir === 'asc' ? -1 : 1;
        if (av > bv) return dir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    if (query.limit) rows = rows.slice(0, query.limit);
    return { data: rows, error: null };
  }

  async selectOne(filters) {
    const { data } = await this.select({ eq: filters });
    return { data: data[0] || null, error: null };
  }

  async insert(row) {
    return mutateStore((store) => {
      if (this.table === 'users') {
        const duplicate = (store.users || []).some(
          (user) =>
            normalizeEmail(user.email) === normalizeEmail(row.email) ||
            user.username === row.username
        );
        if (duplicate) return { data: null, error: { code: '23505', message: 'Email or username already exists' } };
      }

      const item = { id: uuidv4(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...row };
      if (!store[this.table]) store[this.table] = [];
      store[this.table].push(item);
      return { data: item, error: null };
    });
  }

  async update(id, updates) {
    return mutateStore((store) => {
      const idx = (store[this.table] || []).findIndex((r) => r.id === id);
      if (idx === -1) return { data: null, error: { message: 'Not found' } };
      if (this.table === 'users') {
        const duplicate = store.users.some(
          (user, index) =>
            index !== idx &&
            ((updates.email !== undefined && normalizeEmail(user.email) === normalizeEmail(updates.email)) ||
              (updates.username !== undefined && user.username === updates.username))
        );
        if (duplicate) return { data: null, error: { code: '23505', message: 'Email or username already exists' } };
      }

      store[this.table][idx] = { ...store[this.table][idx], ...updates, updated_at: new Date().toISOString() };
      return { data: store[this.table][idx], error: null };
    });
  }

  async delete(id) {
    return mutateStore((store) => {
      store[this.table] = (store[this.table] || []).filter((r) => r.id !== id);
      return { data: null, error: null };
    });
  }

  async upsert(row, matchKey = 'id') {
    const store = loadStore();
    const existing = (store[this.table] || []).find((r) => r[matchKey] === row[matchKey]);
    if (existing) return this.update(existing.id, row);
    return this.insert(row);
  }
}

export function getLocalDB(table) {
  return new LocalDB(table);
}

export function getFullBackup() {
  return loadStore();
}

export function restoreFromBackup(data) {
  saveStore({ ...defaultStore(), ...data });
}
