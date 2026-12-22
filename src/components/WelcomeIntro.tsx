import { useLayoutEffect, useRef, type RefObject } from 'react';
import { CosmoraMark } from '../ui/CosmoraMark';

type IntroProps = {
  destination?: RefObject<HTMLDivElement | null>;
  onFinish?: () => void;
};

/** The lazy-route fallback holds the same opening frame until Welcome is ready. */
export function WelcomeIntro({ destination, onFinish }: IntroProps) {
  const planet = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const mark = planet.current;
    const target = destination?.current?.querySelector('svg');
    if (!onFinish) return;
    if (!mark || !target) return onFinish();

    // Match the actual header position, including safe areas and the mobile layout.
    const from = mark.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    if (from.width) {
      mark.style.setProperty('--flight-x', `${to.left - from.left + (to.width - from.width) / 2}px`);
      mark.style.setProperty('--flight-y', `${to.top - from.top + (to.height - from.height) / 2}px`);
      mark.style.setProperty('--flight-scale', String(to.width / from.width));
    }

    // Paint the opening frame before starting either clock. A slow first
    // render must not spend the animation budget mounting the page.
    const dialog = mark.closest<HTMLElement>('.welcome-screen');
    let timer: number | undefined;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        dialog?.style.setProperty('--intro-play', 'running');
        // Stylesheets can disable motion altogether. Otherwise let animationend
        // drive the handoff, with room for a slow compositor before the failsafe.
        if (mark.getAnimations?.().length === 0) return onFinish();
        timer = window.setTimeout(onFinish, 5000);
      });
    });
    window.addEventListener('resize', onFinish);
    return () => {
      cancelAnimationFrame(frame);
      dialog?.style.removeProperty('--intro-play');
      window.clearTimeout(timer);
      window.removeEventListener('resize', onFinish);
    };
  }, [destination, onFinish]);

  return (
    <div className="welcome-intro" aria-hidden="true" onClick={onFinish}>
      <div className="welcome-intro__sky" />
      <div className="welcome-intro__center">
        <div className="welcome-intro__orbits">
          <span /><span /><span />
        </div>
        <div className="welcome-intro__planet" ref={planet}
          onAnimationEnd={event => {
            if (event.animationName === 'welcome-flight') onFinish?.();
          }}>
          <CosmoraMark />
        </div>
        <div className="welcome-intro__name">COSMORA</div>
      </div>
    </div>
  );
}
