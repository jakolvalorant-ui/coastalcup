import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { authenticate, requireRole } from '../middleware/auth.js';
import { dbSelect, dbInsert, dbUpdate, dbDelete } from '../services/db.js';
import { logAudit } from '../services/audit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const upload = multer({ dest: path.join(__dirname, '../../uploads'), limits: { fileSize: 5 * 1024 * 1024 } });

const router = Router();

function computeStatus(item) {
  const qty = Number(item.quantity);
  const threshold = Number(item.low_stock_threshold) || 10;
  if (qty <= 0) return 'out_of_stock';
  if (qty <= threshold) return 'low_stock';
  return 'in_stock';
}

router.get('/', authenticate, async (req, res) => {
  const { data, error } = await dbSelect('inventory_items');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data || []);
});

router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  const status = computeStatus(req.body);
  const { data, error } = await dbInsert('inventory_items', { ...req.body, status });
  if (error) return res.status(500).json({ error: error.message });
  await logAudit({ userId: req.user.id, action: 'create_inventory', entityType: 'inventory', entityId: data.id, ip: req.ip });
  res.status(201).json(data);
});

router.post('/upload', authenticate, requireRole('admin'), upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  const status = computeStatus({ ...req.body });
  const { data, error } = await dbUpdate('inventory_items', req.params.id, {
    ...req.body,
    status,
    last_updated: new Date().toISOString(),
  });
  if (error) return res.status(500).json({ error: error.message });
  await logAudit({ userId: req.user.id, action: 'update_inventory', entityType: 'inventory', entityId: req.params.id, details: req.body, ip: req.ip });
  res.json(data);
});

router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  await dbDelete('inventory_items', req.params.id);
  await logAudit({ userId: req.user.id, action: 'delete_inventory', entityType: 'inventory', entityId: req.params.id, ip: req.ip });
  res.json({ success: true });
});

export default router;
