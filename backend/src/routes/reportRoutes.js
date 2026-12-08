import express from 'express';
import { getDb } from '../db/database.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { formatLocalDate } from '../utils/timeUtils.js';

const router = express.Router();
router.use(authenticate, authorizeRoles('hr', 'admin'));

function toCsvCell(val) {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

router.get('/overview', (req, res) => {
  const db = getDb();
  const today = formatLocalDate();
  const month = today.slice(0, 7);

  const userCounts = db
    .prepare(`
      SELECT
        COUNT(*) AS totalEmployees,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS activeEmployees,
        SUM(CASE WHEN role = 'hr' AND status = 'active' THEN 1 ELSE 0 END) AS hrCount,
        SUM(CASE WHEN role = 'admin' AND status = 'active' THEN 1 ELSE 0 END) AS adminCount
      FROM users
    `)
    .get();

  const departmentCount = db.prepare('SELECT COUNT(*) AS count FROM departments').get().count;
  const pendingLeaves = db.prepare("SELECT COUNT(*) AS count FROM leave_requests WHERE status = 'pending'").get().count;

  const todayStats = db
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
    .get(today);

  const dailyTrend = db
    .prepare(`
      SELECT
        date,
        SUM(CASE WHEN status IN ('present', 'late', 'half_day') THEN 1 ELSE 0 END) AS attended,
        SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS on_time,
        SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late,
        SUM(CASE WHEN status = 'on_leave' THEN 1 ELSE 0 END) AS on_leave,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent,
        ROUND(AVG(CASE WHEN working_minutes > 0 THEN working_minutes / 60.0 END), 2) AS avg_hours
      FROM attendance
      WHERE date < ?
      GROUP BY date
      ORDER BY date DESC
      LIMIT 14
    `)
    .all(today)
    .reverse();

  const departmentStats = db
    .prepare(`
      SELECT
        d.id,
        d.name,
        d.code,
        COUNT(DISTINCT CASE WHEN u.status = 'active' THEN u.id END) AS headcount,
        SUM(CASE WHEN a.status IN ('present', 'late', 'half_day') THEN 1 ELSE 0 END) AS attended_records,
        SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late_records,
        COUNT(a.id) AS total_records,
        ROUND(AVG(CASE WHEN a.working_minutes > 0 THEN a.working_minutes / 60.0 END), 2) AS avg_hours
      FROM departments d
      LEFT JOIN users u ON u.department_id = d.id
      LEFT JOIN attendance a ON a.user_id = u.id AND substr(a.date, 1, 7) = ?
      GROUP BY d.id
      ORDER BY headcount DESC
    `)
    .all(month)
    .map((row) => ({
      ...row,
      attendance_rate: row.total_records > 0
        ? Math.round((row.attended_records / row.total_records) * 100)
        : 0,
    }));

  const leaveDistribution = db
    .prepare(`
      SELECT
        leave_type,
        COUNT(*) AS request_count,
        SUM(days_count) AS total_days
      FROM leave_requests
      GROUP BY leave_type
      ORDER BY request_count DESC
    `)
    .all();

  const upcomingHolidays = db
    .prepare('SELECT * FROM holidays WHERE date >= ? ORDER BY date ASC LIMIT 5')
    .all(today);

  return res.json({
    kpis: {
      totalEmployees: userCounts.totalEmployees || 0,
      activeEmployees: userCounts.activeEmployees || 0,
      hrCount: userCounts.hrCount || 0,
      adminCount: userCounts.adminCount || 0,
      departmentCount,
      pendingLeaves,
    },
    todaySummary: {
      date: today,
      present: todayStats.present || 0,
      late: todayStats.late || 0,
      half_day: todayStats.half_day || 0,
      on_leave: todayStats.on_leave || 0,
      absent: todayStats.absent || 0,
      early_departures: todayStats.early_departures || 0,
      not_checked_in: Math.max(0, (userCounts.activeEmployees || 0) - (todayStats.recorded || 0)),
    },
    dailyTrend,
    departmentStats,
    leaveDistribution,
    upcomingHolidays,
  });
});

router.get('/monthly', (req, res) => {
  const db = getDb();
  const today = formatLocalDate();
  const month = (req.query.month && /^\d{4}-\d{2}$/.test(String(req.query.month)))
    ? String(req.query.month)
    : today.slice(0, 7);
  const { department_id = '', search = '', format = '' } = req.query;

  const conditions = ["u.status = 'active'"];
  const params = [month];

  if (department_id) {
    conditions.push('u.department_id = ?');
    params.push(Number(department_id));
  }
  if (search) {
    conditions.push('(LOWER(u.full_name) LIKE LOWER(?) OR LOWER(u.employee_code) LIKE LOWER(?))');
    const q = `%${String(search).trim()}%`;
    params.push(q, q);
  }

  const rows = db
    .prepare(`
      SELECT
        u.id,
        u.employee_code,
        u.full_name,
        u.designation,
        d.name AS department_name,
        d.code AS department_code,
        SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present_days,
        SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late_days,
        SUM(CASE WHEN a.status = 'half_day' THEN 1 ELSE 0 END) AS half_days,
        SUM(CASE WHEN a.status = 'on_leave' THEN 1 ELSE 0 END) AS leave_days,
        SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent_days,
        SUM(CASE WHEN a.is_early_departure = 1 THEN 1 ELSE 0 END) AS early_departures,
        COALESCE(SUM(a.working_minutes), 0) AS total_working_minutes,
        COALESCE(SUM(a.overtime_minutes), 0) AS total_overtime_minutes,
        COUNT(a.id) AS total_logged_days
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      LEFT JOIN attendance a ON a.user_id = u.id AND substr(a.date, 1, 7) = ?
      WHERE ${conditions.join(' AND ')}
      GROUP BY u.id
      ORDER BY u.employee_code ASC
    `)
    .all(...params)
    .map((r) => {
      const attended = (r.present_days || 0) + (r.late_days || 0) + (r.half_days || 0);
      const denominator = attended + (r.absent_days || 0);
      const attendancePct = denominator > 0 ? Math.round((attended / denominator) * 100) : 0;
      const totalHours = Number(((r.total_working_minutes || 0) / 60).toFixed(1));
      const avgHours = attended > 0 ? Number(((r.total_working_minutes || 0) / 60 / attended).toFixed(1)) : 0;
      return {
        ...r,
        attended_days: attended,
        attendance_pct: attendancePct,
        total_hours: totalHours,
        avg_hours: avgHours,
      };
    });

  if (format === 'csv') {
    const header = [
      'Employee Code', 'Full Name', 'Department', 'Designation',
      'Present', 'Late', 'Half Day', 'On Leave', 'Absent',
      'Early Departures', 'Total Hours', 'Avg Hours/Day', 'Attendance %',
    ];
    const csvLines = [
      header.map(toCsvCell).join(','),
      ...rows.map((r) =>
        [
          r.employee_code, r.full_name, r.department_name || '', r.designation,
          r.present_days, r.late_days, r.half_days, r.leave_days, r.absent_days,
          r.early_departures, r.total_hours, r.avg_hours, `${r.attendance_pct}%`,
        ]
          .map(toCsvCell)
          .join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="monthly-attendance-${month}.csv"`);
    return res.send(csvLines.join('\n'));
  }

  return res.json({ month, report: rows });
});

router.get('/late-arrivals', (req, res) => {
  const db = getDb();
  const today = formatLocalDate();
  const month = (req.query.month && /^\d{4}-\d{2}$/.test(String(req.query.month)))
    ? String(req.query.month)
    : today.slice(0, 7);
  const { department_id = '', format = '' } = req.query;

  const conditions = ['substr(a.date, 1, 7) = ?', '(a.is_late = 1 OR a.is_early_departure = 1)'];
  const params = [month];

  if (department_id) {
    conditions.push('u.department_id = ?');
    params.push(Number(department_id));
  }

  const whereSql = conditions.join(' AND ');

  const incidents = db
    .prepare(`
      SELECT
        a.id,
        a.date,
        a.check_in,
        a.check_out,
        a.late_minutes,
        a.early_leave_minutes,
        a.is_late,
        a.is_early_departure,
        a.working_minutes,
        a.work_mode,
        u.id AS user_id,
        u.employee_code,
        u.full_name,
        u.designation,
        u.avatar_color,
        d.name AS department_name
      FROM attendance a
      JOIN users u ON a.user_id = u.id
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE ${whereSql}
      ORDER BY a.date DESC, a.late_minutes DESC
      LIMIT 250
    `)
    .all(...params);

  const summaryByEmployee = db
    .prepare(`
      SELECT
        u.id AS user_id,
        u.employee_code,
        u.full_name,
        u.designation,
        u.avatar_color,
        d.name AS department_name,
        SUM(CASE WHEN a.is_late = 1 THEN 1 ELSE 0 END) AS late_count,
        SUM(CASE WHEN a.is_early_departure = 1 THEN 1 ELSE 0 END) AS early_count,
        SUM(a.late_minutes) AS total_late_minutes,
        ROUND(AVG(CASE WHEN a.is_late = 1 THEN a.late_minutes END), 1) AS avg_late_minutes
      FROM attendance a
      JOIN users u ON a.user_id = u.id
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE ${whereSql}
      GROUP BY u.id
      ORDER BY late_count DESC, total_late_minutes DESC
    `)
    .all(...params);

  if (format === 'csv') {
    const header = [
      'Date', 'Employee Code', 'Employee Name', 'Department',
      'Check In', 'Check Out', 'Late (mins)', 'Early Departure (mins)', 'Work Mode',
    ];
    const csvLines = [
      header.map(toCsvCell).join(','),
      ...incidents.map((r) =>
        [
          r.date, r.employee_code, r.full_name, r.department_name || '',
          r.check_in || '', r.check_out || '', r.late_minutes, r.early_leave_minutes, r.work_mode,
        ]
          .map(toCsvCell)
          .join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="late-arrivals-${month}.csv"`);
    return res.send(csvLines.join('\n'));
  }

  return res.json({ month, incidents, summaryByEmployee });
});

export default router;
