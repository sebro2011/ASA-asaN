import { useId } from 'react';

/** The same orbital mark on the welcome screen and the navigation bar. */
export function CosmoraMark() {
  const id = useId();
  return (
    <svg viewBox="0 0 52 52" fill="none" className="cosmora-mark" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx=".25" cy=".16" r=".9">
          <stop stopColor="#fff" />
          <stop offset=".36" stopColor="#a4deff" />
          <stop offset=".72" stopColor="#8093ff" />
          <stop offset="1" stopColor="#463a9b" />
        </radialGradient>
      </defs>
      <circle cx="26" cy="26" r="16" fill={`url(#${id})`} />
      <g transform="rotate(-30 26 26)">
        <path d="M10 20C-8 24 0 33 26 33S60 24 42 20" stroke="white" strokeWidth="2.3" strokeLinecap="round" />
        <circle cx="47" cy="17" r="2.1" fill="white" />
      </g>
    </svg>
  );
}
