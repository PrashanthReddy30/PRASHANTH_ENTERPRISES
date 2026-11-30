import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Users,
  Calendar as CalendarIcon,
  Info
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const COMPANY_HOLIDAYS = {
  '2026-01-01': "New Year's Day",
  '2026-01-15': 'Makar Sankranti / Pongal',
  '2026-01-26': 'Republic Day',
  '2026-02-16': 'Maha Shivratri',
  '2026-03-04': 'Holi',
  '2026-04-03': 'Good Friday',
  '2026-04-21': 'Eid-ul-Fitr',
  '2026-08-15': 'Independence Day',
  '2026-09-14': 'Ganesh Chaturthi',
  '2026-10-02': 'Mahatma Gandhi Jayanti',
  '2026-10-20': 'Dussehra',
  '2026-11-25': 'Guru Nanak Jayanti',
  '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day 2027"
};

const AVATAR_COLORS = [
  'bg-blue-600 text-white',
  'bg-indigo-600 text-white',
  'bg-teal-600 text-white',
  'bg-emerald-600 text-white',
  'bg-amber-600 text-white',
  'bg-rose-600 text-white',
  'bg-violet-600 text-white'
];

function getLocalYMD(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDayMonth(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PE';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getColorClass(seed = '') {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function getLeaveCode(req) {
  if (req?.leaveTypeCode) return req.leaveTypeCode;
  const lt = String(req?.leaveType || '').toLowerCase();
  if (lt.includes('sick')) return 'SL';
  if (lt.includes('casual')) return 'CL';
  if (lt.includes('privilege') || lt.includes('earned')) return 'PL';
  if (lt.includes('maternity')) return 'ML';
  if (lt.includes('paternity')) return 'PTL';
  if (lt.includes('comp')) return 'CO';
  return 'LV';
}

function EmployeeAvatar({ emp, sizeClass = 'h-10 w-10 text-xs' }) {
  const [imgError, setImgError] = useState(false);
  const initials = getInitials(emp?.name);
  const colorClass = getColorClass(emp?.id || emp?.name || '');

  if (emp?.avatar && !imgError) {
    return (
      <img
        src={emp.avatar}
        alt={emp.name || 'Employee'}
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${colorClass} rounded-full flex items-center justify-center font-bold shrink-0 border border-white/60 shadow-2xs`}
    >
      {initials}
    </div>
  );
}

export function MyTeam() {
  const { storeData, currentUser, permissions } = useAuth();

  const todayDate = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => getLocalYMD(todayDate), [todayDate]);

  const [calendarMonth, setCalendarMonth] = useState(() => ({
    year: todayDate.getFullYear(),
    month: todayDate.getMonth()
  }));
  const [showAllNotIn, setShowAllNotIn] = useState(false);
  const [selectedLeaveTooltip, setSelectedLeaveTooltip] = useState(null);

  const employees = storeData?.employees || [];
  const attendance = storeData?.attendance || [];
  const leaveRequests = storeData?.leaveRequests || [];

  // Resolve active user's team / peers from live Firestore data
  const peers = useMemo(() => {
    const activeEmployees = employees.filter(
      (e) => e && e.status !== 'Terminated' && e.status !== 'Exited' && e.status !== 'Inactive'
    );
    const others = activeEmployees.filter((e) => e.id !== currentUser?.id);

    const roleTier =
      currentUser?.id === 'PE000'
        ? 'Global Admin'
        : currentUser?.roleTier || currentUser?.systemRole || 'Employee';

    if (permissions?.isGlobalAdmin || roleTier === 'Global Admin' || roleTier === 'Central HR') {
      return others;
    }

    const scoped = others.filter(
      (e) =>
        (currentUser?.id && e.managerId === currentUser.id) ||
        (currentUser?.department && e.department === currentUser.department) ||
        (currentUser?.branch && e.branch === currentUser.branch)
    );

    return scoped.length > 0 ? scoped : others;
  }, [employees, currentUser, permissions]);

  // All Approved leaves
  const approvedLeaves = useMemo(
    () => leaveRequests.filter((r) => r.status === 'Approved'),
    [leaveRequests]
  );

  // Map today's attendance by employeeId
  const todayAttendanceMap = useMemo(() => {
    const map = new Map();
    attendance.forEach((rec) => {
      if (rec.date === todayStr && rec.employeeId) {
        map.set(rec.employeeId, rec);
      }
    });
    return map;
  }, [attendance, todayStr]);

  const getAttForEmp = (emp) =>
    todayAttendanceMap.get(emp.id) || todayAttendanceMap.get(emp.employeeId) || null;

  const getApprovedLeaveOnDate = (emp, ymd) =>
    approvedLeaves.find(
      (r) =>
        (r.employeeId === emp.id || r.employeeId === emp.employeeId) &&
        r.fromDate <= ymd &&
        ymd <= r.toDate
    ) || null;

  // 1. Who is on leave today
  const onLeaveToday = useMemo(() => {
    return peers
      .map((emp) => {
        const leave = getApprovedLeaveOnDate(emp, todayStr);
        return leave ? { emp, leave } : null;
      })
      .filter(Boolean);
  }, [peers, approvedLeaves, todayStr]);

  // 2. Not in yet today (excluding those on leave today)
  const notInYetToday = useMemo(() => {
    return peers.filter((emp) => {
      const onLeave = getApprovedLeaveOnDate(emp, todayStr);
      if (onLeave) return false;
      const att = getAttForEmp(emp);
      return !att || !att.firstIn || att.firstIn === '-';
    });
  }, [peers, approvedLeaves, todayAttendanceMap, todayStr]);

  // 3. 4 Attendance KPI counts for today
  const kpiCounts = useMemo(() => {
    let onTime = 0;
    let late = 0;
    let wfhOrOnDuty = 0;
    let remoteClockIn = 0;

    peers.forEach((emp) => {
      const onLeave = getApprovedLeaveOnDate(emp, todayStr);
      if (onLeave) return;
      const att = getAttForEmp(emp);
      if (!att || !att.firstIn || att.firstIn === '-') return;

      const statusLower = String(att.status || '').toLowerCase();
      const modeLower = String(att.mode || '').toLowerCase();
      const terminalLower = String(att.terminal || '').toLowerCase();

      if (att.isLate === true || statusLower.includes('late')) {
        late += 1;
      } else {
        onTime += 1;
      }

      if (
        modeLower.includes('wfh') ||
        modeLower.includes('work from home') ||
        modeLower.includes('on duty') ||
        statusLower.includes('wfh') ||
        statusLower.includes('work from home') ||
        statusLower.includes('on duty')
      ) {
        wfhOrOnDuty += 1;
      }

      if (
        modeLower.includes('remote') ||
        modeLower.includes('web') ||
        modeLower.includes('mobile') ||
        modeLower.includes('gps') ||
        terminalLower.includes('remote') ||
        terminalLower.includes('web') ||
        terminalLower.includes('mobile')
      ) {
        remoteClockIn += 1;
      }
    });

    return { onTime, late, wfhOrOnDuty, remoteClockIn };
  }, [peers, approvedLeaves, todayAttendanceMap, todayStr]);

  // 4. Calendar days for active month
  const calendarDays = useMemo(() => {
    const { year, month } = calendarMonth;
    const totalDays = new Date(year, month + 1, 0).getDate();
    const weekdayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    const days = [];
    for (let d = 1; d <= totalDays; d++) {
      const dt = new Date(year, month, d);
      const ymd = getLocalYMD(dt);
      const dow = dt.getDay();
      days.push({
        day: d,
        ymd,
        weekday: weekdayNames[dow],
        isWeekend: dow === 0 || dow === 6,
        holidayName: COMPANY_HOLIDAYS[ymd] || null
      });
    }
    return days;
  }, [calendarMonth]);

  const monthLabel = useMemo(() => {
    const dt = new Date(calendarMonth.year, calendarMonth.month, 1);
    return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }, [calendarMonth]);

  const shiftMonth = (delta) => {
    setSelectedLeaveTooltip(null);
    setCalendarMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const visibleNotIn = showAllNotIn ? notInYetToday : notInYetToday.slice(0, 5);
  const extraNotInCount = Math.max(0, notInYetToday.length - 5);

  return (
    <div className="space-y-6 animate-fade-in overflow-x-hidden">
      {/* Header & SUMMARY Active Tab */}
      <div className="rounded-2xl border border-slate-200 bg-white px-5 pt-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
              <Users className="h-5 w-5 text-blue-600" />
              <span>Team</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Live leave tracking, daily attendance summary, team calendar &amp; peer directory
            </p>
          </div>
          <span className="inline-flex items-center self-start sm:self-auto rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 border border-blue-200">
            {formatDayMonth(todayStr)} {todayDate.getFullYear()} • Live Sync
          </span>
        </div>

        {/* SUMMARY Active Tab */}
        <div className="flex items-center gap-6 border-t border-slate-100 pt-1">
          <button
            type="button"
            className="relative py-2.5 text-xs font-bold tracking-wider text-blue-700 uppercase border-b-2 border-blue-600"
          >
            SUMMARY
          </button>
        </div>
      </div>

      {/* Top Row: 2 Live Status Cards (Side-by-Side) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left Card: Who is on leave today */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-800">Who is on leave today</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              {onLeaveToday.length}
            </span>
          </div>

          {onLeaveToday.length === 0 ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50/80 px-4 py-3.5 text-xs font-medium text-amber-800">
              No employee is on leave today.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {onLeaveToday.map(({ emp, leave }) => (
                <div
                  key={leave.id || emp.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <EmployeeAvatar emp={emp} sizeClass="h-9 w-9 text-xs" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{emp.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{emp.role || emp.department}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                      {getLeaveCode(leave)}
                    </span>
                    <span className="text-[11px] font-medium text-slate-600 whitespace-nowrap">
                      {formatDayMonth(leave.fromDate)} - {formatDayMonth(leave.toDate)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Card: Not in yet today */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-800">Not in yet today</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              {notInYetToday.length}
            </span>
          </div>

          {notInYetToday.length === 0 ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 text-xs font-medium text-emerald-700">
              All active team members have clocked in today.
            </div>
          ) : (
            <div className="flex flex-wrap items-start gap-4">
              {visibleNotIn.map((emp) => {
                const firstName = String(emp.name || '').trim().split(/\s+/)[0] || emp.name;
                return (
                  <div key={emp.id} className="flex flex-col items-center w-14 text-center">
                    <EmployeeAvatar emp={emp} sizeClass="h-10 w-10 text-xs" />
                    <span className="mt-1.5 text-[11px] font-medium text-slate-700 truncate w-full">
                      {firstName}
                    </span>
                  </div>
                );
              })}

              {extraNotInCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllNotIn((prev) => !prev)}
                  className="flex flex-col items-center justify-center w-14 text-center group cursor-pointer"
                >
                  <div className="h-10 w-10 rounded-full bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center text-xs font-bold group-hover:bg-blue-100 transition-colors">
                    {showAllNotIn ? 'Less' : `+${extraNotInCount}`}
                  </div>
                  <span className="mt-1.5 text-[11px] font-medium text-blue-600">
                    {showAllNotIn ? 'Collapse' : 'more'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Second Row: 4 Attendance KPI Cards (Colored Left Accent Borders) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 border-l-4 border-l-teal-500 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Employees On Time today</p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{kpiCounts.onTime}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 border-l-4 border-l-pink-500 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Late Arrivals today</p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{kpiCounts.late}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 border-l-4 border-l-emerald-500 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Work from Home / On Duty today</p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{kpiCounts.wfhOrOnDuty}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 border-l-4 border-l-amber-400 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Remote Clock-ins today</p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{kpiCounts.remoteClockIn}</p>
        </div>
      </div>

      {/* Third Section: Interactive Team Calendar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-blue-600" />
              <span>Team calendar</span>
            </h2>
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-1 py-0.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="p-1 rounded hover:bg-white text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2.5 text-xs font-bold text-slate-800 min-w-[82px] text-center">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="p-1 rounded hover:bg-white text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Compact Color Legend */}
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600 inline-block" />
              On Leave
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-300 border border-amber-400 inline-block" />
              Weekend
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 inline-block" />
              Holiday
            </span>
          </div>
        </div>

        {/* Selected Leave Tap Info Bar (mobile-friendly + clear feedback) */}
        {selectedLeaveTooltip && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="h-4 w-4 shrink-0 text-blue-600" />
              <span className="font-medium truncate">{selectedLeaveTooltip}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedLeaveTooltip(null)}
              className="text-[11px] font-bold text-blue-700 hover:underline shrink-0 cursor-pointer"
            >
              Close
            </button>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="sticky left-0 z-20 bg-slate-50 min-w-[175px] max-w-[190px] px-3 py-2 text-[11px] font-bold text-slate-600 border-r border-slate-200">
                  Employee
                </th>
                {calendarDays.map((d) => (
                  <th
                    key={d.ymd}
                    title={d.holidayName || undefined}
                    className={`min-w-[32px] px-1 py-1.5 text-center border-r border-slate-100 last:border-r-0 ${
                      d.holidayName
                        ? 'bg-emerald-100/90 text-emerald-800'
                        : d.isWeekend
                        ? 'bg-amber-100/80 text-amber-800'
                        : d.ymd === todayStr
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-600'
                    }`}
                  >
                    <div className="text-[10px] font-semibold leading-none">{d.weekday}</div>
                    <div className="text-[11px] font-bold mt-1 leading-none">{d.day}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {peers.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50/70">
                  <td className="sticky left-0 z-10 bg-white px-3 py-2 border-r border-slate-200">
                    <div className="flex items-center gap-2 min-w-0">
                      <EmployeeAvatar emp={emp} sizeClass="h-6 w-6 text-[10px]" />
                      <span className="text-xs font-semibold text-slate-800 truncate">
                        {emp.name}
                      </span>
                    </div>
                  </td>

                  {calendarDays.map((d) => {
                    const leave = getApprovedLeaveOnDate(emp, d.ymd);
                    const isStart = leave && leave.fromDate === d.ymd;
                    const isEnd = leave && leave.toDate === d.ymd;
                    const tooltipText = leave
                      ? `${emp.name} — On ${leave.leaveType || getLeaveCode(leave)} (${formatDayMonth(leave.fromDate)} to ${formatDayMonth(leave.toDate)})`
                      : d.holidayName
                      ? `Holiday: ${d.holidayName}`
                      : undefined;

                    let pillRounded = 'rounded-none';
                    if (isStart && isEnd) pillRounded = 'rounded-full';
                    else if (isStart) pillRounded = 'rounded-l-full';
                    else if (isEnd) pillRounded = 'rounded-r-full';

                    return (
                      <td
                        key={d.ymd}
                        title={tooltipText}
                        onClick={() => {
                          if (leave) setSelectedLeaveTooltip(tooltipText);
                        }}
                        className={`p-0 h-9 text-center border-r border-slate-100 last:border-r-0 relative group ${
                          d.holidayName
                            ? 'bg-emerald-50/90'
                            : d.isWeekend
                            ? 'bg-amber-50/80'
                            : d.ymd === todayStr
                            ? 'bg-blue-50/40'
                            : ''
                        } ${leave ? 'cursor-pointer' : ''}`}
                      >
                        {leave && (
                          <div className="flex items-center justify-center h-full w-full">
                            <div
                              className={`h-6 w-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shadow-2xs ${pillRounded}`}
                            >
                              {isStart || d.day === 1 ? getLeaveCode(leave) : ''}
                            </div>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Section: Peers (X) / Team Members Details Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Peers ({peers.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {peers.map((emp) => {
            const onLeave = getApprovedLeaveOnDate(emp, todayStr);
            const att = getAttForEmp(emp);
            const isClockedIn = Boolean(att && att.firstIn && att.firstIn !== '-');

            let badgeLabel = 'OUT';
            let badgeClass = 'bg-rose-50 text-rose-600 border-rose-200';

            if (onLeave) {
              badgeLabel = 'ON LEAVE';
              badgeClass = 'bg-blue-50 text-blue-700 border-blue-200';
            } else if (isClockedIn) {
              badgeLabel = 'IN';
              badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
            }

            return (
              <div
                key={emp.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:shadow-sm transition-shadow flex items-start gap-4"
              >
                {/* Left: Large Circular Profile Photo */}
                <EmployeeAvatar emp={emp} sizeClass="h-14 w-14 text-base" />

                {/* Right: Header + Body Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">
                        {emp.name}
                      </h3>
                      <p className="text-xs font-medium text-slate-500 truncate">
                        {emp.role || 'Team Member'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${badgeClass}`}
                    >
                      {badgeLabel}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <p className="truncate">
                      <span className="font-semibold text-slate-700">Location :</span>{' '}
                      {emp.branch || 'N/A'}
                    </p>
                    <p className="truncate">
                      <span className="font-semibold text-slate-700">Department :</span>{' '}
                      {emp.department || 'N/A'}
                    </p>
                    <p className="truncate">
                      <span className="font-semibold text-slate-700">Email :</span>{' '}
                      {emp.email || 'N/A'}
                    </p>
                    <p className="truncate">
                      <span className="font-semibold text-slate-700">Mobile :</span>{' '}
                      {emp.phone || 'N/A'}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default MyTeam;
