import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/index.js';
import { dbFindUserByEmail, dbSelect, dbSelectOne, dbInsert, dbUpdate } from '../services/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { logAudit, logActivity } from '../services/audit.js';
import { sendPasswordResetEmail } from '../services/email.js';
import { normalizeEmail } from '../utils/email.js';
import { safeUser } from '../utils/safeUser.js';

const router = Router();

function signToken(userId, remember = false) {
  return jwt.sign({ userId }, config.jwtSecret, {
    expiresIn: remember ? '30d' : config.jwtExpiresIn,
  });
}

function emailField() {
  return body('email')
    .isString()
    .withMessage('Email must be a string')
    .bail()
    .trim()
    .isEmail()
    .withMessage('Enter a valid email address')
    .bail()
    .customSanitizer(normalizeEmail);
}

function sendValidationError(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ error: errors.array()[0].msg });
  return true;
}

function sendDatabaseError(res, action, error) {
  console.error(`Authentication ${action} failed`, error);
  return res.status(503).json({ error: 'Authentication service is temporarily unavailable' });
}

router.post(
  '/login',
  emailField(),
  body('password').isString().withMessage('Password is required').bail().notEmpty(),
  body('remember').optional().isBoolean().withMessage('Remember must be true or false').toBoolean(),
  asyncHandler(async (req, res) => {
    if (sendValidationError(req, res)) return;

    const { email, password, remember } = req.body;
    const { data: user, error } = await dbFindUserByEmail(email);
    if (error) return sendDatabaseError(res, 'user lookup', error);
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Incorrect email or password' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Incorrect email or password' });

    await logAudit({
      userId: user.id,
      action: 'login',
      entityType: 'user',
      entityId: user.id,
      ip: req.ip,
    });

    res.json({
      user: safeUser(user),
      token: signToken(user.id, remember),
    });
  })
);

router.post(
  '/register',
  authenticate,
  requireRole('admin'),
  emailField(),
  body('username')
    .isString()
    .withMessage('Username is required')
    .bail()
    .trim()
    .isLength({ min: 3 })
    .withMessage('Username must be at least 3 characters'),
  body('password')
    .isString()
    .withMessage('Password is required')
    .bail()
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters'),
  body('role').isIn(['admin', 'cashier']).withMessage('Role must be admin or cashier'),
  asyncHandler(async (req, res) => {
    if (sendValidationError(req, res)) return;

    const { email, username, password, role } = req.body;
    const emailLookup = await dbFindUserByEmail(email);
    if (emailLookup.error) return sendDatabaseError(res, 'registration email lookup', emailLookup.error);

    const usernameLookup = await dbSelect('users', { eq: { username } });
    if (usernameLookup.error) return sendDatabaseError(res, 'registration username lookup', usernameLookup.error);
    if (emailLookup.data || usernameLookup.data?.length) {
      return res.status(409).json({ error: 'Email or username already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const { data: user, error } = await dbInsert('users', {
      email,
      username,
      password_hash: passwordHash,
      role,
      is_active: true,
    });
    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'Email or username already exists' });
      }
      return sendDatabaseError(res, 'user registration', error);
    }

    await logAudit({
      userId: req.user.id,
      action: 'create_user',
      entityType: 'user',
      entityId: user.id,
      details: { username, role },
      ip: req.ip,
    });

    res.status(201).json(safeUser(user));
  })
);

router.get('/me', authenticate, (req, res) => {
  res.json(req.user);
});

