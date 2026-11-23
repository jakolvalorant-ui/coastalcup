import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config/index.js';
import { ensureDefaultAdmin } from './utils/localStore.js';
import { isSupabaseConfigured } from './config/supabase.js';

import authRoutes from './routes/auth.js';
import menuRoutes from './routes/menu.js';
import inventoryRoutes from './routes/inventory.js';
import ordersRoutes from './routes/orders.js';
import analyticsRoutes from './routes/analytics.js';
import usersRoutes from './routes/users.js';
import loyaltyRoutes from './routes/loyalty.js';
import notificationsRoutes from './routes/notifications.js';
import auditRoutes from './routes/audit.js';
import backupRoutes from './routes/backup.js';
import receiptsRoutes from './routes/receipts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(
  cors({
    origin: [config.frontendUrl, 'http://localhost:5173', 'http://localhost:5174'],
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    message: { error: 'Too many requests' },
  })
);

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'Coastal Cup POS',
    database: isSupabaseConfigured() ? 'supabase' : 'local-json',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/loyalty', loyaltyRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/receipts', receiptsRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

await ensureDefaultAdmin();

if (process.env.BACKUP_SCHEDULE_HOURS) {
  const hours = parseInt(process.env.BACKUP_SCHEDULE_HOURS, 10) || 24;
  setInterval(async () => {
    try {
      const { getFullBackup } = await import('./utils/localStore.js');
      const fs = await import('fs');
      const path = await import('path');
      const { fileURLToPath } = await import('url');
      const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../backups');
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const filename = `scheduled-${Date.now()}.json`;
      fs.writeFileSync(path.join(dir, filename), JSON.stringify(getFullBackup(), null, 2));
      console.log(`Scheduled backup: ${filename}`);
    } catch (e) {
      console.warn('Scheduled backup failed', e.message);
    }
  }, hours * 3600000);
}

app.listen(config.port, () => {
  console.log(`Coastal Cup API running on port ${config.port}`);
  console.log(`Database mode: ${isSupabaseConfigured() ? 'Supabase' : 'Local JSON (dev)'}`);
  if (!isSupabaseConfigured()) {
    console.log('Default admin: admin@coastalcup.com / admin123');
  }
});
