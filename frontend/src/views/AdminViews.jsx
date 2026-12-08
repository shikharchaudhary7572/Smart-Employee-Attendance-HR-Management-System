import { useEffect, useState, useCallback } from 'react';
import {
  Users, Building2, ShieldCheck, Calendar, Plus, Edit3, Trash2,
  Search, Clock, Save, CalendarDays, Briefcase,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateShort } from '../utils/formatters.js';
import { Avatar, EmptyState, Modal, Pagination, StatCard, StatusBadge } from '../components/UI.jsx';
import { AttendanceTrendChart, DepartmentBarChart, LeaveDistributionChart } from '../components/Charts.jsx';

export function AdminAnalyticsView({ onToast, onNavigate }) {
  const [overview, setOverview] = useState(null);

  useEffect(() => {
    apiRequest('/reports/overview')
      .then(setOverview)
      .catch((e) => onToast('error', e.message));
  }, [onToast]);

  const kpis = overview?.kpis;
  const today = overview?.todaySummary;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Headcount"
          value={kpis?.totalEmployees ?? 0}
          subtitle={`${kpis?.activeEmployees ?? 0} active · ${(kpis?.totalEmployees ?? 0) - (kpis?.activeEmployees ?? 0)} inactive`}
          icon={Users}
          tone="indigo"
        />
        <StatCard
          title="HR & Admin Accounts"
          value={`${kpis?.hrCount ?? 0} HR · ${kpis?.adminCount ?? 0} Admin`}
          subtitle="Privileged role accounts"
          icon={ShieldCheck}
          tone="violet"
        />
        <StatCard
          title="Departments"
          value={kpis?.departmentCount ?? 0}
          subtitle="Active business units"
          icon={Building2}
          tone="sky"
        />
        <StatCard
          title="Today's Presence"
          value={`${(today?.present ?? 0) + (today?.late ?? 0)} / ${kpis?.activeEmployees ?? 0}`}
          subtitle={`${today?.late ?? 0} late · ${today?.on_leave ?? 0} on leave`}
          icon={Clock}
          tone="emerald"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">Organization Attendance Trend</h3>
              <p className="text-xs text-slate-500">14-day company-wide attendance volume</p>
            </div>
          </div>
          <AttendanceTrendChart data={overview?.dailyTrend || []} />
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">Department Performance</h3>
              <p className="text-xs text-slate-500">Monthly attendance rate &amp; headcount</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('admin-departments')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Manage →
            </button>
          </div>
          <DepartmentBarChart departments={overview?.departmentStats || []} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-6">
          <div className="mb-4 flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-indigo-600" />
            <h3 className="font-display text-base font-bold text-slate-900">Leave Type Distribution</h3>
          </div>
          <LeaveDistributionChart distribution={overview?.leaveDistribution || []} />
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-indigo-600" />
              <h3 className="font-display text-base font-bold text-slate-900">Upcoming Configured Holidays</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('admin-holidays')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Configure →
            </button>
          </div>
          <div className="space-y-2.5">
            {(overview?.upcomingHolidays || []).map((h) => (
              <div key={h.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-slate-900">{h.name}</p>
                  <p className="text-[11px] text-slate-500">{formatDateShort(h.date)}</p>
                </div>
                <StatusBadge value={h.type} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const EMPTY_USER_FORM = {
  full_name: '',
  email: '',
  password: 'Password@123',
  role: 'employee',
  department_id: '',
  designation: 'Software Engineer',
  phone: '',
  location: 'HQ - Bengaluru',
  status: 'active',
};

export function AdminUsersView({ onToast }) {
  const { user: currentUser } = useAuth();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [page, setPage] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [data, setData] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(EMPTY_USER_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest('/departments').then((r) => setDepartments(r.departments || [])).catch(() => {});
  }, []);

  const loadUsers = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), limit: '15' });
    if (search.trim()) params.set('search', search.trim());
    if (roleFilter) params.set('role', roleFilter);
    if (deptFilter) params.set('department_id', deptFilter);
    const res = await apiRequest(`/employees?${params.toString()}`);
    setData(res);
  }, [page, search, roleFilter, deptFilter]);

  useEffect(() => {
    loadUsers().catch((e) => onToast('error', e.message));
  }, [loadUsers, onToast]);

  const openCreateModal = () => {
    setEditingUser(null);
    setForm({ ...EMPTY_USER_FORM, department_id: departments[0]?.id ? String(departments[0].id) : '' });
    setModalOpen(true);
  };

  const openEditModal = (emp) => {
    setEditingUser(emp);
    setForm({
      full_name: emp.full_name,
      email: emp.email,
      password: '',
      role: emp.role,
      department_id: emp.department_id ? String(emp.department_id) : '',
      designation: emp.designation,
      phone: emp.phone || '',
      location: emp.location || 'HQ - Bengaluru',
      status: emp.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        department_id: form.department_id ? Number(form.department_id) : null,
      };
      if (editingUser && !payload.password) delete payload.password;

      const res = editingUser
        ? await apiRequest(`/employees/${editingUser.id}`, { method: 'PUT', body: payload })
        : await apiRequest('/employees', { method: 'POST', body: payload });

      onToast('success', res.message);
      setModalOpen(false);
      await loadUsers();
    } catch (err) {
      onToast('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (emp) => {
    if (!window.confirm(`Remove ${emp.full_name} (${emp.employee_code}) permanently?`)) return;
    try {
      const res = await apiRequest(`/employees/${emp.id}`, { method: 'DELETE' });
      onToast('info', res.message);
      await loadUsers();
    } catch (err) {
      onToast('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap flex-1 items-center gap-2.5">
          <div className="relative min-w-[210px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search employees or HR accounts..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium outline-none"
          >
            <option value="">All Roles</option>
            <option value="employee">Employees</option>
            <option value="hr">HR Managers</option>
            <option value="admin">Administrators</option>
          </select>
          <select
            value={deptFilter}
            onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium outline-none"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> Add Employee / HR
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">User</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.employees || []).map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={emp.full_name} color={emp.avatar_color} size="sm" />
                      <div>
                        <p className="font-semibold text-slate-900">{emp.full_name}</p>
                        <p className="text-[11px] text-slate-500">{emp.employee_code} · {emp.designation}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-slate-600">{emp.email}</td>
                  <td className="px-5 py-3 text-slate-600">{emp.department_name || '—'}</td>
                  <td className="px-5 py-3"><StatusBadge value={emp.role} /></td>
                  <td className="px-5 py-3"><StatusBadge value={emp.status} /></td>
                  <td className="px-5 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(emp)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit user"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      {emp.id !== currentUser?.id && (
                        <button
                          type="button"
                          onClick={() => handleDelete(emp)}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                          title="Delete user"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination pagination={data?.pagination} onPageChange={setPage} />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? `Edit ${editingUser.full_name}` : 'Add New Employee / HR Account'}
        subtitle={editingUser ? `Code: ${editingUser.employee_code}` : 'Create an account and assign role & department'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Work Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              >
                <option value="employee">Employee</option>
                <option value="hr">HR Manager</option>
                <option value="admin">Administrator</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Department</label>
              <select
                value={form.department_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              >
                <option value="">Unassigned</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Designation</label>
              <input
                type="text"
                required
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {editingUser ? 'New Password (optional)' : 'Initial Password'}
              </label>
              <input
                type="password"
                required={!editingUser}
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={editingUser ? 'Leave blank to keep unchanged' : 'Min 6 chars'}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            {editingUser && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">Account Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingUser ? 'Update Account' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminDepartmentsView({ onToast }) {
  const [departments, setDepartments] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', code: '', head_name: '', description: '' });

  const loadDepts = useCallback(async () => {
    const res = await apiRequest('/departments');
    setDepartments(res.departments || []);
  }, []);

  useEffect(() => {
    loadDepts().catch((e) => onToast('error', e.message));
  }, [loadDepts, onToast]);

  const openModal = (dept = null) => {
    setEditing(dept);
    setForm(
      dept
        ? { name: dept.name, code: dept.code, head_name: dept.head_name || '', description: dept.description || '' }
        : { name: '', code: '', head_name: '', description: '' }
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const res = editing
        ? await apiRequest(`/departments/${editing.id}`, { method: 'PUT', body: form })
        : await apiRequest('/departments', { method: 'POST', body: form });
      onToast('success', res.message);
      setModalOpen(false);
      await loadDepts();
    } catch (err) {
      onToast('error', err.message);
    }
  };

  const handleDelete = async (dept) => {
    if (!window.confirm(`Delete department '${dept.name}'? Assigned employees will become unassigned.`)) return;
    try {
      const res = await apiRequest(`/departments/${dept.id}`, { method: 'DELETE' });
      onToast('info', res.message);
      await loadDepts();
    } catch (err) {
      onToast('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Departments</h2>
          <p className="text-xs text-slate-500">Organize teams, department leads, and headcount distribution.</p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> Create Department
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {departments.map((d) => (
          <div key={d.id} className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-700">
                    {d.code}
                  </span>
                  <h3 className="mt-2 font-display text-base font-bold text-slate-900">{d.name}</h3>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => openModal(d)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(d)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-500">{d.description || 'No description provided.'}</p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
              <span className="text-slate-500">Lead: <strong className="text-slate-800">{d.head_name || 'TBD'}</strong></span>
              <span className="font-semibold text-indigo-700">{d.active_employees} staff</span>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Department' : 'Create Department'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Department Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Code</label>
              <input
                type="text"
                required
                maxLength={8}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="ENG"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase outline-none focus:border-indigo-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Department Head</label>
            <input
              type="text"
              value={form.head_name}
              onChange={(e) => setForm({ ...form, head_name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
              {editing ? 'Save Changes' : 'Create Department'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

const WEEKDAY_OPTIONS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 7, label: 'Sun' },
];

export function AdminTimingsView({ onToast }) {
  const { setSettings } = useAuth();
  const [form, setForm] = useState({
    company_name: 'NexaCorp Technologies',
    start_time: '09:30',
    end_time: '18:30',
    grace_period_minutes: 15,
    half_day_hours: 4.5,
    full_day_hours: 8.0,
    working_days: '1,2,3,4,5',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest('/settings')
      .then((res) => {
        if (res.settings) setForm(res.settings);
      })
      .catch((e) => onToast('error', e.message));
  }, [onToast]);

  const selectedDays = new Set(String(form.working_days || '').split(',').map(Number).filter(Boolean));

  const toggleDay = (dayId) => {
    const next = new Set(selectedDays);
    if (next.has(dayId)) next.delete(dayId);
    else next.add(dayId);
    const sorted = [...next].sort((a, b) => a - b).join(',');
    setForm({ ...form, working_days: sorted });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/settings', { method: 'PUT', body: form });
      setSettings(res.settings);
      onToast('success', res.message);
    } catch (err) {
      onToast('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">Office Timings &amp; Attendance Policy</h2>
        <p className="text-xs text-slate-500">
          Changes automatically control late arrival detection, early departures, and half-day calculations.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700">Company Name</label>
          <input
            type="text"
            required
            value={form.company_name}
            onChange={(e) => setForm({ ...form, company_name: e.target.value })}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Shift Start Time</label>
          <input
            type="time"
            required
            value={form.start_time}
            onChange={(e) => setForm({ ...form, start_time: e.target.value })}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Shift End Time</label>
          <input
            type="time"
            required
            value={form.end_time}
            onChange={(e) => setForm({ ...form, end_time: e.target.value })}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Grace Period (Minutes)</label>
          <input
            type="number"
            min={0}
            max={120}
            value={form.grace_period_minutes}
            onChange={(e) => setForm({ ...form, grace_period_minutes: Number(e.target.value) })}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Full-Day Target Hours</label>
          <input
            type="number"
            step="0.5"
            min={4}
            max={14}
            value={form.full_day_hours}
            onChange={(e) => setForm({ ...form, full_day_hours: Number(e.target.value) })}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Half-Day Minimum Hours</label>
          <input
            type="number"
            step="0.5"
            min={1}
            max={8}
            value={form.half_day_hours}
            onChange={(e) => setForm({ ...form, half_day_hours: Number(e.target.value) })}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700">Official Working Days</label>
        <div className="mt-2 flex flex-wrap gap-2">
          {WEEKDAY_OPTIONS.map((w) => {
            const active = selectedDays.has(w.id);
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => toggleDay(w.id)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {w.label}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        <Save className="h-4 w-4" />
        {saving ? 'Saving Policy...' : 'Save Office Policy'}
      </button>
    </form>
  );
}

export function AdminHolidaysView({ onToast }) {
  const [holidays, setHolidays] = useState([]);
  const [form, setForm] = useState({ name: '', date: '', type: 'Company', description: '' });
  const [adding, setAdding] = useState(false);

  const loadHolidays = useCallback(async () => {
    const res = await apiRequest('/holidays');
    setHolidays(res.holidays || []);
  }, []);

  useEffect(() => {
    loadHolidays().catch((e) => onToast('error', e.message));
  }, [loadHolidays, onToast]);

  const handleAdd = async (e) => {
    e.preventDefault();
    setAdding(true);
    try {
      const res = await apiRequest('/holidays', { method: 'POST', body: form });
      onToast('success', res.message);
      setForm({ name: '', date: '', type: 'Company', description: '' });
      await loadHolidays();
    } catch (err) {
      onToast('error', err.message);
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (h) => {
    try {
      const res = await apiRequest(`/holidays/${h.id}`, { method: 'DELETE' });
      onToast('info', res.message);
      await loadHolidays();
    } catch (err) {
      onToast('error', err.message);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <form onSubmit={handleAdd} className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5 self-start">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">Configure Holiday</h3>
          <p className="text-xs text-slate-500">Holidays automatically reflect on attendance calendars and leave calculations.</p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Holiday Name</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g. Annual Tech Summit Off"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Date</label>
            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Type</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            >
              <option value="National">National</option>
              <option value="Company">Company</option>
              <option value="Optional">Optional</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Description</label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Optional note"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        <button
          type="submit"
          disabled={adding}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          {adding ? 'Adding...' : 'Add Holiday'}
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-7">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="font-display text-base font-bold text-slate-900">Holiday Calendar ({holidays.length})</h3>
        </div>
        {holidays.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={Calendar} title="No holidays configured" description="Add public or company holidays using the form." />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {holidays.map((h) => (
              <div key={h.id} className="flex items-center justify-between px-5 py-3.5 text-xs hover:bg-slate-50/70">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-900">{h.name}</p>
                    <StatusBadge value={h.type} />
                  </div>
                  <p className="mt-0.5 text-slate-500">
                    {formatDateShort(h.date)} {h.description ? `· ${h.description}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(h)}
                  className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                  title="Remove holiday"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
