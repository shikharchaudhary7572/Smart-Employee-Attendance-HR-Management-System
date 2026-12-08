import express from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../db/database.js';
import { authenticate, authorizeRoles, sanitizeUser } from '../middleware/auth.js';
import { formatLocalDate } from '../utils/timeUtils.js';

const router = express.Router();
router.use(authenticate);

router.get('/', authorizeRoles('hr', 'admin'), (req, res) => {
  const db = getDb();
  const { search = '', department_id = '', role = '', status = '', page = '1', limit = '25' } = req.query;

  const conditions = [];
  const params = [];

  if (department_id) {
    conditions.push('u.department_id = ?');
    params.push(Number(department_id));
  }
  if (role) {
    conditions.push('u.role = ?');
    params.push(role);
  }
  if (status) {
    conditions.push('u.status = ?');
    params.push(status);
  }
  if (search) {
    conditions.push('(LOWER(u.full_name) LIKE LOWER(?) OR LOWER(u.employee_code) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR LOWER(u.designation) LIKE LOWER(?))');
    const q = `%${String(search).trim()}%`;
    params.push(q, q, q, q);
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));
  const offset = (pageNum - 1) * limitNum;

  const totalRow = db.prepare(`SELECT COUNT(*) AS total FROM users u ${whereSql}`).get(...params);

  const month = formatLocalDate().slice(0, 7);
  const rows = db
    .prepare(`
      SELECT
        u.id, u.employee_code, u.full_name, u.email, u.role, u.department_id,
        u.designation, u.phone, u.emergency_contact, u.location, u.join_date,
        u.avatar_color, u.status, u.leave_balance_casual, u.leave_balance_sick,
        u.leave_balance_earned, u.created_at,
        d.name AS department_name,
        d.code AS department_code,
        COALESCE(att.attended_days, 0) AS month_attended_days,
        COALESCE(att.late_days, 0) AS month_late_days,
        COALESCE(att.total_minutes, 0) AS month_working_minutes
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      LEFT JOIN (
        SELECT
          user_id,
          SUM(CASE WHEN status IN ('present', 'late', 'half_day') THEN 1 ELSE 0 END) AS attended_days,
          SUM(CASE WHEN is_late = 1 THEN 1 ELSE 0 END) AS late_days,
          SUM(working_minutes) AS total_minutes
        FROM attendance
        WHERE substr(date, 1, 7) = ?
        GROUP BY user_id
      ) att ON att.user_id = u.id
      ${whereSql}
      ORDER BY u.id ASC
      LIMIT ? OFFSET ?
    `)
    .all(month, ...params, limitNum, offset);

  return res.json({
    employees: rows,
    pagination: {
      total: totalRow.total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(totalRow.total / limitNum)),
    },
  });
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const targetId = Number(req.params.id);

  if (req.user.role === 'employee' && req.user.id !== targetId) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  const user = db
    .prepare(`
      SELECT u.*, d.name AS department_name, d.code AS department_code
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.id = ?
    `)
    .get(targetId);

  if (!user) {
    return res.status(404).json({ error: 'Employee not found.' });
  }

  const recentAttendance = db
    .prepare('SELECT * FROM attendance WHERE user_id = ? ORDER BY date DESC LIMIT 15')
    .all(targetId);

  const recentLeaves = db
    .prepare('SELECT * FROM leave_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
    .all(targetId);

  return res.json({
    employee: sanitizeUser(user),
    recentAttendance,
    recentLeaves,
  });
});

