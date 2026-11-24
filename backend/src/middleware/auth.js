import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { dbSelectOne } from '../services/db.js';
import { safeUser } from '../utils/safeUser.js';

export async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  let decoded;
  try {
    decoded = jwt.verify(header.slice(7), config.jwtSecret);
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }

  if (!decoded || typeof decoded !== 'object' || typeof decoded.userId !== 'string') {
    return res.status(401).json({ error: 'Invalid token' });
  }

  try {
    const { data: user, error } = await dbSelectOne('users', { id: decoded.userId });
    if (error && error.code !== 'PGRST116') {
      console.error('Authentication session lookup failed', error);
      return res.status(503).json({ error: 'Authentication service is temporarily unavailable' });
    }
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Invalid or inactive user' });
    }
    req.user = safeUser(user);
    return next();
  } catch (error) {
    console.error('Authentication session lookup failed', error);
    return res.status(503).json({ error: 'Authentication service is temporarily unavailable' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}
