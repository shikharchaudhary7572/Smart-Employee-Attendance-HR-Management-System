import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { getDb, initDatabase } from './database.js';
import {
  computeCheckInMetrics,
  computeCheckOutMetrics,
  formatLocalDate,
  getIsoWeekday,
  pad2,
} from '../utils/timeUtils.js';

const FIRST_NAMES = [
  'Rohan', 'Ananya', 'Kabir', 'Sneha', 'Aditya', 'Ishita', 'Siddharth', 'Meera',
  'Arjun', 'Kavya', 'Vivaan', 'Divya', 'Karan', 'Neha', 'Rahul', 'Pooja',
  'Nikhil', 'Riya', 'Dev', 'Tanya', 'Pranav', 'Shreya', 'Harsh', 'Aditi',
  'Varun', 'Nandini', 'Akash', 'Simran', 'Yash', 'Sakshi', 'Manish', 'Kritika',
  'Deepak', 'Aishwarya', 'Gaurav', 'Swati', 'Saurabh', 'Bhavna', 'Tarun', 'Pallavi',
  'Ankit', 'Jhanvi', 'Mohit', 'Komal', 'Abhishek', 'Roshni', 'Rajat', 'Nisha',
  'Vivek', 'Sonal',
];

const LAST_NAMES = [
  'Verma', 'Patel', 'Reddy', 'Iyer', 'Kapoor', 'Singh', 'Joshi', 'Kulkarni',
  'Malhotra', 'Bhatia', 'Desai', 'Agarwal', 'Chatterjee', 'Rao', 'Gupta', 'Menon',
  'Chopra', 'Bose', 'Tiwari', 'Saxena', 'Banerjee', 'Pandey', 'Mishra', 'Khanna',
  'Srivastava',
];

const AVATAR_COLORS = [
  '#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#14B8A6', '#F43F5E',
];

const LOCATIONS = ['HQ - Bengaluru', 'Mumbai Hub', 'Gurugram Tech Park', 'Hyderabad Campus', 'Pune Studio'];

const DEPT_CONFIG = [
  {
    name: 'Engineering',
    code: 'ENG',
    head_name: 'Siddharth Kulkarni',
    description: 'Platform architecture, full-stack systems, cloud infrastructure, and QA engineering.',
    designations: ['Software Engineer', 'Senior Software Engineer', 'Backend Engineer', 'Frontend Engineer', 'DevOps Engineer', 'QA Automation Lead'],
  },
  {
    name: 'Product & Design',
    code: 'DES',
    head_name: 'Ananya Chatterjee',
    description: 'Product strategy, UI/UX research, design systems, and user experience.',
    designations: ['Product Designer', 'UI/UX Researcher', 'Product Manager', 'Design Systems Lead', 'Associate PM'],
  },
  {
    name: 'Human Resources',
    code: 'HR',
    head_name: 'Priya Nair',
    description: 'Talent acquisition, people operations, payroll compliance, and employee engagement.',
    designations: ['HR Operations Manager', 'Talent Acquisition Specialist', 'People Partner', 'HR Executive'],
  },
  {
    name: 'Sales & Growth',
    code: 'SAL',
    head_name: 'Karan Malhotra',
    description: 'Enterprise sales, customer success, partnerships, and revenue operations.',
    designations: ['Account Executive', 'Business Development Manager', 'Customer Success Lead', 'Growth Strategist'],
  },
  {
    name: 'Finance & Legal',
    code: 'FIN',
    head_name: 'Meera Iyer',
    description: 'Financial planning, payroll accounting, audits, and corporate compliance.',
    designations: ['Financial Analyst', 'Payroll Specialist', 'Senior Accountant', 'Legal Counsel'],
  },
  {
    name: 'Operations',
    code: 'OPS',
    head_name: 'Vikram Mehta',
    description: 'IT security, workplace administration, procurement, and internal tooling.',
    designations: ['System Administrator', 'IT Support Engineer', 'Operations Coordinator', 'Workplace Lead'],
  },
];

