import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  searchReceipts,
  getReceiptById,
  getReceiptByOrderId,
  recordPrint,
  getReprintHistory,
  getStoreSettings,
  validateOrderForReceipt,
} from '../services/receipts.js';
import { buildReceiptPdfFromData } from '../services/email.js';

const router = Router();

router.get('/settings', authenticate, async (_req, res) => {
  try {
    const settings = await getStoreSettings();
    res.json(settings);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/', authenticate, async (req, res) => {
  try {
    const filters = { ...req.query };
    if (req.user.role === 'cashier') {
      filters.cashier_id = req.user.id;
    }
    const receipts = await searchReceipts(filters);
    res.json(receipts);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/order/:orderId', authenticate, async (req, res) => {
  try {
    const receipt = await getReceiptByOrderId(req.params.orderId);
    res.json(receipt);
  } catch (e) {
    res.status(e.message.includes('not found') ? 404 : 400).json({ error: e.message });
  }
});

router.get('/:id', authenticate, async (req, res) => {
  try {
    const receipt = await getReceiptById(req.params.id);
    res.json(receipt);
  } catch (e) {
    res.status(404).json({ error: e.message });
  }
});

router.get('/:id/reprints', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const history = await getReprintHistory(req.params.id);
    res.json(history);
  } catch (e) {
    res.status(404).json({ error: e.message });
  }
});

router.post('/:id/print', authenticate, async (req, res) => {
  try {
    const receipt = await getReceiptById(req.params.id);
    await validateOrderForReceipt(receipt.order_id);

    const action = receipt.print_count > 0 ? 'reprint' : 'print';
    if (action === 'reprint' && req.user.role !== 'admin' && receipt.cashier_id !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to reprint this receipt' });
    }

    const updated = await recordPrint({
      receiptId: req.params.id,
      userId: req.user.id,
      userName: req.user.username,
      action: req.body.action || action,
      paperSize: req.body.paperSize || '80mm',
      ip: req.ip,
    });
    res.json(updated);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/:id/pdf', authenticate, async (req, res) => {
  try {
    const receipt = await getReceiptById(req.params.id);
    await validateOrderForReceipt(receipt.order_id);
    const paperSize = req.query.paperSize || '80mm';
    const pdf = await buildReceiptPdfFromData(receipt, paperSize);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=receipt-${receipt.receipt_number}.pdf`);
    res.send(pdf);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

export default router;
