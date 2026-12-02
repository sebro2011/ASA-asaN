/**
 * requestIdleCallback is missing in Safari, so callers feature-detect it.
 * Typed here instead of casting `window` to `any` at each call site.
 */
export interface IdleWindow {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
}

export function idleWindow(): IdleWindow {
  return window as unknown as IdleWindow;
}
