import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { dbSelect, dbUpdate } from '../services/db.js';

const router = Router();

router.get('/', authenticate, async (req, res) => {
  const { data } = await dbSelect('notifications');
  const filtered = (data || [])
    .filter((n) => !n.user_id || n.user_id === req.user.id || req.user.role === 'admin')
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json(filtered);
});

router.put('/:id/read', authenticate, async (req, res) => {
  const { data } = await dbUpdate('notifications', req.params.id, { is_read: true });
  res.json(data);
});

router.put('/read-all', authenticate, async (req, res) => {
  const { data: all } = await dbSelect('notifications');
  for (const n of all || []) {
    if (!n.is_read && (!n.user_id || n.user_id === req.user.id)) {
      await dbUpdate('notifications', n.id, { is_read: true });
    }
  }
  res.json({ success: true });
});

export default router;
