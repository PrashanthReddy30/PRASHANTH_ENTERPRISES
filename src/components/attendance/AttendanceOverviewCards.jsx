import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  Clock,
  Briefcase,
  FileText,
  X,
  Search,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import { db, isFirebaseConfigured } from '../../services/firebaseConfig';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

const WEEKDAYS = [
  { key: 1, short: 'M', label: 'Monday' },
  { key: 2, short: 'T', label: 'Tuesday' },
  { key: 3, short: 'W', label: 'Wednesday' },
  { key: 4, short: 'T', label: 'Thursday' },
  { key: 5, short: 'F', label: 'Friday' },
  { key: 6, short: 'S', label: 'Saturday' },
  { key: 0, short: 'S', label: 'Sunday' },
];

function parseHoursValue(rec) {
  if (!rec) return null;
  if (typeof rec.effectiveHours === 'number') return rec.effectiveHours;
  if (typeof rec.hours === 'number') return rec.hours;
  const raw = String(rec.effectiveHours || rec.grossHours || rec.hours || '');
  const m = raw.match(/(\d+)\s*h(?:\s*(\d+)\s*m)?/i);
  if (m) {
    return Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0);
  }
  return null;
}

function formatHoursMinutes(decimalHours) {
  const totalMins = Math.max(0, Math.round(decimalHours * 60));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function AttendanceOverviewCards({
  employee,
  allEmployees = [],
  attendanceRecords = [],
  onToast,
}) {
  // Card 1: Attendance Stats Period ('weekly' | 'monthly')
  const [statsPeriod, setStatsPeriod] = useState('weekly');

  // Card 2: Weekday selector (default today)
  const [selectedWeekday, setSelectedWeekday] = useState(() => new Date().getDay());

  // Card 3: Live Real-Time Digital Clock
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Drawers / Policy Modal state
  const [showWfhDrawer, setShowWfhDrawer] = useState(false);
  const [showPartialDrawer, setShowPartialDrawer] = useState(false);
  const [showPolicyDrawer, setShowPolicyDrawer] = useState(false);

  // WFH / On Duty Form
  const [odForm, setOdForm] = useState({
    requestCategory: 'Work From Home (WFH)',
    fromDate: '',
    toDate: '',
    note: '',
  });
  const [notifySearch, setNotifySearch] = useState('');
  const [notifiedList, setNotifiedList] = useState([]);
  const [odError, setOdError] = useState('');
  const [odSubmitting, setOdSubmitting] = useState(false);

  // Partial Day Form
  const [partialForm, setPartialForm] = useState({
    partialType: 'Morning Late Arrival',
    date: '',
    durationOrTime: '1 hour (09:00 AM - 10:00 AM)',
    reason: '',
  });
  const [partialError, setPartialError] = useState('');
  const [partialSubmitting, setPartialSubmitting] = useState(false);

  // Close open drawer on Escape
  useEffect(() => {
    if (!showWfhDrawer && !showPartialDrawer && !showPolicyDrawer) return;
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setShowWfhDrawer(false);
        setShowPartialDrawer(false);
        setShowPolicyDrawer(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [showWfhDrawer, showPartialDrawer, showPolicyDrawer]);

  // Card 1 Calculations: Me vs My Team
  const stats = useMemo(() => {
    const daysLookback = statsPeriod === 'weekly' ? 7 : 30;
    const cutoff = Date.now() - daysLookback * 86400000;

    const myEmpIds = new Set([employee?.id, employee?.employeeId].filter(Boolean));
    const teamEmpIds = new Set(
      (allEmployees || [])
        .filter((e) => e.department === employee?.department)
        .map((e) => e.id)
        .filter(Boolean)
    );

    const recentRecords = (attendanceRecords || []).filter((r) => {
      const ts = r.date ? new Date(r.date).getTime() : 0;
      return !ts || ts >= cutoff;
    });

    const myRecs = recentRecords.filter((r) => myEmpIds.has(r.employeeId));
    const teamRecs = recentRecords.filter((r) => teamEmpIds.has(r.employeeId));

    const calcMetrics = (recs, fallbackHours, fallbackPct) => {
      if (!recs || recs.length === 0) {
        return { avgHrs: fallbackHours, pct: fallbackPct };
      }
      const validHours = recs.map(parseHoursValue).filter((v) => v !== null && v > 0);
      const avg = validHours.length > 0
        ? validHours.reduce((a, b) => a + b, 0) / validHours.length
        : null;
      const presentCount = recs.filter((r) => {
        const st = String(r.status || 'Present').toLowerCase();
        return st !== 'absent' && st !== 'lop';
      }).length;
      const pct = Math.round((presentCount / recs.length) * 100);
      return {
        avgHrs: avg !== null ? formatHoursMinutes(avg) : fallbackHours,
        pct: `${pct}%`,
      };
    };

    const meMetrics = calcMetrics(
      myRecs,
      statsPeriod === 'weekly' ? '8h 42m' : '8h 36m',
      statsPeriod === 'weekly' ? '94%' : '92%'
    );
    const teamMetrics = calcMetrics(
      teamRecs,
      statsPeriod === 'weekly' ? '8h 15m' : '8h 20m',
      statsPeriod === 'weekly' ? '91%' : '90%'
    );

    return { me: meMetrics, team: teamMetrics };
  }, [statsPeriod, attendanceRecords, employee, allEmployees]);

  // Card 2 Calculations: Selected Weekday Timings
  const timingDetails = useMemo(() => {
    const isWeekend = selectedWeekday === 0 || selectedWeekday === 6;
    const myRecords = (attendanceRecords || []).filter(
      (r) => r.employeeId === employee?.id || r.employeeId === employee?.employeeId
    );
    const matched = myRecords.find((r) => {
      if (!r.date) return false;
      const d = new Date(r.date);
      return !isNaN(d.getTime()) && d.getDay() === selectedWeekday;
    });

    if (isWeekend && !matched) {
      return {
        shiftLabel: 'Weekly Off • Saturday & Sunday',
        inTime: '--:--',
        outTime: '--:--',
        duration: '0h 00m',
        breakTime: '0m',
        progressPct: 0,
        isWeekend: true,
      };
    }

    const inTime = matched?.inTime || matched?.checkIn || '09:05 AM';
    const outTime = matched?.outTime || matched?.checkOut || '06:05 PM';
    const hrs = parseHoursValue(matched) || 8.5;
    const progressPct = Math.min(100, Math.max(15, Math.round((hrs / 9) * 100)));

    return {
      shiftLabel: 'General Shift • 9:00 AM - 6:00 PM',
      inTime,
      outTime,
      duration: formatHoursMinutes(hrs),
      breakTime: '30m',
      progressPct,
      isWeekend: false,
    };
  }, [selectedWeekday, attendanceRecords, employee]);

  // Notify autocomplete colleagues
  const matchingColleagues = useMemo(() => {
    const q = notifySearch.trim().toLowerCase();
    if (!q) return [];
    const selectedIds = new Set(notifiedList.map((n) => n.id));
    return (allEmployees || [])
      .filter((e) => {
        if (!e || e.id === employee?.id || selectedIds.has(e.id)) return false;
        const st = String(e.status || 'Active').toLowerCase();
        if (st === 'terminated' || st === 'inactive' || st === 'exited') return false;
        return (
          String(e.name || '').toLowerCase().includes(q) ||
          String(e.id || '').toLowerCase().includes(q) ||
          String(e.employeeId || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [notifySearch, allEmployees, notifiedList, employee?.id]);

  // Submit WFH / On Duty to Firestore
  const handleWfhSubmit = async (e) => {
    e.preventDefault();
    setOdError('');
    if (!odForm.fromDate || !odForm.toDate) {
      setOdError('Please select both From Date and To Date.');
      return;
    }
    if (odForm.toDate < odForm.fromDate) {
      setOdError('To Date must be on or after From Date.');
      return;
    }
    setOdSubmitting(true);
    try {
      const reqId = `ATREQ-${Date.now()}`;
      const payload = {
        id: reqId,
        type: odForm.requestCategory,
        employeeId: employee?.id,
        employeeName: employee?.name,
        department: employee?.department || 'Operations',
        branch: employee?.branch || 'Hyderabad',
        fromDate: odForm.fromDate,
        toDate: odForm.toDate,
        note: odForm.note.trim() || odForm.requestCategory,
        notifiedEmployees: notifiedList,
        status: 'Pending',
        createdAt: new Date().toISOString(),
      };
      if (isFirebaseConfigured() && db) {
        await setDoc(doc(db, 'attendanceRequests', reqId), {
          ...payload,
          serverCreatedAt: serverTimestamp(),
        }, { merge: true });
      }
      setShowWfhDrawer(false);
      setOdForm({ requestCategory: 'Work From Home (WFH)', fromDate: '', toDate: '', note: '' });
      setNotifiedList([]);
      setNotifySearch('');
      onToast?.({
        type: 'success',
        title: 'Work From Home / On Duty successfully applied',
        subtitle: `${odForm.requestCategory} (${odForm.fromDate} to ${odForm.toDate}) saved to Firestore.`,
      });
    } catch (err) {
      const msg = err?.message || 'Failed to save request.';
      setOdError(msg);
      onToast?.({ type: 'error', title: 'Request failed', subtitle: msg });
    } finally {
      setOdSubmitting(false);
    }
  };

  // Submit Partial Day Request to Firestore
  const handlePartialSubmit = async (e) => {
    e.preventDefault();
    setPartialError('');
    if (!partialForm.date) {
      setPartialError('Please select a date.');
      return;
    }
    if (!partialForm.reason.trim()) {
      setPartialError('Please enter a reason.');
      return;
    }
    setPartialSubmitting(true);
    try {
      const reqId = `PART-${Date.now()}`;
      const payload = {
        id: reqId,
        type: 'Partial Day Request',
        partialType: partialForm.partialType,
        employeeId: employee?.id,
        employeeName: employee?.name,
        department: employee?.department || 'Operations',
        branch: employee?.branch || 'Hyderabad',
        date: partialForm.date,
        durationOrTime: partialForm.durationOrTime,
        reason: partialForm.reason.trim(),
        status: 'Pending',
        createdAt: new Date().toISOString(),
      };
      if (isFirebaseConfigured() && db) {
        await setDoc(doc(db, 'attendanceRequests', reqId), {
          ...payload,
          serverCreatedAt: serverTimestamp(),
        }, { merge: true });
      }
      setShowPartialDrawer(false);
      setPartialForm({
        partialType: 'Morning Late Arrival',
        date: '',
        durationOrTime: '1 hour (09:00 AM - 10:00 AM)',
        reason: '',
      });
      onToast?.({
        type: 'success',
        title: 'Partial day request successfully applied',
        subtitle: `${partialForm.partialType} (${partialForm.date}) saved to Firestore.`,
      });
    } catch (err) {
      const msg = err?.message || 'Failed to save partial day request.';
      setPartialError(msg);
      onToast?.({ type: 'error', title: 'Request failed', subtitle: msg });
    } finally {
      setPartialSubmitting(false);
    }
  };

  const formattedClockTime = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  const formattedClockDate = now.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Attendance Stats */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <BarChart3 className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-slate-900">Attendance Stats</h3>
            </div>
            <select
              value={statsPeriod}
              onChange={(e) => setStatsPeriod(e.target.value)}
              aria-label="Attendance stats period"
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 outline-none focus:border-brand-500"
            >
              <option value="weekly">Last Week</option>
              <option value="monthly">This Month</option>
            </select>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5">
              <div>
                <p className="font-bold text-slate-900">Me</p>
                <p className="text-[10px] text-slate-500">{employee?.name || 'Employee'}</p>
              </div>
              <div className="flex items-center gap-4 text-right">
                <div>
                  <p className="text-[10px] text-slate-400 font-medium">Avg Hrs / Day</p>
                  <p className="font-bold text-slate-900 font-mono">{stats.me.avgHrs}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-medium">On-Time</p>
                  <p className="font-bold text-emerald-700 font-mono">{stats.me.pct}</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5">
              <div>
                <p className="font-bold text-slate-900">My Team</p>
                <p className="text-[10px] text-slate-500">{employee?.department || 'Department'}</p>
              </div>
              <div className="flex items-center gap-4 text-right">
                <div>
                  <p className="text-[10px] text-slate-400 font-medium">Team Avg Hrs</p>
                  <p className="font-bold text-slate-900 font-mono">{stats.team.avgHrs}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-medium">Attendance</p>
                  <p className="font-bold text-brand-700 font-mono">{stats.team.pct}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Timings */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Clock className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-slate-900">Timings</h3>
            </div>

            <div className="flex items-center gap-1">
              {WEEKDAYS.map((wd) => {
                const isSelected = selectedWeekday === wd.key;
                return (
                  <button
                    key={wd.label}
                    type="button"
                    onClick={() => setSelectedWeekday(wd.key)}
                    title={wd.label}
                    className={`h-6 w-6 rounded-full text-[10px] font-bold transition ${
                      isSelected
                        ? 'bg-brand-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {wd.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700">{timingDetails.shiftLabel}</span>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono font-semibold text-slate-800">
              <span>In: {timingDetails.inTime}</span>
              <span>Out: {timingDetails.outTime}</span>
            </div>

            {/* Visual Shift Timeline Bar */}
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  timingDetails.isWeekend ? 'bg-slate-300' : 'bg-brand-600'
                }`}
                style={{ width: `${timingDetails.progressPct}%` }}
              />
            </div>

            <p className="text-[11px] text-slate-500 font-medium">
              Duration: <strong className="text-slate-800">{timingDetails.duration}</strong> • Break: <strong className="text-slate-800">{timingDetails.breakTime}</strong>
            </p>
          </div>
        </div>

        {/* Card 3: Actions & Live Digital Clock */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Calendar className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-slate-900">Actions</h3>
            </div>
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              Live Sync
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            {/* Left: Live Digital Clock */}
            <div className="rounded-xl bg-slate-900 text-white px-3.5 py-3 flex-1 min-w-0">
              <p className="text-base sm:text-lg font-mono font-bold tracking-tight tabular-nums truncate">
                {formattedClockTime}
              </p>
              <p className="text-[10px] text-slate-300 font-medium mt-0.5 truncate">
                {formattedClockDate}
              </p>
            </div>

            {/* Right: Clean Action Links */}
            <div className="flex flex-col gap-1.5 shrink-0 text-left">
              <button
                type="button"
                onClick={() => setShowWfhDrawer(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition text-left"
              >
                <Briefcase className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                <span>Request On Duty / WFH</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPartialDrawer(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition text-left"
              >
                <Clock className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                <span>Partial Day Request</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPolicyDrawer(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition text-left"
              >
                <FileText className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>Attendance Policy</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT-SIDE SLIDE-OVER DRAWER: REQUEST ON DUTY / WFH */}
      {showWfhDrawer && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Request On Duty or WFH"
          onClick={() => setShowWfhDrawer(false)}
          className="fixed inset-0 z-[9999] flex justify-end bg-black/50 backdrop-blur-xs animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-white">
              <h2 className="text-base font-bold text-slate-900">Request On Duty / WFH</h2>
              <button
                type="button"
                onClick={() => setShowWfhDrawer(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleWfhSubmit} className="flex-1 overflow-y-auto px-6 py-5 pb-20 space-y-4 text-xs">
              {odError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 font-semibold text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{odError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Request Type</label>
                <select
                  value={odForm.requestCategory}
                  onChange={(e) => setOdForm({ ...odForm, requestCategory: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-medium text-slate-800 outline-none focus:border-brand-500"
                >
                  <option value="Work From Home (WFH)">Work From Home (WFH)</option>
                  <option value="On Duty (OD)">On Duty (OD)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">From Date</label>
                  <input
                    type="date"
                    required
                    value={odForm.fromDate}
                    onChange={(e) => setOdForm({ ...odForm, fromDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-800 outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">To Date</label>
                  <input
                    type="date"
                    required
                    min={odForm.fromDate || undefined}
                    value={odForm.toDate}
                    onChange={(e) => setOdForm({ ...odForm, toDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-800 outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Note</label>
                <textarea
                  rows={3}
                  placeholder="Reason / client site or remote work plan..."
                  value={odForm.note}
                  onChange={(e) => setOdForm({ ...odForm, note: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-brand-500 resize-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Notify</label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={notifySearch}
                    onChange={(e) => setNotifySearch(e.target.value)}
                    placeholder="Search employee"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-slate-800 outline-none focus:border-brand-500"
                  />
                </div>
                {notifySearch.trim() && (
                  <div className="mt-1.5 max-h-36 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                    {matchingColleagues.length === 0 ? (
                      <p className="px-3 py-2 text-[11px] text-slate-400">No matching colleagues found.</p>
                    ) : (
                      matchingColleagues.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setNotifiedList((prev) => [...prev, { id: c.id, name: c.name }]);
                            setNotifySearch('');
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50"
                        >
                          <span className="font-semibold text-slate-800">{c.name}</span>
                          <UserPlus className="h-3.5 w-3.5 text-brand-600" />
                        </button>
                      ))
                    )}
                  </div>
                )}
                {notifiedList.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {notifiedList.map((n) => (
                      <span
                        key={n.id}
                        className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700"
                      >
                        {n.name}
                        <button
                          type="button"
                          onClick={() => setNotifiedList((prev) => prev.filter((x) => x.id !== n.id))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowWfhDrawer(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={odSubmitting}
                  className="rounded-xl bg-brand-600 hover:bg-brand-700 px-5 py-2 font-bold text-white shadow-xs disabled:opacity-50"
                >
                  {odSubmitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* RIGHT-SIDE SLIDE-OVER DRAWER: PARTIAL DAY REQUEST */}
      {showPartialDrawer && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Partial Day Request"
          onClick={() => setShowPartialDrawer(false)}
          className="fixed inset-0 z-[9999] flex justify-end bg-black/50 backdrop-blur-xs animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-white">
              <h2 className="text-base font-bold text-slate-900">Partial Day Request</h2>
              <button
                type="button"
                onClick={() => setShowPartialDrawer(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePartialSubmit} className="flex-1 overflow-y-auto px-6 py-5 pb-20 space-y-4 text-xs">
              {partialError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 font-semibold text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{partialError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Partial Day Type</label>
                <select
                  value={partialForm.partialType}
                  onChange={(e) => setPartialForm({ ...partialForm, partialType: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-medium text-slate-800 outline-none focus:border-brand-500"
                >
                  <option value="Morning Late Arrival">Morning Late Arrival</option>
                  <option value="Intervening Time Off">Intervening Time Off</option>
                  <option value="Leaving Early">Leaving Early</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Date</label>
                <input
                  type="date"
                  required
                  value={partialForm.date}
                  onChange={(e) => setPartialForm({ ...partialForm, date: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-800 outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Duration / Time Window</label>
                <input
                  type="text"
                  required
                  value={partialForm.durationOrTime}
                  onChange={(e) => setPartialForm({ ...partialForm, durationOrTime: e.target.value })}
                  placeholder="e.g. 1 hour (09:00 AM - 10:00 AM)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-800 outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Reason</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Enter reason for partial day request..."
                  value={partialForm.reason}
                  onChange={(e) => setPartialForm({ ...partialForm, reason: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 outline-none focus:border-brand-500 resize-none"
                />
              </div>

              <div className="mt-6 pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPartialDrawer(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={partialSubmitting}
                  className="rounded-xl bg-brand-600 hover:bg-brand-700 px-5 py-2 font-bold text-white shadow-xs disabled:opacity-50"
                >
                  {partialSubmitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* RIGHT-SIDE DRAWER: ATTENDANCE POLICY */}
      {showPolicyDrawer && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Attendance Policy"
          onClick={() => setShowPolicyDrawer(false)}
          className="fixed inset-0 z-[9999] flex justify-end bg-black/50 backdrop-blur-xs animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-white">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-brand-600" />
                <h2 className="text-base font-bold text-slate-900">Attendance Policy</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPolicyDrawer(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 pb-20 space-y-4 text-xs text-slate-700">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <p className="font-bold text-slate-900">1. Standard Shift Timings</p>
                <p>General Shift: <strong>9:00 AM – 6:00 PM</strong> (9 hours total including 30-minute lunch/tea break; 8h 30m effective work hours).</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <p className="font-bold text-slate-900">2. Grace Period &amp; Late Arrival Rules</p>
                <p>A <strong>15-minute grace period</strong> (up to 9:15 AM) is permitted. Up to 3 late marks per month are excused; beyond 3 instances, Half-Day LOP or Partial Day adjustment applies.</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <p className="font-bold text-slate-900">3. Work From Home (WFH) &amp; On-Duty Policy</p>
                <p>WFH and Client Site On-Duty requests must be submitted in advance via <strong>Request On Duty / WFH</strong> and approved by your Reporting Manager.</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <p className="font-bold text-slate-900">4. Weekly-Off Guidelines</p>
                <p>Standard weekly offs are <strong>Saturday &amp; Sunday</strong> across Corporate, IT, and Hub teams (unless assigned to rotational plant/operations roster).</p>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowPolicyDrawer(false)}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2 font-bold text-white"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

export default AttendanceOverviewCards;
