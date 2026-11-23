import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { authenticate, requireRole } from '../middleware/auth.js';
import { dbSelect, dbUpdate, dbDelete } from '../services/db.js';
import { logAudit } from '../services/audit.js';

const router = Router();

router.get('/', authenticate, requireRole('admin'), async (req, res) => {
  const { data } = await dbSelect('users');
  res.json(
    (data || []).map(({ password_hash, reset_token, remember_token, ...u }) => u)
  );
});

router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  const updates = { ...req.body };
  delete updates.password_hash;
  if (updates.password) {
    updates.password_hash = await bcrypt.hash(updates.password, 12);
    delete updates.password;
  }
  const { data, error } = await dbUpdate('users', req.params.id, updates);
  if (error) return res.status(500).json({ error: error.message });
  await logAudit({ userId: req.user.id, action: 'update_user', entityType: 'user', entityId: req.params.id, ip: req.ip });
  const { password_hash, reset_token, remember_token, ...safe } = data;
  res.json(safe);
});

router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  if (req.params.id === req.user.id) return res.status(400).json({ error: 'Cannot delete yourself' });
  await dbUpdate('users', req.params.id, { is_active: false });
  await logAudit({ userId: req.user.id, action: 'deactivate_user', entityType: 'user', entityId: req.params.id, ip: req.ip });
  res.json({ success: true });
});

export default router;
