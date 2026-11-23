import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import QRCode from 'qrcode';
import { authenticate } from '../middleware/auth.js';
import { dbSelect, dbInsert, dbUpdate, dbSelectOne } from '../services/db.js';
import { config } from '../config/index.js';

const router = Router();

function generateLoyaltyCode() {
  return `CC${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

router.get('/customers', authenticate, async (req, res) => {
  const { data } = await dbSelect('customers');
  res.json(data || []);
});

router.post('/customers', authenticate, async (req, res) => {
  const code = generateLoyaltyCode();
  const { data, error } = await dbInsert('customers', {
    ...req.body,
    loyalty_code: code,
    points: 0,
    total_spent: 0,
  });
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(data);
});

router.get('/customers/scan/:code', authenticate, async (req, res) => {
  const { data: customers } = await dbSelect('customers', { eq: { loyalty_code: req.params.code } });
  const customer = customers?.[0];
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  const { data: transactions } = await dbSelect('loyalty_transactions', { eq: { customer_id: customer.id } });
  res.json({ ...customer, transactions: (transactions || []).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)) });
});

router.get('/customers/:id/qr', authenticate, async (req, res) => {
  const { data: customer } = await dbSelectOne('customers', { id: req.params.id });
  if (!customer) return res.status(404).json({ error: 'Not found' });
  const qr = await QRCode.toDataURL(customer.loyalty_code, { width: 200 });
  res.json({ qr, code: customer.loyalty_code });
});

router.put('/customers/:id', authenticate, async (req, res) => {
  const { data } = await dbUpdate('customers', req.params.id, req.body);
  res.json(data);
});

router.get('/settings', authenticate, (_req, res) => {
  res.json({
    pointsPerPeso: config.loyaltyPointsPerPeso,
    redeemRate: config.loyaltyRedeemRate,
    pesoPer100Points: config.loyaltyRedeemRate,
  });
});

router.post('/redeem-value', authenticate, (req, res) => {
  const points = Number(req.body.points) || 0;
  const value = (points / 100) * config.loyaltyRedeemRate;
  res.json({ points, discountValue: Math.round(value * 100) / 100 });
});

export default router;
