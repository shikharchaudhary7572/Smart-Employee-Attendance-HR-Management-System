import { useState } from 'react';
import { formatTime12, formatMinutes, getTodayDate } from '../utils/formatters.js';
import { StatusBadge } from './UI.jsx';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function MonthlyCalendar({ month, records = [], holidays = [], workingDays = '1,2,3,4,5' }) {
  const [selectedDay, setSelectedDay] = useState(null);
  const [year, mon] = month.split('-').map(Number);
  const firstDay = new Date(year, mon - 1, 1);
  const daysInMonth = new Date(year, mon, 0).getDate();

  // ISO weekday: Mon=1 .. Sun=7
  const startIsoDay = firstDay.getDay() === 0 ? 7 : firstDay.getDay();
  const leadingBlanks = startIsoDay - 1;

  const workingSet = new Set(
    String(workingDays)
      .split(',')
      .map((s) => Number(s.trim()))
      .filter(Boolean)
  );

  const recordMap = new Map(records.map((r) => [r.date, r]));
  const holidayMap = new Map(holidays.map((h) => [h.date, h]));
  const todayStr = getTodayDate();

  const cells = [];
  for (let i = 0; i < leadingBlanks; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${month}-${String(d).padStart(2, '0')}`;
    const dt = new Date(year, mon - 1, d);
    const isoDay = dt.getDay() === 0 ? 7 : dt.getDay();
    const record = recordMap.get(dateStr) || null;
    const holiday = holidayMap.get(dateStr) || null;
    const isWeekend = !workingSet.has(isoDay);
    cells.push({ day: d, dateStr, record, holiday, isWeekend, isToday: dateStr === todayStr });
  }

  const getCellStyle = (cell) => {
    if (cell.holiday) return 'border-violet-200 bg-violet-50/70 text-violet-900';
    if (cell.record) {
      if (cell.record.status === 'present') return 'border-emerald-200 bg-emerald-50/70 text-emerald-900';
      if (cell.record.status === 'late') return 'border-amber-200 bg-amber-50/70 text-amber-900';
      if (cell.record.status === 'half_day') return 'border-orange-200 bg-orange-50/70 text-orange-900';
      if (cell.record.status === 'on_leave') return 'border-sky-200 bg-sky-50/70 text-sky-900';
      if (cell.record.status === 'absent') return 'border-rose-200 bg-rose-50/70 text-rose-900';
    }
    if (cell.isWeekend) return 'border-slate-100 bg-slate-50 text-slate-400';
    return 'border-slate-200/80 bg-white text-slate-700';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Present</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Late</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Leave</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Absent</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-violet-500" /> Holiday</span>
      </div>

      <div className="grid grid-cols-7 gap-2">
        {WEEKDAYS.map((w) => (
          <div key={w} className="pb-1 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {w}
          </div>
        ))}
        {cells.map((cell, idx) =>
          cell === null ? (
            <div key={`blank-${idx}`} className="h-16 rounded-xl bg-transparent" />
          ) : (
            <button
              key={cell.dateStr}
              type="button"
              onClick={() => setSelectedDay(cell)}
              className={`relative flex h-16 flex-col items-start justify-between rounded-xl border p-2 text-left transition hover:ring-2 hover:ring-indigo-400/40 ${getCellStyle(
                cell
              )} ${cell.isToday ? 'ring-2 ring-indigo-600' : ''}`}
            >
              <span className="text-xs font-bold">{cell.day}</span>
              {cell.holiday ? (
                <span className="w-full truncate text-[10px] font-semibold text-violet-700">{cell.holiday.name}</span>
              ) : cell.record ? (
                <span className="w-full truncate text-[10px] font-medium">
                  {cell.record.check_in
                    ? formatTime12(cell.record.check_in)
                    : cell.record.status === 'on_leave'
                      ? 'Leave'
                      : 'Absent'}
                </span>
              ) : cell.isWeekend ? (
                <span className="text-[10px] text-slate-400">Off</span>
              ) : null}
            </button>
          )
        )}
      </div>

      {selectedDay && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-display text-sm font-bold text-slate-900">{selectedDay.dateStr}</p>
              {selectedDay.holiday && (
                <p className="mt-0.5 font-medium text-violet-700">
                  Holiday: {selectedDay.holiday.name} ({selectedDay.holiday.type})
                </p>
              )}
            </div>
            {selectedDay.record && <StatusBadge value={selectedDay.record.status} />}
          </div>
          {selectedDay.record ? (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <p className="text-slate-400">Check In</p>
                <p className="font-semibold text-slate-800">{formatTime12(selectedDay.record.check_in)}</p>
              </div>
              <div>
                <p className="text-slate-400">Check Out</p>
                <p className="font-semibold text-slate-800">{formatTime12(selectedDay.record.check_out)}</p>
              </div>
              <div>
                <p className="text-slate-400">Working Hours</p>
                <p className="font-semibold text-slate-800">{formatMinutes(selectedDay.record.working_minutes)}</p>
              </div>
              <div>
                <p className="text-slate-400">Late / Early</p>
                <p className="font-semibold text-slate-800">
                  {selectedDay.record.is_late ? `${selectedDay.record.late_minutes}m late` : 'On time'}
                  {selectedDay.record.is_early_departure ? ` · ${selectedDay.record.early_leave_minutes}m early` : ''}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-slate-500">
              {selectedDay.isWeekend ? 'Scheduled weekend off.' : 'No attendance log recorded for this date.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
