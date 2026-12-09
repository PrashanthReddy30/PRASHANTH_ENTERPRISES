import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertCircle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

export function AttendanceRegularizationDrawer({
  isOpen,
  onClose,
  formattedDate,
  employee,
  regPunchType,
  setRegPunchType,
  regTime,
  setRegTime,
  regReason,
  setRegReason,
  onSubmitRegularization,
}) {
  const { showToast } = useToast();
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setIsSubmitting(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!regReason || !regReason.trim()) {
      const msg = 'Please enter a reason for attendance regularization.';
      setErrorMsg(msg);
      showToast({ type: 'error', title: 'Reason required', subtitle: msg });
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitRegularization({
        formattedDate,
        regPunchType,
        regTime,
        regReason: regReason.trim(),
      });
    } catch (err) {
      const msg = err?.message || 'Failed to submit attendance regularization.';
      setErrorMsg(msg);
      showToast({ type: 'error', title: 'Regularization failed', subtitle: msg });
      setIsSubmitting(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Attendance Regularization"
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex justify-end bg-black/50 backdrop-blur-xs animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-slate-200 overflow-y-auto"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-white shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900">Attendance Regularization</h2>
            <p className="text-xs text-slate-500 mt-0.5">For {formattedDate}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Attendance Regularization drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 pb-20 space-y-4 text-xs">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Regularization Type
            </label>
            <select
              value={regPunchType}
              onChange={(e) => setRegPunchType(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-medium text-slate-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            >
              <option>Missing In-Punch</option>
              <option>Missing Out-Punch</option>
              <option>Both Punches Missing</option>
              <option>Biometric Scanner Failed / Fingerprint Error</option>
              <option>Official Client Site Visit (On-Duty)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Correct Time
              </label>
              <input
                type="text"
                value={regTime}
                onChange={(e) => setRegTime(e.target.value)}
                placeholder="e.g. 09:00:00 AM"
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-mono text-slate-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Terminal
              </label>
              <input
                type="text"
                readOnly
                value={`${employee?.branch || 'Hyderabad'} maindoor`}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-600 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Reason for Regularization
            </label>
            <textarea
              required
              rows={3}
              placeholder="Please state why attendance punch was missing or unrecorded..."
              value={regReason}
              onChange={(e) => setRegReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-medium text-slate-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 resize-none"
            />
          </div>

          <div className="rounded-xl bg-indigo-50 border border-indigo-100 p-3 text-xs text-indigo-900">
            <p className="font-semibold">Reporting Approver:</p>
            <p className="text-[11px] text-indigo-700 mt-0.5">
              {employee?.managerName || 'Reporting Manager'} • Matrix Punch ID: {employee?.biometricId || `MTX-${employee?.id || 'PE001'}`}
            </p>
          </div>

          {/* Action Buttons placed cleanly above bottom-right badge */}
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
              {isSubmitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

export default AttendanceRegularizationDrawer;
