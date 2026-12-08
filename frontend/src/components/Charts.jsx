export function AttendanceTrendChart({ data = [] }) {
  if (!data.length) {
    return <p className="py-10 text-center text-xs text-slate-400">No attendance trend data yet.</p>;
  }

  const maxTotal = Math.max(
    10,
    ...data.map((d) => Number(d.on_time || 0) + Number(d.late || 0) + Number(d.on_leave || 0) + Number(d.absent || 0))
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" /> On Time
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" /> Late
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-sky-400" /> On Leave
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-rose-400" /> Absent
        </span>
      </div>

      <div className="flex h-52 items-end gap-2 pt-4">
        {data.map((d) => {
          const onTime = Number(d.on_time || 0);
          const late = Number(d.late || 0);
          const leave = Number(d.on_leave || 0);
          const absent = Number(d.absent || 0);
          const hOnTime = (onTime / maxTotal) * 100;
          const hLate = (late / maxTotal) * 100;
          const hLeave = (leave / maxTotal) * 100;
          const hAbsent = (absent / maxTotal) * 100;
          const label = d.date.slice(5);

          return (
            <div key={d.date} className="group relative flex flex-1 flex-col items-center h-full justify-end">
              <div className="pointer-events-none absolute -top-2 z-10 hidden w-36 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] text-white shadow-lg group-hover:block">
                <p className="font-semibold">{d.date}</p>
                <p className="text-emerald-300">On time: {onTime}</p>
                <p className="text-amber-300">Late: {late}</p>
                <p className="text-sky-300">Leave: {leave} · Absent: {absent}</p>
              </div>
              <div className="flex w-full max-w-[28px] flex-col-reverse overflow-hidden rounded-t-md bg-slate-100" style={{ height: '168px' }}>
                <div style={{ height: `${hOnTime}%` }} className="w-full bg-emerald-500 transition-all" />
                <div style={{ height: `${hLate}%` }} className="w-full bg-amber-400 transition-all" />
                <div style={{ height: `${hLeave}%` }} className="w-full bg-sky-400 transition-all" />
                <div style={{ height: `${hAbsent}%` }} className="w-full bg-rose-400 transition-all" />
              </div>
              <span className="mt-2 text-[10px] font-medium text-slate-400">{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function WeeklyHoursChart({ records = [], targetHours = 8 }) {
  const recent = [...records]
    .filter((r) => r.check_in || r.working_minutes > 0)
    .slice(0, 10)
    .reverse();

  if (!recent.length) {
    return <p className="py-8 text-center text-xs text-slate-400">Check in and out to visualize daily working hours.</p>;
  }

  const maxHrs = Math.max(10, ...recent.map((r) => Number(r.working_minutes || 0) / 60));

  return (
    <div className="space-y-2">
      <div className="flex h-44 items-end gap-2.5 pt-2">
        {recent.map((r) => {
          const hrs = Number((Number(r.working_minutes || 0) / 60).toFixed(1));
          const pct = Math.min(100, Math.round((hrs / maxHrs) * 100));
          const metTarget = hrs >= targetHours;
          return (
            <div key={r.id || r.date} className="group relative flex flex-1 flex-col items-center justify-end h-full">
              <span className="mb-1 text-[10px] font-semibold text-slate-600">{hrs}h</span>
              <div className="flex w-full max-w-[30px] items-end rounded-t-lg bg-slate-100" style={{ height: '126px' }}>
                <div
                  className={`w-full rounded-t-lg transition-all ${
                    r.status === 'late'
                      ? 'bg-amber-400'
                      : metTarget
                        ? 'bg-indigo-600'
                        : 'bg-indigo-400'
                  }`}
                  style={{ height: `${Math.max(8, pct)}%` }}
                />
              </div>
              <span className="mt-1.5 text-[10px] text-slate-400">{r.date.slice(5)}</span>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-500">
        Daily target: <strong className="text-slate-700">{targetHours}h</strong> · Amber indicates late arrival day
      </p>
    </div>
  );
}

export function DepartmentBarChart({ departments = [] }) {
  if (!departments.length) {
    return <p className="py-8 text-center text-xs text-slate-400">No department metrics available.</p>;
  }

  return (
    <div className="space-y-3.5">
      {departments.map((d) => (
        <div key={d.id} className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                {d.code}
              </span>
              <span className="font-medium text-slate-800">{d.name}</span>
            </div>
            <div className="flex items-center gap-3 text-slate-500">
              <span>{d.headcount} staff</span>
              <span className="font-semibold text-slate-900">{d.attendance_rate}%</span>
            </div>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-500 transition-all duration-500"
              style={{ width: `${Math.max(4, d.attendance_rate)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

const LEAVE_COLORS = ['#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'];

export function LeaveDistributionChart({ distribution = [] }) {
  if (!distribution.length) {
    return <p className="py-8 text-center text-xs text-slate-400">No leave requests recorded.</p>;
  }

  const total = distribution.reduce((acc, item) => acc + Number(item.request_count || 0), 0) || 1;

  return (
    <div className="space-y-3">
      {distribution.map((item, idx) => {
        const pct = Math.round((Number(item.request_count || 0) / total) * 100);
        const color = LEAVE_COLORS[idx % LEAVE_COLORS.length];
        return (
          <div key={item.leave_type} className="flex items-center gap-3">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800">{item.leave_type}</span>
                <span className="text-slate-500">
                  {item.request_count} req ({item.total_days}d) · <strong className="text-slate-800">{pct}%</strong>
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
