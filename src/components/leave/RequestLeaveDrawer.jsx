import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Calendar, Search, UserPlus, AlertCircle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

function calculateInclusiveDays(fromDate, toDate) {
  if (!fromDate || !toDate) return 0;
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return 0;
  const diffMs = end.getTime() - start.getTime();
  return Math.floor(diffMs / 86400000) + 1;
}

export function RequestLeaveDrawer({
  isOpen,
  onClose,
  employee,
  employeeLedger,
  allEmployees = [],
  onSubmitLeave,
}) {
  const { showToast } = useToast();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [leaveType, setLeaveType] = useState('');
  const [note, setNote] = useState('');
  const [notifySearch, setNotifySearch] = useState('');
  const [notifiedEmployees, setNotifiedEmployees] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset form each time drawer opens
  useEffect(() => {
    if (!isOpen) return;
    setFromDate('');
    setToDate('');
    setLeaveType('');
    setNote('');
    setNotifySearch('');
    setNotifiedEmployees([]);
    setShowDropdown(false);
    setErrorMsg('');
    setIsSubmitting(false);
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const computedDays = useMemo(
    () => calculateInclusiveDays(fromDate, toDate),
    [fromDate, toDate]
  );

  const matchingColleagues = useMemo(() => {
    const q = notifySearch.trim().toLowerCase();
    if (!q) return [];
    const selectedIds = new Set(notifiedEmployees.map((n) => n.id));
    return (allEmployees || [])
      .filter((e) => {
        if (!e || e.id === employee?.id || selectedIds.has(e.id)) return false;
        const status = String(e.status || 'Active').toLowerCase();
        if (status === 'terminated' || status === 'inactive' || status === 'exited') return false;
        return (
          String(e.name || '').toLowerCase().includes(q) ||
          String(e.id || '').toLowerCase().includes(q) ||
          String(e.employeeId || '').toLowerCase().includes(q) ||
          String(e.department || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [notifySearch, allEmployees, notifiedEmployees, employee?.id]);

  const handleAddNotified = (emp) => {
    setNotifiedEmployees((prev) => [
      ...prev,
      {
        id: emp.id,
        employeeId: emp.employeeId || emp.id,
        name: emp.name,
        email: emp.email || '',
        role: emp.role || '',
      },
    ]);
    setNotifySearch('');
    setShowDropdown(false);
  };

  const handleRemoveNotified = (id) => {
    setNotifiedEmployees((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!fromDate || !toDate) {
      const msg = 'Please select both From and To dates.';
      setErrorMsg(msg);
      showToast({ type: 'error', title: 'Leave request incomplete', subtitle: msg });
      return;
    }
    if (computedDays <= 0) {
      const msg = 'To date must be on or after From date.';
      setErrorMsg(msg);
      showToast({ type: 'error', title: 'Invalid date range', subtitle: msg });
      return;
    }
    if (!leaveType) {
      const msg = 'Please select the type of leave you want to apply.';
      setErrorMsg(msg);
      showToast({ type: 'error', title: 'Leave type required', subtitle: msg });
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitLeave({
        leaveType,
        fromDate,
        toDate,
        totalDays: computedDays,
        reason: note.trim() || 'Personal Work',
        notifiedEmployees,
      });
    } catch (err) {
      const msg = err?.message || 'Failed to submit leave request.';
      setErrorMsg(msg);
      showToast({ type: 'error', title: 'Leave submission failed', subtitle: msg });
      setIsSubmitting(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Request Leave"
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex justify-end bg-black/50 backdrop-blur-xs animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-slate-200"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-white">
          <h2 className="text-base font-bold text-slate-900">Request Leave</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Request Leave drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Drawer Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-5 pb-24 space-y-5 text-xs">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Date Range Selector Box */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                {/* Left: From Date */}
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    From
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFromDate(val);
                        if (toDate && val && toDate < val) {
                          setToDate(val);
                        }
                      }}
                      aria-label="From date"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-brand-500"
                    />
                    {!fromDate && (
                      <span className="pointer-events-none hidden">Select date</span>
                    )}
                  </div>
                </div>

                {/* Center: Auto-calculated Days Pill */}
                <div className="shrink-0 pt-4">
                  <span className="inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-[11px] font-bold text-brand-700 whitespace-nowrap">
                    {computedDays} {computedDays === 1 ? 'day' : 'days'}
                  </span>
                </div>

                {/* Right: To Date */}
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    To
                  </label>
                  <input
                    type="date"
                    value={toDate}
                    min={fromDate || undefined}
                    onChange={(e) => setToDate(e.target.value)}
                    aria-label="To date"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-brand-500"
                  />
                </div>
              </div>
            </div>

            {/* Leave Type Dropdown */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Select type of leave you want to apply
              </label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">Select</option>
                <option value="Casual Leave (CL)">
                  Casual Leave (CL) - {employeeLedger?.CL?.available ?? 4.5} days available
                </option>
                <option value="Sick Leave (SL)">
                  Sick Leave (SL) - {employeeLedger?.SL?.available ?? 6.0} days available
                </option>
                <option value="Privilege Leave (PL)">
                  Privilege Leave (PL) - {employeeLedger?.PL?.available ?? 14.5} days available
                </option>
                <option value="Compensatory Off">
                  Compensatory Off (COMP) - {employeeLedger?.COMP?.available ?? 2.0} days available
                </option>
              </select>
            </div>

            {/* Note Field */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Note
              </label>
              <textarea
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Type here"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 resize-none"
              />
            </div>

            {/* Notify (Search employee) Autocomplete */}
            <div className="relative">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Notify
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={notifySearch}
                  onFocus={() => setShowDropdown(true)}
                  onChange={(e) => {
                    setNotifySearch(e.target.value);
                    setShowDropdown(true);
                  }}
                  placeholder="Search employee"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
              </div>

              {showDropdown && notifySearch.trim().length > 0 && (
                <div className="mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                  {matchingColleagues.length === 0 ? (
                    <p className="px-3 py-2.5 text-[11px] text-slate-400">
                      No matching colleagues found.
                    </p>
                  ) : (
                    matchingColleagues.map((colleague) => (
                      <button
                        key={colleague.id}
                        type="button"
                        onClick={() => handleAddNotified(colleague)}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50 transition"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {colleague.name}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {colleague.employeeId || colleague.id} • {colleague.department || 'Operations'}
                          </p>
                        </div>
                        <UserPlus className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              )}

              {/* Selected Notified Employees Chips */}
              {notifiedEmployees.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {notifiedEmployees.map((n) => (
                    <span
                      key={n.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700"
                    >
                      <span>{n.name}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveNotified(n.id)}
                        className="rounded-full p-0.5 hover:bg-brand-100 text-brand-600"
                        aria-label={`Remove ${n.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <p className="mt-1.5 text-[10px] text-slate-400">
                Your Reporting Manager ({employee?.managerName || 'Reporting Manager'}) &amp; HR are notified automatically.
              </p>
            </div>

            {/* Action Buttons placed cleanly below Notify so bottom-right badges never overlap */}
            <div className="mt-6 pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-xl bg-brand-600 hover:bg-brand-700 px-5 py-2 text-xs font-bold text-white shadow-xs transition disabled:opacity-50"
              >
                {isSubmitting ? 'Submitting...' : 'Request'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

export default RequestLeaveDrawer;
