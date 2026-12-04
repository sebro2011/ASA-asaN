/**
 * Mobile navigation drawer.
 *
 * A real modal dialog: focus trapped, background scroll locked, Escape and
 * backdrop close, focus restored to the trigger. It is the complete navigation
 * (workspace + Explore destinations + settings), so nothing is reachable only
 * from a hidden gesture.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Plus, X } from 'lucide-react';
import { Link } from './router';
import type { AppRoute } from './router';
import { NovaWordmark } from './Brand';
import { ACCOUNT_NAV, navSections, type WorkspaceNavItem } from './navConfig';
import { useBodyScrollLock, useEscape, useFocusTrap, useMediaQuery } from './hooks';
import { useTheme } from './theme';
import ThemeOptions from './ThemeOptions';
import { NAV_ENTRIES, NAV_GROUPS } from '../ui/navigation';

interface MobileDrawerProps {
  open: boolean;
  route: AppRoute;
  onClose: () => void;
}

export default function MobileDrawer({ open, route, onClose }: MobileDrawerProps) {
  const { t, i18n } = useTranslation();
  const panelRef = useRef<HTMLDivElement>(null);
  const [wasOpen, setWasOpen] = useState(open);
  const { reducedMotion } = useTheme();
  const systemReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const skipMotion = reducedMotion || systemReducedMotion;
  const lang = ((i18n.language || 'en').slice(0, 2) as 'en' | 'si' | 'ta') || 'en';

  useFocusTrap(open, panelRef);
  useBodyScrollLock(open);
  useEscape(open, onClose);

  // Keep only an inert visual shell for the exit animation. Focus and scroll
  // lock are released immediately, and reopening cancels the pending removal.
  useEffect(() => {
    if (open) {
      setWasOpen(true);
      return;
    }
    if (!wasOpen) return;
    if (skipMotion) {
      setWasOpen(false);
      return;
    }
    const timer = window.setTimeout(() => setWasOpen(false), 240);
    return () => window.clearTimeout(timer);
  }, [open, wasOpen, skipMotion]);

  if (!open && (!wasOpen || skipMotion)) return null;

  const linkClass = 'nova-nav-item';

  return (
    <div
      className={`fixed inset-0 z-[var(--lg-z-modal)] lg:hidden ${open ? '' : 'pointer-events-none'}`}
      aria-hidden={open ? undefined : true}
      inert={!open}
      data-state={open ? 'open' : 'closing'}
    >
      {/* The shared backdrop has its own modal z-index; keep it behind the drawer. */}
      <button
        type="button"
        aria-label={t('wsCloseMenu')}
        onClick={onClose}
        className="lg-backdrop nova-drawer-backdrop absolute inset-0 z-0 h-full w-full"
        tabIndex={-1}
      />
      <div
        ref={panelRef}
        role={open ? 'dialog' : undefined}
        aria-modal={open ? 'true' : undefined}
        aria-label={t('wsDrawerNavigation')}
        tabIndex={-1}
        className="lg-elevated nova-drawer absolute inset-y-0 left-0 z-10 flex w-[min(88vw,20rem)] flex-col border-r border-ws-line bg-ws-surface shadow-[var(--ws-shadow-2)]"
      >
        <div className="flex h-14 items-center justify-between gap-2 border-b border-ws-line px-3">
          <Link to="/" className="rounded-lg" onClick={onClose} aria-label="NOVA AI Space Science — Home">
            <NovaWordmark />
          </Link>
          <button
            type="button"
            className="nova-icon-btn min-h-10 min-w-10"
            onClick={onClose}
            aria-label={t('wsCloseMenu')}
            title={t('wsCloseMenu')}
          >
            <X size={18} strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>

        <div
          className="nova-scroll flex-1 overflow-y-auto px-2 py-3"
          style={{ overscrollBehavior: 'contain' }}
          role="region"
          aria-label={t('wsMainNavigation')}
          tabIndex={0}
        >
          <Link to="/chat" onClick={onClose} className="nova-btn nova-btn--primary mb-3 w-full">
            <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
            {t('wsNewChat')}
            <span className="nova-nav-item__flag">3D</span>
          </Link>

          {navSections()
            .filter((section) => section.id !== 'account')
            .map((section) => (
              <section key={section.id} aria-labelledby={`nova-drawer-sec-${section.id}`}>
                <h2 id={`nova-drawer-sec-${section.id}`} className="nova-nav-section">
                  {t(section.labelKey)}
                </h2>
                <ul className="flex list-none flex-col gap-0.5 p-0">
                  {section.items.map((item: WorkspaceNavItem) => {
                    const Icon = item.icon;
                    const active = route.name === item.route;
                    return (
                      <li key={item.id}>
                        <Link
                          to={item.href}
                          onClick={onClose}
                          className={linkClass}
                          aria-current={active ? 'page' : undefined}
                        >
                          <span className="nova-nav-item__icon" aria-hidden="true">
                            <Icon size={17} strokeWidth={active ? 2 : 1.75} />
                          </span>
                          <span className="nova-nav-item__label">{t(item.labelKey)}</span>
                          {item.status === 'planned' ? (
                            <span className="nova-nav-item__flag">{t('wsPlannedFlag')}</span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

          <p className="nova-nav-section">{t('wsDestinations')}</p>
          <ul className="flex list-none flex-col gap-0.5 p-0">
            {NAV_GROUPS.map((group) =>
              NAV_ENTRIES.filter((entry) => entry.group === group.id).map((entry) => {
                const Icon = entry.icon;
                const active = route.name === 'explore' && route.tab === entry.id;
                const href =
                  entry.id === 'space-shorts'
                    ? '/cosmovision'
                    : entry.id === 'home'
                      ? '/explore'
                      : `/explore/${entry.id}`;
                return (
                  <li key={entry.id}>
                    <Link
                      to={href}
                      onClick={onClose}
                      className={linkClass}
                      aria-current={active ? 'page' : undefined}
                    >
                      <span className="nova-nav-item__icon" aria-hidden="true">
                        <Icon className="h-[15px] w-[15px]" strokeWidth={1.7} />
                      </span>
                      <span className="nova-nav-item__label text-[12.5px]">
                        {entry.labels[lang] || entry.labels.en}
                      </span>
                    </Link>
                  </li>
                );
              }),
            )}
          </ul>

          <div className="mt-5">
            <ThemeOptions compact />
          </div>

          <div className="mt-4 border-t border-ws-line pt-2">
            <ul className="flex list-none flex-col gap-0.5 p-0" aria-label={t('navSecAccount')}>
              {ACCOUNT_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <Link to={item.href} onClick={onClose} className={linkClass}>
                      <span className="nova-nav-item__icon" aria-hidden="true">
                        <Icon size={17} strokeWidth={1.75} />
                      </span>
                      <span className="nova-nav-item__label">{t(item.labelKey)}</span>
                      <span className="nova-nav-item__flag">{item.phase}</span>
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link to="/explore" onClick={onClose} className={linkClass}>
                  <span className="nova-nav-item__icon" aria-hidden="true">
                    <ArrowUpRight size={16} strokeWidth={1.8} />
                  </span>
                  <span className="nova-nav-item__label">{t('wsOpenExplore')}</span>
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
