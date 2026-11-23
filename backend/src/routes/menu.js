import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { authenticate, requireRole } from '../middleware/auth.js';
import { dbSelect, dbInsert, dbUpdate, dbDelete } from '../services/db.js';
import { logAudit } from '../services/audit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const upload = multer({
  dest: path.join(__dirname, '../../uploads'),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const router = Router();

router.get('/', authenticate, async (req, res) => {
  const { data, error } = await dbSelect('menu_items', { order: { column: 'name', ascending: true } });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data || []);
});

router.get('/public', async (req, res) => {
  const { data } = await dbSelect('menu_items');
  res.json((data || []).filter((m) => m.is_available));
});

router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  const { data, error } = await dbInsert('menu_items', req.body);
  if (error) return res.status(500).json({ error: error.message });
  await logAudit({ userId: req.user.id, action: 'create_menu_item', entityType: 'menu_item', entityId: data.id, ip: req.ip });
  res.status(201).json(data);
});

router.post('/upload', authenticate, requireRole('admin'), upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const url = `/uploads/${req.file.filename}`;
  res.json({ url });
});

router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  const { data, error } = await dbUpdate('menu_items', req.params.id, req.body);
  if (error) return res.status(500).json({ error: error.message });
  await logAudit({ userId: req.user.id, action: 'update_menu_item', entityType: 'menu_item', entityId: req.params.id, ip: req.ip });
  res.json(data);
});

router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  await dbDelete('menu_items', req.params.id);
  await logAudit({ userId: req.user.id, action: 'delete_menu_item', entityType: 'menu_item', entityId: req.params.id, ip: req.ip });
  res.json({ success: true });
});

export default router;
