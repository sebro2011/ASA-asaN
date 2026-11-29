'use client';

/**
 * COSMORA — Centralized Liquid Glass Component Primitives (Phase 2)
 * -----------------------------------------------------------------------------
 * Thin, strictly typed, zero-effect React 19 primitives backed exclusively by
 * the centralized token system in `src/styles/liquid-glass.css`.
 *
 *  - LiquidGlass : polymorphic translucent surface (inset/panel/elevated/floating/nav/toolbar/menu)
 *  - GlassCard   : compact content card with optional keyboard activation
 *  - GlassPanel  : structured section container with optional specular edge
 *  - GlassButton : accessible glass button with primary / glass / ghost tones
 *  - GlassInput  : accessible glass text input with focus halo & ARIA state
 *
 * No hooks or state live in pure layout primitives, keeping re-renders zero and
 * SSR/jsdom compatibility guaranteed.
 */

import React from 'react';
import { cx } from './primitives';
import { activateOnKey } from '../app/hooks';

export type LiquidGlassVariant =
  | 'inset'
  | 'panel'
  | 'elevated'
  | 'floating'
  | 'nav'
  | 'toolbar'
  | 'menu';

export type LiquidGlassRadius = 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'pill';

export type LiquidGlassTag =
  | 'div'
  | 'section'
  | 'aside'
  | 'article'
  | 'header'
  | 'footer'
  | 'nav'
  | 'form'
  | 'li'
  | 'menu';

const VARIANT_CLASS: Record<LiquidGlassVariant, string> = {
  inset: 'lg-surface lg-inset',
  panel: 'lg-surface lg-panel',
  elevated: 'lg-surface lg-elevated',
  floating: 'lg-surface lg-floating',
  nav: 'lg-surface lg-nav',
  toolbar: 'lg-surface lg-toolbar',
  menu: 'lg-surface lg-menu',
};

const RADIUS_CLASS: Record<LiquidGlassRadius, string> = {
  none: '',
  sm: 'rounded-[var(--lg-radius-sm)]',
  md: 'rounded-[var(--lg-radius-md)]',
  lg: 'rounded-[var(--lg-radius-lg)]',
  xl: 'rounded-[var(--lg-radius-xl)]',
  pill: 'rounded-full',
};

export interface LiquidGlassProps extends React.HTMLAttributes<HTMLElement> {
  ref?: React.Ref<HTMLElement>;
  as?: LiquidGlassTag;
  variant?: LiquidGlassVariant;
  radius?: LiquidGlassRadius;
  /** Adds the restrained 1 px Fresnel optical top reflection edge. */
  specular?: boolean;
  /** Enables restrained hover elevation on fine pointers (disabled under reduced motion). */
  interactive?: boolean;
  children?: React.ReactNode;
}

export function LiquidGlass({
  as = 'div',
  variant = 'panel',
  radius = 'lg',
  specular = false,
  interactive = false,
  className,
  children,
  ref,
  ...rest
}: LiquidGlassProps) {
  const Component = as as React.ElementType;
  return (
    <Component
      ref={ref}
      className={cx(
        VARIANT_CLASS[variant],
        RADIUS_CLASS[radius],
        specular && 'lg-specular',
        interactive && 'lg-interactive',
        className,
      )}
      {...rest}
    >
      {children}
    </Component>
  );
}

/* --------------------------------------------------------------- GlassCard */

export interface GlassCardProps extends Omit<LiquidGlassProps, 'variant'> {
  variant?: 'panel' | 'elevated' | 'inset';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  onActivate?: () => void;
}

const PADDING_CLASS: Record<NonNullable<GlassCardProps['padding']>, string> = {
  none: '',
  sm: 'p-3 sm:p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

export function GlassCard({
  as = 'article',
  variant = 'panel',
  radius = 'lg',
  padding = 'md',
  specular = true,
  interactive,
  onActivate,
  onClick,
  onKeyDown,
  role,
  tabIndex,
  className,
  children,
  ...rest
}: GlassCardProps) {
  const clickable = Boolean(onActivate || onClick);
  const handleClick: React.MouseEventHandler<HTMLElement> | undefined = clickable
    ? (event) => {
        onClick?.(event);
        onActivate?.();
      }
    : undefined;

  const handleKeyDown: React.KeyboardEventHandler<HTMLElement> | undefined = onKeyDown
    ? onKeyDown
    : clickable
      ? activateOnKey(() => {
          onActivate?.();
        })
      : undefined;

  return (
    <LiquidGlass
      as={as}
      variant={variant}
      radius={radius}
      specular={specular}
      interactive={interactive ?? clickable}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      role={role ?? (clickable ? 'button' : undefined)}
      tabIndex={tabIndex ?? (clickable ? 0 : undefined)}
      className={cx(PADDING_CLASS[padding], className)}
      {...rest}
    >
      {children}
    </LiquidGlass>
  );
}

/* -------------------------------------------------------------- GlassPanel */

export interface GlassPanelProps extends Omit<LiquidGlassProps, 'variant'> {
  variant?: 'panel' | 'elevated' | 'inset' | 'floating';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export function GlassPanel({
  as = 'section',
  variant = 'panel',
  radius = 'lg',
  padding = 'lg',
  specular = true,
  className,
  children,
  ...rest
}: GlassPanelProps) {
  return (
    <LiquidGlass
      as={as}
      variant={variant}
      radius={radius}
      specular={specular}
      className={cx(PADDING_CLASS[padding], className)}
      {...rest}
    >
      {children}
    </LiquidGlass>
  );
}

/* ------------------------------------------------------------- GlassButton */

export type GlassButtonTone = 'glass' | 'primary' | 'ghost';
export type GlassButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_TONE_CLASS: Record<GlassButtonTone, string> = {
  glass: 'lg-btn',
  primary: 'lg-btn lg-btn--primary',
  ghost: 'lg-btn lg-btn--ghost',
};

const BUTTON_SIZE_CLASS: Record<GlassButtonSize, string> = {
  sm: 'min-h-8 px-3 text-[12px]',
  md: 'min-h-10 px-4 text-[13px]',
  lg: 'min-h-11 px-5 text-sm',
};

export interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: React.Ref<HTMLButtonElement>;
  tone?: GlassButtonTone;
  size?: GlassButtonSize;
}

export function GlassButton({
  tone = 'glass',
  size = 'md',
  type = 'button',
  className,
  children,
  ref,
  ...rest
}: GlassButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(BUTTON_TONE_CLASS[tone], BUTTON_SIZE_CLASS[size], className)}
      {...rest}
    >
      {children}
    </button>
  );
}

/* -------------------------------------------------------------- GlassInput */

export interface GlassInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  ref?: React.Ref<HTMLInputElement>;
}

export function GlassInput({ className, ref, ...rest }: GlassInputProps) {
  return <input ref={ref} className={cx('lg-input', className)} {...rest} />;
}

export default LiquidGlass;