function createSeededRandom(seed = 20261207) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function seedDatabase(db, { force = false } = {}) {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (countRow.count > 0 && !force) {
    return { seeded: false, reason: 'already_populated' };
  }

  const rand = createSeededRandom(424242);
  const passwordHash = bcrypt.hashSync('Password@123', 8);

  db.exec('BEGIN IMMEDIATE');
  try {
    if (force) {
      db.exec(`
        DELETE FROM leave_requests;
        DELETE FROM attendance;
        DELETE FROM holidays;
        DELETE FROM users;
        DELETE FROM departments;
        DELETE FROM sqlite_sequence WHERE name IN ('leave_requests', 'attendance', 'holidays', 'users', 'departments');
      `);
    }

    // 1. Office Settings
    db.prepare(`
      INSERT INTO office_settings (id, company_name, start_time, end_time, grace_period_minutes, half_day_hours, full_day_hours, working_days)
      VALUES (1, 'NexaCorp Technologies', '09:30', '18:30', 15, 4.5, 8.0, '1,2,3,4,5')
      ON CONFLICT(id) DO UPDATE SET
        company_name = excluded.company_name,
        start_time = excluded.start_time,
        end_time = excluded.end_time,
        grace_period_minutes = excluded.grace_period_minutes,
        half_day_hours = excluded.half_day_hours,
        full_day_hours = excluded.full_day_hours,
        working_days = excluded.working_days
    `).run();

    const settings = db.prepare('SELECT * FROM office_settings WHERE id = 1').get();

    // 2. Departments
    const insertDept = db.prepare(`
      INSERT INTO departments (name, code, description, head_name)
      VALUES (?, ?, ?, ?)
    `);
    const deptIds = {};
    for (const d of DEPT_CONFIG) {
      const res = insertDept.run(d.name, d.code, d.description, d.head_name);
      deptIds[d.code] = Number(res.lastInsertRowid);
    }

    // 3. Holidays (anchored around current year so calendar & upcoming widget always look meaningful)
    const today = new Date();
    const year = today.getFullYear();
    const addDays = (base, offset) => {
      const dt = new Date(base);
      dt.setDate(dt.getDate() + offset);
      return formatLocalDate(dt);
    };

    const holidayEntries = [
      { name: "New Year's Day", date: `${year}-01-01`, type: 'National', description: 'New Year public holiday' },
      { name: 'Republic Day', date: `${year}-01-26`, type: 'National', description: 'National holiday across all offices' },
      { name: 'Holi Festival', date: `${year}-03-14`, type: 'Company', description: 'Spring festival celebration' },
      { name: 'Independence Day', date: `${year}-08-15`, type: 'National', description: 'National Independence Day' },
      { name: 'Gandhi Jayanti', date: `${year}-10-02`, type: 'National', description: 'National holiday' },
      { name: 'Diwali Break', date: `${year}-11-01`, type: 'National', description: 'Festival of lights holiday' },
      { name: 'Founders Day Offsite', date: addDays(today, -12), type: 'Company', description: 'Annual company retreat & celebration' },
      { name: 'Winter Tech Day', date: addDays(today, 9), type: 'Optional', description: 'Optional wellness & learning holiday' },
      { name: 'Christmas Day', date: `${year}-12-25`, type: 'National', description: 'Year-end national holiday' },
      { name: 'Year-End Eve', date: `${year}-12-31`, type: 'Company', description: 'Company year-end closure' },
    ];

    // Deduplicate holiday dates just in case relative offsets overlap fixed dates
    const seenHolidayDates = new Set();
    const holidayDates = new Set();
    const insertHoliday = db.prepare(`
      INSERT OR IGNORE INTO holidays (name, date, type, description)
      VALUES (?, ?, ?, ?)
    `);
    for (const h of holidayEntries) {
      if (!seenHolidayDates.has(h.date)) {
        seenHolidayDates.add(h.date);
        holidayDates.add(h.date);
        insertHoliday.run(h.name, h.date, h.type, h.description);
      }
    }

    // 4. Users (100 total employees: 3 primary demo accounts + 97 generated employees)
    const insertUser = db.prepare(`
      INSERT INTO users (
        employee_code, full_name, email, password_hash, role, department_id,
        designation, phone, emergency_contact, location, join_date, avatar_color,
        status, leave_balance_casual, leave_balance_sick, leave_balance_earned
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const primaryAccounts = [
      {
        code: 'EMP-001',
        name: 'Aarav Sharma',
        email: 'aarav.sharma@nexacorp.in',
        role: 'employee',
        dept: 'ENG',
        designation: 'Senior Software Engineer',
        phone: '+91 98765 43210',
        emergency: '+91 98765 00001',
        location: 'HQ - Bengaluru',
        join_date: `${year - 2}-04-15`,
        color: '#4F46E5',
      },
      {
        code: 'EMP-002',
        name: 'Priya Nair',
        email: 'priya.nair@nexacorp.in',
        role: 'hr',
        dept: 'HR',
        designation: 'HR Operations Manager',
        phone: '+91 98201 55432',
        emergency: '+91 98201 00002',
        location: 'HQ - Bengaluru',
        join_date: `${year - 3}-01-10`,
        color: '#0EA5E9',
      },
      {
        code: 'EMP-003',
        name: 'Vikram Mehta',
        email: 'vikram.mehta@nexacorp.in',
        role: 'admin',
        dept: 'OPS',
        designation: 'System Administrator',
        phone: '+91 98111 77889',
        emergency: '+91 98111 00003',
        location: 'Gurugram Tech Park',
        join_date: `${year - 4}-06-01`,
        color: '#10B981',
      },
    ];

    const users = [];
    for (const acc of primaryAccounts) {
      const res = insertUser.run(
        acc.code,
        acc.name,
        acc.email,
        passwordHash,
        acc.role,
        deptIds[acc.dept],
        acc.designation,
        acc.phone,
        acc.emergency,
        acc.location,
        acc.join_date,
        acc.color,
        'active',
        10,
        8,
        14
      );
      users.push({ id: Number(res.lastInsertRowid), code: acc.code, name: acc.name, role: acc.role, dept: acc.dept });
    }

    const deptWeights = ['ENG', 'ENG', 'ENG', 'DES', 'SAL', 'SAL', 'FIN', 'OPS', 'HR'];
    for (let i = 4; i <= 100; i++) {
      const code = `EMP-${String(i).padStart(3, '0')}`;
      const first = FIRST_NAMES[(i * 7) % FIRST_NAMES.length];
      const last = LAST_NAMES[(i * 11) % LAST_NAMES.length];
      const fullName = `${first} ${last}`;
      const email = `${first.toLowerCase()}.${last.toLowerCase()}.${i}@nexacorp.in`;

      let role = 'employee';
      let deptCode = deptWeights[i % deptWeights.length];
      if (i >= 95 && i <= 98) {
        role = 'hr';
        deptCode = 'HR';
      } else if (i === 99 || i === 100) {
        role = 'admin';
        deptCode = 'OPS';
      }

      const deptMeta = DEPT_CONFIG.find((d) => d.code === deptCode);
      const designation = deptMeta.designations[i % deptMeta.designations.length];
      const joinYear = year - (i % 4);
      const joinMonth = pad2(((i * 3) % 12) + 1);
      const joinDay = pad2(((i * 5) % 26) + 1);
      const joinDate = `${joinYear}-${joinMonth}-${joinDay}`;
      const phone = `+91 9${String(800000000 + i * 13791).slice(0, 9)}`;
      const emergency = `+91 9${String(700000000 + i * 19231).slice(0, 9)}`;
      const location = LOCATIONS[i % LOCATIONS.length];
      const color = AVATAR_COLORS[i % AVATAR_COLORS.length];
      const status = i === 94 ? 'inactive' : 'active';

      const res = insertUser.run(
        code,
        fullName,
        email,
        passwordHash,
        role,
        deptIds[deptCode],
        designation,
        phone,
        emergency,
        location,
        joinDate,
        color,
        status,
        Math.max(2, 12 - (i % 5)),
        Math.max(2, 10 - (i % 4)),
        Math.max(4, 15 - (i % 6))
      );
      users.push({ id: Number(res.lastInsertRowid), code, name: fullName, role, dept: deptCode, status });
    }

    // 5. Historical Attendance (last 34 days up to yesterday) + Today's live check-ins
    const insertAttendance = db.prepare(`
      INSERT OR IGNORE INTO attendance (
        user_id, date, check_in, check_out, working_minutes, overtime_minutes,
        late_minutes, early_leave_minutes, is_late, is_early_departure, status, work_mode, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const workModes = ['Office', 'Office', 'Office', 'Hybrid', 'Remote'];
    const todayStr = formatLocalDate(today);

    for (let dayOffset = 34; dayOffset >= 1; dayOffset--) {
      const dateStr = addDays(today, -dayOffset);
      const weekday = getIsoWeekday(dateStr);
      if (weekday > 5 || holidayDates.has(dateStr)) {
        continue;
      }

      for (const u of users) {
        if (u.status === 'inactive') continue;
        const r = rand();

        // ~4% absent, ~5% on_leave, ~15% late, ~76% on-time
        if (r < 0.04) {
          insertAttendance.run(u.id, dateStr, null, null, 0, 0, 0, 0, 0, 0, 'absent', 'Office', 'Unplanned absence');
          continue;
        }
        if (r < 0.09) {
          insertAttendance.run(u.id, dateStr, null, null, 0, 0, 0, 0, 0, 0, 'on_leave', 'Office', 'Approved leave');
          continue;
        }

        const isLateSample = r < 0.25;
        const inHour = isLateSample ? (r < 0.14 ? 9 : 10) : 9;
        const inMin = isLateSample
          ? inHour === 9
            ? 48 + Math.floor(rand() * 11)
            : Math.floor(rand() * 45)
          : 5 + Math.floor(rand() * 35);
        const checkIn = `${dateStr} ${pad2(inHour)}:${pad2(inMin)}:${pad2(Math.floor(rand() * 59))}`;

        // Checkout: ~10% early departure, otherwise 18:25 - 19:25
        const isEarlySample = rand() < 0.1;
        const outHour = isEarlySample ? 16 + Math.floor(rand() * 2) : 18 + (rand() < 0.45 ? 1 : 0);
        const outMin = isEarlySample
          ? Math.floor(rand() * 50)
          : outHour === 18
            ? 30 + Math.floor(rand() * 29)
            : Math.floor(rand() * 35);
        const checkOut = `${dateStr} ${pad2(outHour)}:${pad2(outMin)}:${pad2(Math.floor(rand() * 59))}`;

        const inMetrics = computeCheckInMetrics(checkIn, settings);
        const outMetrics = computeCheckOutMetrics(checkIn, checkOut, settings, inMetrics.is_late);
        const mode = workModes[Math.floor(rand() * workModes.length)];

        insertAttendance.run(
          u.id,
          dateStr,
          checkIn,
          checkOut,
          outMetrics.working_minutes,
          outMetrics.overtime_minutes,
          inMetrics.late_minutes,
          outMetrics.early_leave_minutes,
          inMetrics.is_late,
          outMetrics.is_early_departure,
          outMetrics.status,
          mode,
          ''
        );
      }
    }

    // Today's live attendance for employees 4..88 (skipping EMP-001 Aarav Sharma so he can test Check-In live!)
    for (let idx = 3; idx < 88; idx++) {
      const u = users[idx];
      if (!u || u.status === 'inactive') continue;
      const r = rand();
      if (r < 0.06) {
        insertAttendance.run(u.id, todayStr, null, null, 0, 0, 0, 0, 0, 0, 'on_leave', 'Office', 'Approved leave');
        continue;
      }
      const isLateSample = r < 0.24;
      const inHour = isLateSample ? (r < 0.14 ? 9 : 10) : 9;
      const inMin = isLateSample
        ? inHour === 9
          ? 48 + Math.floor(rand() * 11)
          : Math.floor(rand() * 35)
        : 10 + Math.floor(rand() * 32);
      const checkIn = `${todayStr} ${pad2(inHour)}:${pad2(inMin)}:15`;
      const inMetrics = computeCheckInMetrics(checkIn, settings);
      const mode = workModes[idx % workModes.length];

      insertAttendance.run(
        u.id,
        todayStr,
        checkIn,
        null,
        0,
        0,
        inMetrics.late_minutes,
        0,
        inMetrics.is_late,
        0,
        inMetrics.status,
        mode,
        ''
      );
    }

    // 6. Leave Requests
    const insertLeave = db.prepare(`
      INSERT INTO leave_requests (
        user_id, leave_type, start_date, end_date, days_count, is_half_day,
        reason, status, reviewed_by, reviewer_comment, reviewed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const hrReviewerId = users[1].id; // Priya Nair (HR)
    const sampleReasons = [
      'Family function out of town',
      'Viral fever and medical rest advised by doctor',
      'Personal banking and documentation work',
      'Attending sister’s graduation ceremony',
      'Working remotely while travelling to hometown',
      'Dental appointment and recovery',
      'Planned annual vacation with family',
      'Home internet installation & maintenance',
    ];

    // Aarav Sharma's personal leaves (so Employee dashboard shows history + pending)
    insertLeave.run(
      users[0].id,
      'Casual',
      addDays(today, -18),
      addDays(today, -17),
      2,
      0,
      'Attending cousin’s wedding in Jaipur',
      'approved',
      hrReviewerId,
      'Approved. Enjoy the celebrations!',
      addDays(today, -20)
    );
    insertLeave.run(
      users[0].id,
      'Earned',
      addDays(today, 6),
      addDays(today, 8),
      3,
      0,
      'Scheduled family trip to Coorg',
      'pending',
      null,
      '',
      null
    );

    // 24 more requests across company
    const leaveTypes = ['Casual', 'Sick', 'Earned', 'Work From Home'];
    for (let k = 0; k < 24; k++) {
      const emp = users[4 + ((k * 3) % 85)];
      const type = leaveTypes[k % leaveTypes.length];
      const isPending = k < 10;
      const isRejected = !isPending && k >= 20;
      const status = isPending ? 'pending' : isRejected ? 'rejected' : 'approved';
      const startOffset = isPending ? 1 + (k % 10) : -(3 + k);
      const duration = (k % 3) + 1;
      const sDate = addDays(today, startOffset);
      const eDate = addDays(today, startOffset + duration - 1);

      insertLeave.run(
        emp.id,
        type,
        sDate,
        eDate,
        duration,
        0,
        sampleReasons[k % sampleReasons.length],
        status,
        isPending ? null : hrReviewerId,
        isPending ? '' : isRejected ? 'Project sprint deadline overlaps — please reschedule.' : 'Approved by HR.',
        isPending ? null : addDays(today, startOffset - 1)
      );
    }

    db.exec('COMMIT');
    return { seeded: true, employees: users.length };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Allow CLI execution: `node src/db/seed.js --force`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const force = process.argv.includes('--force');
  const db = initDatabase();
  const result = seedDatabase(db, { force });
  console.log('Seed result:', result);
}
