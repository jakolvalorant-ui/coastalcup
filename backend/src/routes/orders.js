import { Router } from 'express';
import QRCode from 'qrcode';
import { authenticate, requireRole } from '../middleware/auth.js';
import { dbSelect, dbSelectOne, dbUpdate } from '../services/db.js';
import { processOrder } from '../services/orders.js';
import { processRefund } from '../services/refund.js';
import { buildReceiptPdfFromData, sendReceiptEmail } from '../services/email.js';
import { createReceiptForOrder, getReceiptByOrderId, validateOrderForReceipt } from '../services/receipts.js';
import { logAudit } from '../services/audit.js';

const router = Router();

router.get('/', authenticate, async (req, res) => {
  const { status, cashier_id, from, to, search } = req.query;
  let { data: orders } = await dbSelect('orders');
  orders = orders || [];

  if (status) orders = orders.filter((o) => o.status === status);
  if (cashier_id) orders = orders.filter((o) => o.cashier_id === cashier_id);
  if (from) orders = orders.filter((o) => new Date(o.created_at) >= new Date(from));
  if (to) orders = orders.filter((o) => new Date(o.created_at) <= new Date(to));
  if (search) {
    const s = search.toLowerCase();
    orders = orders.filter((o) => o.order_number?.toLowerCase().includes(s));
  }

  orders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const { data: users } = await dbSelect('users');
  const { data: allItems } = await dbSelect('order_items');

  const enriched = orders.map((o) => ({
    ...o,
    cashier_name: users?.find((u) => u.id === o.cashier_id)?.username,
    items: (allItems || []).filter((i) => i.order_id === o.id),
  }));

  res.json(enriched);
});

router.get('/:id', authenticate, async (req, res) => {
  const { data: order } = await dbSelectOne('orders', { id: req.params.id });
  if (!order) return res.status(404).json({ error: 'Not found' });
  const { data: items } = await dbSelect('order_items', { eq: { order_id: order.id } });
  const { data: users } = await dbSelect('users');
  res.json({
    ...order,
    cashier_name: users?.find((u) => u.id === order.cashier_id)?.username,
    items: items || [],
  });
});

router.post('/', authenticate, async (req, res) => {
  try {
    const order = await processOrder({
      cashierId: req.user.id,
      ...req.body,
    });
    const { data: items } = await dbSelect('order_items', { eq: { order_id: order.id } });
    let receipt = null;
    if (order.status === 'completed') {
      receipt = await createReceiptForOrder(order.id);
    }
    res.status(201).json({ ...order, items: items || [], receipt });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/sync-offline', authenticate, async (req, res) => {
  const results = [];
  for (const pending of req.body.orders || []) {
    try {
      const order = await processOrder({ ...pending, cashierId: req.user.id, isOfflineSync: true });
      let receipt = null;
      if (order.status === 'completed') {
        receipt = await createReceiptForOrder(order.id);
      }
      results.push({ success: true, order, receipt });
    } catch (e) {
      results.push({ success: false, error: e.message });
    }
  }
  res.json({ results });
});

router.post('/:id/refund', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const order = await processRefund(req.params.id, req.user.id);
    await logAudit({ userId: req.user.id, action: 'refund_order', entityType: 'order', entityId: req.params.id, ip: req.ip });
    res.json(order);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/:id/receipt/pdf', authenticate, async (req, res) => {
  try {
    await validateOrderForReceipt(req.params.id);
    const receipt = await getReceiptByOrderId(req.params.id);
    const paperSize = req.query.paperSize || '80mm';
    const pdf = await buildReceiptPdfFromData(receipt, paperSize);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=receipt-${receipt.receipt_number}.pdf`);
    res.send(pdf);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/:id/receipt/email', authenticate, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });
    await validateOrderForReceipt(req.params.id);
    const { data: order } = await dbSelectOne('orders', { id: req.params.id });
    const { data: items } = await dbSelect('order_items', { eq: { order_id: order.id } });
    const receipt = await getReceiptByOrderId(req.params.id);
    const result = await sendReceiptEmail({ to: email, order, items: items || [], receipt });
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/qr-payment', authenticate, async (req, res) => {
  const { amount, method } = req.body;
  const ref = `CC-QR-${Date.now()}`;
  const payload = JSON.stringify({
    ref,
    amount: Number(amount),
    method: method || 'gcash',
    merchant: 'Coastal Cup',
    currency: 'PHP',
  });
  const qrDataUrl = await QRCode.toDataURL(payload, { width: 280, margin: 2, color: { dark: '#1a1410', light: '#ffffff' } });
  res.json({ ref, qrDataUrl, payload: JSON.parse(payload) });
});

export default router;
