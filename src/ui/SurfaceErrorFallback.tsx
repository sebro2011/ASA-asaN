import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '../app/router';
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
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  useEffect(() => {
    headingRef.current?.focus();
  }, [context.errorId]);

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
          <p
            className={
              isExplore
                ? 'mt-3 font-mono text-[11px]'
                : 'mt-3 font-mono text-[11px] text-ws-text-3'
            }
            style={isExplore ? { color: '#8294ad' } : undefined}
          >
            {t('errorReferenceLabel')}: {context.errorId}
          </p>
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
