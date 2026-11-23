import QRCode from 'qrcode';
import { dbInsert, dbSelect, dbSelectOne, dbUpdate, useLocal } from './db.js';
import { mutateStore, loadStore } from '../utils/localStore.js';
import { getSupabase, isSupabaseConfigured } from '../config/supabase.js';
import { logAudit } from './audit.js';

const DEFAULT_SETTINGS = {
  business_name: 'Coastal Cup',
  business_tagline: 'Café & Snack Shop',
  address: '123 Coastal Drive, Bay Area, Philippines',
  phone: '+63 912 345 6789',
  email: 'hello@coastalcup.com',
  logo_url: null,
  currency: 'PHP',
  service_charge_rate: 0,
  tax_rate: 0,
  thank_you_message: 'Thank you for visiting Coastal Cup!',
  return_policy: 'Returns accepted within 7 days with original receipt. Perishable items are non-refundable.',
  receipt_footer: 'Follow us @coastalcup',
};

function nextReceiptNumber() {
  if (useLocal()) {
    return mutateStore((store) => {
      store._receiptCounter = (store._receiptCounter || 0) + 1;
      return `RCP-${String(store._receiptCounter).padStart(6, '0')}`;
    });
  }
  return `RCP-${Date.now().toString(36).toUpperCase()}`;
}

export async function getStoreSettings() {
  if (useLocal()) {
    const store = loadStore();
    return { ...DEFAULT_SETTINGS, ...(store.system_settings || {}) };
  }
  if (!isSupabaseConfigured()) return { ...DEFAULT_SETTINGS };
  const { data } = await getSupabase().from('system_settings').select('key, value');
  const settings = { ...DEFAULT_SETTINGS };
  for (const row of data || []) {
    let val = row.value;
    if (typeof val === 'string') {
      try { val = JSON.parse(val); } catch { /* keep string */ }
    }
    settings[row.key] = val;
  }
  return settings;
}

export async function validateOrderForReceipt(orderId) {
  const { data: order } = await dbSelectOne('orders', { id: orderId });
  if (!order) throw new Error('Order not found');
  if (order.status !== 'completed') {
    throw new Error(`Receipt unavailable: transaction status is "${order.status}"`);
  }
  return order;
}

async function enrichOrderItems(items) {
  const { data: menuItems } = await dbSelect('menu_items');
  const menuMap = Object.fromEntries((menuItems || []).map((m) => [m.id, m]));
  return (items || []).map((item) => ({
    ...item,
    category: menuMap[item.menu_item_id]?.category || 'General',
  }));
}

async function buildReceiptPayload(order, items, settings) {
  const { data: users } = await dbSelect('users');
  const cashier = users?.find((u) => u.id === order.cashier_id);
  let customerName = null;
  if (order.customer_id) {
    const { data: customer } = await dbSelectOne('customers', { id: order.customer_id });
    customerName = customer?.name || null;
  }

  const enrichedItems = await enrichOrderItems(items);
  const serviceChargeRate = Number(settings.service_charge_rate) || 0;
  const taxRate = Number(settings.tax_rate) || 0;
  const subtotalAfterDiscount = Number(order.subtotal) - Number(order.discount || 0);
  const serviceCharge = Math.round(subtotalAfterDiscount * serviceChargeRate / 100 * 100) / 100;
  const taxableBase = subtotalAfterDiscount + serviceCharge;
  const taxAmount = Math.round(taxableBase * taxRate / 100 * 100) / 100;

  const qrPayload = JSON.stringify({
    receipt: null,
    order: order.order_number,
    transaction: order.id,
    total: Number(order.total),
    date: order.created_at,
    merchant: settings.business_name,
  });

  const qrCodeDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 200,
    margin: 1,
    color: { dark: '#1a1410', light: '#ffffff' },
  });

  return {
    order_id: order.id,
    transaction_id: order.id,
    order_number: order.order_number,
    cashier_id: order.cashier_id,
    cashier_name: cashier?.username || 'N/A',
    customer_id: order.customer_id || null,
    customer_name: customerName,
    store_snapshot: {
      business_name: settings.business_name,
      business_tagline: settings.business_tagline,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      logo_url: settings.logo_url,
      currency: settings.currency,
    },
    items: enrichedItems.map((i) => ({
      name: i.name,
      category: i.category,
      quantity: i.quantity,
      unit_price: Number(i.unit_price),
      subtotal: Number(i.subtotal),
      temperature: i.temperature,
      notes: i.notes,
    })),
    subtotal: Number(order.subtotal),
    discount: Number(order.discount || 0),
    service_charge: serviceCharge,
    tax_rate: taxRate,
    tax_amount: taxAmount,
    total: Number(order.total),
    payment_method: order.payment_method,
    cash_received: order.cash_received != null ? Number(order.cash_received) : null,
    change_amount: Number(order.change_amount || 0),
    loyalty_points_earned: order.loyalty_points_earned || 0,
    loyalty_points_redeemed: order.loyalty_points_redeemed || 0,
    qr_code_data: qrPayload,
    qr_code_data_url: qrCodeDataUrl,
    barcode_data: order.order_number,
    thank_you_message: settings.thank_you_message,
    return_policy: settings.return_policy,
    receipt_footer: settings.receipt_footer,
    notes: order.notes,
    status: 'active',
    print_count: 0,
    reprint_count: 0,
  };
}

