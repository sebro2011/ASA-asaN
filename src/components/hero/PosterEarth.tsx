'use client';

/**
 * PosterEarth — the static, art-directed Earth composition.
 *
 * Kept in its own module so the hero can render the poster immediately without
 * pulling three.js / @react-three/fiber into the initial bundle. Uses a
 * responsive `<img>` with `fetchPriority="high"` so the browser preload scanner
 * can prioritize LCP discovery and deliver the 1024px mobile variant (65 KB)
 * instead of the full 2048px texture (232 KB) on narrow viewports.
 */

import { memo } from 'react';

export const HERO_EARTH_IMAGE_SRC = '/textures/earth/earth-day-1024.webp';
export const HERO_EARTH_IMAGE_SRCSET =
  '/textures/earth/earth-day-1024.webp 1024w, /textures/earth/earth-day.webp 2048w';
export const HERO_EARTH_IMAGE_SIZES = '(max-width: 640px) 92vw, 62vw';
export const HERO_EARTH_IMAGE_WIDTH = 1024;
export const HERO_EARTH_IMAGE_HEIGHT = 512;

export const PosterEarth = memo(function PosterEarth({ className = '' }: { className?: string }) {
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      {/* Subtle orbital sky-scatter aura behind Earth */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_74%_62%,rgba(42,134,224,0.26),rgba(5,9,18,0)_60%)]" />

      {/* NASA Blue Marble static globe with sunlit Rayleigh limb and night terminator */}
      <div
        className="absolute -right-[18%] bottom-[-38%] h-[118%] w-[92%] overflow-hidden rounded-full shadow-[0_0_130px_38px_rgba(38,128,224,0.34)] sm:-right-[8%] sm:bottom-[-30%] sm:h-[108%] sm:w-[62%]"
        style={{
          transform: 'rotate(-12deg)',
          maskImage: 'radial-gradient(circle at 50% 50%, black 58%, transparent 72%)',
          WebkitMaskImage: 'radial-gradient(circle at 50% 50%, black 58%, transparent 72%)'
        }}
      >
        <picture>
          <source
            srcSet="/textures/earth/earth-day-1024.webp 1024w, /textures/earth/earth-day.webp 2048w"
            sizes="(max-width: 640px) 92vw, 62vw"
            type="image/webp"
          />
          <img
            src="/textures/earth/earth-day-1024.webp"
            srcSet="/textures/earth/earth-day-1024.webp 1024w, /textures/earth/earth-day.webp 2048w"
            sizes="(max-width: 640px) 92vw, 62vw"
            width={1024}
            height={512}
            fetchPriority="high"
            decoding="async"
            alt=""
            className="h-full w-full object-cover object-center"
          />
        </picture>
        <div className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_16px_14px_46px_rgba(125,211,252,0.42),inset_-62px_-44px_110px_rgba(2,6,16,0.92)]" />
      </div>

      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_38%_18%,rgba(94,211,242,0.12),transparent_58%)]" />
    </div>
  );
});

export default PosterEarth;
