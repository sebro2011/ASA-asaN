/**
 * NOVA AI — router (Phase 3A)
 * -----------------------------------------------------------------------------
 * A ~150-line history router instead of a routing dependency: the app already
 * spoke the History API (the legacy `/cosmovision` bridge), the deployment is a
 * single SPA rewrite (`vercel.json`), and a hand-written table makes the
 * Explore alias and the workspace routes explicit in one readable file.
 *
 * Pure parsing functions are exported separately so they can be unit-tested
 * without a DOM (see scripts/test-workspace-shell.mjs).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import type { TabId } from '../ui/navigation';
import { NAV_ENTRIES } from '../ui/navigation';

export type RouteName =
  | 'home'
  /** The NOVA workspace dashboard, moved off the front door in the recovery. */
  | 'workspace'
  | 'chat'
  | 'news'
  | 'projects'
  | 'documents'
  | 'writing'
  | 'research'
  | 'code'
  | 'knowledge'
  | 'tasks'
  | 'intelligence'
  /** Reality Lab: fork a baseline universe and compare runs (COSMORA V3). */
  | 'reality-lab'
  | 'guardian'
  | 'settings'
  | 'search'
  | 'profile'
  | 'explore'
  | 'notFound';

export interface AppRoute {
  name: RouteName;
  /** Detail id for `/chat/:id`, `/projects/:id`, `/documents/:id` … */
  id?: string;
  /** Optional surface mode (e.g. `/forge` deep-linking directly into Hypothesis Forge). */
  mode?: 'forge';
  /** Explore destination when `name === 'explore'`. */
  tab?: TabId;
  /** Canonical pathname this route resolves to. */
  path: string;
}

const DETAIL_SEGMENTS: Record<string, RouteName> = {
  chat: 'chat',
  projects: 'projects',
  documents: 'documents',
  writing: 'writing',
  research: 'research',
  code: 'code',
};

const FLAT_SEGMENTS: Record<string, RouteName> = {
  workspace: 'workspace',
  chat: 'chat',
  news: 'news',
  projects: 'projects',
  documents: 'documents',
  writing: 'writing',
  research: 'research',
  code: 'code',
  knowledge: 'knowledge',
  tasks: 'tasks',
  intelligence: 'intelligence',
  'reality-lab': 'reality-lab',
  guardian: 'guardian',
  settings: 'settings',
  search: 'search',
  profile: 'profile',
};

const TAB_IDS = new Set<string>(NAV_ENTRIES.map((entry) => entry.id));

export function isTabId(value: string): value is TabId {
  return TAB_IDS.has(value);
}

/** Normalise a pathname: single leading slash, no trailing slash, no query/hash. */
export function normalisePath(pathname: string): string {
  let path = String(pathname || '/').split('?')[0].split('#')[0];
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path || '/';
}

/**
 * Normalise a navigation destination without throwing away its query or hash.
 * `normalisePath` is intentionally pathname-only for route matching; a Link to
 * `#gravity` still needs to reach the browser with that fragment intact.
 */
export function normaliseDestination(destination: string): string {
  const value = String(destination || '/');
  const suffixAt = value.search(/[?#]/);
  const path = normalisePath(suffixAt === -1 ? value : value.slice(0, suffixAt));
  return `${path}${suffixAt === -1 ? '' : value.slice(suffixAt)}`;
}

export function parseRoute(pathname: string): AppRoute {
  const path = normalisePath(pathname);
  if (path === '/') return { name: 'home', path: '/' };

  const parts = path
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });

  // Legacy shareable route: `/cosmovision` stays valid forever.
  if (parts[0] === 'cosmovision' && parts.length === 1) {
    return { name: 'explore', tab: 'space-shorts', path: '/cosmovision' };
  }

  // `/space-shorts` is what this destination was called before the rename, and
  // the docs promised those links keep working. It resolves to the same page and
  // reports the canonical `/cosmovision` path, which App.tsx then writes into the
  // address bar — one destination, one URL, old bookmarks included.
  if (parts[0] === 'space-shorts' && parts.length === 1) {
    return { name: 'explore', tab: 'space-shorts', path: '/cosmovision' };
  }

  if (parts[0] === 'explore' && parts.length === 2 && parts[1] === 'news') {
    // The old Explore news destination now lives in the dedicated News hub.
    return { name: 'news', path: '/news' };
  }

  if (parts[0] === 'explore') {
    if (parts.length === 1) return { name: 'explore', tab: 'home', path: '/explore' };
    // The in-Explore assistant tab was retired in favour of the NOVA chat
    // workspace. Old bookmarks keep working: they resolve to the chat surface.
    if (parts.length === 2 && parts[1] === 'assistant') return { name: 'chat', path: '/chat' };
    if (parts.length === 2 && parts[1] === 'ar') return { name: 'explore', tab: '3d', path };
    if (parts.length === 2 && isTabId(parts[1])) {
      const tab = parts[1];
      return { name: 'explore', tab, path: tab === 'space-shorts' ? '/cosmovision' : `/explore/${tab}` };
    }
    return { name: 'notFound', path };
  }

  // Direct shareable deep link into Hypothesis Forge inside the chat workspace.
  if (parts[0] === 'forge' && parts.length === 1) {
    return { name: 'chat', mode: 'forge', path: '/forge' };
  }

  if (parts.length === 1) {
    const flat = FLAT_SEGMENTS[parts[0]];
    if (flat) return { name: flat, path };
    return { name: 'notFound', path };
  }

  if (parts.length === 2) {
    const detail = DETAIL_SEGMENTS[parts[0]];
    if (detail && parts[1]) return { name: detail, id: parts[1], path };
  }

  return { name: 'notFound', path };
}

