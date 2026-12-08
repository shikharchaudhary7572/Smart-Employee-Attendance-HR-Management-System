import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getDb } from '../db/database.js';
import { authenticate, getJwtSecret, sanitizeUser } from '../middleware/auth.js';

const router = express.Router();

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const db = getDb();
  const user = db
    .prepare(`
      SELECT u.*, d.name AS department_name, d.code AS department_code
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE LOWER(u.email) = LOWER(?)
    `)
    .get(String(email).trim());

  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'Your account is inactive. Please contact Admin.' });
  }

  const valid = bcrypt.compareSync(String(password), user.password_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = jwt.sign(
    { id: user.id, role: user.role, email: user.email },
    getJwtSecret(),
    { expiresIn: '24h' }
  );

  const settings = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();

  return res.json({
    token,
    user: sanitizeUser(user),
    settings,
  });
});

router.get('/me', authenticate, (req, res) => {
  const db = getDb();
  const settings = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();
  return res.json({ user: req.user, settings });
});

router.put('/profile', authenticate, (req, res) => {
  const { full_name, phone, emergency_contact, location, avatar_color } = req.body || {};
  const db = getDb();

  if (full_name !== undefined && String(full_name).trim().length < 2) {
    return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
  }

  db.prepare(`
    UPDATE users
    SET
      full_name = COALESCE(?, full_name),
      phone = COALESCE(?, phone),
      emergency_contact = COALESCE(?, emergency_contact),
      location = COALESCE(?, location),
      avatar_color = COALESCE(?, avatar_color)
    WHERE id = ?
  `).run(
    full_name !== undefined ? String(full_name).trim() : null,
    phone !== undefined ? String(phone).trim() : null,
    emergency_contact !== undefined ? String(emergency_contact).trim() : null,
    location !== undefined ? String(location).trim() : null,
    avatar_color !== undefined ? String(avatar_color).trim() : null,
    req.user.id
  );

  const updated = db
    .prepare(`
      SELECT u.*, d.name AS department_name, d.code AS department_code
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.id = ?
    `)
    .get(req.user.id);

  return res.json({ user: sanitizeUser(updated), message: 'Profile updated successfully.' });
});

router.put('/password', authenticate, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'Current password and new password are required.' });
  }
  if (String(new_password).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const db = getDb();
  const row = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user.id);
  const matches = bcrypt.compareSync(String(current_password), row.password_hash);
  if (!matches) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }

  const nextHash = bcrypt.hashSync(String(new_password), 8);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, req.user.id);
  return res.json({ message: 'Password updated successfully.' });
});

export default router;
