import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { authenticate, requireRole } from '../middleware/auth.js';
import { getFullBackup, restoreFromBackup, dbInsert, dbSelect } from '../services/db.js';
import { logAudit } from '../services/audit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_DIR = path.join(__dirname, '../../backups');

const router = Router();

router.get('/', authenticate, requireRole('admin'), async (req, res) => {
  const { data } = await dbSelect('backups');
  res.json(data || []);
});

router.post('/create', authenticate, requireRole('admin'), async (req, res) => {
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const data = getFullBackup();
  const filename = `backup-${Date.now()}.json`;
  const filePath = path.join(BACKUP_DIR, filename);
  const content = JSON.stringify(data, null, 2);
  fs.writeFileSync(filePath, content);

  const record = await dbInsert('backups', {
    filename,
    file_path: filePath,
    size_bytes: Buffer.byteLength(content),
    type: req.body.type || 'manual',
    created_by: req.user.id,
  });

  await logAudit({ userId: req.user.id, action: 'create_backup', entityType: 'backup', entityId: record.data?.id, ip: req.ip });
  res.json({ ...record.data, download_url: `/api/backup/download/${filename}` });
});

router.get('/download/:filename', authenticate, requireRole('admin'), (req, res) => {
  const filePath = path.join(BACKUP_DIR, req.params.filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Not found' });
  res.download(filePath);
});

router.get('/export/json', authenticate, requireRole('admin'), (req, res) => {
  const data = getFullBackup();
  res.setHeader('Content-Disposition', 'attachment; filename=coastal-cup-export.json');
  res.json(data);
});

router.get('/export/csv', authenticate, requireRole('admin'), async (req, res) => {
  const data = getFullBackup();
  const orders = data.orders || [];
  const header = 'order_number,total,payment_method,status,created_at\n';
  const rows = orders.map((o) =>
    [o.order_number, o.total, o.payment_method, o.status, o.created_at].join(',')
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=orders.csv');
  res.send(header + rows.join('\n'));
});

router.post('/restore', authenticate, requireRole('admin'), (req, res) => {
  if (!req.body.data) return res.status(400).json({ error: 'Backup data required' });
  restoreFromBackup(req.body.data);
  logAudit({ userId: req.user.id, action: 'restore_backup', ip: req.ip });
  res.json({ success: true, message: 'Database restored' });
});

export default router;