/** Canonical pathname for a workspace destination. */
export function routeHref(
  name: RouteName,
  options: { id?: string; tab?: TabId; mode?: 'forge' } = {},
): string {
  if (name === 'home') return '/';
  if (name === 'workspace') return '/workspace';
  if (name === 'notFound') return '/404';
  if (name === 'chat' && options.mode === 'forge') return '/forge';
  if (name === 'explore') {
    const tab = options.tab ?? 'home';
    return tab === 'home' ? '/explore' : tab === 'space-shorts' ? '/cosmovision' : `/explore/${tab}`;
  }
  const base = `/${name}`;
  return options.id ? `${base}/${encodeURIComponent(options.id)}` : base;
}

export const NAVIGATE_EVENT = 'nova:navigate';

export interface NavigateOptions {
  replace?: boolean;
  state?: Record<string, unknown>;
}

/**
 * Validates an internal chat return route recorded when entering `/forge`.
 * Only accepts canonical same-origin `/chat` or `/chat/:id` paths so untrusted
 * or malformed history state can never redirect outside chat, loop back into
 * `/forge`, or invent a conversation ID.
 */
export function resolveForgeReturnPath(candidate: unknown): string {
  if (typeof candidate !== 'string') return '/chat';
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || /[\r\n\0]/.test(trimmed)) {
    return '/chat';
  }
  const parsed = parseRoute(trimmed);
  if (parsed.name === 'chat' && parsed.mode !== 'forge') {
    return parsed.id ? routeHref('chat', { id: parsed.id }) : '/chat';
  }
  return '/chat';
}

/** Reads and validates the originating chat return path stored in browser history state. */
export function readForgeReturnPath(): string {
  if (typeof window === 'undefined') return '/chat';
  const state = window.history.state as { forgeReturnTo?: unknown } | null;
  return resolveForgeReturnPath(state?.forgeReturnTo);
}

export function navigate(to: string, options: NavigateOptions = {}): void {
  if (typeof window === 'undefined') return;
  const next = normaliseDestination(to);
  const nextPath = normalisePath(next);
  const current = normalisePath(window.location.pathname);
  const currentHash = window.location.hash;
  const currentUrl = `${current}${window.location.search}${currentHash}`;
  if (next === currentUrl) {
    // Same destination: still notify listeners so panels can reset (e.g. a
    // second press of the active nav item should not stack history entries).
    window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: { path: nextPath } }));
    return;
  }
  const nextState: Record<string, unknown> = { ...(options.state || {}), novaRoute: nextPath };
  if (nextPath === '/forge') {
    let returnPath: string | null = null;
    if (options.state && 'forgeReturnTo' in options.state) {
      const validated = resolveForgeReturnPath(options.state.forgeReturnTo);
      if (validated !== '/chat') returnPath = validated;
    } else {
      const origin = parseRoute(current);
      if (origin.name === 'chat' && origin.mode !== 'forge' && origin.id) {
        returnPath = routeHref('chat', { id: origin.id });
      }
    }
    if (returnPath) {
      nextState.forgeReturnTo = returnPath;
    } else {
      delete nextState.forgeReturnTo;
    }
  }
  const method = options.replace ? 'replaceState' : 'pushState';
  window.history[method](nextState, '', next);
  window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: { path: nextPath } }));

  // pushState does not emit hashchange. Same-path fragment navigation still
  // needs it: Science Labs and the Earth lab use that event to select a panel.
  const nextHash = next.includes('#') ? next.slice(next.indexOf('#')) : '';
  if (nextPath === current && nextHash !== currentHash) {
    window.dispatchEvent(new Event('hashchange'));
  }
}

const RouterContext = createContext<{ path: string; route: AppRoute } | null>(null);

function currentPath(): string {
  if (typeof window === 'undefined') return '/';
  return normalisePath(window.location.pathname);
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState<string>(currentPath);

  useEffect(() => {
    const onPop = () => setPath(currentPath());
    const onNavigate = (event: Event) => {
      const detail = (event as CustomEvent<{ path?: string }>).detail;
      setPath(normalisePath(detail?.path || currentPath()));
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener(NAVIGATE_EVENT, onNavigate);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener(NAVIGATE_EVENT, onNavigate);
    };
  }, []);

  const value = useMemo(() => ({ path, route: parseRoute(path) }), [path]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRoute(): AppRoute {
  const context = useContext(RouterContext);
  // Falling back to the live URL keeps components usable in isolation (tests,
  // story-style rendering) without a provider.
  return context ? context.route : parseRoute(currentPath());
}

export function useNavigate() {
  return useCallback((to: string, options?: NavigateOptions) => navigate(to, options), []);
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  to: string;
  replace?: boolean;
  children: ReactNode;
};

/**
 * Anchor that participates in client-side routing while keeping real link
 * semantics: middle-click, ⌘/Ctrl-click, right-click and "open in new tab" all
 * behave exactly as a browser link should.
 */
export function Link({ to, replace, onClick, children, ...rest }: LinkProps) {
  const handleClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (rest.target && rest.target !== '_self') return;
    event.preventDefault();
    navigate(to, { replace });
  };

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
