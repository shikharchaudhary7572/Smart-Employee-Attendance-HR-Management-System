import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { formatLocalDateTime } from '../utils/timeUtils.js';

const router = express.Router();
router.use(authenticate);

// --- Departments ---
router.get('/departments', (req, res) => {
  const db = getDb();
  const departments = db
    .prepare(`
      SELECT
        d.*,
        COUNT(CASE WHEN u.status = 'active' THEN 1 END) AS active_employees,
        COUNT(u.id) AS total_employees
      FROM departments d
      LEFT JOIN users u ON u.department_id = d.id
      GROUP BY d.id
      ORDER BY d.name ASC
    `)
    .all();

  return res.json({ departments });
});

router.post('/departments', authorizeRoles('admin'), (req, res) => {
  const db = getDb();
  const { name, code, description = '', head_name = '' } = req.body || {};
  if (!name || !code) {
    return res.status(400).json({ error: 'Department name and code are required.' });
  }

  const cleanName = String(name).trim();
  const cleanCode = String(code).trim().toUpperCase();
  const existing = db
    .prepare('SELECT id FROM departments WHERE LOWER(name) = LOWER(?) OR UPPER(code) = ?')
    .get(cleanName, cleanCode);

  if (existing) {
    return res.status(409).json({ error: 'Department name or code already exists.' });
  }

  const result = db
    .prepare('INSERT INTO departments (name, code, description, head_name) VALUES (?, ?, ?, ?)')
    .run(cleanName, cleanCode, String(description).trim(), String(head_name).trim());

  const created = db.prepare('SELECT * FROM departments WHERE id = ?').get(Number(result.lastInsertRowid));
  return res.status(201).json({ department: created, message: 'Department created successfully.' });
});

router.put('/departments/:id', authorizeRoles('admin'), (req, res) => {
  const db = getDb();
  const deptId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM departments WHERE id = ?').get(deptId);
  if (!existing) {
    return res.status(404).json({ error: 'Department not found.' });
  }

  const { name, code, description, head_name } = req.body || {};
  db.prepare(`
    UPDATE departments
    SET name = ?, code = ?, description = ?, head_name = ?
    WHERE id = ?
  `).run(
    name !== undefined ? String(name).trim() : existing.name,
    code !== undefined ? String(code).trim().toUpperCase() : existing.code,
    description !== undefined ? String(description).trim() : existing.description,
    head_name !== undefined ? String(head_name).trim() : existing.head_name,
    deptId
  );

  const updated = db.prepare('SELECT * FROM departments WHERE id = ?').get(deptId);
  return res.json({ department: updated, message: 'Department updated successfully.' });
});

router.delete('/departments/:id', authorizeRoles('admin'), (req, res) => {
  const db = getDb();
  const deptId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM departments WHERE id = ?').get(deptId);
  if (!existing) {
    return res.status(404).json({ error: 'Department not found.' });
  }

  db.prepare('DELETE FROM departments WHERE id = ?').run(deptId);
  return res.json({ message: `Department '${existing.name}' deleted.` });
});

// --- Office Timings & Settings ---
router.get('/settings', (req, res) => {
  const db = getDb();
  const settings = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();
  return res.json({ settings });
});

router.put('/settings', authorizeRoles('admin'), (req, res) => {
  const db = getDb();
  const current = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();
  const {
    company_name,
    start_time,
    end_time,
    grace_period_minutes,
    half_day_hours,
    full_day_hours,
    working_days,
  } = req.body || {};

  const timePattern = /^\d{2}:\d{2}$/;
  if (start_time && !timePattern.test(start_time)) {
    return res.status(400).json({ error: 'start_time must be in HH:MM format.' });
  }
  if (end_time && !timePattern.test(end_time)) {
    return res.status(400).json({ error: 'end_time must be in HH:MM format.' });
  }

  db.prepare(`
    UPDATE office_settings
    SET
      company_name = ?,
      start_time = ?,
      end_time = ?,
      grace_period_minutes = ?,
      half_day_hours = ?,
      full_day_hours = ?,
      working_days = ?,
      updated_at = ?
    WHERE id = 1
  `).run(
    company_name !== undefined ? String(company_name).trim() : current.company_name,
    start_time || current.start_time,
    end_time || current.end_time,
    grace_period_minutes !== undefined ? Math.max(0, Number(grace_period_minutes)) : current.grace_period_minutes,
    half_day_hours !== undefined ? Math.max(1, Number(half_day_hours)) : current.half_day_hours,
    full_day_hours !== undefined ? Math.max(2, Number(full_day_hours)) : current.full_day_hours,
    working_days !== undefined ? String(working_days).trim() : current.working_days,
    formatLocalDateTime()
  );

  const updated = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();
  return res.json({ settings: updated, message: 'Office timings & policies updated.' });
});

// --- Holidays ---
router.get('/holidays', (req, res) => {
  const db = getDb();
  const { year = '' } = req.query;
  const holidays = year
    ? db.prepare('SELECT * FROM holidays WHERE substr(date, 1, 4) = ? ORDER BY date ASC').all(String(year))
    : db.prepare('SELECT * FROM holidays ORDER BY date ASC').all();

  return res.json({ holidays });
});

router.post('/holidays', authorizeRoles('admin'), (req, res) => {
  const db = getDb();
  const { name, date, type = 'Company', description = '' } = req.body || {};
  if (!name || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Holiday name and valid date (YYYY-MM-DD) are required.' });
  }
  if (!['National', 'Company', 'Optional'].includes(type)) {
    return res.status(400).json({ error: 'Holiday type must be National, Company, or Optional.' });
  }

  const existing = db.prepare('SELECT id FROM holidays WHERE date = ?').get(date);
  if (existing) {
    return res.status(409).json({ error: 'A holiday is already configured on this date.' });
  }

  const result = db
    .prepare('INSERT INTO holidays (name, date, type, description) VALUES (?, ?, ?, ?)')
    .run(String(name).trim(), date, type, String(description).trim());

  const created = db.prepare('SELECT * FROM holidays WHERE id = ?').get(Number(result.lastInsertRowid));
  return res.status(201).json({ holiday: created, message: 'Holiday added to calendar.' });
});

router.delete('/holidays/:id', authorizeRoles('admin'), (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM holidays WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Holiday not found.' });
  }

  db.prepare('DELETE FROM holidays WHERE id = ?').run(id);
  return res.json({ message: `Holiday '${existing.name}' removed.` });
});

export default router;
