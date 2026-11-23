import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { dbSelectOne } from '../services/db.js';

export async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const token = header.slice(7);
    const decoded = jwt.verify(token, config.jwtSecret);
    const { data: user, error } = await dbSelectOne('users', { id: decoded.userId });
    if (error || !user || !user.is_active) {
      return res.status(401).json({ error: 'Invalid or inactive user' });
    }
    const { password_hash, reset_token, remember_token, ...safe } = user;
    req.user = safe;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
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
