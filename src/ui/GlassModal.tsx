'use client';

/**
 * GlassModal — centralized accessible Liquid Glass dialog container (Phase 2).
 *
 * Encapsulates every WCAG 2.2 AA dialog invariant in one place so modals never
 * forget keyboard focus containment, scroll locking, or Escape dismissal:
 *   - `role="dialog"` + `aria-modal="true"` + accessible labelling
 *   - `useFocusTrap(open, panelRef)` keeps Tab cycling inside and restores focus
 *   - `useBodyScrollLock(open)` safely ref-counts background scroll locks
 *   - Escape key & backdrop click cleanly call `onClose`
 *   - Styled exclusively through `src/styles/liquid-glass.css` (`.lg-backdrop`, `.lg-modal`)
 */

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { useBodyScrollLock, useFocusTrap } from '../app/hooks';
import { cx } from './primitives';

export type GlassModalSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASS: Record<GlassModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-4xl',
};

export interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  /** Visible dialog heading; auto-wired to `aria-labelledby`. */
  title?: React.ReactNode;
  /** Optional subtitle rendered beneath the heading. */
  description?: React.ReactNode;
  /** Optional icon badge rendered beside the heading. */
  icon?: React.ReactNode;
  /** Fallback accessible name when rendering a custom header without `title`. */
  ariaLabel?: string;
  /** Accessible label for the built-in close button. */
  closeLabel?: string;
  size?: GlassModalSize;
  /** Set false to render completely custom header markup inside `children`. */
  showHeader?: boolean;
  /** Optional DOM id, useful for aria-controls on the trigger. */
  id?: string;
  /** Additional classes on the modal dialog panel. */
  className?: string;
  children: React.ReactNode;
}

export function GlassModal({
  open,
  onClose,
  title,
  description,
  icon,
  ariaLabel,
  closeLabel = 'Close',
  size = 'lg',
  showHeader = true,
  id,
  className,
  children,
}: GlassModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useFocusTrap(open, panelRef);
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="lg-backdrop flex items-center justify-center p-3 sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        ref={panelRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={showHeader && title ? titleId : undefined}
        aria-describedby={showHeader && description ? descId : undefined}
        aria-label={!showHeader || !title ? ariaLabel || closeLabel : undefined}
        className={cx(
          'lg-modal lg-specular flex max-h-[90vh] max-h-[90dvh] w-full flex-col overflow-hidden',
          SIZE_CLASS[size],
          className,
        )}
      >
        {showHeader ? (
          <div className="flex items-center justify-between gap-3 border-b border-[var(--lg-border)] px-5 py-4">
            <div className="flex min-w-0 items-center gap-3">
              {icon ? <div className="shrink-0">{icon}</div> : null}
              <div className="min-w-0">
                {title ? (
                  <h2 id={titleId} className="truncate text-base font-semibold tracking-tight text-[var(--lg-text)]">
                    {title}
                  </h2>
                ) : null}
                {description ? (
                  <p id={descId} className="mt-0.5 text-xs text-[var(--lg-text-muted)]">
                    {description}
                  </p>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              aria-label={closeLabel}
              onClick={onClose}
              className="lg-btn lg-btn--ghost h-10 w-10 shrink-0 rounded-[var(--lg-radius-sm)] p-0 sm:h-9 sm:w-9"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {children}
      </div>
    </div>
  );
}

export default GlassModal;
