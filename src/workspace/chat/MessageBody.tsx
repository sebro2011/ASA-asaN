/**
 * Assistant message rendering (Phase 3D-1 / Phase 4 lazy highlight optimization).
 *
 * Markdown + GFM + syntax highlighting, rendered to React elements. Raw HTML is
 * never enabled (no `rehype-raw`), so a reply cannot inject markup; links are
 * forced to open in a new tab with `noopener`.
 *
 * `rehype-highlight` (which bundles `highlight.js` language grammars) is loaded
 * on demand only when a reply actually contains a fenced code block (```),
 * keeping the ChatSurface route bundle lean for ordinary prose replies.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type RehypeHighlightPlugin = typeof import('rehype-highlight').default;

let cachedHighlightPlugin: RehypeHighlightPlugin | null = null;
let pendingHighlightLoad: Promise<RehypeHighlightPlugin | null> | null = null;

function loadRehypeHighlight(): Promise<RehypeHighlightPlugin | null> {
  if (cachedHighlightPlugin) return Promise.resolve(cachedHighlightPlugin);
  if (!pendingHighlightLoad) {
    pendingHighlightLoad = import('rehype-highlight')
      .then((mod) => {
        cachedHighlightPlugin = mod.default;
        return cachedHighlightPlugin;
      })
      .catch(() => {
        pendingHighlightLoad = null;
        return null;
      });
  }
  return pendingHighlightLoad;
}

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const REMARK_PLUGINS = [remarkGfm];
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Strict Markdown URL allowlist (`https:`, `http:`, `mailto:` only).
 *
 * Rejects control-character obfuscation (`java\tscript:`), protocol-relative
 * URLs (`//evil.example`), and dangerous schemes (`javascript:`, `vbscript:`,
 * `data:`, `file:`, `blob:`) identically in browser and Node/SSR contexts.
 */
export function safeMarkdownHref(href: string | undefined): string | undefined {
  if (typeof href !== 'string') return undefined;
  const trimmed = href.trim();
  if (!trimmed || CONTROL_CHARS.test(trimmed) || trimmed.startsWith('//')) {
    return undefined;
  }
  try {
    const url = new URL(trimmed);
    return ALLOWED_PROTOCOLS.has(url.protocol) ? trimmed : undefined;
  } catch {
    return undefined;
  }
}

function MessageBody({ content }: { content: string }) {
  const hasCodeFence = content.includes('```');
  const [highlightPlugin, setHighlightPlugin] = useState<RehypeHighlightPlugin | null>(
    () => (hasCodeFence ? cachedHighlightPlugin : null)
  );

  useEffect(() => {
    if (!hasCodeFence || highlightPlugin) return undefined;
    let active = true;
    loadRehypeHighlight().then((plugin) => {
      if (active && plugin) setHighlightPlugin(() => plugin);
    });
    return () => {
      active = false;
    };
  }, [hasCodeFence, highlightPlugin]);

  const rehypePlugins = useMemo(
    () =>
      hasCodeFence && highlightPlugin
        ? ([[highlightPlugin, { detect: false, ignoreMissing: true }]] as [
            RehypeHighlightPlugin,
            { detect: boolean; ignoreMissing: boolean },
          ][])
        : [],
    [hasCodeFence, highlightPlugin]
  );

  return (
    <div className="nova-prose">
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={rehypePlugins}
        urlTransform={(uri) => safeMarkdownHref(uri) ?? ''}
        components={{
          a({ href, children, ...props }) {
            const safe = safeMarkdownHref(href);
            if (!safe) return <span>{children}</span>;
            return (
              <a {...props} href={safe} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
          // Images from a model reply are links, not embedded resources.
          img({ src, alt }) {
            const safe = safeMarkdownHref(src);
            if (!safe) return null;
            return (
              <a href={safe} target="_blank" rel="noopener noreferrer">
                {alt || safe}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export default memo(MessageBody);
