import React from 'react';
import { generateErrorId, recordClientError } from '../lib/observability';
import { dispatchLazyRetry } from '../lib/lazyWithRetry';

export interface ErrorBoundaryFallbackContext {
  error: Error | null;
  errorId: string;
  retryCount: number;
  maxRetries: number;
  canRetry: boolean;
  retry: () => void;
}

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  fallbackRender?: (ctx: ErrorBoundaryFallbackContext) => React.ReactNode;
  onError?: (error: Error, errorId: string) => void;
  resetKey?: string | number;
  /** Safe diagnostic scope label recorded when an error is caught. */
  name?: string;
  /** Maximum consecutive manual retries before forcing navigation or reload (default 2). */
  maxRetries?: number;
}

interface ErrorBoundaryState {
  failed: boolean;
  error: Error | null;
  errorId: string;
  retryCount: number;
}

/**
 * Isolated error boundary with bounded recovery and privacy-safe logging.
 *
 * - Optional visual embellishments (hero planet, Leaflet map, WebGL globe) and
 *   lazy route surfaces fail in isolation without taking down navigation.
 * - `resetKey` clears the error and resets retry count on route changes.
 * - `maxRetries` caps consecutive retries so fatal errors never loop endlessly.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      failed: false,
      error: null,
      errorId: '',
      retryCount: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      failed: true,
      error,
      errorId: generateErrorId(),
    };
  }

  componentDidCatch(error: Error) {
    const scope = this.props.name || 'ErrorBoundary';
    const record = recordClientError(
      scope,
      error,
      {
        retryCount: this.state.retryCount,
        boundary: scope,
      },
      this.state.errorId || undefined,
    );
    const errorId = this.state.errorId || record.id;
    if (!this.state.errorId) {
      this.setState({ errorId });
    }
    this.props.onError?.(error, errorId);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && (this.state.failed || this.state.retryCount > 0)) {
      this.setState({
        failed: false,
        error: null,
        errorId: '',
        retryCount: 0,
      });
    }
  }

  private handleRetry = () => {
    const maxRetries = Math.max(0, this.props.maxRetries ?? 2);
    if (this.state.retryCount >= maxRetries) return;
    try {
      dispatchLazyRetry();
    } catch {
      // Non-fatal: retry event dispatch failed (e.g. JSDOM CustomEvent mismatch)
    }
    this.setState((prev) => ({
      failed: false,
      error: null,
      errorId: '',
      retryCount: prev.retryCount + 1,
    }));
  };

  render() {
    if (this.state.failed) {
      if (this.props.fallbackRender) {
        const maxRetries = Math.max(0, this.props.maxRetries ?? 2);
        return this.props.fallbackRender({
          error: this.state.error,
          errorId: this.state.errorId,
          retryCount: this.state.retryCount,
          maxRetries,
          canRetry: this.state.retryCount < maxRetries,
          retry: this.handleRetry,
        });
      }
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
