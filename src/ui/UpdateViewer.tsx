import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, RefreshCw, Sparkles } from 'lucide-react';
import type { SupportedLanguage } from '../i18n/translations';
import { Link } from '../app/router';
import { applyPendingPwaUpdate, getPwaLifecycleState, notifyWaitingWorker, subscribePwaLifecycle } from '../lib/pwaUpdate';
import {
  RELEASE_NOTE_TTL_DAYS,
  formatPostedDate,
  msUntilNextExpiry,
  recentReleaseNotes,
  releaseNotes,
  type ReleaseNote,
} from '../lib/releaseNotes';
import { GlassModal } from './GlassModal';

export const updatesLabel = { en: 'What’s new', si: 'අලුත් දේ', ta: 'புதியவை' };
export const updateDialogId = 'cosmora-update-viewer';

/** Fallback tick when a note boundary is far away; keeps the timer sane. */
const MAX_CLOCK_WAIT_MS = 6 * 60 * 60 * 1000;

/**
 * The Update Viewer.
 *
 * Notes come from `src/lib/releaseNotes.ts`, which orders them by posting date
 * and drops anything older than 10 days. This component only renders that
 * list: it never sorts or filters by hand, so “delete after 10 days” has one
 * implementation instead of two.
 */
export default function UpdateViewer({ lang, close, now }: {
  lang: SupportedLanguage;
  close: () => void;
  /**
   * Injectable clock (ms since epoch). Production omits it and the panel
   * advances on its own; tests pass a fixed value to make the 10-day window
   * deterministic.
   */
  now?: number;
}) {
  const { t } = useTranslation();
  const [pwa, setPwa] = useState(getPwaLifecycleState);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState('');
  const [clock, setClock] = useState(() => now ?? Date.now());
  const mountedRef = useRef(true);
  const checkingRef = useRef(false);
  const index = lang === 'si' ? 1 : lang === 'ta' ? 2 : 0;
  const tr = (en: string, si: string, ta: string) => [en, si, ta][index];

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  useEffect(() => subscribePwaLifecycle(setPwa), []);

  // A fixed clock (tests) does not move. A live one wakes exactly when the
  // next note retires, so a panel left open never shows an expired note.
  useEffect(() => {
    if (now !== undefined) {
      setClock(now);
      return undefined;
    }
    const wait = msUntilNextExpiry(releaseNotes, clock);
    if (wait === null) return undefined;
    const timer = setTimeout(() => { if (mountedRef.current) setClock(Date.now()); }, Math.min(wait + 1000, MAX_CLOCK_WAIT_MS));
    return () => clearTimeout(timer);
  }, [now, clock]);

  // One date-ordered list: `recentReleaseNotes` sorts newest first and has
  // already dropped anything past its 10-day window.
  const visible = recentReleaseNotes(releaseNotes, clock);

  function showNotice(message: string) {
    if (mountedRef.current) setNotice(message);
  }

  async function check() {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    setNotice(tr('Checking for updates…', 'යාවත්කාලීන සොයමින්…', 'புதுப்பிப்புகளைச் சரிபார்க்கிறது…'));
    let registration: ServiceWorkerRegistration | null | undefined;
    try {
      if (typeof navigator === 'undefined' || !navigator.serviceWorker) {
        showNotice(tr('App updates are unavailable in this browser session.', 'මේ සැසිය තුළ යාවත්කාලීන පරීක්ෂා කළ නොහැක.', 'இந்த அமர்வில் புதுப்பிப்புகளைச் சரிபார்க்க முடியவில்லை.'));
        return;
      }
      registration = await navigator.serviceWorker.getRegistration();
      if (!mountedRef.current) return;

      // A waiting worker is already an update. Do not make a network request
      // before surfacing it: the request can fail while the update is usable.
      if (registration?.waiting) {
        notifyWaitingWorker(registration.waiting);
        return;
      }
      if (registration?.installing) {
        showNotice(tr('Installing… Check again shortly.', 'ස්ථාපනය වෙමින්… මඳ වේලාවකින් නැවත පරීක්ෂා කරන්න.', 'நிறுவப்படுகிறது… சிறிது நேரத்தில் மீண்டும் முயல்க.'));
        return;
      }
      if (!registration?.active) {
        showNotice(tr('App updates are unavailable in this browser session.', 'මේ සැසිය තුළ යාවත්කාලීන පරීක්ෂා කළ නොහැක.', 'இந்த அமர்வில் புதுப்பிப்புகளைச் சரிபார்க்க முடியவில்லை.'));
        return;
      }

      await registration.update();
      if (!mountedRef.current) return;
      if (registration.waiting) notifyWaitingWorker(registration.waiting);
      else if (registration.installing) showNotice(tr('Downloading update…', 'යාවත්කාලීනය බාගනිමින්…', 'புதுப்பிப்பு பதிவிறக்கப்படுகிறது…'));
      else showNotice(tr('No newer build found.', 'නව අනුවාදයක් හමු වුණේ නැහැ.', 'புதிய பதிப்பு இல்லை.'));
    } catch {
      if (!mountedRef.current) return;
      // The registration may have gained a waiting worker while update()
      // was rejecting. Prefer that actionable state over a generic error.
      if (registration?.waiting) notifyWaitingWorker(registration.waiting);
      else if (registration?.installing) showNotice(tr('Downloading update…', 'යාවත්කාලීනය බාගනිමින්…', 'புதுப்பிப்பு பதிவிறக்கப்படுகிறது…'));
      else showNotice(tr('Check failed. Try again when online.', 'සම්බන්ධතාවය පරීක්ෂා කර නැවත උත්සාහ කරන්න.', 'இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயல்க.'));
    } finally {
      checkingRef.current = false;
      if (mountedRef.current) setChecking(false);
    }
  }

  function handleChangeClick(event: ReactMouseEvent<HTMLAnchorElement>) {
    // Modified clicks retain the browser's open-in-new-tab behaviour. A normal
    // click closes the dialog before the client-side destination takes over.
    if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) close();
  }

  const postedLabel = (note: ReleaseNote) => (
    <time dateTime={note.postedAt} data-posted={note.postedAt}
      className="shrink-0 text-xs font-normal tabular-nums text-[var(--lg-text-muted)]">
      {formatPostedDate(note.postedAt, lang)}
    </time>
  );

  return createPortal(<GlassModal id={updateDialogId} open onClose={close} title={updatesLabel[lang]} closeLabel={t('navClose')}
    description="COSMORA · V4" icon={<Sparkles size={18}/>} size="md">
    <div className="min-h-0 space-y-4 overflow-y-auto p-4 sm:p-5">
      <div className="space-y-2 rounded-xl border border-atmo/25 bg-atmo/10 p-3 text-sm text-[var(--lg-text)]">
        <div role="status" aria-atomic="true">
          {pwa.updateAvailable ? t('pwaUpdateAvailableTitle') : notice}
          {pwa.updateAvailable && pwa.unsavedDraftKeys.length > 0 && <p>{t('pwaUpdateDraftProtected')}</p>}
        </div>
        {pwa.updateAvailable ? <button type="button" className="lg-btn" disabled={pwa.applyingUpdate || pwa.unsavedDraftKeys.length > 0}
          onClick={applyPendingPwaUpdate}>{t(pwa.applyingUpdate ? 'pwaUpdateReloading' : 'pwaUpdateReloadAction')}</button>
          : <button type="button" className="lg-btn inline-flex items-center gap-2" disabled={checking}
            onClick={check}><RefreshCw size={15} className={checking ? 'animate-spin' : ''}/>{tr('Check for updates','යාවත්කාලීන සොයන්න','புதுப்பிப்புகளைச் சரிபார்')}</button>}
      </div>

      {visible.length === 0 && (
        <div data-update-empty className="rounded-xl border border-[var(--lg-border-strong)] p-3 text-sm text-[var(--lg-text)]">
          <strong>{tr('No recent updates', 'මෑත යාවත්කාලීන නැත', 'சமீபத்திய புதுப்பிப்புகள் இல்லை')}</strong>
          <p className="mt-1 leading-relaxed text-[var(--lg-text-muted)]">
            {tr(`Notes retire ${RELEASE_NOTE_TTL_DAYS} days after they are posted, so this space stays clear until the next release.`,
              `සටහන් පළ කළ දින සිට දින ${RELEASE_NOTE_TTL_DAYS}කට පසු ස්වයංක්‍රීයව ඉවත් වේ. ඊළඟ නිකුතුව දක්වා මෙම ඉඩ හිස්ව පවතී.`,
              `குறிப்புகள் வெளியிட்ட ${RELEASE_NOTE_TTL_DAYS} நாட்களுக்குப் பிறகு தானாக நீக்கப்படும். அடுத்த வெளியீடு வரை இந்த இடம் காலியாக இருக்கும்.`)}
          </p>
        </div>
      )}

      {visible.length > 0 && (
        <section aria-labelledby="cosmora-release-list" className="space-y-2">
          <h3 id="cosmora-release-list" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--lg-text-muted)]">
            {tr('Recent updates', 'මෑත යාවත්කාලීන', 'சமீபத்திய புதுப்பிப்புகள்')}
          </h3>
          <div className="grid gap-2">
            {visible.map((note) => {
              const Icon = note.icon;
              const body = (
                <>
                  <Icon className="mt-1 shrink-0 text-[var(--lg-accent)]" size={19} aria-hidden="true"/>
                  <span className="min-w-0 flex-1 text-sm text-[var(--lg-text)]">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <strong>{note.title[lang]}</strong>
                        {note.kind === 'fix' && (
                          <span data-update-badge="fix" className="rounded-full border border-[var(--lg-border-strong)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--lg-text-muted)]">
                            {tr('Fix', 'නිවැරදි කිරීම', 'திருத்தம்')}
                          </span>
                        )}
                      </span>
                      {postedLabel(note)}
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-[var(--lg-text-muted)]">{note.description[lang]}</span>
                  </span>
                </>
              );
              const href = note.href;
              return href
                ? <Link key={note.id} to={href} onClick={handleChangeClick} data-update-note={note.id} data-update-kind={note.kind}
                    className="flex items-start gap-3 rounded-xl border border-[var(--lg-border-strong)] p-3 hover:bg-[var(--lg-accent-bg)]">
                    {body}
                    <ArrowUpRight size={16} className="mt-1 shrink-0 text-[var(--lg-text-muted)]" aria-hidden="true"/>
                  </Link>
                : <div key={note.id} data-update-note={note.id} data-update-kind={note.kind}
                    className="flex items-start gap-3 rounded-xl border border-[var(--lg-border-strong)] p-3">
                    {body}
                  </div>;
            })}
          </div>
        </section>
      )}

      <p className="px-1 text-xs leading-relaxed text-[var(--lg-text-muted)]">
        {tr(`Ordered by posting date. Notes are kept for ${RELEASE_NOTE_TTL_DAYS} days, then removed automatically.`,
          `පළ කළ දින අනුව සකසා ඇත. සටහන් දින ${RELEASE_NOTE_TTL_DAYS}ක් රඳවා ඉන්පසු ස්වයංක්‍රීයව ඉවත් කෙරේ.`,
          `வெளியிட்ட தேதி வரிசையில். குறிப்புகள் ${RELEASE_NOTE_TTL_DAYS} நாட்கள் வைக்கப்பட்டு பின்னர் தானாக நீக்கப்படும்.`)}
      </p>
    </div>
  </GlassModal>, document.body);
}