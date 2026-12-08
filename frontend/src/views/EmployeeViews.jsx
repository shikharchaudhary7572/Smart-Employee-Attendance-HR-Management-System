import { useEffect, useState, useCallback } from 'react';
import {
  LogIn, LogOut, Clock, Calendar as CalendarIcon, Briefcase, CheckCircle2,
  AlertTriangle, Timer, Send, XCircle, User, KeyRound, MapPin, Phone,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  formatDateShort, formatMinutes, formatMonthLabel, formatTime12,
  getCurrentMonth, getTodayDate, parseDateTimeToMs,
} from '../utils/formatters.js';
import { Avatar, EmptyState, StatCard, StatusBadge } from '../components/UI.jsx';
import { WeeklyHoursChart } from '../components/Charts.jsx';
import MonthlyCalendar from '../components/MonthlyCalendar.jsx';

export function EmployeeOverview({ onToast, onNavigate }) {
  const { user, settings } = useAuth();
  const [todayData, setTodayData] = useState(null);
  const [monthData, setMonthData] = useState(null);
  const [holidays, setHolidays] = useState([]);
  const [workMode, setWorkMode] = useState('Office');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const loadData = useCallback(async () => {
    const [todayRes, myRes, holRes] = await Promise.all([
      apiRequest('/attendance/today'),
      apiRequest(`/attendance/my?month=${getCurrentMonth()}`),
      apiRequest('/holidays'),
    ]);
    setTodayData(todayRes);
    setMonthData(myRes);
    const todayStr = getTodayDate();
    setHolidays((holRes.holidays || []).filter((h) => h.date >= todayStr).slice(0, 4));
  }, []);

  useEffect(() => {
    loadData().catch((e) => onToast('error', e.message));
  }, [loadData, onToast]);

  // Live running timer while checked in and not yet checked out
  useEffect(() => {
    const rec = todayData?.record;
    if (!rec?.check_in || rec?.check_out) {
      setElapsedSeconds(rec?.working_minutes ? rec.working_minutes * 60 : 0);
      return;
    }
    const startMs = parseDateTimeToMs(rec.check_in);
    const updateElapsed = () => {
      if (!startMs) return;
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    updateElapsed();
    const id = setInterval(updateElapsed, 1000);
    return () => clearInterval(id);
  }, [todayData]);

  const handleCheckIn = async () => {
    setBusy(true);
    try {
      const res = await apiRequest('/attendance/check-in', {
        method: 'POST',
        body: { work_mode: workMode, notes },
      });
      onToast('success', res.message);
      setNotes('');
      await loadData();
    } catch (err) {
      onToast('error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async () => {
    setBusy(true);
    try {
      const res = await apiRequest('/attendance/check-out', {
        method: 'POST',
        body: { notes: notes || undefined },
      });
      onToast('success', res.message);
      setNotes('');
      await loadData();
    } catch (err) {
      onToast('error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const rec = todayData?.record;
  const summary = monthData?.summary;
  const isCheckedIn = Boolean(rec?.check_in && !rec?.check_out);
  const isCompleted = Boolean(rec?.check_in && rec?.check_out);

  const hh = String(Math.floor(elapsedSeconds / 3600)).padStart(2, '0');
  const mm = String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, '0');
  const ss = String(elapsedSeconds % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      {/* Hero Check-In / Check-Out Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-sm sm:p-7">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-indigo-100">
              <span>Welcome back, {user?.full_name}</span>
              <span>·</span>
              <span>{user?.designation}</span>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {isCompleted
                ? 'Shift Completed for Today'
                : isCheckedIn
                  ? 'You are Currently Checked In'
                  : 'Ready to Start Your Workday?'}
            </h2>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <span>Office Shift: <strong className="text-white">{settings?.start_time} – {settings?.end_time}</strong></span>
              {rec?.check_in && (
                <span>Checked In: <strong className="text-emerald-300">{formatTime12(rec.check_in)}</strong></span>
              )}
              {rec?.check_out && (
                <span>Checked Out: <strong className="text-sky-300">{formatTime12(rec.check_out)}</strong></span>
              )}
              {rec?.is_late ? (
                <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 font-semibold text-amber-300">
                  Late by {rec.late_minutes} min
                </span>
              ) : rec?.check_in ? (
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-semibold text-emerald-300">
                  On Time
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-3 text-center backdrop-blur-xs">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-200">
                {isCompleted ? 'Worked Today' : 'Session Timer'}
              </p>
              <p className="mt-0.5 font-mono text-2xl font-bold tracking-wider text-white">
                {hh}:{mm}:{ss}
              </p>
            </div>

            {!rec?.check_in && rec?.status !== 'on_leave' && (
              <div className="flex flex-col gap-2">
                <div className="flex gap-1.5">
                  {['Office', 'Hybrid', 'Remote'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setWorkMode(mode)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        workMode === mode
                          ? 'bg-white text-slate-900'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckIn}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  <LogIn className="h-4 w-4" />
                  {busy ? 'Checking In...' : 'Check In Now'}
                </button>
              </div>
            )}

            {isCheckedIn && (
              <button
                type="button"
                disabled={busy}
                onClick={handleCheckOut}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-rose-500/25 transition hover:bg-rose-400 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                {busy ? 'Checking Out...' : 'Check Out'}
              </button>
            )}

            {rec?.status === 'on_leave' && (
              <span className="rounded-xl border border-sky-400/30 bg-sky-500/20 px-4 py-2.5 text-xs font-semibold text-sky-200">
                Marked On Approved Leave Today
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Monthly KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Days Present"
          value={summary?.attendedDays ?? 0}
          subtitle={`In ${formatMonthLabel(getCurrentMonth())}`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Late Arrivals"
          value={summary?.late ?? 0}
          subtitle={`${summary?.earlyDepartures ?? 0} early departure(s)`}
          icon={AlertTriangle}
          tone="amber"
        />
        <StatCard
          title="Total Hours Worked"
          value={formatMinutes(summary?.totalWorkingMinutes ?? 0)}
          subtitle={`Avg ${formatMinutes(summary?.avgWorkingMinutes ?? 0)} / day`}
          icon={Timer}
          tone="indigo"
        />
        <StatCard
          title="Leave Balance"
          value={`${(user?.leave_balance_casual || 0) + (user?.leave_balance_sick || 0) + (user?.leave_balance_earned || 0)}d`}
          subtitle={`Casual ${user?.leave_balance_casual} · Sick ${user?.leave_balance_sick} · Earned ${user?.leave_balance_earned}`}
          icon={Briefcase}
          tone="sky"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Weekly Working Hours Chart */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">Working Hours Trend</h3>
              <p className="text-xs text-slate-500">Your recent daily logged working hours</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('my-attendance')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View Calendar →
            </button>
          </div>
          <WeeklyHoursChart records={monthData?.records || []} targetHours={settings?.full_day_hours || 8} />
        </div>

        {/* Upcoming Holidays & Quick Actions */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">Upcoming Holidays</h3>
              <p className="text-xs text-slate-500">Company &amp; national calendar</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('my-leaves')}
              className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Apply Leave
            </button>
          </div>
          <div className="space-y-2.5">
            {holidays.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No upcoming holidays scheduled.</p>
            ) : (
              holidays.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{h.name}</p>
                    <p className="text-[11px] text-slate-500">{formatDateShort(h.date)}</p>
                  </div>
                  <StatusBadge value={h.type} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Attendance Logs */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="font-display text-base font-bold text-slate-900">Recent Attendance History</h3>
          <button
            type="button"
            onClick={() => onNavigate('my-attendance')}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            Full History →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Mode</th>
                <th className="px-5 py-3">Check In</th>
                <th className="px-5 py-3">Check Out</th>
                <th className="px-5 py-3">Working Hours</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(monthData?.records || []).slice(0, 6).map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-medium text-slate-900">{formatDateShort(r.date)}</td>
                  <td className="px-5 py-3 text-slate-600">{r.work_mode}</td>
                  <td className="px-5 py-3 text-slate-700">{formatTime12(r.check_in)}</td>
                  <td className="px-5 py-3 text-slate-700">{formatTime12(r.check_out)}</td>
                  <td className="px-5 py-3 font-semibold text-slate-800">{formatMinutes(r.working_minutes)}</td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge value={r.status} />
                      {r.is_early_departure === 1 && (
                        <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-medium text-orange-700">
                          -{r.early_leave_minutes}m early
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
  );
}

export function MyAttendanceView({ onToast }) {
  const [month, setMonth] = useState(getCurrentMonth());
  const [data, setData] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    apiRequest(`/attendance/my?month=${month}`)
      .then(setData)
      .catch((e) => onToast('error', e.message));
  }, [month, onToast]);

  const records = (data?.records || []).filter((r) => !statusFilter || r.status === statusFilter);
  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Monthly Attendance — {formatMonthLabel(month)}
          </h2>
          <p className="text-xs text-slate-500">Click any date on the calendar to inspect punch details.</p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
          >
            <option value="">All Statuses</option>
            <option value="present">Present</option>
            <option value="late">Late Arrival</option>
            <option value="half_day">Half Day</option>
            <option value="on_leave">On Leave</option>
            <option value="absent">Absent</option>
          </select>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Present', val: summary?.present ?? 0, cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
          { label: 'Late', val: summary?.late ?? 0, cls: 'text-amber-700 bg-amber-50 border-amber-200' },
          { label: 'Half Day', val: summary?.halfDay ?? 0, cls: 'text-orange-700 bg-orange-50 border-orange-200' },
          { label: 'On Leave', val: summary?.onLeave ?? 0, cls: 'text-sky-700 bg-sky-50 border-sky-200' },
          { label: 'Absent', val: summary?.absent ?? 0, cls: 'text-rose-700 bg-rose-50 border-rose-200' },
          { label: 'Total Hours', val: formatMinutes(summary?.totalWorkingMinutes ?? 0), cls: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
        ].map((item) => (
          <div key={item.label} className={`rounded-xl border px-4 py-3 ${item.cls}`}>
            <p className="text-[11px] font-semibold uppercase opacity-80">{item.label}</p>
            <p className="mt-1 font-display text-xl font-bold">{item.val}</p>
          </div>
        ))}
      </div>

      {/* Calendar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <MonthlyCalendar
          month={month}
          records={data?.records || []}
          holidays={data?.holidays || []}
          workingDays={data?.settings?.working_days || '1,2,3,4,5'}
        />
      </div>

      {/* History Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="font-display text-base font-bold text-slate-900">Detailed Punch Logs</h3>
        </div>
        {records.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={CalendarIcon} title="No attendance records found" description="Try choosing another month or status filter." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Check In</th>
                  <th className="px-5 py-3">Check Out</th>
                  <th className="px-5 py-3">Worked</th>
                  <th className="px-5 py-3">Late / Early</th>
                  <th className="px-5 py-3">Mode</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-medium text-slate-900">{formatDateShort(r.date)}</td>
                    <td className="px-5 py-3 text-slate-700">{formatTime12(r.check_in)}</td>
                    <td className="px-5 py-3 text-slate-700">{formatTime12(r.check_out)}</td>
                    <td className="px-5 py-3 font-semibold text-slate-900">{formatMinutes(r.working_minutes)}</td>
                    <td className="px-5 py-3 text-slate-600">
                      {r.is_late ? <span className="text-amber-700 font-medium">+{r.late_minutes}m late</span> : '—'}
                      {r.is_early_departure ? <span className="ml-2 text-orange-700 font-medium">-{r.early_leave_minutes}m early</span> : ''}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{r.work_mode}</td>
                    <td className="px-5 py-3"><StatusBadge value={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function MyLeavesView({ onToast }) {
  const { refreshProfile } = useAuth();
  const [requests, setRequests] = useState([]);
  const [balances, setBalances] = useState(null);
  const [form, setForm] = useState({
    leave_type: 'Casual',
    start_date: getTodayDate(),
    end_date: getTodayDate(),
    is_half_day: false,
    reason: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const loadLeaves = useCallback(async () => {
    const res = await apiRequest('/leaves/my');
    setRequests(res.requests || []);
    setBalances(res.balances);
  }, []);

  useEffect(() => {
    loadLeaves().catch((e) => onToast('error', e.message));
  }, [loadLeaves, onToast]);

  const handleApply = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest('/leaves', {
        method: 'POST',
        body: {
          ...form,
          end_date: form.is_half_day ? form.start_date : form.end_date,
        },
      });
      onToast('success', res.message);
      setForm((prev) => ({ ...prev, reason: '', is_half_day: false }));
      await loadLeaves();
      await refreshProfile();
    } catch (err) {
      onToast('error', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id) => {
    try {
      const res = await apiRequest(`/leaves/${id}/cancel`, { method: 'PATCH' });
      onToast('info', res.message);
      await loadLeaves();
    } catch (err) {
      onToast('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Balance Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Casual Leave Balance"
          value={`${balances?.leave_balance_casual ?? 0} Days`}
          subtitle="Annual allowance: 12 days"
          icon={CalendarIcon}
          tone="indigo"
        />
        <StatCard
          title="Sick Leave Balance"
          value={`${balances?.leave_balance_sick ?? 0} Days`}
          subtitle="Annual allowance: 10 days"
          icon={Briefcase}
          tone="emerald"
        />
        <StatCard
          title="Earned Leave Balance"
          value={`${balances?.leave_balance_earned ?? 0} Days`}
          subtitle="Annual allowance: 15 days"
          icon={Clock}
          tone="sky"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Apply Leave Form */}
        <form
          onSubmit={handleApply}
          className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5"
        >
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">Apply for Leave</h3>
            <p className="text-xs text-slate-500">Submit a request to your HR manager for review.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Leave Type</label>
            <select
              value={form.leave_type}
              onChange={(e) => setForm({ ...form, leave_type: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
            >
              <option value="Casual">Casual Leave</option>
              <option value="Sick">Sick Leave</option>
              <option value="Earned">Earned / Paid Leave</option>
              <option value="Work From Home">Work From Home</option>
              <option value="Unpaid">Unpaid Leave</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Start Date</label>
              <input
                type="date"
                required
                value={form.start_date}
                onChange={(e) =>
                  setForm({
                    ...form,
                    start_date: e.target.value,
                    end_date: form.end_date < e.target.value ? e.target.value : form.end_date,
                  })
                }
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">End Date</label>
              <input
                type="date"
                required
                disabled={form.is_half_day}
                min={form.start_date}
                value={form.is_half_day ? form.start_date : form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:opacity-50"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.is_half_day}
              onChange={(e) => setForm({ ...form, is_half_day: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Request Half-Day Leave (0.5 day)
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Reason</label>
            <textarea
              rows={3}
              required
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Briefly describe the reason for leave..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {submitting ? 'Submitting...' : 'Submit Leave Request'}
          </button>
        </form>

        {/* My Leave Requests List */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-7">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="font-display text-base font-bold text-slate-900">My Leave History</h3>
          </div>
          {requests.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={Briefcase} title="No leave requests yet" description="Your submitted leave requests and HR status updates will appear here." />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {requests.map((req) => (
                <div key={req.id} className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{req.leave_type}</span>
                      <StatusBadge value={req.status} />
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {req.days_count} day(s)
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {formatDateShort(req.start_date)} → {formatDateShort(req.end_date)}
                    </p>
                    <p className="text-xs text-slate-500">{req.reason}</p>
                    {req.reviewer_comment && (
                      <p className="text-[11px] font-medium text-indigo-700">
                        HR Note ({req.reviewer_name || 'HR'}): {req.reviewer_comment}
                      </p>
                    )}
                  </div>

                  {req.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleCancel(req.id)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const AVATAR_SWATCHES = ['#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#14B8A6', '#F43F5E'];

export function ProfileView({ onToast }) {
  const { user, refreshProfile } = useAuth();
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    emergency_contact: user?.emergency_contact || '',
    location: user?.location || '',
    avatar_color: user?.avatar_color || '#4F46E5',
  });
  const [passForm, setPassForm] = useState({ current_password: '', new_password: '' });
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/auth/profile', { method: 'PUT', body: profileForm });
      await refreshProfile();
      onToast('success', res.message);
    } catch (err) {
      onToast('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/auth/password', { method: 'PUT', body: passForm });
      setPassForm({ current_password: '', new_password: '' });
      onToast('success', res.message);
    } catch (err) {
      onToast('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start gap-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <Avatar name={profileForm.full_name} color={profileForm.avatar_color} size="xl" />
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-xl font-bold text-slate-900">{user?.full_name}</h2>
            <StatusBadge value={user?.role} />
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
              {user?.employee_code}
            </span>
          </div>
          <p className="text-sm text-slate-600">{user?.designation} · {user?.department_name || 'Organization'}</p>
          <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {user?.location}</span>
            <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {user?.phone || 'Not set'}</span>
            <span>Joined {formatDateShort(user?.join_date)}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handleSaveProfile} className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-indigo-600" />
            <h3 className="font-display text-base font-bold text-slate-900">Personal Details</h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={profileForm.full_name}
                onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Work Location</label>
              <input
                type="text"
                value={profileForm.location}
                onChange={(e) => setProfileForm({ ...profileForm, location: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone Number</label>
              <input
                type="text"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Emergency Contact</label>
              <input
                type="text"
                value={profileForm.emergency_contact}
                onChange={(e) => setProfileForm({ ...profileForm, emergency_contact: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Avatar Accent Color</label>
            <div className="mt-2 flex flex-wrap gap-2">
              {AVATAR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setProfileForm({ ...profileForm, avatar_color: c })}
                  className={`h-7 w-7 rounded-full transition ${
                    profileForm.avatar_color === c ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </form>

        <form onSubmit={handleChangePassword} className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-indigo-600" />
            <h3 className="font-display text-base font-bold text-slate-900">Change Password</h3>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Current Password</label>
            <input
              type="password"
              required
              value={passForm.current_password}
              onChange={(e) => setPassForm({ ...passForm, current_password: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={passForm.new_password}
              onChange={(e) => setPassForm({ ...passForm, new_password: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl border border-slate-200 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
}
