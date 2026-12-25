'use client';

/**
 * AppHeader — primary navigation, language switching and global actions.
 *
 * Desktop: grouped dropdown menus (Explore / Earth / Solar System / Assistant)
 * with a persistent "Ask NOVA" action and a compact data-status cluster.
 * Mobile: brand + language + menu sheet (the bottom tab bar handles fast travel).
 *
 * All menus are real buttons with `aria-expanded` / `aria-haspopup`, close on
 * Escape and outside click, and every item is keyboard reachable.
 */

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  Check,
  Globe2,
  Menu,
  Newspaper,
  Search,
  Sparkles,
  X,
  Command,
  Download,
  ArrowLeft
} from 'lucide-react';
import type { SupportedLanguage } from '../i18n/translations';
import { NAV_ENTRIES, NAV_GROUPS, type TabId } from './navigation';
import { cx } from './primitives';
import { useBodyScrollLock, useEscape, useFocusTrap, useMediaQuery } from '../app/hooks';
import UpdateViewer, { updateDialogId, updatesLabel } from './UpdateViewer';
import { CosmoraMark } from './CosmoraMark';
import AmbientSoundscapeControl from '../components/AmbientSoundscapeControl';
import { LANGUAGES, selectLanguage } from './languages';

function useOutsideClose(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handlePointer = (event: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('touchstart', handlePointer, { passive: true });
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('touchstart', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);
  return ref;
}

export interface AppHeaderProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  onOpenExport?: () => void;
  dataStatus?: React.ReactNode;
  lang: SupportedLanguage;
  /**
   * Returns to the NOVA workspace shell. Explore is a secondary surface inside
   * NOVA, so its header always offers the way back (Phase 3A).
   */
  onExitToWorkspace?: () => void;
  workspaceLabel?: string;
  /**
   * Opens the NOVA chat workspace. The legacy in-Explore assistant tab was
   * retired; every AI entry point now lands on the one chat surface.
   */
  onOpenChat?: () => void;
}

