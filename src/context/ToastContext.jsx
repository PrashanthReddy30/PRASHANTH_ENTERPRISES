import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((input, legacyType = 'success') => {
    const normalized =
      typeof input === 'string'
        ? { title: input, subtitle: '', type: legacyType }
        : {
            title: input?.title || 'Saved',
            subtitle: input?.subtitle || '',
            type: input?.type || 'success',
          };

    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const durationMs = 4000;

    setToasts((prev) => [...prev, { id, ...normalized, durationMs }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, durationMs);

    return id;
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      {typeof document !== 'undefined' &&
        toasts.length > 0 &&
        createPortal(
          <div
            aria-live="polite"
            className="fixed top-5 right-5 z-[99999] flex w-[calc(100vw-2.5rem)] max-w-sm flex-col gap-2.5 pointer-events-none"
          >
            {toasts.map((toast) => {
              const isError = toast.type === 'error';
              return (
                <ToastCard
                  key={toast.id}
                  toast={toast}
                  isError={isError}
                  onClose={() => dismissToast(toast.id)}
                />
              );
            })}
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, isError, onClose }) {
  const [shrink, setShrink] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShrink(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      role="status"
      className={`pointer-events-auto relative overflow-hidden rounded-xl border bg-white shadow-2xl animate-fade-in ${
        isError ? 'border-rose-200' : 'border-emerald-200'
      }`}
    >
      <div className="flex items-start gap-3 p-3.5">
        <div
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
            isError ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
          }`}
        >
          {isError ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-slate-900 leading-snug">
            {toast.title}
          </p>
          {toast.subtitle && (
            <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
              {toast.subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close notification"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition shrink-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Thin 4-second auto-dismiss progress bar */}
      <div className="h-1 w-full bg-slate-100">
        <div
          className={`h-full transition-all ease-linear ${
            isError ? 'bg-rose-500' : 'bg-emerald-500'
          }`}
          style={{
            width: shrink ? '0%' : '100%',
            transitionDuration: `${toast.durationMs || 4000}ms`,
          }}
        />
      </div>
    </div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => {},
      dismissToast: () => {},
    };
  }
  return ctx;
}

export default ToastProvider;
