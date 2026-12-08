import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDbPath = path.join(os.tmpdir(), `hrms-test-${Date.now()}.db`);
process.env.DB_PATH = tempDbPath;
process.env.JWT_SECRET = 'test_secret_key';

const { initDatabase, closeDb } = await import('../src/db/database.js');
const { seedDatabase } = await import('../src/db/seed.js');
const { createApp } = await import('../src/app.js');

let server;
let baseUrl;
let empToken;
let hrToken;
let adminToken;

async function api(route, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

before(async () => {
  const db = initDatabase(tempDbPath);
  const seedRes = seedDatabase(db, { force: true });
  assert.equal(seedRes.employees, 100);

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${tempDbPath}${suffix}`;
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
});

describe('Smart Attendance & HR Management API', () => {
  it('returns health status', async () => {
    const res = await api('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
  });

  it('authenticates Employee, HR, and Admin accounts and rejects wrong passwords', async () => {
    const bad = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'aarav.sharma@nexacorp.in', password: 'wrong' },
    });
    assert.equal(bad.status, 401);

    const emp = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'aarav.sharma@nexacorp.in', password: 'Password@123' },
    });
    assert.equal(emp.status, 200);
    assert.equal(emp.data.user.role, 'employee');
    empToken = emp.data.token;

    const hr = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'priya.nair@nexacorp.in', password: 'Password@123' },
    });
    assert.equal(hr.status, 200);
    assert.equal(hr.data.user.role, 'hr');
    hrToken = hr.data.token;

    const admin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'vikram.mehta@nexacorp.in', password: 'Password@123' },
    });
    assert.equal(admin.status, 200);
    assert.equal(admin.data.user.role, 'admin');
    adminToken = admin.data.token;
  });

  it('enforces role-based access control across endpoints', async () => {
    const empToAll = await api('/api/attendance/all', { token: empToken });
    assert.equal(empToAll.status, 403);

    const hrToSettings = await api('/api/settings', {
      method: 'PUT',
      token: hrToken,
      body: { start_time: '09:00' },
    });
    assert.equal(hrToSettings.status, 403);
  });

  it('handles Employee Check-In, duplicate prevention, and Check-Out', async () => {
    const checkIn = await api('/api/attendance/check-in', {
      method: 'POST',
      token: empToken,
      body: { work_mode: 'Office', notes: 'Started work' },
    });
    assert.equal(checkIn.status, 201);
    assert.ok(checkIn.data.record.check_in);

    const dup = await api('/api/attendance/check-in', {
      method: 'POST',
      token: empToken,
      body: { work_mode: 'Office' },
    });
    assert.equal(dup.status, 409);

    const checkOut = await api('/api/attendance/check-out', {
      method: 'POST',
      token: empToken,
      body: { notes: 'Done for the day' },
    });
    assert.equal(checkOut.status, 200);
    assert.ok(checkOut.data.record.check_out);
    assert.equal(typeof checkOut.data.record.working_minutes, 'number');
  });

  it('handles Leave application by Employee and approval by HR', async () => {
    const start = '2027-02-15';
    const end = '2027-02-16';
    const apply = await api('/api/leaves', {
      method: 'POST',
      token: empToken,
      body: {
        leave_type: 'Casual',
        start_date: start,
        end_date: end,
        reason: 'Attending family function',
      },
    });
    assert.equal(apply.status, 201);
    const leaveId = apply.data.request.id;

    const review = await api(`/api/leaves/${leaveId}/review`, {
      method: 'PATCH',
      token: hrToken,
      body: { action: 'approved', reviewer_comment: 'Approved for 2 days' },
    });
    assert.equal(review.status, 200);
    assert.equal(review.data.request.status, 'approved');
  });

  it('allows Admin to manage departments, holidays, timings, and employees', async () => {
    const dept = await api('/api/departments', {
      method: 'POST',
      token: adminToken,
      body: { name: 'AI Research', code: 'AIR', head_name: 'Dr. Rao' },
    });
    assert.equal(dept.status, 201);

    const holiday = await api('/api/holidays', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Foundation Day', date: '2027-05-15', type: 'Company' },
    });
    assert.equal(holiday.status, 201);

    const newEmp = await api('/api/employees', {
      method: 'POST',
      token: adminToken,
      body: {
        full_name: 'Neha Verma',
        email: 'neha.verma.new@nexacorp.in',
        role: 'hr',
        department_id: dept.data.department.id,
        designation: 'HR Specialist',
      },
    });
    assert.equal(newEmp.status, 201);
    assert.equal(newEmp.data.employee.role, 'hr');

    const empList = await api('/api/employees?limit=10', { token: hrToken });
    assert.equal(empList.status, 200);
    assert.equal(empList.data.pagination.total, 101);
  });
});
