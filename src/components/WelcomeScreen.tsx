'use client';

/**
 * WelcomeScreen — first-visit welcome overlay.
 *
 * Design constraints (feature brief):
 *  - Premium but lightweight: a static, decorative space illustration, no video and
 *    no 3D; the departure transition respects reduced motion.
 *  - Swipe to enter, with an equivalent single-tap / keyboard alternative.
 *  - The "Show welcome screen on startup" preference is opt-in (default off)
 *    so returning users are never interrupted unless they asked for it.
 *  - Dialog semantics, labelled controls, Escape-to-dismiss and focus handoff
 *    keep the overlay keyboard and screen-reader accessible.
 *
 * All persistence lives in `lib/welcome`; this component only renders and
 * reports the user's choice through `onDismiss`.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, ChevronDown, ChevronsRight, Sparkles, Globe2, Rocket, Orbit, Earth } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useBodyScrollLock, useFocusTrap } from '../app/hooks';
import { CosmoraMark } from '../ui/CosmoraMark';
import { LANGUAGES, selectLanguage } from '../ui/languages';
import type { TabId } from '../ui/navigation';
import AmbientSoundscapeControl from './AmbientSoundscapeControl';
import { spaceSoundscape } from '../utils/spaceSoundscape';
import { APP_VERSION_LABEL } from '../lib/version';
import { initialShowOnStartup } from '../lib/welcome';
import type { SupportedLanguage } from '../i18n/translations';

export interface WelcomeScreenProps {
  /** Interface language, matching the prop convention of other destinations. */
  lang: SupportedLanguage;
  /** Called once the entry transition finishes, with the current checkbox state. */
  onDismiss: (showOnStartup: boolean) => void;
  reducedMotion?: boolean;
  onNavigate?: (tab: TabId) => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ lang, onDismiss, onNavigate, reducedMotion = false }) => {
  const { t, i18n } = useTranslation();
  const [showOnStartup, setShowOnStartup] = useState<boolean>(() => initialShowOnStartup());
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [departing, setDeparting] = useState(false);
  const progressRef = useRef(0);
  const dragRef = useRef<{ id: number; startX: number; startProgress: number } | null>(null);
  const departingRef = useRef(false);
  const destination = useRef<TabId | null>(null);
  const completedRef = useRef(false);
  const systemReducedMotion = useReducedMotion();
  const quietMotion = reducedMotion || Boolean(systemReducedMotion);

  const updateProgress = (value: number) => {
    const clamped = Math.max(0, Math.min(100, value));
    progressRef.current = clamped;
    setProgress(clamped);
  };

  const enter = useCallback(() => {
    if (departingRef.current) return;
    departingRef.current = true;
    dragRef.current = null;
    setDragging(false);
    updateProgress(100);
    spaceSoundscape.cue('open');
    setDeparting(true);
  }, []);

  const openTopic = (tab: TabId) => {
    if (departingRef.current) return;
    destination.current = tab;
    enter();
  };

  const pointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (departingRef.current || !event.isPrimary || event.button !== 0) return;
    if (!(event.target as Element).closest('[data-swipe-handle]')) return;
    event.currentTarget.focus({ preventScroll: true });
    dragRef.current = { id: event.pointerId, startX: event.clientX, startProgress: progressRef.current };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const pointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const track = trackRef.current;
    if (!track) return;
    const handle = track.querySelector<HTMLElement>('[data-swipe-handle]');
    const travel = track.clientWidth - (handle?.offsetWidth || 40) - 12;
    if (travel > 0) updateProgress(drag.startProgress + (event.clientX - drag.startX) / travel * 100);
  };
  const pointerEnd = (event: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!dragRef.current || dragRef.current.id !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (!cancelled && progressRef.current >= 85) enter();
    else updateProgress(0);
  };
  const sliderKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (departingRef.current) return;
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'End') {
      event.preventDefault();
      enter();
      return;
    }
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 10
      : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -10
      : event.key === 'PageUp' ? 25 : event.key === 'PageDown' ? -25 : 0;
    if (event.key === 'Home' || delta) {
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : progressRef.current + delta;
      if (next >= 100) enter();
      else updateProgress(next);
    }
  };

  // Ref-counted body scroll lock + keyboard focus trap (restores focus on dismiss).
  useBodyScrollLock(true);
  useFocusTrap(true, dialogRef);

  useEffect(() => {
    // Autofocus the primary action so keyboard users land on the obvious next step.
    document.getElementById('welcome-begin')?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        enter();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [enter]);

  return (
    <motion.div
      ref={dialogRef}
      tabIndex={-1}
      className={`welcome-screen${departing ? ' is-departing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
      aria-describedby="welcome-body"
      initial={{ opacity: 0 }}
      animate={departing ? { opacity: 0, scale: quietMotion ? 1 : 1.035 } : { opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: departing ? (quietMotion ? 0 : 0.38) : (quietMotion ? 0 : 0.25), ease: [0.16, 1, 0.3, 1] }}
      onAnimationComplete={() => {
        if (!departing || completedRef.current) return;
        completedRef.current = true;
        onDismiss(showOnStartup);
        if (destination.current) onNavigate?.(destination.current);
      }}
    >
      {/* Decorative AI illustration: the real data inside the app remains sourced. */}
      <div className="welcome-screen__art" aria-hidden="true" />
      <div className="welcome-screen__veil" aria-hidden="true" />
      <div className="welcome-screen__shell">
        <header className="welcome-screen__header">
          <div className="welcome-screen__brand" data-testid="welcome-brand-lockup">
            <CosmoraMark />
            <div>
              <p className="welcome-screen__brand-name">{t('welcomeEyebrow')}</p>
              <p className="welcome-screen__brand-caption">{t('welcomeBrandCaption')}</p>
            </div>
          </div>
          <div className="welcome-screen__tools">
          <AmbientSoundscapeControl lang={lang} />
          <label className="welcome-screen__language">
            <Globe2 size={17} strokeWidth={1.6} aria-hidden="true" />
            <span>{LANGUAGES.find(item => item.code === lang)?.native}</span>
            <ChevronDown size={15} aria-hidden="true" />
            <select
              aria-label={t('navLanguage')}
              value={lang}
              onChange={event => selectLanguage(i18n, event.target.value as SupportedLanguage)}
            >
              {LANGUAGES.map(({ code, native }) => <option key={code} value={code}>{native}</option>)}
            </select>
          </label>
          </div>
        </header>

        <div className="welcome-screen__main">
          <div className="welcome-screen__content">
            <p className="welcome-screen__kicker"><Sparkles size={14} strokeWidth={1.6} aria-hidden="true" /> {t('welcomeKicker')}</p>
            <h1 id="welcome-title" className="welcome-screen__title">{t('welcomeTitle')}</h1>
            <p id="welcome-body" className="welcome-screen__body">{t('welcomeBody')}</p>

            <div className="welcome-screen__actions">
              <button type="button" onClick={enter} disabled={departing} className="welcome-screen__alternative">{t('welcomeSwipeAlternative')} <ArrowRight size={18} aria-hidden="true" /></button>
              <div
                ref={trackRef}
                id="welcome-begin"
                className={`welcome-screen__slide${dragging ? ' is-dragging' : ''}`}
                role="slider"
                tabIndex={0}
                aria-label={t('welcomeSwipe')}
                aria-describedby="welcome-swipe-hint"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
                aria-disabled={departing}
                onPointerDown={pointerDown}
                onPointerMove={pointerMove}
                onPointerUp={(event) => pointerEnd(event)}
                onPointerCancel={(event) => pointerEnd(event, true)}
                onLostPointerCapture={(event) => pointerEnd(event, true)}
                onKeyDown={sliderKeyDown}
              >
                <span className="welcome-screen__slide-fill" style={{ width: `calc(46px + ${progress}% - ${progress * 0.52}px)` }} aria-hidden="true" />
                <span className="welcome-screen__slide-label" style={{ opacity: Math.max(0, 1 - progress / 55) }} aria-hidden="true">{t('welcomeSwipe')}</span>
                <ChevronsRight className="welcome-screen__slide-chevrons" size={18} aria-hidden="true" />
                <span className="welcome-screen__slide-handle" style={{ left: `calc(6px + ${progress}% - ${progress * 0.52}px)` }} data-swipe-handle aria-hidden="true"><ArrowRight size={22} strokeWidth={1.8} /></span>
              </div>
              <p id="welcome-swipe-hint" className="sr-only">{t('welcomeSwipeHint')}</p>
            </div>
            <label className="welcome-screen__preference">
              <input type="checkbox" disabled={departing} checked={showOnStartup} onChange={(event) => setShowOnStartup(event.target.checked)} />
              <span>{t('welcomeShowOnStartup')}</span>
            </label>
          </div>
        </div>

        <footer className="welcome-screen__footer">
          <div className="welcome-screen__topics" role="group" aria-label={t('welcomeTopicsLabel')}>
            <button type="button" onClick={() => openTopic('earth')}><Earth aria-hidden="true" />{t('welcomeEarth')}</button>
            <button type="button" onClick={() => openTopic('missions')}><Rocket aria-hidden="true" />{t('welcomeMissions')}</button>
            <button type="button" onClick={() => openTopic('exoplanets')}><Orbit aria-hidden="true" />{t('welcomeDeepSpace')}</button>
          </div>
          <div className="welcome-screen__footer-meta"><span>{t('welcomeArtwork')}</span><span>{APP_VERSION_LABEL}</span></div>
        </footer>
      </div>
    </motion.div>
  );
};

export default WelcomeScreen;
