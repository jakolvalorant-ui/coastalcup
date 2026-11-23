import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { dbSelect } from '../services/db.js';

const router = Router();

router.get('/', authenticate, requireRole('admin'), async (req, res) => {
  const { data: logs } = await dbSelect('audit_logs');
  const { data: activity } = await dbSelect('activity_logs');
  const { data: users } = await dbSelect('users');

  const enriched = (logs || [])
    .map((l) => ({
      ...l,
      username: users?.find((u) => u.id === l.user_id)?.username || 'System',
    }))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const activityEnriched = (activity || [])
    .map((l) => ({
      ...l,
      username: users?.find((u) => u.id === l.user_id)?.username,
    }))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  res.json({ auditLogs: enriched, activityLogs: activityEnriched });
});

export default router;
