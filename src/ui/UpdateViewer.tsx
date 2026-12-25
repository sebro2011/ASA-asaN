import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Atom, Box, BrainCircuit, Clapperboard, Link2, RefreshCw, Sparkles, UsersRound, Wrench } from 'lucide-react';
import type { SupportedLanguage } from '../i18n/translations';
import { Link } from '../app/router';
import { applyPendingPwaUpdate, getPwaLifecycleState, notifyWaitingWorker, subscribePwaLifecycle } from '../lib/pwaUpdate';
import { GlassModal } from './GlassModal';

export const updatesLabel = { en: 'What’s new', si: 'අලුත් දේ', ta: 'புதியவை' };
export const updateDialogId = 'cosmora-update-viewer';

const changes = [
  [BrainCircuit, 'Cosmora AI v3', '/explore/earth#cosmora-v3',
    'Compare monthly temperature and rainfall estimates for three cities against NASA POWER.',
    'නගර තුනක මාසික උෂ්ණත්වය හා වැසි ඇස්තමේන්තු NASA POWER සමඟ සසඳන්න.',
    'மூன்று நகரங்களுக்கான வெப்பநிலை, மழை மதிப்பீடுகளை NASA POWER உடன் ஒப்பிடுக.'],
  [Atom, 'Science Labs', '/explore/labs#gravity',
    'Test a jump on different worlds and compare the flight paths.',
    'විවිධ ලෝකවල පැනීමක් අත්හදා බලා ගමන් මාර්ග සසඳන්න.',
    'வெவ்வேறு உலகங்களில் குதித்துப் பாதைகளை ஒப்பிடுக.'],
  [Clapperboard, 'CosmoVision', '/cosmovision',
    'Switch to YouTube controls if the custom player stalls.',
    'වාදකය නතර වුණොත් YouTube පාලක වෙත මාරු වන්න.',
    'காணொளி நின்றுவிட்டால் YouTube கட்டுப்பாடுகளுக்கு மாறுங்கள்.'],
  [Box, '3D Space Lab', '/explore/ar',
    'Retry a model or scan its QR code on an AR-capable phone.',
    'ආකෘතිය නැවත පූරණය කරන්න හෝ AR සහිත දුරකථනයකින් QR කේතය කියවන්න.',
    'மாதிரியை மீண்டும் ஏற்றுக அல்லது AR உள்ள தொலைபேசியில் QR குறியீட்டை ஸ்கேன் செய்க.'],
  [UsersRound, 'Community', '/explore/community',
    'Bookmark observations and search posts, names and comments on this device.',
    'නිරීක්ෂණ සුරකින්න. මෙම උපාංගයේ පළ කිරීම්, නම් සහ අදහස් සොයන්න.',
    'குறிப்புகளைச் சேமித்து இந்தச் சாதனத்தில் பதிவுகள், பெயர்கள், கருத்துகளைத் தேடுக.']
] as const;

// Keep the release notes next to the behaviour they describe. These are the
// fixes shipped by this pass, rather than a separate changelog the reader has
// to find elsewhere.
const fixes = [
  [RefreshCw, 'update-checks',
    'Reliable update checks', 'විශ්වාසනීය යාවත්කාලීන පරීක්ෂණ', 'நம்பகமான புதுப்பிப்பு சரிபார்ப்புகள்',
    'An update already waiting in the browser is recognised before another network check.',
    'වෙබ් පිවිසුමේ දැනටමත් බලා සිටින යාවත්කාලීනයක් ජාල පරීක්ෂණයකට පෙර හඳුනා ගනී.',
    'உலாவியில் ஏற்கனவே காத்திருக்கும் புதுப்பிப்பு, மற்றொரு பிணையச் சரிபார்ப்புக்கு முன் கண்டறியப்படும்.'],
  [Link2, 'deep-links',
    'Deep-link navigation', 'ආழ සබැඳි සංචාලනය', 'ஆழ இணைப்பு வழிசெலுத்தல்',
    'What’s New feature links stay in this tab and preserve their section anchors.',
    '“අලුත් දේ” විශේෂාංග සබැඳි මේ ටැබ් එකේම රැඳී, අදාළ කොටසේ සබැඳිය රැක ගනී.',
    '“புதியவை” அம்ச இணைப்புகள் இந்த தாவலிலேயே தங்கி, பிரிவு இணைப்புகளைப் பாதுகாக்கும்.'],
  [Wrench, 'dialog-controls',
    'Update dialog accessibility', 'යාවත්කාලීන සංවාදය ප්‍රවේශීයකරණය', 'புதுப்பிப்பு உரையாடல் அணுகல்தன்மை',
    'The dialog exposes its open state and announces update-check progress.',
    'සංවාදය විවෘත තත්ත්වය පෙන්වන අතර යාවත්කාලීන පරීක්ෂාවේ ප්‍රගතිය නිවේදනය කරයි.',
    'உரையாடல் அதன் திறந்த நிலையை வெளியிட்டு, புதுப்பிப்பு சரிபார்ப்பு முன்னேற்றத்தை அறிவிக்கும்.']
] as const;

export default function UpdateViewer({ lang, close }: { lang: SupportedLanguage; close: () => void }) {
  const { t } = useTranslation();
  const [pwa, setPwa] = useState(getPwaLifecycleState);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState('');
  const mountedRef = useRef(true);
  const checkingRef = useRef(false);
  const index = lang === 'si' ? 1 : lang === 'ta' ? 2 : 0;
  const tr = (en: string, si: string, ta: string) => [en, si, ta][index];

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  useEffect(() => subscribePwaLifecycle(setPwa), []);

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

      <section aria-labelledby="cosmora-release-fixes" className="space-y-2">
        <h3 id="cosmora-release-fixes" className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--lg-text-muted)]">
          {tr('Fixed in this update', 'මෙම යාවත්කාලීනයේ නිවැරදි කිරීම්', 'இந்தப் புதுப்பிப்பின் திருத்தங்கள்')}
        </h3>
        <div className="grid gap-2">
          {fixes.map(([Icon, id, titleEn, titleSi, titleTa, ...description]) =>
            <div key={id} data-update-fix={id} className="flex items-start gap-3 rounded-xl border border-[var(--lg-border-strong)] p-3">
              <Icon className="mt-1 shrink-0 text-[var(--lg-accent)]" size={19} aria-hidden="true"/>
              <span className="min-w-0 flex-1 text-sm text-[var(--lg-text)]"><strong>{tr(titleEn, titleSi, titleTa)}</strong><span className="mt-1 block text-sm leading-relaxed text-[var(--lg-text-muted)]">{description[index]}</span></span>
            </div>)}
        </div>
      </section>

      <div className="space-y-2">
        {changes.map(([Icon, title, href, ...description]) =>
          <Link key={href} to={href} onClick={handleChangeClick} className="flex items-start gap-3 rounded-xl border border-[var(--lg-border-strong)] p-3 hover:bg-[var(--lg-accent-bg)]">
            <Icon className="mt-1 shrink-0 text-[var(--lg-accent)]" size={19} aria-hidden="true"/>
            <span className="min-w-0 flex-1 text-sm text-[var(--lg-text)]"><strong>{title}</strong><span className="mt-1 block text-sm leading-relaxed text-[var(--lg-text-muted)]">{description[index]}</span></span>
            <ArrowUpRight size={16} className="mt-1 shrink-0 text-[var(--lg-text-muted)]" aria-hidden="true"/>
          </Link>)}
      </div>
    </div>
  </GlassModal>, document.body);
}
