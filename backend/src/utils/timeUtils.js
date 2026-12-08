/**
 * Time, date, and attendance metric utilities.
 */

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

export function formatLocalTime(date = new Date()) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

export function formatLocalDateTime(date = new Date()) {
  return `${formatLocalDate(date)} ${formatLocalTime(date)}`;
}

export function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return 0;
  const parts = hhmm.trim().split(':');
  const hours = Number(parts[0] || 0);
  const minutes = Number(parts[1] || 0);
  return hours * 60 + minutes;
}

export function extractTimeMinutes(timeOrDateTime) {
  if (!timeOrDateTime) return null;
  const str = String(timeOrDateTime).trim();
  const timePart = str.includes(' ') ? str.split(' ')[1] : str.includes('T') ? str.split('T')[1] : str;
  const [h, m] = timePart.split(':');
  return Number(h) * 60 + Number(m);
}

export function computeCheckInMetrics(checkInTime, settings) {
  const checkInMin = extractTimeMinutes(checkInTime);
  const startMin = parseTimeToMinutes(settings.start_time);
  const grace = Number(settings.grace_period_minutes || 0);

  if (checkInMin > startMin + grace) {
    return {
      is_late: 1,
      late_minutes: checkInMin - startMin,
      status: 'late',
    };
  }

  return {
    is_late: 0,
    late_minutes: 0,
    status: 'present',
  };
}

export function computeCheckOutMetrics(checkInTime, checkOutTime, settings, existingIsLate = 0) {
  const inMin = extractTimeMinutes(checkInTime);
  const outMin = extractTimeMinutes(checkOutTime);
  const endMin = parseTimeToMinutes(settings.end_time);
  const halfDayMin = Math.round(Number(settings.half_day_hours || 4.5) * 60);
  const fullDayMin = Math.round(Number(settings.full_day_hours || 8.0) * 60);

  const workingMinutes = Math.max(0, outMin - inMin);
  const overtimeMinutes = Math.max(0, workingMinutes - fullDayMin);

  let isEarlyDeparture = 0;
  let earlyLeaveMinutes = 0;
  if (outMin < endMin) {
    isEarlyDeparture = 1;
    earlyLeaveMinutes = endMin - outMin;
  }

  let status = existingIsLate ? 'late' : 'present';
  if (workingMinutes < halfDayMin) {
    status = 'half_day';
  }

  return {
    working_minutes: workingMinutes,
    overtime_minutes: overtimeMinutes,
    is_early_departure: isEarlyDeparture,
    early_leave_minutes: earlyLeaveMinutes,
    status,
  };
}

export function getIsoWeekday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay();
  return day === 0 ? 7 : day; // 1 = Mon .. 7 = Sun
}

export function enumerateDates(startDateStr, endDateStr) {
  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = endDateStr.split('-').map(Number);
  const current = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const dates = [];
  while (current <= end) {
    dates.push(formatLocalDate(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

export function countBusinessDays(startDateStr, endDateStr, workingDaysCsv = '1,2,3,4,5', holidaySet = new Set()) {
  const workingSet = new Set(
    String(workingDaysCsv)
      .split(',')
      .map((s) => Number(s.trim()))
      .filter(Boolean)
  );
  const dates = enumerateDates(startDateStr, endDateStr);
  const businessDates = dates.filter((d) => workingSet.has(getIsoWeekday(d)) && !holidaySet.has(d));
  return { count: businessDates.length, dates: businessDates };
}
