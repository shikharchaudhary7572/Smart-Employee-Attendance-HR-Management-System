import jwt from 'jsonwebtoken';
import { getDb } from '../db/database.js';

export function getJwtSecret() {
  return process.env.JWT_SECRET || 'smart_attendance_placement_secret_key_2026';
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret());
    const db = getDb();
    const user = db
      .prepare(`
        SELECT u.*, d.name AS department_name, d.code AS department_code
        FROM users u
        LEFT JOIN departments d ON u.department_id = d.id
        WHERE u.id = ?
      `)
      .get(payload.id);

    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Account is deactivated. Contact your administrator.' });
    }

    req.user = sanitizeUser(user);
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    return next();
  };
}
