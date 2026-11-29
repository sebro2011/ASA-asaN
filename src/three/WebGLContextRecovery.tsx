/**
 * Reusable localized recovery UI for WebGL context loss or unavailable GPU
 * contexts across COSMORA 3D viewports (Phase 8D).
 */
import { useTranslation } from 'react-i18next';
import { AlertTriangle, RefreshCw, Sparkles } from 'lucide-react';

export interface WebGLContextRecoveryProps {
  reason: 'context-lost' | 'unavailable';
  onRestore?: () => void;
  onEnableEco?: () => void;
  compact?: boolean;
}

export default function WebGLContextRecovery({
  reason,
  onRestore,
  onEnableEco,
  compact = false,
}: WebGLContextRecoveryProps) {
  const { t } = useTranslation();
  const isLost = reason === 'context-lost';

  return (
    <div
      role={isLost ? 'alert' : 'status'}
      className={`flex h-full w-full flex-col items-center justify-center bg-abyss text-center ${
        compact ? 'p-4' : 'p-6'
      }`}
    >
      <div className="lg-floating flex max-w-md flex-col items-center gap-3 rounded-2xl border border-cyan-400/30 bg-[var(--lg-bg-elevated)] px-5 py-5 text-[var(--lg-text)] shadow-2xl">
        <AlertTriangle className="h-6 w-6 text-amber-300" aria-hidden="true" />
        <p className="font-mono text-sm font-semibold text-cyan-200">
          {isLost
            ? t('webglContextLostTitle', '3D graphics context was paused by the GPU driver')
            : t('webglUnavailableTitle', 'WebGL 3D rendering is unavailable on this browser')}
        </p>
        <p className="text-xs leading-relaxed text-[var(--lg-text-muted)]">
          {isLost
            ? t(
                'webglContextLostBody',
                'You can restore the 3D scene immediately or switch to Eco 2D mode for lighter battery and memory usage.',
              )
            : t(
                'webglUnavailableBody',
                'Your browser or hardware acceleration policy blocked WebGL. COSMORA keeps scientific telemetry and 2D views active.',
              )}
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          {isLost && onRestore && (
            <button
              type="button"
              onClick={onRestore}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-cyan-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-cyan-500"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {t('webglRestoreAction', 'Restore 3D Viewport')}
            </button>
          )}
          {onEnableEco && (
            <button
              type="button"
              onClick={onEnableEco}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--lg-border)] px-3.5 py-2 text-xs font-medium text-[var(--lg-text)] transition hover:border-cyan-400/50"
            >
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              {t('webglEcoModeAction', 'Use Eco 2D Mode')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
