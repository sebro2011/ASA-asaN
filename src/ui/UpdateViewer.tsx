import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Atom, Box, BrainCircuit, Clapperboard, RefreshCw, Sparkles, UsersRound } from 'lucide-react';
import type { SupportedLanguage } from '../i18n/translations';
import { applyPendingPwaUpdate, getPwaLifecycleState, notifyWaitingWorker, subscribePwaLifecycle } from '../lib/pwaUpdate';
import { GlassModal } from './GlassModal';

export const updatesLabel = { en: 'What’s new', si: 'අලුත් දේ', ta: 'புதியவை' };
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

export default function UpdateViewer({ lang, close }: { lang: SupportedLanguage; close: () => void }) {
  const { t } = useTranslation();
  const [pwa, setPwa] = useState(getPwaLifecycleState);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState('');
  const index = lang === 'si' ? 1 : lang === 'ta' ? 2 : 0;
  const tr = (en: string, si: string, ta: string) => [en, si, ta][index];
  useEffect(() => subscribePwaLifecycle(setPwa), []);
  async function check() {
    setChecking(true);
    setNotice('');
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg?.installing) {
        setNotice(tr('Installing… Check again shortly.', 'ස්ථාපනය වෙමින්… මඳ වේලාවකින් නැවත පරීක්ෂා කරන්න.', 'நிறுவப்படுகிறது… சிறிது நேரத்தில் மீண்டும் முயல்க.'));
        return;
      }
      if (!reg?.active) {
        setNotice(tr('App updates are unavailable in this browser session.', 'මේ සැසිය තුළ යාවත්කාලීන පරීක්ෂා කළ නොහැක.', 'இந்த அமர்வில் புதுப்பிப்புகளைச் சரிபார்க்க முடியவில்லை.'));
        return;
      }
      await reg.update();
      if (reg.waiting) notifyWaitingWorker(reg.waiting);
      else if (reg.installing) setNotice(tr('Downloading update…','යාවත්කාලීනය බාගනිමින්…','புதுப்பிப்பு பதிவிறக்கப்படுகிறது…'));
      else setNotice(tr('No newer build found.', 'නව අනුවාදයක් හමු වුණේ නැහැ.', 'புதிய பதிப்பு இல்லை.'));
    } catch {
      setNotice(tr('Check failed. Try again when online.', 'සම්බන්ධතාවය පරීක්ෂා කර නැවත උත්සාහ කරන්න.', 'இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயல்க.'));
    } finally { setChecking(false); }
  }
  return createPortal(<GlassModal open onClose={close} title={updatesLabel[lang]} closeLabel={t('navClose')}
    description="COSMORA · V4" icon={<Sparkles size={18}/>} size="md">
    <div className="min-h-0 space-y-3 overflow-y-auto p-4 sm:p-5">
      <div className="space-y-2 rounded-xl border border-atmo/25 bg-atmo/10 p-3 text-sm text-[var(--lg-text)]">
        <div role="status">
          {pwa.updateAvailable ? t('pwaUpdateAvailableTitle') : notice}
          {pwa.updateAvailable && pwa.unsavedDraftKeys.length > 0 && <p>{t('pwaUpdateDraftProtected')}</p>}
        </div>
        {pwa.updateAvailable ? <button className="lg-btn" disabled={pwa.applyingUpdate || pwa.unsavedDraftKeys.length > 0}
          onClick={applyPendingPwaUpdate}>{t(pwa.applyingUpdate ? 'pwaUpdateReloading' : 'pwaUpdateReloadAction')}</button>
          : <button type="button" className="lg-btn inline-flex items-center gap-2" disabled={checking}
            onClick={check}><RefreshCw size={15} className={checking ? 'animate-spin' : ''}/>{tr('Check for updates','යාවත්කාලීන සොයන්න','புதுப்பிப்புகளைச் சரிபார்')}</button>}
      </div>
      {changes.map(([Icon, title, href, ...description]) =>
        <a key={href} href={href} target="_blank" rel="noopener" className="flex items-start gap-3 rounded-xl border border-[var(--lg-border-strong)] p-3 hover:bg-[var(--lg-accent-bg)]">
          <Icon className="mt-1 shrink-0 text-[var(--lg-accent)]" size={19}/>
          <span className="min-w-0 flex-1 text-sm text-[var(--lg-text)]"><strong>{title}</strong><span className="mt-1 block text-sm leading-relaxed text-[var(--lg-text-muted)]">{description[index]}</span></span>
          <ArrowUpRight size={16} className="mt-1 shrink-0 text-[var(--lg-text-muted)]"/>
        </a>)}
    </div>
  </GlassModal>, document.body);
}
