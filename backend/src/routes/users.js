import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { body, validationResult } from 'express-validator';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { dbFindUserByEmail, dbSelect, dbUpdate } from '../services/db.js';
import { logAudit } from '../services/audit.js';
import { normalizeEmail } from '../utils/email.js';
import { safeUser } from '../utils/safeUser.js';

const router = Router();

function sendValidationError(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ error: errors.array()[0].msg });
  return true;
}

function sendDatabaseError(res, action, error) {
  console.error(`User ${action} failed`, error);
  return res.status(503).json({ error: 'User service is temporarily unavailable' });
}

router.get('/', authenticate, requireRole('admin'), asyncHandler(async (_req, res) => {
  const { data, error } = await dbSelect('users');
  if (error) return sendDatabaseError(res, 'list', error);
  res.json((data || []).map(safeUser));
}));

router.put(
  '/:id',
  authenticate,
  requireRole('admin'),
  body('email')
    .optional()
    .isString()
    .withMessage('Email must be a string')
    .bail()
    .trim()
    .isEmail()
    .withMessage('Enter a valid email address')
    .bail()
    .customSanitizer(normalizeEmail),
  body('username')
    .optional()
    .isString()
    .withMessage('Username must be a string')
    .bail()
    .trim()
    .isLength({ min: 3 })
    .withMessage('Username must be at least 3 characters'),
  body('password')
    .optional({ values: 'falsy' })
    .isString()
    .withMessage('Password must be a string')
    .bail()
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters'),
  body('currentPassword')
    .optional()
    .isString()
    .withMessage('Current password must be a string'),
  body('role').optional().isIn(['admin', 'cashier']).withMessage('Role must be admin or cashier'),
  body('is_active').optional().isBoolean().withMessage('is_active must be true or false').toBoolean(),
  asyncHandler(async (req, res) => {
    if (sendValidationError(req, res)) return;

    const updates = {};
    const { email, username, password, currentPassword, role, is_active, profile_picture } = req.body;
    const { data: targetUser, error: targetError } = await dbSelect('users', {
      eq: { id: req.params.id },
    });
    if (targetError) return sendDatabaseError(res, 'lookup', targetError);
    if (!targetUser?.length) return res.status(404).json({ error: 'User not found' });
    const user = targetUser[0];
    const emailChanged = email !== undefined && normalizeEmail(email) !== normalizeEmail(user.email);
    const passwordChanged = typeof password === 'string' && password.length > 0;

    if (req.params.id === req.user.id && (emailChanged || passwordChanged)) {
      if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
        return res.status(400).json({ error: 'Current password is required to change your email or password' });
      }
      if (!user.password_hash || !(await bcrypt.compare(currentPassword, user.password_hash))) {
        return res.status(403).json({ error: 'Current password is incorrect' });
      }
    }

    if (emailChanged) {
      const { data: existingUser, error } = await dbFindUserByEmail(email);
      if (error) return sendDatabaseError(res, 'email lookup', error);
      if (existingUser && existingUser.id !== req.params.id) {
        return res.status(409).json({ error: 'Email is already in use' });
      }
      updates.email = email;
    }

    if (username !== undefined) {
      const { data: matchingUsers, error } = await dbSelect('users', { eq: { username } });
      if (error) return sendDatabaseError(res, 'username lookup', error);
      if (matchingUsers?.some((user) => user.id !== req.params.id)) {
        return res.status(409).json({ error: 'Username is already in use' });
      }
      updates.username = username;
    }

    if (passwordChanged) {
      updates.password_hash = await bcrypt.hash(password, 12);
    }
    if (role !== undefined) updates.role = role;
    if (is_active !== undefined) updates.is_active = is_active;
    if (profile_picture !== undefined) updates.profile_picture = profile_picture;
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No user changes were provided' });
    }

    const { data, error } = await dbUpdate('users', req.params.id, updates);
    if (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'Email or username is already in use' });
      if (error.code === 'PGRST116' || error.message === 'Not found') {
        return res.status(404).json({ error: 'User not found' });
      }
      return sendDatabaseError(res, 'update', error);
    }
    if (!data) return res.status(404).json({ error: 'User not found' });

    await logAudit({
      userId: req.user.id,
      action: 'update_user',
      entityType: 'user',
      entityId: req.params.id,
      ip: req.ip,
    });
    res.json(safeUser(data));
  })
);

router.delete('/:id', authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) return res.status(400).json({ error: 'Cannot delete yourself' });
  const { error } = await dbUpdate('users', req.params.id, { is_active: false });
  if (error) {
    if (error.code === 'PGRST116' || error.message === 'Not found') {
      return res.status(404).json({ error: 'User not found' });
    }
    return sendDatabaseError(res, 'deactivation', error);
  }
  await logAudit({ userId: req.user.id, action: 'deactivate_user', entityType: 'user', entityId: req.params.id, ip: req.ip });
  res.json({ success: true });
}));

export default router;
