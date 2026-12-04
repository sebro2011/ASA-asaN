import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '../app/router';
import { getRecentClientEvents } from '../lib/observability';
import type { ErrorBoundaryFallbackContext } from './ErrorBoundary';

interface SurfaceErrorFallbackProps {
  context: ErrorBoundaryFallbackContext;
  /** Dark Explore palette vs Workspace surface tokens. */
  tone?: 'workspace' | 'explore';
}

/**
 * Accessible, trilingual recovery surface shown when a lazy chunk or route
 * module fails. Never exposes stack traces or internal implementation details,
 * bounds consecutive retry attempts, and preserves navigation to working views.
 */
export function SurfaceErrorFallback({ context, tone = 'workspace' }: SurfaceErrorFallbackProps) {
  const { t } = useTranslation();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [reportCopied, setReportCopied] = useState(false);
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  useEffect(() => {
    headingRef.current?.focus();
  }, [context.errorId]);

  /**
   * Copies a privacy-safe diagnostics summary (the in-memory ring of redacted
   * error events, plus the error reference) to the clipboard. The events were
   * redacted when they were recorded, so no key, token, e-mail or prompt
   * content leaves the device.
   */
  const copyErrorReport = async () => {
    try {
      const report = {
        app: 'COSMORA',
        errorId: context.errorId || undefined,
        capturedAt: new Date().toISOString(),
        route: typeof window !== 'undefined' ? window.location.pathname : undefined,
        online: typeof navigator !== 'undefined' ? navigator.onLine : undefined,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
        recentErrors: getRecentClientEvents(10),
      };
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setReportCopied(true);
      window.setTimeout(() => setReportCopied(false), 2500);
    } catch {
      // Clipboard unavailable (restricted context) — the reference code above
      // is still shown on screen and can be copied by hand.
    }
  };

  const bodyText = !context.canRetry
    ? t('errorRetryLimitBody')
    : isOffline
      ? t('errorOfflineHint')
      : t('destinationErrorBody');

  const isExplore = tone === 'explore';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={
        isExplore
          ? 'grid min-h-dvh place-items-center px-4 py-10'
          : 'mx-auto my-6 max-w-2xl px-4'
      }
      style={isExplore ? { background: '#03060e', color: '#eef3fb' } : undefined}
    >
      <div
        className={
          isExplore
            ? 'w-full max-w-xl rounded-xl border p-6 sm:p-8'
            : 'nova-card w-full p-6 sm:p-8'
        }
        style={
          isExplore
            ? {
                borderColor: 'rgba(148, 163, 184, 0.22)',
                background: 'rgba(10, 16, 29, 0.92)',
              }
            : undefined
        }
      >
        <h2
          ref={headingRef}
          tabIndex={-1}
          className={
            isExplore
              ? 'text-base font-semibold tracking-tight outline-none'
              : 'text-base font-semibold tracking-tight text-ws-text outline-none'
          }
        >
          {t('destinationErrorTitle')}
        </h2>

        <p
          className={
            isExplore
              ? 'mt-2 text-[13px] leading-relaxed'
              : 'mt-2 text-[13px] leading-relaxed text-ws-text-2'
          }
          style={isExplore ? { color: '#b4c2d6' } : undefined}
        >
          {bodyText}
        </p>

        {context.errorId && (
          <div
            className={
              isExplore
                ? 'mt-3 flex flex-wrap items-center gap-3 font-mono text-[11px]'
                : 'mt-3 flex flex-wrap items-center gap-3 font-mono text-[11px] text-ws-text-3'
            }
            style={isExplore ? { color: '#8294ad' } : undefined}
          >
            <p>
              {t('errorReferenceLabel')}: {context.errorId}
            </p>
            <button
              type="button"
              onClick={copyErrorReport}
              className="rounded-md border px-2 py-0.5 font-mono text-[10.5px] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                borderColor: isExplore ? 'rgba(148, 163, 184, 0.35)' : 'var(--color-ws-border)',
                color: isExplore ? '#b4c2d6' : 'var(--color-ws-text-2)',
              }}
            >
              {reportCopied ? t('errorReportCopied') : t('copyErrorReport')}
            </button>
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2.5">
          {context.canRetry ? (
            <button
              type="button"
              onClick={context.retry}
              className="rounded-lg px-3.5 py-2 text-[12.5px] font-medium transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                background: isExplore ? '#38bdf8' : 'var(--color-ws-accent-solid, #38bdf8)',
                color: '#03060e',
              }}
            >
              {t('retry')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.reload();
              }}
              className="rounded-lg px-3.5 py-2 text-[12.5px] font-medium transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                background: isExplore ? '#38bdf8' : 'var(--color-ws-accent-solid, #38bdf8)',
                color: '#03060e',
              }}
            >
              {t('errorReloadPage')}
            </button>
          )}

          <Link
            to="/"
            className="rounded-lg border px-3.5 py-2 text-[12.5px] font-medium transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              borderColor: isExplore ? 'rgba(148, 163, 184, 0.35)' : 'var(--color-ws-border)',
              color: isExplore ? '#eef3fb' : 'var(--color-ws-text)',
            }}
          >
            {t('navHome')}
          </Link>

          <Link
            to="/workspace"
            className="rounded-lg border px-3.5 py-2 text-[12.5px] font-medium transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              borderColor: isExplore ? 'rgba(148, 163, 184, 0.35)' : 'var(--color-ws-border)',
              color: isExplore ? '#eef3fb' : 'var(--color-ws-text)',
            }}
          >
            {t('wsNavWorkspace')}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default SurfaceErrorFallback;