router.put(
  '/profile',
  authenticate,
  body('username')
    .optional()
    .isString()
    .withMessage('Username must be a string')
    .bail()
    .trim()
    .isLength({ min: 3 })
    .withMessage('Username must be at least 3 characters'),
  emailField().optional(),
  body('currentPassword').optional().isString().withMessage('Current password must be a string'),
  body('newPassword')
    .optional({ values: 'falsy' })
    .isString()
    .withMessage('New password must be a string')
    .bail()
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters'),
  asyncHandler(async (req, res) => {
    if (sendValidationError(req, res)) return;

    const { username, email, currentPassword, newPassword, profile_picture } = req.body || {};
    const { data: user, error: userError } = await dbSelectOne('users', { id: req.user.id });
    if (userError && userError.code !== 'PGRST116') {
      return sendDatabaseError(res, 'profile lookup', userError);
    }
    if (!user) return res.status(404).json({ error: 'User not found' });

    const updates = {};
    const activities = [];
    const nextEmail = email === undefined ? undefined : normalizeEmail(email);
    const emailChanged = nextEmail !== undefined && nextEmail !== normalizeEmail(user.email);
    const passwordChanged = typeof newPassword === 'string' && newPassword.length > 0;

    if (username && username !== user.username) {
      const { data: existingUsernames, error } = await dbSelect('users', { eq: { username } });
      if (error) return sendDatabaseError(res, 'username lookup', error);
      if (existingUsernames?.some((existing) => existing.id !== user.id)) {
        return res.status(409).json({ error: 'Username taken' });
      }
      updates.username = username;
      activities.push({
        action: 'username_changed',
        details: { from: user.username, to: username },
      });
    }

    if (emailChanged || passwordChanged) {
      if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
        return res.status(400).json({ error: 'Current password is required to change your email or password' });
      }
      if (!user.password_hash || !(await bcrypt.compare(currentPassword, user.password_hash))) {
        return res.status(403).json({ error: 'Current password is incorrect' });
      }
    }

    if (emailChanged) {
      const { data: existingUser, error } = await dbFindUserByEmail(nextEmail);
      if (error) return sendDatabaseError(res, 'email lookup', error);
      if (existingUser && existingUser.id !== user.id) {
        return res.status(409).json({ error: 'Email is already in use' });
      }
      updates.email = nextEmail;
      activities.push({
        action: 'email_changed',
        details: { from: user.email, to: nextEmail },
      });
    }

    if (profile_picture !== undefined) {
      updates.profile_picture = profile_picture;
      activities.push({ action: 'profile_picture_updated' });
    }

    if (passwordChanged) {
      updates.password_hash = await bcrypt.hash(newPassword, 12);
      activities.push({ action: 'password_changed' });
    }

    if (Object.keys(updates).length === 0) return res.json(safeUser(user));

    const { data: updated, error } = await dbUpdate('users', user.id, updates);
    if (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'Email or username is already in use' });
      return sendDatabaseError(res, 'profile update', error);
    }
    if (!updated) return res.status(404).json({ error: 'User not found' });

    for (const activity of activities) {
      await logActivity({ userId: user.id, ...activity });
    }

    res.json(safeUser(updated));
  })
);

router.post(
  '/forgot-password',
  emailField(),
  asyncHandler(async (req, res) => {
    if (sendValidationError(req, res)) return;
    const { data: user, error } = await dbFindUserByEmail(req.body.email);
    if (error) return sendDatabaseError(res, 'password reset lookup', error);

    if (user) {
      const token = uuidv4();
      const expires = new Date(Date.now() + 3600000).toISOString();
      const { error: updateError } = await dbUpdate('users', user.id, {
        reset_token: token,
        reset_token_expires: expires,
      });
      if (updateError) return sendDatabaseError(res, 'password reset token update', updateError);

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
  })
);

router.post(
  '/reset-password',
  body('token').isString().withMessage('Reset token is required').bail().notEmpty(),
  body('password')
    .isString()
    .withMessage('Password is required')
    .bail()
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters'),
  asyncHandler(async (req, res) => {
    if (sendValidationError(req, res)) return;

    const { token, password } = req.body;
    const { data: users, error } = await dbSelect('users');
    if (error) return sendDatabaseError(res, 'password reset lookup', error);

    const user = users?.find(
      (candidate) =>
        candidate.reset_token === token &&
        candidate.reset_token_expires &&
        new Date(candidate.reset_token_expires) > new Date()
    );
    if (!user) return res.status(400).json({ error: 'Invalid or expired reset token' });

    const passwordHash = await bcrypt.hash(password, 12);
    const { error: updateError } = await dbUpdate('users', user.id, {
      password_hash: passwordHash,
      reset_token: null,
      reset_token_expires: null,
    });
    if (updateError) return sendDatabaseError(res, 'password reset', updateError);

    res.json({ message: 'Password reset successful' });
  })
);

export default router;