router.post('/', authorizeRoles('admin'), (req, res) => {
  const db = getDb();
  const {
    full_name,
    email,
    password = 'Password@123',
    role = 'employee',
    department_id = null,
    designation = 'Software Engineer',
    phone = '',
    emergency_contact = '',
    location = 'HQ - Bengaluru',
    join_date = formatLocalDate(),
    employee_code,
  } = req.body || {};

  if (!full_name || String(full_name).trim().length < 2) {
    return res.status(400).json({ error: 'Full name is required.' });
  }
  if (!email || !String(email).includes('@')) {
    return res.status(400).json({ error: 'Valid email is required.' });
  }
  if (!['employee', 'hr', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'Role must be employee, hr, or admin.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const existingEmail = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(String(email).trim());
  if (existingEmail) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  let code = employee_code ? String(employee_code).trim().toUpperCase() : null;
  if (!code) {
    const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS maxId FROM users').get();
    code = `EMP-${String(maxRow.maxId + 1).padStart(3, '0')}`;
  }

  const colors = ['#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];
  const avatarColor = colors[Math.floor(Math.random() * colors.length)];
  const passwordHash = bcrypt.hashSync(String(password), 8);

  const result = db
    .prepare(`
      INSERT INTO users (
        employee_code, full_name, email, password_hash, role, department_id,
        designation, phone, emergency_contact, location, join_date, avatar_color
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      code,
      String(full_name).trim(),
      String(email).trim().toLowerCase(),
      passwordHash,
      role,
      department_id ? Number(department_id) : null,
      String(designation).trim(),
      String(phone).trim(),
      String(emergency_contact).trim(),
      String(location).trim(),
      join_date,
      avatarColor
    );

  const created = db
    .prepare(`
      SELECT u.*, d.name AS department_name, d.code AS department_code
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.id = ?
    `)
    .get(Number(result.lastInsertRowid));

  return res.status(201).json({
    employee: sanitizeUser(created),
    message: `${created.full_name} (${created.employee_code}) added successfully.`,
  });
});

router.put('/:id', authorizeRoles('admin'), (req, res) => {
  const db = getDb();
  const targetId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);

  if (!existing) {
    return res.status(404).json({ error: 'Employee not found.' });
  }

  const {
    full_name,
    email,
    role,
    department_id,
    designation,
    phone,
    emergency_contact,
    location,
    status,
    password,
    leave_balance_casual,
    leave_balance_sick,
    leave_balance_earned,
  } = req.body || {};

  if (role && !['employee', 'hr', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }
  if (status && !['active', 'inactive'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }
  if (targetId === req.user.id && status === 'inactive') {
    return res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
  }

  if (email && email.toLowerCase() !== existing.email.toLowerCase()) {
    const dup = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?').get(email.trim(), targetId);
    if (dup) {
      return res.status(409).json({ error: 'Another account already uses this email.' });
    }
  }

  const nextHash = password && String(password).length >= 6
    ? bcrypt.hashSync(String(password), 8)
    : existing.password_hash;

  db.prepare(`
    UPDATE users
    SET
      full_name = ?,
      email = ?,
      password_hash = ?,
      role = ?,
      department_id = ?,
      designation = ?,
      phone = ?,
      emergency_contact = ?,
      location = ?,
      status = ?,
      leave_balance_casual = ?,
      leave_balance_sick = ?,
      leave_balance_earned = ?
    WHERE id = ?
  `).run(
    full_name !== undefined ? String(full_name).trim() : existing.full_name,
    email !== undefined ? String(email).trim().toLowerCase() : existing.email,
    nextHash,
    role || existing.role,
    department_id !== undefined ? (department_id ? Number(department_id) : null) : existing.department_id,
    designation !== undefined ? String(designation).trim() : existing.designation,
    phone !== undefined ? String(phone).trim() : existing.phone,
    emergency_contact !== undefined ? String(emergency_contact).trim() : existing.emergency_contact,
    location !== undefined ? String(location).trim() : existing.location,
    status || existing.status,
    leave_balance_casual !== undefined ? Number(leave_balance_casual) : existing.leave_balance_casual,
    leave_balance_sick !== undefined ? Number(leave_balance_sick) : existing.leave_balance_sick,
    leave_balance_earned !== undefined ? Number(leave_balance_earned) : existing.leave_balance_earned,
    targetId
  );

  const updated = db
    .prepare(`
      SELECT u.*, d.name AS department_name, d.code AS department_code
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.id = ?
    `)
    .get(targetId);

  return res.json({
    employee: sanitizeUser(updated),
    message: 'Employee record updated successfully.',
  });
});

router.delete('/:id', authorizeRoles('admin'), (req, res) => {
  const db = getDb();
  const targetId = Number(req.params.id);

  if (targetId === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own active admin account.' });
  }

  const existing = db.prepare('SELECT id, full_name FROM users WHERE id = ?').get(targetId);
  if (!existing) {
    return res.status(404).json({ error: 'Employee not found.' });
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  return res.json({ message: `${existing.full_name} removed from the system.` });
});

export default router;