export default function AppHeader({
  activeTab,
  onTabChange,
  onOpenExport,
  dataStatus,
  lang,
  onExitToWorkspace,
  workspaceLabel = 'NOVA Workspace',
  onOpenChat
}: AppHeaderProps) {
  const { t, i18n } = useTranslation();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [langOpen, setLangOpen] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const desktop = useMediaQuery('(min-width: 1024px)');
  useEffect(() => {
    if (desktop) setMobileOpen(false);
  }, [desktop]);
  // The backdrop was the only way to dismiss the drawer with a pointer; a
  // keyboard user had no exit other than tabbing to the close button. The sheet
  // is a modal (role=dialog, aria-modal), so Tab must not walk out of it into the
  // page behind — the same trap the drawer and command palette already use.
  const mobileSheetRef = useRef<HTMLDivElement>(null);
  useEscape(mobileOpen, () => setMobileOpen(false));
  useFocusTrap(mobileOpen, mobileSheetRef);
  useBodyScrollLock(mobileOpen);
  const headerRef = useOutsideClose(() => {
    setOpenGroup(null);
    setLangOpen(false);
  });

  const current = LANGUAGES.find((item) => item.code === lang) || LANGUAGES[0];

  const changeLanguage = (code: SupportedLanguage) => {
    selectLanguage(i18n, code);
    setLangOpen(false);
    setMobileOpen(false);
  };

  const go = (tab: TabId) => {
    onTabChange(tab);
    setOpenGroup(null);
    setMobileOpen(false);
  };

  return (
    <div ref={headerRef} className="cosmora-header">
      <header className="cosmora-header__row lg-nav">
        {/* Brand ------------------------------------------------------------ */}
        <button
          type="button"
          onClick={() => go('home')}
          className="group flex min-w-0 items-center gap-2.5 rounded-lg text-left"
          aria-label={`${t('appName')} — ${t('navHome')}`}
        >
          <CosmoraMark />
          <span className="cosmora-wordmark">COSMORA</span>
        </button>

        {onExitToWorkspace ? (
          <button
            type="button"
            onClick={onExitToWorkspace}
            className="cosmora-workspace-link hidden shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface/60 px-2.5 py-1.5 text-[11.5px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink sm:inline-flex"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} />
            {workspaceLabel}
          </button>
        ) : null}

        {/* Desktop navigation ---------------------------------------------- */}
        <nav className="cosmora-nav" aria-label={t('navPrimary')}>
          <button
            type="button"
            onClick={() => go('home')}
            aria-current={activeTab === 'home' ? 'page' : undefined}
            className={cx(
              'rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
              activeTab === 'home' ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:bg-surface-2/60 hover:text-ink'
            )}
          >
            {t('navHome')}
          </button>

          {NAV_GROUPS.map((group) => {
            const items = NAV_ENTRIES.filter((entry) => entry.group === group.id);
            const isActive = items.some((item) => item.id === activeTab);
            const isOpen = openGroup === group.id;
            return (
              <div key={group.id} className="relative">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  data-active={isActive || undefined}
                  aria-haspopup="menu"
                  onClick={() => { setLangOpen(false); setOpenGroup(isOpen ? null : group.id); }}
                  className={cx(
                    'flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
                    isActive
                      ? 'bg-surface-2/85 text-ink'
                      : isOpen
                        ? 'bg-surface-2/60 text-ink'
                        : 'text-ink-2 hover:bg-surface-2/50 hover:text-ink'
                  )}
                >
                  {isActive ? <span className="h-1.5 w-1.5 rounded-full bg-atmo" aria-hidden="true" /> : null}
                  {group.labels[lang] || group.labels.en}
                  <ChevronDown
                    className={cx('h-3.5 w-3.5 text-ink-4 transition-transform', isOpen && 'rotate-180')}
                    strokeWidth={1.8}
                  />
                </button>

                <AnimatePresence>
                  {isOpen ? (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 6, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.99 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="lg-menu lg-specular absolute left-0 top-[calc(100%+10px)] w-[340px] overflow-hidden rounded-[14px] border border-line bg-abyss/95 p-1.5 shadow-[0_28px_70px_-30px_rgba(0,0,0,0.95)] glass-strong"
                    >
                      {items.map((item) => {
                        const Icon = item.icon;
                        const active = item.id === activeTab;
                        return (
                          <button
                            key={item.id}
                            role="menuitem"
                            type="button"
                            aria-current={active ? 'page' : undefined}
                            onClick={() => go(item.id)}
                            className={cx(
                              'flex w-full items-start gap-3 rounded-[10px] px-3 py-2.5 text-left transition-colors',
                              active ? 'bg-surface-2' : 'hover:bg-surface-2/70'
                            )}
                          >
                            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-line bg-surface/80">
                              <Icon className="h-3.5 w-3.5 text-atmo" strokeWidth={1.7} />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[13px] font-medium text-ink">
                                {item.labels[lang] || item.labels.en}
                              </span>
                              <span className="mt-0.5 block text-[11px] leading-snug text-ink-4">
                                {item.hint[lang] || item.hint.en}
                              </span>
                            </span>
                            {active ? <Check className="ml-auto mt-1 h-3.5 w-3.5 text-atmo" strokeWidth={2} /> : null}
                          </button>
                        );
                      })}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            );
          })}

        </nav>

        <div className="cosmora-actions">
          {dataStatus ? <div className="cosmora-status">{dataStatus}</div> : null}

          <button type="button" aria-haspopup="dialog" aria-expanded={updatesOpen} aria-controls={updatesOpen ? updateDialogId : undefined}
            title={updatesLabel[lang]} aria-label={updatesLabel[lang]}
            onClick={() => setUpdatesOpen(true)} className="cosmora-updates-button shrink-0 rounded-lg border border-line bg-surface/60 text-ink-2 hover:text-ink">
            <Newspaper size={17}/>
          </button>
          <AmbientSoundscapeControl lang={lang} />
          {/* Language ------------------------------------------------------ */}
          <div className="relative">
            <button
              type="button"
              onClick={() => { setOpenGroup(null); setLangOpen((open) => !open); }}
              aria-expanded={langOpen}
              aria-haspopup="menu"
              aria-label={`${t('navLanguage')}: ${current.native}`}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface/60 px-2.5 text-[12px] text-ink-2 transition-colors hover:border-line-strong hover:text-ink lg:h-9"
            >
              <Globe2 className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span className="font-medium">{current.script}</span>
              <ChevronDown className="h-3 w-3 text-ink-4" strokeWidth={1.9} />
            </button>
            <AnimatePresence>
              {langOpen ? (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.15 }}
                  className="lg-menu lg-specular absolute right-0 top-[calc(100%+8px)] w-56 overflow-hidden rounded-[12px] border border-line bg-abyss/97 p-1.5 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.95)] glass-strong"
                >
                  <p className="px-2.5 pb-1 pt-1.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-ink-4">
                    {t('navLanguage')}
                  </p>
                  {LANGUAGES.map((item) => (
                    <button
                      key={item.code}
                      role="menuitemradio"
                      aria-checked={item.code === current.code}
                      type="button"
                      onClick={() => changeLanguage(item.code)}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                    >
                      <span>
                        <span className="block text-ink">{item.native}</span>
                        <span className="text-[10.5px] text-ink-4">{item.english}</span>
                      </span>
                      {item.code === current.code ? <Check className="h-3.5 w-3.5 text-atmo" strokeWidth={2} /> : null}
                    </button>
                  ))}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => {
              setOpenGroup(null);
              setMobileOpen(false);
              onOpenChat?.();
            }}
            className="cosmora-ask hidden h-9 items-center gap-1.5 rounded-lg bg-atmo px-3 text-[12.5px] font-semibold text-[#04202b] transition-colors hover:bg-atmo-soft sm:flex"
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
            {t('navAskNova')}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label={t('navOpen')}
            aria-expanded={mobileOpen}
            className="cosmora-menu-button"
          >
            <Menu className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>
      </header>

      {updatesOpen && <UpdateViewer lang={lang} close={() => setUpdatesOpen(false)} />}
      {/* Mobile sheet ----------------------------------------------------- */}
      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="cosmora-menu-layer fixed inset-0 z-[var(--lg-z-modal)]"
            role="dialog"
            aria-modal="true"
            aria-label={t('navPrimary')}
          >
            <div aria-hidden="true" className="absolute inset-0 bg-void/80 glass-inset" onClick={() => setMobileOpen(false)} />
            <motion.div
              initial={{ y: -16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -12, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              ref={mobileSheetRef}
              className="cosmora-sheet cosmora-sheet--top lg-elevated absolute overflow-y-auto px-4 pb-6 pt-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-4">{t('navNavigate')}</span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label={t('navClose')}
                  className="grid h-10 w-10 place-items-center rounded-lg border border-line text-ink-2"
                >
                  <X className="h-4 w-4" strokeWidth={1.8} />
                </button>
              </div>

              {onExitToWorkspace ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onExitToWorkspace();
                  }}
                  className="mt-4 flex w-full items-center gap-2 rounded-xl border border-atmo/30 bg-atmo/10 px-3.5 py-3 text-left"
                >
                  <ArrowLeft className="h-4 w-4 text-atmo" strokeWidth={1.8} />
                  <span className="text-sm font-medium text-ink">{workspaceLabel}</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => go('home')}
                className="mt-2 flex w-full items-center justify-between rounded-xl border border-line bg-surface/70 px-3.5 py-3 text-left"
              >
                <span className="text-sm font-medium text-ink">{t('navMissionOverview')}</span>
                <Search className="h-4 w-4 text-ink-3" strokeWidth={1.7} />
              </button>

              <button type="button" aria-haspopup="dialog" aria-expanded={updatesOpen} aria-controls={updatesOpen ? updateDialogId : undefined}
                onClick={() => { setMobileOpen(false); setUpdatesOpen(true); }}
                className="mt-2 flex w-full items-center justify-between rounded-xl border border-line bg-surface/70 px-3.5 py-3 text-left text-sm text-ink">
                {updatesLabel[lang]} <Newspaper size={16}/>
              </button>
              {NAV_GROUPS.map((group) => (
                <div key={group.id} className="mt-5">
                  <p className="eyebrow mb-2">{group.labels[lang] || group.labels.en}</p>
                  <div className="grid gap-1.5">
                    {NAV_ENTRIES.filter((entry) => entry.group === group.id).map((entry) => {
                      const Icon = entry.icon;
                      const active = entry.id === activeTab;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => go(entry.id)}
                          className={cx(
                            'flex min-h-[44px] items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors',
                            active ? 'border-atmo/40 bg-atmo/10' : 'border-line/70 bg-surface/40'
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0 text-atmo" strokeWidth={1.7} />
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-medium text-ink">
                              {entry.labels[lang] || entry.labels.en}
                            </span>
                            <span className="block truncate text-[10.5px] text-ink-4">
                              {entry.hint[lang] || entry.hint.en}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="mt-6 flex flex-wrap gap-2">
                {onOpenExport ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenExport();
                    }}
                    className="flex h-9 items-center gap-2 rounded-lg border border-line bg-surface/60 px-3 text-[12px] text-ink-2"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.8} />
                    Export single-file HTML
                  </button>
                ) : null}
                <span className="flex h-9 items-center gap-2 rounded-lg border border-line/70 px-3 font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-4">
                  <Command className="h-3 w-3" strokeWidth={1.8} />
                  EN · සිං · தமி
                </span>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
