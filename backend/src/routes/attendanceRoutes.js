import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import {
  computeCheckInMetrics,
  computeCheckOutMetrics,
  formatLocalDate,
  formatLocalDateTime,
} from '../utils/timeUtils.js';

const router = express.Router();

router.use(authenticate);

router.get('/today', (req, res) => {
  const db = getDb();
  const today = formatLocalDate();
  const record = db
    .prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?')
    .get(req.user.id, today);
  const settings = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();
  const holiday = db.prepare('SELECT * FROM holidays WHERE date = ?').get(today);

  return res.json({
    date: today,
    record: record || null,
    settings,
    holiday: holiday || null,
  });
});

router.post('/check-in', (req, res) => {
  const db = getDb();
  const today = formatLocalDate();
  const nowStr = formatLocalDateTime();
  const { work_mode = 'Office', notes = '' } = req.body || {};

  const allowedModes = ['Office', 'Remote', 'Hybrid'];
  const validMode = allowedModes.includes(work_mode) ? work_mode : 'Office';

  const existing = db
    .prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?')
    .get(req.user.id, today);

  if (existing && existing.check_in) {
    return res.status(409).json({ error: 'You have already checked in today.', record: existing });
  }
  if (existing && existing.status === 'on_leave') {
    return res.status(409).json({ error: 'You are marked on approved leave today.' });
  }

  const settings = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();
  const metrics = computeCheckInMetrics(nowStr, settings);

  if (existing) {
    db.prepare(`
      UPDATE attendance
      SET check_in = ?, late_minutes = ?, is_late = ?, status = ?, work_mode = ?, notes = ?
      WHERE id = ?
    `).run(nowStr, metrics.late_minutes, metrics.is_late, metrics.status, validMode, String(notes).trim(), existing.id);
  } else {
    db.prepare(`
      INSERT INTO attendance (
        user_id, date, check_in, late_minutes, is_late, status, work_mode, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(req.user.id, today, nowStr, metrics.late_minutes, metrics.is_late, metrics.status, validMode, String(notes).trim());
  }

  const record = db
    .prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?')
    .get(req.user.id, today);

  return res.status(201).json({
    record,
    message: metrics.is_late
      ? `Checked in (${metrics.late_minutes} min after ${settings.start_time} shift start).`
      : 'Checked in on time! Have a productive day.',
  });
});

router.post('/check-out', (req, res) => {
  const db = getDb();
  const today = formatLocalDate();
  const nowStr = formatLocalDateTime();
  const { notes } = req.body || {};

  const existing = db
    .prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?')
    .get(req.user.id, today);

  if (!existing || !existing.check_in) {
    return res.status(400).json({ error: 'Cannot check out before checking in today.' });
  }
  if (existing.check_out) {
    return res.status(409).json({ error: 'You have already checked out today.', record: existing });
  }

  const settings = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();
  const metrics = computeCheckOutMetrics(existing.check_in, nowStr, settings, existing.is_late);

  const mergedNotes = notes !== undefined ? String(notes).trim() : existing.notes;

  db.prepare(`
    UPDATE attendance
    SET
      check_out = ?,
      working_minutes = ?,
      overtime_minutes = ?,
      is_early_departure = ?,
      early_leave_minutes = ?,
      status = ?,
      notes = ?
    WHERE id = ?
  `).run(
    nowStr,
    metrics.working_minutes,
    metrics.overtime_minutes,
    metrics.is_early_departure,
    metrics.early_leave_minutes,
    metrics.status,
    mergedNotes,
    existing.id
  );

  const updated = db.prepare('SELECT * FROM attendance WHERE id = ?').get(existing.id);
  const hours = Math.floor(updated.working_minutes / 60);
  const mins = updated.working_minutes % 60;

  return res.json({
    record: updated,
    message: `Checked out successfully. Total working time: ${hours}h ${mins}m.`,
  });
});

router.get('/my', (req, res) => {
  const db = getDb();
  const today = formatLocalDate();
  const month = (req.query.month && /^\d{4}-\d{2}$/.test(String(req.query.month)))
    ? String(req.query.month)
    : today.slice(0, 7);

  const records = db
    .prepare(`
      SELECT * FROM attendance
      WHERE user_id = ? AND substr(date, 1, 7) = ?
      ORDER BY date DESC
    `)
    .all(req.user.id, month);

  const holidays = db
    .prepare(`
      SELECT * FROM holidays
      WHERE substr(date, 1, 7) = ?
      ORDER BY date ASC
    `)
    .all(month);

  const settings = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();

  const summary = records.reduce(
    (acc, r) => {
      acc.totalRecords += 1;
      if (r.status === 'present') acc.present += 1;
      else if (r.status === 'late') acc.late += 1;
      else if (r.status === 'half_day') acc.halfDay += 1;
      else if (r.status === 'absent') acc.absent += 1;
      else if (r.status === 'on_leave') acc.onLeave += 1;
      if (r.is_early_departure) acc.earlyDepartures += 1;
      acc.totalWorkingMinutes += Number(r.working_minutes || 0);
      acc.totalOvertimeMinutes += Number(r.overtime_minutes || 0);
      return acc;
    },
    {
      month,
      totalRecords: 0,
      present: 0,
      late: 0,
      halfDay: 0,
      absent: 0,
      onLeave: 0,
      earlyDepartures: 0,
      totalWorkingMinutes: 0,
      totalOvertimeMinutes: 0,
    }
  );

  summary.attendedDays = summary.present + summary.late + summary.halfDay;
  summary.avgWorkingMinutes = summary.attendedDays > 0
    ? Math.round(summary.totalWorkingMinutes / summary.attendedDays)
    : 0;

  return res.json({
    month,
    records,
    holidays,
    settings,
    summary,
  });
});

router.get('/all', authorizeRoles('hr', 'admin'), (req, res) => {
  const db = getDb();
  const today = formatLocalDate();
  const {
    date = '',
    month = '',
    department_id = '',
    status = '',
    search = '',
    page = '1',
    limit = '25',
  } = req.query;

  const targetDate = date || (!month ? today : '');
  const conditions = [];
  const params = [];

  if (targetDate) {
    conditions.push('a.date = ?');
    params.push(targetDate);
  } else if (month) {
    conditions.push('substr(a.date, 1, 7) = ?');
    params.push(month);
  }

  if (department_id) {
    conditions.push('u.department_id = ?');
    params.push(Number(department_id));
  }
  if (status) {
    if (status === 'early_departure') {
      conditions.push('a.is_early_departure = 1');
    } else {
      conditions.push('a.status = ?');
      params.push(status);
    }
  }
  if (search) {
    conditions.push('(LOWER(u.full_name) LIKE LOWER(?) OR LOWER(u.employee_code) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?))');
    const q = `%${String(search).trim()}%`;
    params.push(q, q, q);
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));
  const offset = (pageNum - 1) * limitNum;

  const totalRow = db
    .prepare(`
      SELECT COUNT(*) AS total
      FROM attendance a
      JOIN users u ON a.user_id = u.id
      ${whereSql}
    `)
    .get(...params);

  const rows = db
    .prepare(`
      SELECT
        a.*,
        u.employee_code,
        u.full_name,
        u.email,
        u.designation,
        u.avatar_color,
        d.name AS department_name,
        d.code AS department_code
      FROM attendance a
      JOIN users u ON a.user_id = u.id
      LEFT JOIN departments d ON u.department_id = d.id
      ${whereSql}
      ORDER BY a.date DESC, a.check_in DESC, u.employee_code ASC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limitNum, offset);

  // Live summary for selected date (defaults to today)
  const summaryDate = targetDate || today;
  const activeEmployees = db.prepare("SELECT COUNT(*) AS count FROM users WHERE status = 'active'").get().count;
  const dayStats = db
    .prepare(`
      SELECT
        SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present,
        SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late,
        SUM(CASE WHEN status = 'half_day' THEN 1 ELSE 0 END) AS half_day,
        SUM(CASE WHEN status = 'on_leave' THEN 1 ELSE 0 END) AS on_leave,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent,
        SUM(CASE WHEN is_early_departure = 1 THEN 1 ELSE 0 END) AS early_departures,
        COUNT(*) AS recorded
      FROM attendance
      WHERE date = ?
    `)
    .get(summaryDate);

  return res.json({
    records: rows,
    pagination: {
      total: totalRow.total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(totalRow.total / limitNum)),
    },
    daySummary: {
      date: summaryDate,
      activeEmployees,
      present: dayStats.present || 0,
      late: dayStats.late || 0,
      half_day: dayStats.half_day || 0,
      on_leave: dayStats.on_leave || 0,
      absent: dayStats.absent || 0,
      early_departures: dayStats.early_departures || 0,
      not_checked_in: Math.max(0, activeEmployees - (dayStats.recorded || 0)),
    },
  });
});

