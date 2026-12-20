/**
 * Localized, draft-safe PWA Update & Network Recovery Banner (Phase 8B).
 *
 * Uses COSMORA's Liquid Glass tokens, honors reduced motion, preserves keyboard
 * accessibility, and never forces a reload while users hold unsaved drafts.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, Wifi, WifiOff, X } from 'lucide-react';
import {
  applyPendingPwaUpdate,
  dismissPwaUpdateBanner,
  dismissReconnectNotice,
  getPwaLifecycleState,
  subscribePwaLifecycle,
  type PwaLifecycleState,
} from '../lib/pwaUpdate';

export default function PwaStatusBanner({ inline = false }: { inline?: boolean }) {
  const [offlineDismissed, setOfflineDismissed] = useState(false);
  const { t } = useTranslation();
  const [pwa, setPwa] = useState<PwaLifecycleState>(getPwaLifecycleState);

  useEffect(() => {
    setPwa(getPwaLifecycleState());
    return subscribePwaLifecycle(setPwa);
  }, []);

  const showUpdate = pwa.updateAvailable && !pwa.updateDismissed;
  useEffect(() => {
    if (!pwa.isOffline) setOfflineDismissed(false);
  }, [pwa.isOffline]);
  const showOffline = pwa.isOffline && !offlineDismissed;
  const showReconnected = !pwa.isOffline && pwa.justReconnected;

  if (!showUpdate && !showOffline && !showReconnected) {
    return null;
  }

  const hasDrafts = pwa.unsavedDraftKeys.length > 0;

  return (
    <div
      className={inline ? 'flex shrink-0 flex-col items-center gap-2' :
        'pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex flex-col items-center gap-2 px-3 lg:bottom-4'}
      aria-label={t('pwaStatusRegionLabel', 'Application status notifications')}
    >
      {showOffline && (
        <div
          role="status"
          className="lg-floating pointer-events-auto flex w-full max-w-xl items-center gap-2.5 rounded-xl border border-amber-400/35 bg-[var(--lg-bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--lg-text)] shadow-lg"
        >
          <WifiOff className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span className="flex-1 leading-snug">
            {t(
              'pwaOfflineNotice',
              'You are offline. Cached app surfaces and previously loaded NASA data remain available.',
            )}
          </span>
          <button type="button" onClick={() => setOfflineDismissed(true)}
            aria-label={t('pwaDismissNotice', 'Dismiss notification')}
            className="rounded-md p-2 text-[var(--lg-text-muted)] hover:text-[var(--lg-text)]">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {showReconnected && (
        <div
          role="status"
          className="lg-floating pointer-events-auto flex w-full max-w-xl items-center gap-2.5 rounded-xl border border-emerald-400/35 bg-[var(--lg-bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--lg-text)] shadow-lg"
        >
          <Wifi className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
          <span className="flex-1 leading-snug">
            {t('pwaBackOnlineNotice', 'Connection restored. Live NASA feeds can refresh now.')}
          </span>
          <button
            type="button"
            onClick={dismissReconnectNotice}
            aria-label={t('pwaDismissNotice', 'Dismiss notification')}
            className="rounded-md p-1 text-[var(--lg-text-muted)] hover:text-[var(--lg-text)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {showUpdate && (
        <div
          role="status"
          className="lg-floating pointer-events-auto flex w-full max-w-xl flex-wrap items-center gap-3 rounded-xl border border-[var(--lg-border-strong)] bg-[var(--lg-bg-elevated)] px-4 py-3 text-xs text-[var(--lg-text)] shadow-lg"
        >
          <RefreshCw className="h-4 w-4 shrink-0 text-[var(--lg-accent)]" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-medium leading-snug">
              {t('pwaUpdateAvailableTitle', 'A new version of COSMORA is ready.')}
            </p>
            {hasDrafts && (
              <p className="text-[11px] text-amber-300">
                {t(
                  'pwaUpdateDraftProtected',
                  'Unsaved drafts detected — COSMORA will not reload automatically until you save or choose Reload.',
                )}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                applyPendingPwaUpdate();
              }}
              disabled={pwa.applyingUpdate}
              className="rounded-lg bg-[var(--lg-btn-primary-bg)] px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:opacity-90 disabled:opacity-60"
            >
              {pwa.applyingUpdate
                ? t('pwaUpdateReloading', 'Reloading…')
                : t('pwaUpdateReloadAction', 'Reload to update')}
            </button>
            <button
              type="button"
              onClick={dismissPwaUpdateBanner}
              className="rounded-lg border border-[var(--lg-border)] px-2.5 py-1.5 text-xs text-[var(--lg-text-muted)] transition hover:text-[var(--lg-text)]"
            >
              {t('pwaUpdateLaterAction', 'Later')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
