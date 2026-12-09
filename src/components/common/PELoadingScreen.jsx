import React from 'react';

/**
 * Premium Enterprise Loading Screen — Prashanth Enterprises HRMS
 * Palette:
 *   Background: Deep Obsidian Slate (#0B141E)
 *   Surface:    Midnight Oceanic Blue (#122133)
 *   Border:     #263C54
 *   Monogram:   Metallic Silver (#E2E8F0 / #94A3B8) + subtle Lavender accent (#A78BFA)
 */
export function PELoadingScreen({
  statusText = 'Preparing your workspace...',
  progress = 0,
  isExiting = false,
  error = null,
  onRetry = null,
  onReturnToLogin = null,
}) {
  const clampedProgress = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={!error && !isExiting}
      className={`fixed inset-0 z-[100] min-h-dvh w-full flex items-center justify-center px-6 py-10 select-none ${
        isExiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      style={{
        backgroundColor: '#0B141E',
        transition: 'opacity 400ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      <div
        className="w-full max-w-sm rounded-2xl border px-7 py-9 sm:px-9 sm:py-10 text-center shadow-2xl pe-logo-reveal"
        style={{
          backgroundColor: '#122133',
          borderColor: '#263C54',
        }}
      >
        {/* PE Monogram Emblem (Pure SVG/CSS — Metallic Silver & Subtle Lavender Accent) */}
        <div className="mx-auto mb-6 flex items-center justify-center">
          <div
            className="relative flex h-20 w-20 sm:h-22 sm:w-22 items-center justify-center rounded-2xl border"
            style={{
              backgroundColor: '#0B141E',
              borderColor: '#263C54',
            }}
          >
            {/* Subtle top lavender hairline accent */}
            <span
              aria-hidden="true"
              className="absolute top-0 left-5 right-5 h-[2px] rounded-full"
              style={{ backgroundColor: '#A78BFA', opacity: 0.75 }}
            />

            <svg
              viewBox="0 0 80 80"
              className="h-12 w-12 sm:h-13 sm:w-13"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="PE Monogram"
            >
              <defs>
                <linearGradient id="peSilver" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F1F5F9" />
                  <stop offset="55%" stopColor="#CBD5E1" />
                  <stop offset="100%" stopColor="#94A3B8" />
                </linearGradient>
              </defs>
              {/* Crisp geometric P */}
              <path
                d="M15 58V22H31C37.6 22 42 25.8 42 31.8C42 37.8 37.6 41.6 31 41.6H21.5V58H15ZM21.5 36.2H30.4C33.8 36.2 35.6 34.5 35.6 31.8C35.6 29.1 33.8 27.4 30.4 27.4H21.5V36.2Z"
                fill="url(#peSilver)"
              />
              {/* Crisp geometric E with subtle lavender center bar */}
              <path
                d="M46.5 58V22H66V27.5H53V36.8H63.5V42.2H53V52.5H66.5V58H46.5Z"
                fill="url(#peSilver)"
              />
              <rect x="53" y="37.4" width="10.5" height="4.2" rx="0.8" fill="#A78BFA" fillOpacity="0.85" />
            </svg>
          </div>
        </div>

        {/* Brand Title & Subtitle */}
        <h1 className="text-sm sm:text-base font-bold tracking-[0.22em] text-slate-100 uppercase">
          PRASHANTH ENTERPRISES
        </h1>
        <p className="mt-1.5 text-[10px] sm:text-[11px] font-medium tracking-[0.18em] text-slate-400 uppercase">
          HUMAN RESOURCE MANAGEMENT SYSTEM
        </p>

        {!error ? (
          <>
            {/* Smooth Determinate Progress Indicator (0% -> 100%) */}
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={clampedProgress}
              className="mt-7 h-1.5 w-full overflow-hidden rounded-full border"
              style={{
                backgroundColor: '#0B141E',
                borderColor: '#263C54',
              }}
            >
              <div
                className="h-full rounded-full transition-[width] duration-75 ease-linear"
                style={{
                  width: `${clampedProgress}%`,
                  background: 'linear-gradient(90deg, #94A3B8 0%, #E2E8F0 65%, #A78BFA 100%)',
                }}
              />
            </div>

            {/* Real Initialization Status Text & Live Percentage */}
            <div className="mt-3.5 flex items-center justify-between gap-2 text-xs font-medium text-slate-300 tracking-wide">
              <span className="truncate">{statusText || 'Preparing your workspace...'}</span>
              <span className="font-mono text-[11px] font-semibold text-slate-200 tabular-nums shrink-0">
                {clampedProgress}%
              </span>
            </div>
          </>
        ) : (
          /* Sanitized Error State */
          <div
            className="mt-6 rounded-xl border p-4 text-left space-y-3"
            style={{
              backgroundColor: '#0B141E',
              borderColor: '#263C54',
            }}
          >
            <p className="text-xs font-semibold text-rose-300">
              Unable to finish workspace initialization
            </p>
            <p className="text-[11px] leading-relaxed text-slate-300">
              {error}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="flex-1 rounded-lg border px-3 py-2 text-xs font-semibold text-slate-100 transition hover:opacity-90"
                  style={{ backgroundColor: '#1E334D', borderColor: '#263C54' }}
                >
                  Retry
                </button>
              )}
              {onReturnToLogin && (
                <button
                  type="button"
                  onClick={onReturnToLogin}
                  className="flex-1 rounded-lg border px-3 py-2 text-xs font-semibold text-slate-300 transition hover:text-white"
                  style={{ backgroundColor: 'transparent', borderColor: '#263C54' }}
                >
                  Reset Session
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default PELoadingScreen;