router.put('/:id', authorizeRoles('hr', 'admin'), (req, res) => {
  const db = getDb();
  const record = db.prepare('SELECT * FROM attendance WHERE id = ?').get(Number(req.params.id));
  if (!record) {
    return res.status(404).json({ error: 'Attendance record not found.' });
  }

  const settings = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();
  const { check_in, check_out, status, work_mode, notes } = req.body || {};

  const nextCheckIn = check_in !== undefined ? check_in : record.check_in;
  const nextCheckOut = check_out !== undefined ? check_out : record.check_out;
  const nextMode = work_mode || record.work_mode;
  const nextNotes = notes !== undefined ? String(notes).trim() : record.notes;

  let isLate = record.is_late;
  let lateMinutes = record.late_minutes;
  let workingMinutes = record.working_minutes;
  let overtimeMinutes = record.overtime_minutes;
  let isEarly = record.is_early_departure;
  let earlyMinutes = record.early_leave_minutes;
  let finalStatus = status || record.status;

  if (nextCheckIn) {
    const inM = computeCheckInMetrics(nextCheckIn, settings);
    isLate = inM.is_late;
    lateMinutes = inM.late_minutes;
    if (!status) finalStatus = inM.status;
  }
  if (nextCheckIn && nextCheckOut) {
    const outM = computeCheckOutMetrics(nextCheckIn, nextCheckOut, settings, isLate);
    workingMinutes = outM.working_minutes;
    overtimeMinutes = outM.overtime_minutes;
    isEarly = outM.is_early_departure;
    earlyMinutes = outM.early_leave_minutes;
    if (!status) finalStatus = outM.status;
  }

  db.prepare(`
    UPDATE attendance
    SET
      check_in = ?,
      check_out = ?,
      working_minutes = ?,
      overtime_minutes = ?,
      late_minutes = ?,
      early_leave_minutes = ?,
      is_late = ?,
      is_early_departure = ?,
      status = ?,
      work_mode = ?,
      notes = ?
    WHERE id = ?
  `).run(
    nextCheckIn,
    nextCheckOut,
    workingMinutes,
    overtimeMinutes,
    lateMinutes,
    earlyMinutes,
    isLate,
    isEarly,
    finalStatus,
    nextMode,
    nextNotes,
    record.id
  );

  const updated = db.prepare('SELECT * FROM attendance WHERE id = ?').get(record.id);
  return res.json({ record: updated, message: 'Attendance record updated.' });
});

export default router;
