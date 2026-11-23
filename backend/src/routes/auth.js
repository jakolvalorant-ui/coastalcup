import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/index.js';
import { dbSelect, dbSelectOne, dbInsert, dbUpdate } from '../services/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAudit, logActivity } from '../services/audit.js';
import { sendPasswordResetEmail } from '../services/email.js';

const router = Router();

function signToken(userId, remember = false) {
  return jwt.sign({ userId }, config.jwtSecret, {
    expiresIn: remember ? '30d' : config.jwtExpiresIn,
  });
}

router.post(
  '/login',
  body('email').isEmail(),
  body('password').notEmpty(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, password, remember } = req.body;
    const { data: users } = await dbSelect('users', { eq: { email: email.toLowerCase() } });
    const user = users?.[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    await logAudit({
      userId: user.id,
      action: 'login',
      entityType: 'user',
      entityId: user.id,
      ip: req.ip,
    });

    const { password_hash, reset_token, remember_token, ...safe } = user;
    res.json({
      user: safe,
      token: signToken(user.id, remember),
    });
  }
);

router.post(
  '/register',
  authenticate,
  requireRole('admin'),
  body('email').isEmail(),
  body('username').isLength({ min: 3 }),
  body('password').isLength({ min: 6 }),
  body('role').isIn(['admin', 'cashier']),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, username, password, role } = req.body;
    const { data: existing } = await dbSelect('users');
    if (existing?.some((u) => u.email === email.toLowerCase() || u.username === username)) {
      return res.status(409).json({ error: 'Email or username already exists' });
    }

    const hash = await bcrypt.hash(password, 12);
    const { data: user, error } = await dbInsert('users', {
      email: email.toLowerCase(),
      username,
      password_hash: hash,
      role,
      is_active: true,
    });
    if (error) return res.status(500).json({ error: error.message });

    await logAudit({
      userId: req.user.id,
      action: 'create_user',
      entityType: 'user',
      entityId: user.id,
      details: { username, role },
      ip: req.ip,
    });

    const { password_hash, ...safe } = user;
    res.status(201).json(safe);
  }
);

router.get('/me', authenticate, async (req, res) => {
  res.json(req.user);
});

router.put(
  '/profile',
  authenticate,
  async (req, res) => {
    const { username, email, currentPassword, newPassword, profile_picture } = req.body;
    const { data: user } = await dbSelectOne('users', { id: req.user.id });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const updates = {};
    if (username && username !== user.username) {
      const { data: all } = await dbSelect('users');
      if (all?.some((u) => u.username === username && u.id !== user.id)) {
        return res.status(409).json({ error: 'Username taken' });
      }
      updates.username = username;
      await logActivity({ userId: user.id, action: 'username_changed', details: { from: user.username, to: username } });
    }
    if (email && email !== user.email) {
      const { data: all } = await dbSelect('users');
      if (all?.some((u) => u.email === email.toLowerCase() && u.id !== user.id)) {
        return res.status(409).json({ error: 'Email taken' });
      }
      updates.email = email.toLowerCase();
      await logActivity({ userId: user.id, action: 'email_changed', details: { from: user.email, to: email } });
    }
    if (profile_picture !== undefined) {
      updates.profile_picture = profile_picture;
      await logActivity({ userId: user.id, action: 'profile_picture_updated' });
    }
    if (newPassword) {
      if (!currentPassword) return res.status(400).json({ error: 'Current password required' });
      const valid = await bcrypt.compare(currentPassword, user.password_hash);
      if (!valid) return res.status(401).json({ error: 'Current password incorrect' });
      updates.password_hash = await bcrypt.hash(newPassword, 12);
      await logActivity({ userId: user.id, action: 'password_changed' });
    }

    if (Object.keys(updates).length === 0) {
      return res.json(req.user);
    }

    const { data: updated } = await dbUpdate('users', user.id, updates);
    const { password_hash, reset_token, remember_token, ...safe } = updated;
    res.json(safe);
  }
);

router.post('/forgot-password', body('email').isEmail(), async (req, res) => {
  const { email } = req.body;
  const { data: users } = await dbSelect('users', { eq: { email: email.toLowerCase() } });
  const user = users?.[0];
  // Always return success to prevent enumeration
  if (user) {
    const token = uuidv4();
    const expires = new Date(Date.now() + 3600000).toISOString();
    await dbUpdate('users', user.id, { reset_token: token, reset_token_expires: expires });
    const resetUrl = `${config.frontendUrl}/reset-password?token=${token}`;
    const emailResult = await sendPasswordResetEmail({ to: user.email, resetUrl });
    if (config.nodeEnv === 'development') {
      return res.json({
        message: 'If account exists, reset email sent',
        email_sent: emailResult.sent,
        dev_reset_token: token,
        reset_url: resetUrl,
      });
    }
  }
  res.json({ message: 'If account exists, reset email sent' });
});

router.post(
  '/reset-password',
  body('token').notEmpty(),
  body('password').isLength({ min: 6 }),
  async (req, res) => {
    const { token, password } = req.body;
    const { data: users } = await dbSelect('users');
    const user = users?.find(
      (u) => u.reset_token === token && u.reset_token_expires && new Date(u.reset_token_expires) > new Date()
    );
    if (!user) return res.status(400).json({ error: 'Invalid or expired token' });
    const hash = await bcrypt.hash(password, 12);
    await dbUpdate('users', user.id, {
      password_hash: hash,
      reset_token: null,
      reset_token_expires: null,
    });
    res.json({ message: 'Password reset successful' });
  }
);

export default router;
