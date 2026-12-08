import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');

let dbInstance = null;

export function getDbPath() {
  const configured = process.env.DB_PATH || './data/hrms.db';
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(backendRoot, configured);
}

export function initDatabase(customPath = null) {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const targetPath = customPath || getDbPath();
  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      head_name TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('employee', 'hr', 'admin')),
      department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      designation TEXT NOT NULL DEFAULT 'Software Engineer',
      phone TEXT DEFAULT '',
      emergency_contact TEXT DEFAULT '',
      location TEXT DEFAULT 'HQ - Bengaluru',
      join_date TEXT NOT NULL,
      avatar_color TEXT DEFAULT '#4F46E5',
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive')),
      leave_balance_casual REAL NOT NULL DEFAULT 12,
      leave_balance_sick REAL NOT NULL DEFAULT 10,
      leave_balance_earned REAL NOT NULL DEFAULT 15,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS office_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name TEXT NOT NULL DEFAULT 'NexaCorp Technologies',
      start_time TEXT NOT NULL DEFAULT '09:30',
      end_time TEXT NOT NULL DEFAULT '18:30',
      grace_period_minutes INTEGER NOT NULL DEFAULT 15,
      half_day_hours REAL NOT NULL DEFAULT 4.5,
      full_day_hours REAL NOT NULL DEFAULT 8.0,
      working_days TEXT NOT NULL DEFAULT '1,2,3,4,5',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      date TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL DEFAULT 'National' CHECK(type IN ('National', 'Company', 'Optional')),
      description TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      check_in TEXT,
      check_out TEXT,
      working_minutes INTEGER NOT NULL DEFAULT 0,
      overtime_minutes INTEGER NOT NULL DEFAULT 0,
      late_minutes INTEGER NOT NULL DEFAULT 0,
      early_leave_minutes INTEGER NOT NULL DEFAULT 0,
      is_late INTEGER NOT NULL DEFAULT 0,
      is_early_departure INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'present' CHECK(status IN ('present', 'late', 'half_day', 'absent', 'on_leave')),
      work_mode TEXT NOT NULL DEFAULT 'Office' CHECK(work_mode IN ('Office', 'Remote', 'Hybrid')),
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, date)
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      leave_type TEXT NOT NULL CHECK(leave_type IN ('Casual', 'Sick', 'Earned', 'Work From Home', 'Unpaid')),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      days_count REAL NOT NULL,
      is_half_day INTEGER NOT NULL DEFAULT 0,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'cancelled')),
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewer_comment TEXT DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_users_dept ON users(department_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
    CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON attendance(user_id, date);
    CREATE INDEX IF NOT EXISTS idx_leave_user ON leave_requests(user_id);
    CREATE INDEX IF NOT EXISTS idx_leave_status ON leave_requests(status);
    CREATE INDEX IF NOT EXISTS idx_holidays_date ON holidays(date);
  `);

  const existingSettings = db.prepare('SELECT id FROM office_settings WHERE id = 1').get();
  if (!existingSettings) {
    db.prepare(`
      INSERT INTO office_settings (id, company_name, start_time, end_time, grace_period_minutes, half_day_hours, full_day_hours, working_days)
      VALUES (1, 'NexaCorp Technologies', '09:30', '18:30', 15, 4.5, 8.0, '1,2,3,4,5')
    `).run();
  }

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
