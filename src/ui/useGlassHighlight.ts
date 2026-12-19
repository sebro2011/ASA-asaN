import { useEffect } from 'react';

const surfaces = [
  '.welcome-screen__content', '.welcome-screen__topics', '.welcome-screen__language',
  '.cosmora-header__row', '.surface-highlight', '.lg-specular', '.nova-card',
].join(',');

/** Move the highlight on the nearest rim, with one measurement per frame.
 * Delegation also covers panels mounted later by lazy routes and dialogs. */
export function useGlassHighlight() {
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const enabled = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    const opaque = window.matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)');
    let frame = 0;
    let current: HTMLElement | null = null;
    let pointer: PointerEvent | null = null;

    const clear = () => {
      current?.style.removeProperty('--shine-x');
      current?.style.removeProperty('--shine-y');
      current = null;
      pointer = null;
    };
    const paint = () => {
      frame = 0;
      if (!pointer || !current?.isConnected) return;
      const box = current.getBoundingClientRect();
      current.style.setProperty('--shine-x', `${pointer.clientX - box.left}px`);
      current.style.setProperty('--shine-y', `${pointer.clientY - box.top}px`);
      pointer = null;
    };
    const move = (event: PointerEvent) => {
      const root = document.documentElement.dataset;
      if (!enabled.matches || opaque.matches || root.novaMotion === 'reduced' || root.novaContrast === 'high') {
        if (current) clear();
        return;
      }
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(surfaces) : null;
      if (current !== target) clear();
      if (!target) return;
      current = target;
      pointer = event;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', clear);
    return () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', clear);
      if (frame) cancelAnimationFrame(frame);
      clear();
    };
  }, []);
}
