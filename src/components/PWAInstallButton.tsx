'use client';

import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { GlassModal } from '../ui/GlassModal';

interface PWAInstallButtonProps {
  className?: string;
  lang?: string;
}

type Copy = {
  installTitle: string;
  install: string;
  installIos: string;
  iosHeading: string;
  iosClose: string;
  step1: string;
  step2: string;
  step3: string;
  gotIt: string;
};

const COPY: Record<string, Copy> = {
  en: {
    installTitle: 'Install COSMORA',
    install: 'Install App',
    installIos: 'Install on iOS',
    iosHeading: 'Install on iPhone / iPad',
    iosClose: 'Close install guide',
    step1: 'Tap the Share button (square with an upward arrow) in the Safari toolbar.',
    step2: 'Scroll down and tap “Add to Home Screen” (+).',
    step3: 'Tap Add in the top-right corner to launch COSMORA offline anytime.',
    gotIt: 'Got It'
  },
  si: {
    installTitle: 'COSMORA යෙදුම ස්ථාපනය කරන්න',
    install: 'යෙදුම ස්ථාපනය කරන්න',
    installIos: 'iOS මත ස්ථාපනය කරන්න',
    iosHeading: 'iPhone / iPad මත ස්ථාපනය',
    iosClose: 'ස්ථාපන මාර්ගෝපදේශය වසන්න',
    step1: 'Safari මෙවලම් තීරුවේ Share බොත්තම (ඉහළ ඊතලය සහිත චතුරස්‍රය) තට්ටු කරන්න.',
    step2: 'පහළට අනුචලනය කර “මුල් තිරයට එක් කරන්න” (+) තට්ටු කරන්න.',
    step3: 'ඉහළ දකුණු කෙළවරේ එක් කරන්න තට්ටු කරන්න — එවිට COSMORA ඕනෑම වේලාවක නොබැඳිව විවෘත කළ හැක.',
    gotIt: 'හරි'
  },
  ta: {
    installTitle: 'COSMORA செயலியை நிறுவு',
    install: 'செயலியை நிறுவு',
    installIos: 'iOS-இல் நிறுவு',
    iosHeading: 'iPhone / iPad-இல் நிறுவல்',
    iosClose: 'நிறுவல் வழிகாட்டியை மூடு',
    step1: 'Safari கருவிப்பட்டியில் உள்ள பகிர்வு பொத்தானை (மேல் அம்புக்குறி கொண்ட சதுரம்) தட்டவும்.',
    step2: 'கீழே உருட்டி “முகப்புத் திரையில் சேர்” (+) என்பதைத் தட்டவும்.',
    step3: 'மேல் வலது மூலையில் சேர் என்பதைத் தட்டவும் — COSMORA செயலியை எந்த நேரத்திலும் ஆஃப்லைனில் திறக்கலாம்.',
    gotIt: 'சரி'
  }
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  lang = 'en'
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const copy = COPY[lang] || COPY.en;

  // If already running as an installed PWA, hide the button
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop flow
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title={copy.installTitle}
        aria-label={copy.installTitle}
        className={`flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 px-3.5 py-1.5 text-xs font-mono font-bold text-white shadow-lg shadow-cyan-950/50 cursor-pointer transition active:scale-95 ${className}`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{copy.install}</span>
      </button>
    );
  }

  // iOS Safari flow (beforeinstallprompt is not supported by WebKit)
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center gap-1.5 rounded-[10px] border border-cyan-500/40 bg-surface/65 hover:bg-surface-2 px-3 py-1.5 text-xs font-mono font-medium text-cyan-300 transition cursor-pointer ${className}`}
        >
          <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
          <span>{copy.installIos}</span>
        </button>

        <GlassModal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          size="sm"
          title={copy.iosHeading}
          closeLabel={copy.iosClose}
          icon={
            <div className="rounded-xl border border-line bg-surface-2 p-2 text-atmo">
              <Smartphone className="h-4 w-4" aria-hidden="true" />
            </div>
          }
        >
          <div className="space-y-4 overflow-y-auto p-5 text-ink-2 font-sans">
            <div className="space-y-3 text-xs leading-relaxed text-ink-2">
              <p className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 font-mono font-bold text-cyan-400">1</span>
                <span>{copy.step1}</span>
              </p>
              <p className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 font-mono font-bold text-cyan-400">2</span>
                <span>{copy.step2}</span>
              </p>
              <p className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 font-mono font-bold text-cyan-400">3</span>
                <span>{copy.step3}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="lg-btn lg-btn--primary min-h-10 w-full rounded-[10px] font-mono text-xs font-bold"
            >
              {copy.gotIt}
            </button>
          </div>
        </GlassModal>
      </>
    );
  }

  return null;
};

export default PWAInstallButton;
