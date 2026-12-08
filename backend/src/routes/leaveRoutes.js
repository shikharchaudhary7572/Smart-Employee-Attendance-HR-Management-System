import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { countBusinessDays, formatLocalDateTime } from '../utils/timeUtils.js';

const router = express.Router();
router.use(authenticate);

const LEAVE_BALANCE_COLUMN = {
  Casual: 'leave_balance_casual',
  Sick: 'leave_balance_sick',
  Earned: 'leave_balance_earned',
};

router.get('/my', (req, res) => {
  const db = getDb();
  const requests = db
    .prepare(`
      SELECT lr.*, r.full_name AS reviewer_name
      FROM leave_requests lr
      LEFT JOIN users r ON lr.reviewed_by = r.id
      WHERE lr.user_id = ?
      ORDER BY lr.created_at DESC, lr.id DESC
    `)
    .all(req.user.id);

  const balances = db
    .prepare('SELECT leave_balance_casual, leave_balance_sick, leave_balance_earned FROM users WHERE id = ?')
    .get(req.user.id);

  return res.json({ requests, balances });
});

router.post('/', (req, res) => {
  const db = getDb();
  const { leave_type, start_date, end_date, is_half_day = false, reason = '' } = req.body || {};

  const allowedTypes = ['Casual', 'Sick', 'Earned', 'Work From Home', 'Unpaid'];
  if (!allowedTypes.includes(leave_type)) {
    return res.status(400).json({ error: 'Invalid leave type selected.' });
  }
  if (!start_date || !end_date || !/^\d{4}-\d{2}-\d{2}$/.test(start_date) || !/^\d{4}-\d{2}-\d{2}$/.test(end_date)) {
    return res.status(400).json({ error: 'Valid start_date and end_date (YYYY-MM-DD) are required.' });
  }
  if (end_date < start_date) {
    return res.status(400).json({ error: 'End date cannot be earlier than start date.' });
  }
  if (String(reason).trim().length < 5) {
    return res.status(400).json({ error: 'Please provide a brief reason (at least 5 characters).' });
  }
  if (is_half_day && start_date !== end_date) {
    return res.status(400).json({ error: 'Half-day leave must be for a single date.' });
  }

  // Check overlapping pending/approved requests
  const overlap = db
    .prepare(`
      SELECT id, start_date, end_date, status
      FROM leave_requests
      WHERE user_id = ?
        AND status IN ('pending', 'approved')
        AND NOT (end_date < ? OR start_date > ?)
    `)
    .get(req.user.id, start_date, end_date);

  if (overlap) {
    return res.status(409).json({
      error: `You already have a ${overlap.status} leave request from ${overlap.start_date} to ${overlap.end_date}.`,
    });
  }

  const settings = db.prepare('SELECT working_days FROM office_settings WHERE id = 1').get();
  const holidayRows = db.prepare('SELECT date FROM holidays WHERE date BETWEEN ? AND ?').all(start_date, end_date);
  const holidaySet = new Set(holidayRows.map((h) => h.date));

  const { count: bizCount } = countBusinessDays(start_date, end_date, settings.working_days, holidaySet);
  const daysCount = is_half_day ? 0.5 : (bizCount > 0 ? bizCount : 1);

  const balanceCol = LEAVE_BALANCE_COLUMN[leave_type];
  if (balanceCol) {
    const userBal = db.prepare(`SELECT ${balanceCol} AS bal FROM users WHERE id = ?`).get(req.user.id);
    if (userBal.bal < daysCount) {
      return res.status(400).json({
        error: `Insufficient ${leave_type} leave balance. Available: ${userBal.bal} days, requested: ${daysCount} days.`,
      });
    }
  }

  const result = db
    .prepare(`
      INSERT INTO leave_requests (user_id, leave_type, start_date, end_date, days_count, is_half_day, reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(req.user.id, leave_type, start_date, end_date, daysCount, is_half_day ? 1 : 0, String(reason).trim());

  const created = db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(Number(result.lastInsertRowid));
  return res.status(201).json({
    request: created,
    message: `Leave request submitted for ${daysCount} day(s).`,
  });
});

router.patch('/:id/cancel', (req, res) => {
  const db = getDb();
  const leave = db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(Number(req.params.id));
  if (!leave) {
    return res.status(404).json({ error: 'Leave request not found.' });
  }
  if (leave.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You can only cancel your own leave requests.' });
  }
  if (leave.status !== 'pending') {
    return res.status(400).json({ error: `Cannot cancel a request that is already ${leave.status}.` });
  }

  db.prepare("UPDATE leave_requests SET status = 'cancelled' WHERE id = ?").run(leave.id);
  const updated = db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(leave.id);
  return res.json({ request: updated, message: 'Leave request cancelled.' });
});

router.get('/', authorizeRoles('hr', 'admin'), (req, res) => {
  const db = getDb();
  const { status = '', department_id = '', search = '' } = req.query;

  const conditions = [];
  const params = [];

  if (status) {
    conditions.push('lr.status = ?');
    params.push(status);
  }
  if (department_id) {
    conditions.push('u.department_id = ?');
    params.push(Number(department_id));
  }
  if (search) {
    conditions.push('(LOWER(u.full_name) LIKE LOWER(?) OR LOWER(u.employee_code) LIKE LOWER(?))');
    const q = `%${String(search).trim()}%`;
    params.push(q, q);
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const requests = db
    .prepare(`
      SELECT
        lr.*,
        u.employee_code,
        u.full_name,
        u.email,
        u.designation,
        u.avatar_color,
        u.leave_balance_casual,
        u.leave_balance_sick,
        u.leave_balance_earned,
        d.name AS department_name,
        d.code AS department_code,
        rev.full_name AS reviewer_name
      FROM leave_requests lr
      JOIN users u ON lr.user_id = u.id
      LEFT JOIN departments d ON u.department_id = d.id
      LEFT JOIN users rev ON lr.reviewed_by = rev.id
      ${whereSql}
      ORDER BY
        CASE lr.status WHEN 'pending' THEN 0 ELSE 1 END,
        lr.created_at DESC,
        lr.id DESC
    `)
    .all(...params);

  const counts = db
    .prepare(`
      SELECT
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected
      FROM leave_requests
    `)
    .get();

  return res.json({
    requests,
    counts: {
      pending: counts.pending || 0,
      approved: counts.approved || 0,
      rejected: counts.rejected || 0,
    },
  });
});

router.patch('/:id/review', authorizeRoles('hr', 'admin'), (req, res) => {
  const db = getDb();
  const leaveId = Number(req.params.id);
  const { action, reviewer_comment = '' } = req.body || {};

  if (!['approved', 'rejected'].includes(action)) {
    return res.status(400).json({ error: "Action must be 'approved' or 'rejected'." });
  }

  const leave = db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(leaveId);
  if (!leave) {
    return res.status(404).json({ error: 'Leave request not found.' });
  }
  if (leave.status !== 'pending') {
    return res.status(400).json({ error: `Leave request is already ${leave.status}.` });
  }

  const reviewedAt = formatLocalDateTime();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      UPDATE leave_requests
      SET status = ?, reviewed_by = ?, reviewer_comment = ?, reviewed_at = ?
      WHERE id = ?
    `).run(action, req.user.id, String(reviewer_comment).trim(), reviewedAt, leaveId);

    if (action === 'approved') {
      const balanceCol = LEAVE_BALANCE_COLUMN[leave.leave_type];
      if (balanceCol) {
        db.prepare(`
          UPDATE users
          SET ${balanceCol} = MAX(0, ${balanceCol} - ?)
          WHERE id = ?
        `).run(leave.days_count, leave.user_id);
      }

      // Mark attendance calendar days as on_leave (unless WFH)
      if (leave.leave_type !== 'Work From Home') {
        const settings = db.prepare('SELECT working_days FROM office_settings WHERE id = 1').get();
        const holidayRows = db
          .prepare('SELECT date FROM holidays WHERE date BETWEEN ? AND ?')
          .all(leave.start_date, leave.end_date);
        const holidaySet = new Set(holidayRows.map((h) => h.date));
        const { dates } = countBusinessDays(leave.start_date, leave.end_date, settings.working_days, holidaySet);

        const upsertLeaveAttendance = db.prepare(`
          INSERT INTO attendance (user_id, date, status, work_mode, notes)
          VALUES (?, ?, 'on_leave', 'Office', ?)
          ON CONFLICT(user_id, date) DO UPDATE SET
            status = 'on_leave',
            notes = excluded.notes
          WHERE attendance.check_in IS NULL
        `);

        for (const dt of dates) {
          upsertLeaveAttendance.run(leave.user_id, dt, `Approved ${leave.leave_type} leave`);
        }
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = db
    .prepare(`
      SELECT lr.*, rev.full_name AS reviewer_name
      FROM leave_requests lr
      LEFT JOIN users rev ON lr.reviewed_by = rev.id
      WHERE lr.id = ?
    `)
    .get(leaveId);

  return res.json({
    request: updated,
    message: `Leave request ${action}.`,
  });
});

export default router;