export async function createReceiptForOrder(orderId) {
  const order = await validateOrderForReceipt(orderId);

  const { data: existing } = await dbSelect('receipts', { eq: { order_id: orderId } });
  if (existing?.length > 0) return existing[0];

  const { data: items } = await dbSelect('order_items', { eq: { order_id: orderId } });
  const settings = await getStoreSettings();
  const payload = await buildReceiptPayload(order, items, settings);
  const receiptNumber = nextReceiptNumber();

  const qrPayload = JSON.parse(payload.qr_code_data);
  qrPayload.receipt = receiptNumber;
  payload.qr_code_data = JSON.stringify(qrPayload);
  payload.qr_code_data_url = await QRCode.toDataURL(payload.qr_code_data, {
    width: 200,
    margin: 1,
    color: { dark: '#1a1410', light: '#ffffff' },
  });

  const { data: receipt, error } = await dbInsert('receipts', {
    receipt_number: receiptNumber,
    ...payload,
  });
  if (error) throw new Error(error.message || 'Failed to save receipt');
  return receipt;
}

export async function getReceiptById(id) {
  const { data: receipt } = await dbSelectOne('receipts', { id });
  if (!receipt) throw new Error('Receipt not found');
  return receipt;
}

export async function getReceiptByOrderId(orderId) {
  await validateOrderForReceipt(orderId);
  const { data: receipts } = await dbSelect('receipts', { eq: { order_id: orderId } });
  if (!receipts?.length) {
    return createReceiptForOrder(orderId);
  }
  return receipts[0];
}

export async function searchReceipts(filters = {}) {
  const { receipt_number, transaction_id, customer_name, cashier_name, from, to, cashier_id } = filters;
  let { data: receipts } = await dbSelect('receipts');
  receipts = receipts || [];

  if (receipt_number) {
    const s = receipt_number.toLowerCase();
    receipts = receipts.filter((r) => r.receipt_number?.toLowerCase().includes(s));
  }
  if (transaction_id) {
    receipts = receipts.filter((r) => r.transaction_id === transaction_id || r.order_id === transaction_id);
  }
  if (customer_name) {
    const s = customer_name.toLowerCase();
    receipts = receipts.filter((r) => r.customer_name?.toLowerCase().includes(s));
  }
  if (cashier_name) {
    const s = cashier_name.toLowerCase();
    receipts = receipts.filter((r) => r.cashier_name?.toLowerCase().includes(s));
  }
  if (cashier_id) {
    receipts = receipts.filter((r) => r.cashier_id === cashier_id);
  }
  if (from) {
    receipts = receipts.filter((r) => new Date(r.created_at) >= new Date(from));
  }
  if (to) {
    receipts = receipts.filter((r) => new Date(r.created_at) <= new Date(`${to}T23:59:59`));
  }

  receipts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return receipts;
}

export async function recordPrint({ receiptId, userId, userName, action = 'print', paperSize = '80mm', ip }) {
  const receipt = await getReceiptById(receiptId);
  const order = await validateOrderForReceipt(receipt.order_id);

  if (order.status !== 'completed') {
    throw new Error('Cannot print receipt for incomplete transaction');
  }

  const isReprint = action === 'reprint' || receipt.print_count > 0;
  const updates = {
    print_count: (receipt.print_count || 0) + 1,
    reprint_count: isReprint ? (receipt.reprint_count || 0) + 1 : receipt.reprint_count || 0,
    last_printed_at: new Date().toISOString(),
  };
  await dbUpdate('receipts', receiptId, updates);

  await dbInsert('receipt_reprints', {
    receipt_id: receiptId,
    user_id: userId,
    user_name: userName,
    action: isReprint ? 'reprint' : 'print',
    paper_size: paperSize,
  });

  await logAudit({
    userId,
    action: isReprint ? 'receipt_reprint' : 'receipt_print',
    entityType: 'receipt',
    entityId: receiptId,
    details: { receipt_number: receipt.receipt_number, order_number: receipt.order_number, paper_size: paperSize },
    ip,
  });

  return { ...receipt, ...updates };
}

export async function getReprintHistory(receiptId) {
  const { data } = await dbSelect('receipt_reprints', { eq: { receipt_id: receiptId } });
  return (data || []).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}
