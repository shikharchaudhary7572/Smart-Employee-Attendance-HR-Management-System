import { useEffect, useState, useCallback } from 'react';
import {
  Users, CheckCircle2, Clock, AlertTriangle, CalendarCheck, Search,
  Download, Edit3, Eye, Check, X, FileSpreadsheet, UserCheck,
} from 'lucide-react';
import { apiRequest, downloadCsv } from '../api/client.js';
import {
  formatDateShort, formatMinutes, formatMonthLabel, formatTime12,
  getCurrentMonth, getTodayDate,
} from '../utils/formatters.js';
import { Avatar, EmptyState, Modal, Pagination, StatCard, StatusBadge } from '../components/UI.jsx';
import { AttendanceTrendChart, DepartmentBarChart } from '../components/Charts.jsx';

export function HrOverview({ onToast, onNavigate, onPendingCountChange }) {
  const [overview, setOverview] = useState(null);
  const [pendingLeaves, setPendingLeaves] = useState([]);

  const loadOverview = useCallback(async () => {
    const [ov, lv] = await Promise.all([
      apiRequest('/reports/overview'),
      apiRequest('/leaves?status=pending'),
    ]);
    setOverview(ov);
    setPendingLeaves(lv.requests || []);
    onPendingCountChange?.(lv.counts?.pending ?? (lv.requests || []).length);
  }, [onPendingCountChange]);

  useEffect(() => {
    loadOverview().catch((e) => onToast('error', e.message));
  }, [loadOverview, onToast]);

  const handleQuickReview = async (id, action) => {
    try {
      const res = await apiRequest(`/leaves/${id}/review`, {
        method: 'PATCH',
        body: {
          action,
          reviewer_comment: action === 'approved' ? 'Approved by HR.' : 'Unable to approve for selected dates.',
        },
      });
      onToast('success', res.message);
      await loadOverview();
    } catch (err) {
      onToast('error', err.message);
    }
  };

  const today = overview?.todaySummary;
  const kpis = overview?.kpis;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Checked In Today"
          value={(today?.present ?? 0) + (today?.late ?? 0) + (today?.half_day ?? 0)}
          subtitle={`Out of ${kpis?.activeEmployees ?? 0} active employees`}
          icon={UserCheck}
          tone="emerald"
        />
        <StatCard
          title="Late Arrivals Today"
          value={today?.late ?? 0}
          subtitle={`${today?.early_departures ?? 0} early departure(s)`}
          icon={AlertTriangle}
          tone="amber"
        />
        <StatCard
          title="On Leave / Not In"
          value={`${today?.on_leave ?? 0} / ${today?.not_checked_in ?? 0}`}
          subtitle="Approved leave vs pending check-in"
          icon={Clock}
          tone="sky"
        />
        <StatCard
          title="Pending Leave Requests"
          value={kpis?.pendingLeaves ?? 0}
          subtitle="Awaiting HR approval"
          icon={CalendarCheck}
          tone="rose"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">14-Day Attendance Trend</h3>
              <p className="text-xs text-slate-500">Company-wide daily attendance breakdown</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('hr-attendance')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Live Attendance →
            </button>
          </div>
          <AttendanceTrendChart data={overview?.dailyTrend || []} />
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">Department Attendance</h3>
              <p className="text-xs text-slate-500">Current month attendance rate by team</p>
            </div>
          </div>
          <DepartmentBarChart departments={overview?.departmentStats || []} />
        </div>
      </div>

      {/* Pending Leaves Quick Queue */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">Pending Leave Approvals</h3>
            <p className="text-xs text-slate-500">Review incoming requests quickly or open full Leave Queue</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('hr-leaves')}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            View All Leaves →
          </button>
        </div>

        {pendingLeaves.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={CheckCircle2} title="All caught up!" description="There are no pending leave requests right now." />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingLeaves.slice(0, 5).map((req) => (
              <div key={req.id} className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <Avatar name={req.full_name} color={req.avatar_color} size="md" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">{req.full_name}</p>
                      <span className="text-xs text-slate-400">{req.department_name}</span>
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        {req.leave_type} · {req.days_count}d
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-slate-700">
                      {formatDateShort(req.start_date)} → {formatDateShort(req.end_date)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{req.reason}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickReview(req.id, 'approved')}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickReview(req.id, 'rejected')}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function HrAttendanceView({ onToast }) {
  const [date, setDate] = useState(getTodayDate());
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [data, setData] = useState(null);
  const [editRecord, setEditRecord] = useState(null);
  const [editForm, setEditForm] = useState({ check_in: '', check_out: '', status: 'present', notes: '' });

  useEffect(() => {
    apiRequest('/departments').then((r) => setDepartments(r.departments || [])).catch(() => {});
  }, []);

  const loadAttendance = useCallback(async () => {
    const params = new URLSearchParams({
      date,
      page: String(page),
      limit: '15',
    });
    if (departmentId) params.set('department_id', departmentId);
    if (status) params.set('status', status);
    if (search.trim()) params.set('search', search.trim());

    const res = await apiRequest(`/attendance/all?${params.toString()}`);
    setData(res);
  }, [date, departmentId, status, search, page]);

  useEffect(() => {
    loadAttendance().catch((e) => onToast('error', e.message));
  }, [loadAttendance, onToast]);

  const openEditModal = (rec) => {
    setEditRecord(rec);
    setEditForm({
      check_in: rec.check_in || `${rec.date} 09:30:00`,
      check_out: rec.check_out || `${rec.date} 18:30:00`,
      status: rec.status,
      notes: rec.notes || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest(`/attendance/${editRecord.id}`, {
        method: 'PUT',
        body: editForm,
      });
      onToast('success', res.message);
      setEditRecord(null);
      await loadAttendance();
    } catch (err) {
      onToast('error', err.message);
    }
  };

  const daySum = data?.daySummary;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search employee name, code, or email..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-500"
          />
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => { setDate(e.target.value); setPage(1); }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium outline-none focus:border-indigo-500"
        />
        <select
          value={departmentId}
          onChange={(e) => { setDepartmentId(e.target.value); setPage(1); }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium outline-none focus:border-indigo-500"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium outline-none focus:border-indigo-500"
        >
          <option value="">All Statuses</option>
          <option value="present">Present</option>
          <option value="late">Late Arrival</option>
          <option value="early_departure">Early Departure</option>
          <option value="half_day">Half Day</option>
          <option value="on_leave">On Leave</option>
          <option value="absent">Absent</option>
        </select>
      </div>

      {/* Day Summary Strip */}
      {daySum && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Present', val: daySum.present, tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
            { label: 'Late', val: daySum.late, tone: 'text-amber-700 bg-amber-50 border-amber-200' },
            { label: 'Early Exit', val: daySum.early_departures, tone: 'text-orange-700 bg-orange-50 border-orange-200' },
            { label: 'On Leave', val: daySum.on_leave, tone: 'text-sky-700 bg-sky-50 border-sky-200' },
            { label: 'Absent', val: daySum.absent, tone: 'text-rose-700 bg-rose-50 border-rose-200' },
            { label: 'Not Punched', val: daySum.not_checked_in, tone: 'text-slate-700 bg-slate-100 border-slate-200' },
          ].map((b) => (
            <div key={b.label} className={`rounded-xl border px-4 py-2.5 ${b.tone}`}>
              <p className="text-[11px] font-semibold uppercase opacity-80">{b.label}</p>
              <p className="font-display text-lg font-bold">{b.val}</p>
            </div>
          ))}
        </div>
      )}

      {/* Attendance Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Check In</th>
                <th className="px-5 py-3">Check Out</th>
                <th className="px-5 py-3">Worked</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.records || []).map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={r.full_name} color={r.avatar_color} size="sm" />
                      <div>
                        <p className="font-semibold text-slate-900">{r.full_name}</p>
                        <p className="text-[11px] text-slate-500">{r.employee_code} · {r.work_mode}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-slate-600">{r.department_name || '—'}</td>
                  <td className="px-5 py-3">
                    <span className="font-medium text-slate-800">{formatTime12(r.check_in)}</span>
                    {r.is_late === 1 && (
                      <span className="ml-1.5 text-[11px] font-semibold text-amber-600">+{r.late_minutes}m</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <span className="font-medium text-slate-800">{formatTime12(r.check_out)}</span>
                    {r.is_early_departure === 1 && (
                      <span className="ml-1.5 text-[11px] font-semibold text-orange-600">-{r.early_leave_minutes}m</span>
                    )}
                  </td>
                  <td className="px-5 py-3 font-semibold text-slate-800">{formatMinutes(r.working_minutes)}</td>
                  <td className="px-5 py-3"><StatusBadge value={r.status} /></td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEditModal(r)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data?.records?.length === 0 && (
          <div className="p-6">
            <EmptyState icon={Clock} title="No attendance records for this filter" description="Select another date or clear filters to see logs." />
          </div>
        )}
        <Pagination pagination={data?.pagination} onPageChange={setPage} />
      </div>

      <Modal
        open={Boolean(editRecord)}
        onClose={() => setEditRecord(null)}
        title="Regularize Attendance Record"
        subtitle={editRecord ? `${editRecord.full_name} (${editRecord.employee_code}) · ${editRecord.date}` : ''}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Check In (YYYY-MM-DD HH:MM:SS)</label>
            <input
              type="text"
              value={editForm.check_in}
              onChange={(e) => setEditForm({ ...editForm, check_in: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Check Out (YYYY-MM-DD HH:MM:SS)</label>
            <input
              type="text"
              value={editForm.check_out}
              onChange={(e) => setEditForm({ ...editForm, check_out: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Status Override</label>
            <select
              value={editForm.status}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            >
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
              <option value="on_leave">On Leave</option>
              <option value="absent">Absent</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">HR Remarks</label>
            <input
              type="text"
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
              placeholder="Reason for manual correction"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditRecord(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Save Correction
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function HrLeavesView({ onToast, onPendingCountChange }) {
  const [statusFilter, setStatusFilter] = useState('pending');
  const [search, setSearch] = useState('');
  const [requests, setRequests] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewAction, setReviewAction] = useState('approved');
  const [comment, setComment] = useState('');

  const loadLeaves = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    if (search.trim()) params.set('search', search.trim());
    const res = await apiRequest(`/leaves?${params.toString()}`);
    setRequests(res.requests || []);
    setCounts(res.counts || { pending: 0, approved: 0, rejected: 0 });
    onPendingCountChange?.(res.counts?.pending ?? 0);
  }, [statusFilter, search, onPendingCountChange]);

  useEffect(() => {
    loadLeaves().catch((e) => onToast('error', e.message));
  }, [loadLeaves, onToast]);

  const submitReview = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest(`/leaves/${reviewTarget.id}/review`, {
        method: 'PATCH',
        body: { action: reviewAction, reviewer_comment: comment },
      });
      onToast('success', res.message);
      setReviewTarget(null);
      setComment('');
      await loadLeaves();
    } catch (err) {
      onToast('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'pending', label: `Pending (${counts.pending})` },
            { key: 'approved', label: `Approved (${counts.approved})` },
            { key: 'rejected', label: `Rejected (${counts.rejected})` },
            { key: '', label: 'All Requests' },
          ].map((tab) => (
            <button
              key={tab.key || 'all'}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                statusFilter === tab.key
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search employee..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="space-y-3">
        {requests.length === 0 ? (
          <EmptyState icon={CalendarCheck} title="No leave requests match this filter" description="Switch status tabs or clear your search." />
        ) : (
          requests.map((req) => (
            <div
              key={req.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3.5">
                <Avatar name={req.full_name} color={req.avatar_color} size="md" />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900">{req.full_name}</h4>
                    <span className="text-xs text-slate-400">{req.employee_code} · {req.department_name}</span>
                    <StatusBadge value={req.status} />
                  </div>
                  <p className="text-xs font-semibold text-indigo-700">
                    {req.leave_type} · {req.days_count} day(s) ({formatDateShort(req.start_date)} → {formatDateShort(req.end_date)})
                  </p>
                  <p className="text-xs text-slate-600">{req.reason}</p>
                  <p className="text-[11px] text-slate-400">
                    Remaining Balance — Casual: {req.leave_balance_casual}d · Sick: {req.leave_balance_sick}d · Earned: {req.leave_balance_earned}d
                  </p>
                  {req.reviewer_comment && (
                    <p className="text-[11px] font-medium text-slate-700">
                      Review Note: {req.reviewer_comment}
                    </p>
                  )}
                </div>
              </div>

              {req.status === 'pending' && (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewTarget(req);
                      setReviewAction('approved');
                      setComment('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewTarget(req);
                      setReviewAction('rejected');
                      setComment('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={reviewAction === 'approved' ? 'Approve Leave Request' : 'Reject Leave Request'}
        subtitle={reviewTarget ? `${reviewTarget.full_name} · ${reviewTarget.leave_type} (${reviewTarget.days_count}d)` : ''}
      >
        <form onSubmit={submitReview} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">HR Remarks (Optional)</label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                reviewAction === 'approved'
                  ? 'e.g. Approved. Please ensure handover before leave.'
                  : 'e.g. Please reschedule due to critical release.'
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white ${
                reviewAction === 'approved' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              Confirm {reviewAction === 'approved' ? 'Approval' : 'Rejection'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function HrEmployeesView({ onToast }) {
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [page, setPage] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    apiRequest('/departments').then((r) => setDepartments(r.departments || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: '15' });
    if (search.trim()) params.set('search', search.trim());
    if (departmentId) params.set('department_id', departmentId);

    apiRequest(`/employees?${params.toString()}`)
      .then(setData)
      .catch((e) => onToast('error', e.message));
  }, [search, departmentId, page, onToast]);

  const openDetail = async (id) => {
    try {
      const res = await apiRequest(`/employees/${id}`);
      setDetail(res);
    } catch (err) {
      onToast('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search 100 employees by name, code, email, or designation..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={departmentId}
          onChange={(e) => { setDepartmentId(e.target.value); setPage(1); }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium outline-none focus:border-indigo-500"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">This Month</th>
                <th className="px-5 py-3">Leave Balance</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Profile</th>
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
                  <td className="px-5 py-3 text-slate-600">{emp.department_name || '—'}</td>
                  <td className="px-5 py-3"><StatusBadge value={emp.role} /></td>
                  <td className="px-5 py-3">
                    <p className="font-semibold text-slate-800">{emp.month_attended_days} days ({formatMinutes(emp.month_working_minutes)})</p>
                    <p className="text-[11px] text-amber-600">{emp.month_late_days} late</p>
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    C:{emp.leave_balance_casual} · S:{emp.leave_balance_sick} · E:{emp.leave_balance_earned}
                  </td>
                  <td className="px-5 py-3"><StatusBadge value={emp.status} /></td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openDetail(emp.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination pagination={data?.pagination} onPageChange={setPage} />
      </div>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.employee?.full_name || 'Employee Record'}
        subtitle={detail ? `${detail.employee.employee_code} · ${detail.employee.designation} (${detail.employee.department_name || 'HQ'})` : ''}
        maxWidth="max-w-2xl"
      >
        {detail && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
              <div><p className="text-slate-400">Email</p><p className="font-semibold text-slate-800">{detail.employee.email}</p></div>
              <div><p className="text-slate-400">Phone</p><p className="font-semibold text-slate-800">{detail.employee.phone || '—'}</p></div>
              <div><p className="text-slate-400">Location</p><p className="font-semibold text-slate-800">{detail.employee.location}</p></div>
              <div><p className="text-slate-400">Joined</p><p className="font-semibold text-slate-800">{formatDateShort(detail.employee.join_date)}</p></div>
              <div><p className="text-slate-400">Emergency</p><p className="font-semibold text-slate-800">{detail.employee.emergency_contact || '—'}</p></div>
              <div><p className="text-slate-400">Leave Balance</p><p className="font-semibold text-slate-800">C:{detail.employee.leave_balance_casual} S:{detail.employee.leave_balance_sick} E:{detail.employee.leave_balance_earned}</p></div>
            </div>

            <div>
              <h4 className="mb-2 font-display text-sm font-bold text-slate-900">Recent Attendance</h4>
              <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">In</th>
                      <th className="px-3 py-2">Out</th>
                      <th className="px-3 py-2">Hours</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.recentAttendance.map((a) => (
                      <tr key={a.id}>
                        <td className="px-3 py-2 font-medium">{a.date}</td>
                        <td className="px-3 py-2">{formatTime12(a.check_in)}</td>
                        <td className="px-3 py-2">{formatTime12(a.check_out)}</td>
                        <td className="px-3 py-2">{formatMinutes(a.working_minutes)}</td>
                        <td className="px-3 py-2"><StatusBadge value={a.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function HrReportsView({ onToast }) {
  const [subTab, setSubTab] = useState('monthly');
  const [month, setMonth] = useState(getCurrentMonth());
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState([]);
  const [monthlyRows, setMonthlyRows] = useState([]);
  const [lateData, setLateData] = useState({ incidents: [], summaryByEmployee: [] });

  useEffect(() => {
    apiRequest('/departments').then((r) => setDepartments(r.departments || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ month });
    if (departmentId) params.set('department_id', departmentId);

    if (subTab === 'monthly') {
      apiRequest(`/reports/monthly?${params.toString()}`)
        .then((res) => setMonthlyRows(res.report || []))
        .catch((e) => onToast('error', e.message));
    } else {
      apiRequest(`/reports/late-arrivals?${params.toString()}`)
        .then((res) => setLateData(res))
        .catch((e) => onToast('error', e.message));
    }
  }, [subTab, month, departmentId, onToast]);

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams({ month, format: 'csv' });
      if (departmentId) params.set('department_id', departmentId);
      const endpoint = subTab === 'monthly'
        ? `/reports/monthly?${params.toString()}`
        : `/reports/late-arrivals?${params.toString()}`;
      const filename = subTab === 'monthly'
        ? `monthly-attendance-${month}.csv`
        : `late-arrivals-${month}.csv`;
      await downloadCsv(endpoint, filename);
      onToast('success', `Exported ${filename}`);
    } catch (err) {
      onToast('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('monthly')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              subTab === 'monthly' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Monthly Attendance Report
          </button>
          <button
            type="button"
            onClick={() => setSubTab('late')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              subTab === 'late' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Late Arrivals &amp; Early Exits
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold outline-none"
          />
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium outline-none"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {subTab === 'monthly' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Monthly Summary — {formatMonthLabel(month)}
              </h3>
              <p className="text-xs text-slate-500">Attendance breakdown across {monthlyRows.length} active employees</p>
            </div>
            <FileSpreadsheet className="h-5 w-5 text-slate-400" />
          </div>
          <div className="max-h-[540px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-4 py-3">Dept</th>
                  <th className="px-3 py-3 text-center">Present</th>
                  <th className="px-3 py-3 text-center">Late</th>
                  <th className="px-3 py-3 text-center">Leave</th>
                  <th className="px-3 py-3 text-center">Absent</th>
                  <th className="px-3 py-3 text-center">Total Hrs</th>
                  <th className="px-3 py-3 text-center">Avg Hrs</th>
                  <th className="px-4 py-3 text-right">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyRows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900">{r.full_name}</p>
                      <p className="text-[11px] text-slate-500">{r.employee_code}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.department_code || '—'}</td>
                    <td className="px-3 py-3 text-center font-semibold text-emerald-700">{r.present_days}</td>
                    <td className="px-3 py-3 text-center font-semibold text-amber-700">{r.late_days}</td>
                    <td className="px-3 py-3 text-center text-sky-700">{r.leave_days}</td>
                    <td className="px-3 py-3 text-center text-rose-700">{r.absent_days}</td>
                    <td className="px-3 py-3 text-center font-semibold text-slate-800">{r.total_hours}h</td>
                    <td className="px-3 py-3 text-center text-slate-600">{r.avg_hours}h</td>
                    <td className="px-4 py-3 text-right">
                      <span className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        r.attendance_pct >= 90
                          ? 'bg-emerald-50 text-emerald-700'
                          : r.attendance_pct >= 75
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                      }`}>
                        {r.attendance_pct}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-5">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="font-display text-base font-bold text-slate-900">Frequent Late Arrivals</h3>
              <p className="text-xs text-slate-500">Ranked by late incidents in {formatMonthLabel(month)}</p>
            </div>
            <div className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto">
              {lateData.summaryByEmployee.slice(0, 20).map((item) => (
                <div key={item.user_id} className="flex items-center justify-between px-5 py-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={item.full_name} color={item.avatar_color} size="sm" />
                    <div>
                      <p className="font-semibold text-slate-900">{item.full_name}</p>
                      <p className="text-[11px] text-slate-500">{item.department_name} · {item.employee_code}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-amber-700">{item.late_count} late</p>
                    <p className="text-[11px] text-slate-500">{item.early_count} early · avg {item.avg_late_minutes || 0}m</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-7">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="font-display text-base font-bold text-slate-900">Late &amp; Early Departure Logs</h3>
              <p className="text-xs text-slate-500">Timestamped deviations from office shift rules</p>
            </div>
            <div className="max-h-[480px] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Check In</th>
                    <th className="px-4 py-3">Check Out</th>
                    <th className="px-4 py-3">Deviation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lateData.incidents.map((inc) => (
                    <tr key={inc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-slate-800">{inc.date}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-900">{inc.full_name}</p>
                        <p className="text-[11px] text-slate-500">{inc.department_name}</p>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{formatTime12(inc.check_in)}</td>
                      <td className="px-4 py-2.5 text-slate-700">{formatTime12(inc.check_out)}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {inc.is_late === 1 && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                              +{inc.late_minutes}m late
                            </span>
                          )}
                          {inc.is_early_departure === 1 && (
                            <span className="rounded-full bg-orange-50 px-2 py-0.5 font-semibold text-orange-700">
                              -{inc.early_leave_minutes}m early
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
