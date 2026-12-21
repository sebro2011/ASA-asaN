'use client';

/**
 * MobileTabBar — thumb-reachable primary navigation on phones and small tablets.
 *
 * Primary destinations; everything else is one level deeper in the sheet. The
 * bar respects the device safe area and never overlaps page content because the
 * app shell reserves matching bottom padding.
 */

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Clapperboard, Grid2x2, House, Leaf, MoreHorizontal, X } from 'lucide-react';
import { NAV_ENTRIES, NAV_GROUPS, type TabId } from './navigation';
import type { SupportedLanguage } from '../i18n/translations';
import { cx } from './primitives';
import { useBodyScrollLock, useEscape, useFocusTrap, useMediaQuery } from '../app/hooks';
import Glass from './Glass';

const ITEMS: Array<{
  id: TabId | 'menu';
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  labels: Record<SupportedLanguage, string>;
}> = [
  { id: 'home', icon: House, labels: { en: 'Home', si: 'මුල් පිටුව', ta: 'முகப்பு' } },
  { id: 'earth', icon: Leaf, labels: { en: 'Earth', si: 'පෘථිවිය', ta: 'பூமி' } },
  { id: 'space-shorts', icon: Clapperboard, labels: { en: 'CosmoVision', si: 'CosmoVision', ta: 'CosmoVision' } },
  { id: 'saved', icon: Grid2x2, labels: { en: 'Saved', si: 'සුරැකි', ta: 'சேமிப்பு' } },
  { id: 'menu', icon: MoreHorizontal, labels: { en: 'More', si: 'තව', ta: 'மேலும்' } }
];

export default function MobileTabBar({
  activeTab,
  onTabChange,
  lang
}: {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  lang: SupportedLanguage;
}) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const desktop = useMediaQuery('(min-width: 1024px)');
  useEffect(() => {
    if (desktop) setMenuOpen(false);
  }, [desktop]);
  // Same contract as the header sheet: Escape closes, Tab stays inside, and the
  // page behind does not scroll under the panel.
  const menuSheetRef = useRef<HTMLDivElement>(null);
  useEscape(menuOpen, () => setMenuOpen(false));
  useFocusTrap(menuOpen, menuSheetRef);
  useBodyScrollLock(menuOpen);

  const select = (tab: TabId) => {
    onTabChange(tab);
    setMenuOpen(false);
  };

  return (
    <>
      <Glass
        as="nav"
        tone="strong"
        specular
        aria-label={t('navPrimaryMobile')}
        className="cosmora-dock lg-nav lg-specular fixed z-[var(--lg-z-nav)] lg:hidden"
      >
        <div className="mx-auto flex max-w-lg items-stretch justify-between px-1.5 pt-1.5">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.id !== 'menu' && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => (item.id === 'menu' ? setMenuOpen(true) : select(item.id))}
                aria-current={active ? 'page' : undefined}
                aria-label={item.labels[lang] || item.labels.en}
                className="relative flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-1.5"
              >
                <span
                  className={cx(
                    'grid h-7 w-12 place-items-center rounded-full transition-colors',
                    active ? 'bg-atmo/15 text-atmo' : 'text-ink-3'
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2 : 1.7} />
                </span>
                <span
                  className={cx(
                    'max-w-full truncate text-[10px] font-medium leading-tight',
                    active ? 'text-ink' : 'text-ink-4'
                  )}
                >
                  {item.labels[lang] || item.labels.en}
                </span>
              </button>
            );
          })}
        </div>
      </Glass>

      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[var(--lg-z-sheet)] lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={t('navAllDestinations')}
          >
            <div aria-hidden="true" className="absolute inset-0 bg-void/85 glass-inset" onClick={() => setMenuOpen(false)} />
            <motion.div
              initial={{ y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              ref={menuSheetRef}
              className="cosmora-sheet cosmora-sheet--bottom lg-elevated absolute overflow-y-auto px-4 pb-4 pt-3"
            >
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line-strong" />
              <div className="flex items-center justify-between">
                <p className="eyebrow">{t('navAllDestinations')}</p>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label={t('navCloseDestinations')}
                  className="grid h-10 w-10 place-items-center rounded-lg border border-line text-ink-2"
                >
                  <X className="h-4 w-4" strokeWidth={1.8} />
                </button>
              </div>
              {NAV_GROUPS.map((group) => (
                <div key={group.id} className="mt-4">
                  <p className="mb-2 text-[10.5px] font-medium uppercase tracking-[0.14em] text-ink-4">
                    {group.labels[lang] || group.labels.en}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {NAV_ENTRIES.filter((entry) => entry.group === group.id).map((entry) => {
                      const Icon = entry.icon;
                      const active = entry.id === activeTab;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => select(entry.id)}
                          className={cx(
                            'flex min-h-[62px] flex-col items-start justify-between rounded-xl border p-2.5 text-left',
                            active ? 'border-atmo/40 bg-atmo/10' : 'border-line/70 bg-surface/50'
                          )}
                        >
                          <Icon className="h-4 w-4 text-atmo" strokeWidth={1.7} />
                          <span className="mt-2 line-clamp-2 text-[11.5px] font-medium leading-tight text-ink">
                            {entry.labels[lang] || entry.labels.en}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
