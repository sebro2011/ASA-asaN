/**
 * Reality Lab (COSMORA V3, Phase 11.3).
 *
 * A thin view over src/lib/realityFork. Every number on this page comes from an
 * engine call (createLab, runLabScenario, cloneScenario, compareWithBaseline).
 * Playback moves a cursor through samples the engine has already computed; the
 * page says so, because the integrator runs as one batch pass.
 */
import { Suspense, useEffect, useMemo, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ensureLocale } from '../../i18n';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import ErrorBoundary from '../../ui/ErrorBoundary';

// The 3D view pulls in three.js; load it only when someone asks for it.
const RealityScene3D = lazyWithRetry(() => import('./RealityScene3D'));
import { Pause, Play, RotateCcw, GitFork, Gauge } from 'lucide-react';
import {
  AU_M,
  BASELINE_PRESETS,
  DEFAULT_LAB_CONFIG,
  GRAVITY_FACTOR_LIMITS,
  ROOT_ID,
  advancePlayback,
  cloneScenario,
  compareWithBaseline,
  createLab,
  createPlayback,
  pausePlayback,
  progressOf,
  resetPlayback,
  resumePlayback,
  runLabScenario,
  seekPlayback,
  startPlayback,
  validateLabConfig,
  type ComparisonResult,
  type LabConfig,
  type Playback,
  type RunOutcome,
} from '../../lib/realityFork';
import type { BaselineUniverse } from '../../lib/realityFork/baseline';
import { explainComparison, explainOutcome, type Explanation } from '../../lib/realityFork/explain';
import PassportPanel from './PassportPanel';
import { bodyNameKey } from './bodyNames';
import { ScenarioTree, type ScenarioNode } from '../../lib/realityFork/scenario';
import { BODY_CATALOG } from '../../lib/realityFork/baseline';

type ModKind = 'position' | 'velocity' | 'mass' | 'gravity';
/** Preset labels come from the engine in English; the ids are translated here. */
const PRESET_LABEL_KEYS: Record<string, string> = {
  full: 'rlPresetFull',
  inner: 'rlPresetInner',
  'earth-mars': 'rlPresetEarthMars',
  'earth-jupiter': 'rlPresetEarthJupiter',
};
const ZOOM_OPTIONS = [
  { id: 'inner', labelKey: 'rlZoomInner', halfWidthAU: 1.6 },
  { id: 'mid', labelKey: 'rlZoomMid', halfWidthAU: 6 },
  { id: 'full', labelKey: 'rlZoomFull', halfWidthAU: 6.5 },
] as const;
const SPEED_OPTIONS = [
  { id: 'slow', labelKey: 'rlSpeedSlow', samplesPerSecond: 8 },
  { id: 'normal', labelKey: 'rlSpeedNormal', samplesPerSecond: 30 },
  { id: 'fast', labelKey: 'rlSpeedFast', samplesPerSecond: 90 },
] as const;
/** Short label for the run's G multiplier: 1 shows as "1", a fork as its factor. */
function gravityLabel(scale: number): string {
  return Number.isFinite(scale) ? String(Number(scale.toFixed(6))) : '—';
}

const BODY_COLOURS: Record<string, string> = {
  sun: '#facc15',
  mercury: '#a8a29e',
  venus: '#fbbf24',
  earth: '#38bdf8',
  mars: '#f87171',
  jupiter: '#fb923c',
};

function fmt(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e4 || abs < 1e-3) return value.toExponential(digits - 1);
  return value.toFixed(digits);
}

interface LabState {
  baseline: BaselineUniverse;
  tree: ScenarioTree;
  config: LabConfig;
}

interface FormState {
  presetId: string;
  durationDays: string;
  timeStepDays: string;
}

export default function RealityLabSurface() {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState<FormState>({
    presetId: DEFAULT_LAB_CONFIG.presetId,
    durationDays: String(DEFAULT_LAB_CONFIG.durationDays),
    timeStepDays: String(DEFAULT_LAB_CONFIG.timeStepDays),
  });
  const [lab, setLab] = useState<LabState | null>(null);
  /** The scenario tree is mutable; this counter tells memoised views to re-read it after a fork. */
  const [treeVersion, setTreeVersion] = useState(0);
  const [labError, setLabError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>(ROOT_ID);
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const [playback, setPlayback] = useState<Playback>(() => createPlayback(1));
  const [speedId, setSpeedId] = useState<(typeof SPEED_OPTIONS)[number]['id']>('normal');
  const [zoomId, setZoomId] = useState<(typeof ZOOM_OPTIONS)[number]['id']>('mid');
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [forkName, setForkName] = useState('');
  const [modKind, setModKind] = useState<ModKind>('velocity');
  const [modBody, setModBody] = useState('earth');
  const [modAxis, setModAxis] = useState<'x' | 'y' | 'z'>('y');
  const [modDelta, setModDelta] = useState('1');
  const [modUnit, setModUnit] = useState<string>('km/s');
  const [modFactor, setModFactor] = useState('1.05');
  const [forkError, setForkError] = useState<string | null>(null);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [comparison, setComparison] = useState<{ result: ComparisonResult; fork: RunOutcome; name: string } | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  /** Polite, visually hidden announcement of successful actions (WCAG 4.1.3). Errors use role="alert". */
  const [announcement, setAnnouncement] = useState('');

  // Build (or rebuild) the lab from the form. Rebuilding discards forks, by design.
  const applySetup = () => {
    try {
      const config = validateLabConfig({
        presetId: form.presetId,
        durationDays: Number(form.durationDays),
        timeStepDays: Number(form.timeStepDays),
      });
      const built = createLab(config);
      setLab({ baseline: built.baseline, tree: built.tree, config });
      setLabError(null);
      setSelectedId(ROOT_ID);
      setOutcome(null);
      setPlayback(createPlayback(1));
      setComparison(null);
      setCompareId(null);
      setRunError(null);
    } catch (error) {
      setLabError(error instanceof Error ? error.message : t('rlSetupError'));
    }
  };

  // Build the default lab on first render.
  useEffect(() => {
    if (!lab) applySetup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nodes = useMemo<ScenarioNode[]>(() => (lab ? lab.tree.list() : []), [lab, treeVersion]);
  const bodyOptions = useMemo(() => (lab ? lab.baseline.bodies.map((b) => b.id) : []), [lab]);

  // Playback clock: advances only while the state is "playing".
  useEffect(() => {
    if (playback.status !== 'playing') return undefined;
    const speed = SPEED_OPTIONS.find((s) => s.id === speedId) ?? SPEED_OPTIONS[1];
    const tickMs = 100;
    const handle = window.setInterval(() => {
      setPlayback((p) => advancePlayback(p, (speed.samplesPerSecond * tickMs) / 1000));
    }, tickMs);
    return () => window.clearInterval(handle);
  }, [playback.status, speedId]);

  const runSelected = (): RunOutcome | null => {
    if (!lab) return null;
    try {
      const result = runLabScenario(lab.tree, selectedId);
      setOutcome(result);
      setRunError(null);
      setPlayback(createPlayback(result.run.t_s.length));
      setAnnouncement(t('rlAnnounceRun', { name: displayName(lab.tree.get(selectedId)) }));
      return result;
    } catch (error) {
      setRunError(error instanceof Error ? error.message : t('rlRunError'));
      return null;
    }
  };

  const onStart = () => {
    let current = outcome;
    if (!current || current.scenarioId !== selectedId) current = runSelected();
    if (!current) return;
    setPlayback((p) => startPlayback(p.samples === current!.run.t_s.length ? p : createPlayback(current!.run.t_s.length)));
  };

  const onCreateFork = () => {
    if (!lab) return;
    setForkError(null);
    const name = forkName.trim();
    let mod: unknown;
    try {
      if (modKind === 'gravity') {
        mod = { kind: 'gravity', factor: Number(modFactor) };
      } else if (modKind === 'mass') {
        mod = { kind: 'mass', bodyId: modBody, factor: Number(modFactor) };
      } else if (modKind === 'position') {
        mod = { kind: 'position', bodyId: modBody, axis: modAxis, delta: Number(modDelta), unit: modUnit };
      } else {
        mod = { kind: 'velocity', bodyId: modBody, axis: modAxis, delta: Number(modDelta), unit: modUnit };
      }
      const node = cloneScenario(lab.tree, selectedId, name, [mod]);
      setTreeVersion((v) => v + 1);
      setSelectedId(node.id);
      setOutcome(null);
      setPlayback(createPlayback(1));
      setForkName('');
      setComparison(null);
      setAnnouncement(t('rlAnnounceFork', { name: node.name }));
    } catch (error) {
      setForkError(error instanceof Error ? error.message : t('rlForkError'));
    }
  };

  const onCompare = () => {
    if (!lab || !compareId) return;
    setCompareError(null);
    try {
      const { fork, comparison: result } = compareWithBaseline(lab.tree, compareId);
      setComparison({ result, fork, name: lab.tree.get(compareId).name });
      const diverged = result.bodies.filter((b) => b.divergenceTime_s !== null).length;
      setAnnouncement(t('rlAnnounceCompare', { diverged, total: result.bodies.length }));
    } catch (error) {
      setComparison(null);
      setCompareError(error instanceof Error ? error.message : t('rlCompareError'));
    }
  };

  const run = outcome?.run ?? null;
  const cursor = playback.cursor;
  const zoom = ZOOM_OPTIONS.find((z) => z.id === zoomId) ?? ZOOM_OPTIONS[1];
  const selectedNode = lab?.tree.get(selectedId) ?? null;
  /**
   * The root scenario's name comes from the engine in English; the Lab shows it
   * in the reader's language. Fork names are the reader's own words and are
   * never translated.
   */
  const displayName = (node: ScenarioNode | null) =>
    node && node.id !== ROOT_ID ? node.name : t('rlBaselineName');
  const stale = outcome !== null && outcome.scenarioId !== selectedId;
  const forkNodes = nodes.filter((n) => n.id !== ROOT_ID);
  const modUnitOptions = modKind === 'velocity' ? ['m/s', 'km/s'] : ['m', 'km', 'AU'];
  const bodyLabel = (id: string) =>
    (bodyNameKey(id) ? t(bodyNameKey(id)!) : BODY_CATALOG.find((b) => b.id === id)?.name ?? id);

  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <p role="status" aria-live="polite" className="sr-only" data-testid="lab-announcement">
        {announcement}
      </p>
      <header className="min-w-0">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ws-text-3">{t('rlEyebrow')}</p>
        <h1 className="mt-1.5 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ws-text">
          {t('rlTitle')}
        </h1>
        <p className="mt-2 max-w-[46rem] text-[13px] leading-relaxed text-ws-text-2">
          {t('rlIntro')}
        </p>
      </header>

      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        {/* Left column: setup, scenario tree, fork form */}
        <div className="grid content-start gap-4">
          <section className="nova-card p-4" aria-labelledby="lab-setup-title">
            <h2 id="lab-setup-title" className="text-[13px] font-semibold text-ws-text">{t('rlSetupTitle')}</h2>
            <div className="mt-3 grid gap-3">
              <label className="nova-field">
                <span className="nova-field__label">{t('rlBodiesLabel')}</span>
                <select
                  className="nova-field__input"
                  value={form.presetId}
                  onChange={(e) => setForm({ ...form, presetId: e.target.value })}
                >
                  {BASELINE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {PRESET_LABEL_KEYS[p.id] ? t(PRESET_LABEL_KEYS[p.id]) : p.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="nova-field">
                <span className="nova-field__label">{t('rlDurationLabel')}</span>
                <input
                  className="nova-field__input"
                  type="number"
                  min={1}
                  max={36525}
                  step="any"
                  value={form.durationDays}
                  onChange={(e) => setForm({ ...form, durationDays: e.target.value })}
                />
              </label>
              <label className="nova-field">
                <span className="nova-field__label">{t('rlTimeStepLabel')}</span>
                <input
                  className="nova-field__input"
                  type="number"
                  min={0.01}
                  max={30}
                  step="any"
                  value={form.timeStepDays}
                  onChange={(e) => setForm({ ...form, timeStepDays: e.target.value })}
                />
              </label>
              <button type="button" className="nova-btn nova-btn--secondary" onClick={applySetup}>
                {t('rlBuildLab')}
              </button>
              <p className="text-[11px] leading-relaxed text-ws-text-3">
                {t('rlBuildNote')}
              </p>
              {labError ? (
                <p className="nova-error" role="alert">{labError}</p>
              ) : null}
            </div>
          </section>

          <section className="nova-card p-4" aria-labelledby="lab-tree-title">
            <h2 id="lab-tree-title" className="text-[13px] font-semibold text-ws-text">{t('rlTreeTitle')}</h2>
            <ul className="mt-3 grid gap-1.5" aria-label={t('rlScenariosAria')}>
              {nodes.map((node) => {
                const depthPad = Math.min(node.depth, 4) * 12;
                const active = node.id === selectedId;
                return (
                  <li key={node.id} style={{ paddingLeft: depthPad }}>
                    <button
                      type="button"
                      className={`nova-btn nova-btn--ghost w-full justify-start text-left ${active ? 'nova-chip--active' : ''}`}
                      aria-pressed={active}
                      onClick={() => setSelectedId(node.id)}
                    >
                      <span className="truncate">{displayName(node)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {selectedNode && selectedNode.modifications.length > 0 ? (
              <p className="mt-2 text-[11px] leading-relaxed text-ws-text-3">
                {t('rlChangesCount', { count: selectedNode.modifications.length })}
              </p>
            ) : null}
          </section>

          <section className="nova-card p-4" aria-labelledby="lab-fork-title">
            <h2 id="lab-fork-title" className="flex items-center gap-2 text-[13px] font-semibold text-ws-text">
              <GitFork size={14} strokeWidth={2} aria-hidden="true" /> {t('rlForkTitle')}
            </h2>
            <div className="mt-3 grid gap-3">
              <label className="nova-field">
                <span className="nova-field__label">{t('rlNameLabel')}</span>
                <input
                  className="nova-field__input"
                  type="text"
                  maxLength={80}
                  placeholder={t('rlNamePlaceholder')}
                  value={forkName}
                  onChange={(e) => setForkName(e.target.value)}
                />
              </label>
              <label className="nova-field">
                <span className="nova-field__label">{t('rlChangeLabel')}</span>
                <select className="nova-field__input" value={modKind} onChange={(e) => {
                  const kind = e.target.value as ModKind;
                  setModKind(kind);
                  setModUnit(kind === 'velocity' ? 'km/s' : 'km');
                }}>
                  <option value="velocity">{t('rlChangeVelocity')}</option>
                  <option value="position">{t('rlChangePosition')}</option>
                  <option value="mass">{t('rlChangeMass')}</option>
                  <option value="gravity">{t('rlChangeGravity')}</option>
                </select>
              </label>
              <label className="nova-field" hidden={modKind === 'gravity'}>
                <span className="nova-field__label">{t('rlBodyLabel')}</span>
                <select className="nova-field__input" value={modBody} onChange={(e) => setModBody(e.target.value)}>
                  {bodyOptions.map((id) => (
                    <option key={id} value={id}>{bodyLabel(id)}</option>
                  ))}
                </select>
              </label>
              {modKind === 'mass' || modKind === 'gravity' ? (
                <label className="nova-field">
                  <span className="nova-field__label">
                    {modKind === 'gravity'
                      ? t('rlGravityFactorLabel', { min: GRAVITY_FACTOR_LIMITS.min, max: GRAVITY_FACTOR_LIMITS.max })
                      : t('rlMassFactorLabel')}
                  </span>
                  <input
                    className="nova-field__input"
                    type="number"
                    min={modKind === 'gravity' ? GRAVITY_FACTOR_LIMITS.min : undefined}
                    max={modKind === 'gravity' ? GRAVITY_FACTOR_LIMITS.max : undefined}
                    step="any"
                    value={modFactor}
                    onChange={(e) => setModFactor(e.target.value)}
                  />
                  {modKind === 'gravity' ? (
                    <span className="mt-1 block text-[11px] leading-relaxed text-ws-text-3">{t('rlGravityNote')}</span>
                  ) : null}
                </label>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <label className="nova-field">
                    <span className="nova-field__label">{t('rlAxisLabel')}</span>
                    <select className="nova-field__input" value={modAxis} onChange={(e) => setModAxis(e.target.value as 'x' | 'y' | 'z')}>
                      <option value="x">x</option>
                      <option value="y">y</option>
                      <option value="z">z</option>
                    </select>
                  </label>
                  <label className="nova-field col-span-1">
                    <span className="nova-field__label">{t('rlAmountLabel')}</span>
                    <input className="nova-field__input" type="number" step="any" value={modDelta} onChange={(e) => setModDelta(e.target.value)} />
                  </label>
                  <label className="nova-field">
                    <span className="nova-field__label">{t('rlUnitLabel')}</span>
                    <select className="nova-field__input" value={modUnit} onChange={(e) => setModUnit(e.target.value)}>
                      {modUnitOptions.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </label>
                </div>
              )}
              <button type="button" className="nova-btn nova-btn--primary" onClick={onCreateFork} disabled={!lab}>
                <GitFork size={13} strokeWidth={2} aria-hidden="true" />{' '}
                {t('rlCreateFork', { name: displayName(selectedNode) })}
              </button>
              {forkError ? <p className="nova-error" role="alert">{forkError}</p> : null}
            </div>
          </section>
        </div>

        {/* Right column: simulation, plot, comparison, diagnostics */}
        <div className="grid content-start gap-4">
          <section className="nova-card p-4" aria-labelledby="lab-sim-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="lab-sim-title" className="text-[13px] font-semibold text-ws-text">
                {t('rlSimTitle', { name: displayName(selectedNode) })}
              </h2>
              <span className="nova-chip" aria-live="polite">
                {playback.status === 'idle' ? t('rlStatusIdle') : playback.status === 'playing' ? t('rlStatusPlaying') : playback.status === 'paused' ? t('rlStatusPaused') : t('rlStatusFinished')}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="nova-btn nova-btn--primary" onClick={onStart} disabled={!lab || playback.status === 'playing'}>
                <Play size={13} strokeWidth={2} aria-hidden="true" />{' '}
                {playback.status === 'finished' ? t('rlStartAgain') : t('rlStart')}
              </button>
              <button type="button" className="nova-btn nova-btn--secondary" onClick={() => setPlayback((p) => pausePlayback(p))} disabled={playback.status !== 'playing'}>
                <Pause size={13} strokeWidth={2} aria-hidden="true" /> {t('rlPause')}
              </button>
              <button type="button" className="nova-btn nova-btn--secondary" onClick={() => setPlayback((p) => resumePlayback(p))} disabled={playback.status !== 'paused'}>
                <Play size={13} strokeWidth={2} aria-hidden="true" /> {t('rlResume')}
              </button>
              <button type="button" className="nova-btn nova-btn--ghost" onClick={() => { setPlayback((p) => resetPlayback(p)); }} disabled={!run}>
                <RotateCcw size={13} strokeWidth={2} aria-hidden="true" /> {t('rlReset')}
              </button>
              <button type="button" className="nova-btn nova-btn--ghost" onClick={() => runSelected()} disabled={!lab}>
                <Gauge size={13} strokeWidth={2} aria-hidden="true" /> {t('rlComputeRun')}
              </button>
            </div>
            {stale ? (
              <p className="mt-2 text-[11px] text-ws-text-3">{t('rlStaleNote')}</p>
            ) : null}
            {runError ? <p className="nova-error mt-2" role="alert">{runError}</p> : null}

            <div className="mt-4 grid gap-2">
              <label className="nova-field">
                <span className="nova-field__label">{t('rlTimeline')}</span>
                <input
                  type="range"
                  min={0}
                  max={run ? run.t_s.length - 1 : 0}
                  value={cursor}
                  disabled={!run}
                  aria-valuetext={
                    run
                      ? t('rlDayOf', {
                          day: fmt(run.t_s[cursor] / 86400, 4),
                          total: fmt(run.t_s[run.t_s.length - 1] / 86400, 4),
                        })
                      : t('rlNoRunShort')
                  }
                  onChange={(e) => setPlayback((p) => seekPlayback(p, Number(e.target.value)))}
                />
              </label>
              <p className="text-[12px] text-ws-text-2">
                {run
                  ? t('rlProgress', {
                      day: fmt(run.t_s[cursor] / 86400, 4),
                      total: fmt(run.t_s[run.t_s.length - 1] / 86400, 4),
                      percent: Math.round(progressOf(playback) * 100),
                      sample: cursor + 1,
                      samples: run.t_s.length,
                    })
                  : t('rlPressStart')}
              </p>
              <label className="flex flex-wrap items-center gap-2 text-[12px] text-ws-text-2">
                {t('rlPlaybackSpeed')}
                <select className="nova-field__input w-auto" value={speedId} onChange={(e) => setSpeedId(e.target.value as (typeof SPEED_OPTIONS)[number]['id'])}>
                  {SPEED_OPTIONS.map((s) => <option key={s.id} value={s.id}>{t(s.labelKey)}</option>)}
                </select>
              </label>
              <p className="text-[11px] leading-relaxed text-ws-text-3">
                {t('rlPlaybackNote')}
              </p>
            </div>
          </section>

          <section className="nova-card p-4" aria-labelledby="lab-plot-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="lab-plot-title" className="text-[13px] font-semibold text-ws-text">{t('rlPlotTitle')}</h2>
              <label className="flex items-center gap-2 text-[12px] text-ws-text-2">
                {t('rlZoomLabel')}
                <select className="nova-field__input w-auto" value={zoomId} onChange={(e) => setZoomId(e.target.value as (typeof ZOOM_OPTIONS)[number]['id'])}>
                  {ZOOM_OPTIONS.map((z) => <option key={z.id} value={z.id}>{t(z.labelKey)}</option>)}
                </select>
              </label>
            </div>
            {run ? (
              <>
                <div className="mt-3 flex gap-2" role="group" aria-label={t('rlPlotViewAria')}>
                  <button type="button" className={`nova-btn ${viewMode === '2d' ? 'nova-btn--primary' : 'nova-btn--secondary'}`} aria-pressed={viewMode === '2d'} aria-label={t('rlPlot2DAria')} onClick={() => setViewMode('2d')}>2D</button>
                  <button type="button" className={`nova-btn ${viewMode === '3d' ? 'nova-btn--primary' : 'nova-btn--secondary'}`} aria-pressed={viewMode === '3d'} aria-label={t('rlPlot3DAria')} onClick={() => setViewMode('3d')}>3D</button>
                </div>
                {viewMode === '2d' ? (
                  <OrbitPlot run={run} cursor={cursor} halfWidthAU={zoom.halfWidthAU} overlay={comparison?.fork.run ?? null} />
                ) : (
                  <ErrorBoundary
                    name="RealityScene3D"
                    fallbackRender={(context) => (
                      <div className="mt-4 rounded-md border border-ws-border p-4 text-center" role="alert">
                        <p className="text-[12px] text-ws-text-2">{t('destinationErrorBody')}</p>
                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                          {context.canRetry ? (
                            <button type="button" className="nova-btn nova-btn--secondary" onClick={context.retry}>
                              {t('retry')}
                            </button>
                          ) : null}
                          <button type="button" className="nova-btn nova-btn--secondary" aria-label={t('rlPlot2DAria')} onClick={() => setViewMode('2d')}>
                            2D
                          </button>
                        </div>
                      </div>
                    )}
                  >
                    <Suspense fallback={<p className="mt-4 text-[12px] text-ws-text-3">{t('rlLoading3D')}</p>}>
                      <RealityScene3D run={run} cursor={cursor} />
                    </Suspense>
                  </ErrorBoundary>
                )}
              </>
            ) : (
              <p className="mt-4 rounded-md border border-dashed border-ws-text-3/30 p-6 text-center text-[12px] text-ws-text-3">
                {t('rlNoRunYet')}
              </p>
            )}
            {comparison ? (
              <p className="mt-2 text-[11px] text-ws-text-3">{t('rlOverlayNote', { name: comparison.name })}</p>
            ) : null}
          </section>

          <section className="nova-card p-4" aria-labelledby="lab-cmp-title">
            <h2 id="lab-cmp-title" className="text-[13px] font-semibold text-ws-text">{t('rlCompareTitle')}</h2>
            {forkNodes.length === 0 ? (
              <p className="mt-2 text-[12px] text-ws-text-3">{t('rlCompareEmpty')}</p>
            ) : (
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <label className="nova-field min-w-[12rem] flex-1">
                  <span className="nova-field__label">{t('rlForkLabel')}</span>
                  <select className="nova-field__input" value={compareId ?? ''} onChange={(e) => setCompareId(e.target.value || null)}>
                    <option value="">{t('rlChooseFork')}</option>
                    {forkNodes.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                  </select>
                </label>
                <button type="button" className="nova-btn nova-btn--secondary" onClick={onCompare} disabled={!compareId}>
                  {t('rlCompare')}
                </button>
              </div>
            )}
            {compareError ? <p className="nova-error mt-2" role="alert">{compareError}</p> : null}
            {comparison ? <ComparisonTable result={comparison.result} /> : null}
          </section>

          <section className="nova-card p-4" aria-labelledby="lab-diag-title">
            <h2 id="lab-diag-title" className="text-[13px] font-semibold text-ws-text">{t('rlDiagTitle')}</h2>
            {outcome && !stale ? (
              <DiagnosticsView outcome={outcome} />
            ) : (
              <p className="mt-2 text-[12px] text-ws-text-3">{t('rlDiagEmpty')}</p>
            )}
          </section>

          {outcome && !stale ? (
            <NovaExplanationPanel
              key={outcome.scenarioId}
              outcome={outcome}
              scenarioName={displayName(selectedNode)}
              comparison={comparison && comparison.fork.scenarioId === selectedId ? comparison.result : null}
              isBaseline={selectedId === ROOT_ID}
              language={i18n.language}
            />
          ) : null}

          {lab ? (
            <PassportPanel
              outcome={outcome && !stale ? outcome : null}
              baseline={lab.baseline}
              tree={lab.tree}
              scenarioName={displayName(selectedNode)}
              comparison={
                comparison && outcome && !stale && comparison.fork.scenarioId === outcome.scenarioId ? comparison.result : null
              }
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function OrbitPlot({
  run,
  cursor,
  halfWidthAU,
  overlay,
}: {
  run: RunOutcome['run'];
  cursor: number;
  halfWidthAU: number;
  overlay: RunOutcome['run'] | null;
}) {
  const { t } = useTranslation();
  const bodyLabel = (id: string) =>
    (bodyNameKey(id) ? t(bodyNameKey(id)!) : BODY_CATALOG.find((b) => b.id === id)?.name ?? id);
  const size = 360;
  const half = size / 2;
  const scale = half / halfWidthAU;
  const at = Math.min(cursor, run.positions_m.length - 1);
  const toX = (m: number) => half + (m / AU_M) * scale;
  const toY = (m: number) => half - (m / AU_M) * scale;
  const orbitRings = run.bodyIds
    .map((id, i) => {
      if (i === 0) return null;
      const r0 = Math.hypot(run.positions_m[0][i][0], run.positions_m[0][i][1]) / AU_M;
      return r0 * scale <= half ? { id, radius: r0 * scale } : null;
    })
    .filter((x): x is { id: string; radius: number } => x !== null);
  return (
    <figure className="mt-3">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="mx-auto h-auto w-full max-w-[360px]"
        role="img"
        aria-label={t('rlPlotAria', { bodies: run.bodyIds.map(bodyLabel).join(', '), day: fmt(run.t_s[at] / 86400, 4) })}
      >
        <rect x="0" y="0" width={size} height={size} fill="none" />
        {orbitRings.map((ring) => (
          <circle key={ring.id} cx={half} cy={half} r={ring.radius} fill="none" stroke="currentColor" strokeOpacity={0.15} />
        ))}
        {run.bodyIds.map((id, i) => {
          const p = run.positions_m[at][i];
          const colour = BODY_COLOURS[id] ?? '#e5e7eb';
          const x = toX(p[0]);
          const y = toY(p[1]);
          const label = bodyLabel(id);
          const r = id === 'sun' ? 7 : 3.5;
          return (
            <g key={id}>
              <circle cx={x} cy={y} r={r} fill={colour} />
              {id !== 'sun' ? <text x={x + 6} y={y - 4} fontSize="10" fill="currentColor" opacity={0.8}>{label}</text> : null}
            </g>
          );
        })}
        {overlay
          ? run.bodyIds.map((id, i) => {
              if (id === 'sun') return null;
              const p = overlay.positions_m[Math.min(at, overlay.positions_m.length - 1)][i];
              return <circle key={`o-${id}`} cx={toX(p[0])} cy={toY(p[1])} r={3.5} fill="none" stroke={BODY_COLOURS[id] ?? '#e5e7eb'} strokeWidth={1.2} />;
            })
          : null}
      </svg>
      <figcaption className="mt-1 text-center text-[11px] text-ws-text-3">
        {t('rlPlotCaption', { px: fmt(scale, 3) })}
      </figcaption>
    </figure>
  );
}

function ComparisonTable({ result }: { result: ComparisonResult }) {
  const { t } = useTranslation();
  const bodyLabel = (id: string) =>
    (bodyNameKey(id) ? t(bodyNameKey(id)!) : BODY_CATALOG.find((c) => c.id === id)?.name ?? id);
  return (
    <div className="mt-3 grid gap-3">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[12px]">
          <caption className="sr-only">{t('rlTableCaption')}</caption>
          <thead className="text-ws-text-3">
            <tr>
              <th scope="col" className="py-1 pr-3 font-medium">{t('rlTableBody')}</th>
              <th scope="col" className="py-1 pr-3 font-medium">{t('rlTableMax')}</th>
              <th scope="col" className="py-1 pr-3 font-medium">{t('rlTableFinal')}</th>
              <th scope="col" className="py-1 font-medium">{t('rlTableDiverges')}</th>
            </tr>
          </thead>
          <tbody className="text-ws-text-2">
            {result.bodies.map((b) => (
              <tr key={b.id} className="border-t border-ws-text-3/20">
                <td className="py-1 pr-3">{bodyLabel(b.id)}</td>
                <td className="py-1 pr-3 tabular-nums">{fmt(b.maxPositionDiff_m / AU_M, 3)}</td>
                <td className="py-1 pr-3 tabular-nums">{fmt(b.finalPositionDiff_AU, 3)}</td>
                <td className="py-1 tabular-nums">{b.divergenceTime_s === null ? t('rlNotWithinThreshold') : fmt(b.divergenceTime_s / 86400, 4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] leading-relaxed text-ws-text-3">
        {t('rlThresholdNote', {
          threshold: fmt(result.divergenceThreshold_m / AU_M, 3),
          samples: result.comparableSamples,
        })}
      </p>
      <ul className="list-disc pl-5 text-[11px] leading-relaxed text-ws-text-3">
        {result.limitations.map((l) => <li key={l}>{l}</li>)}
      </ul>
    </div>
  );
}

function DiagnosticsView({ outcome }: { outcome: RunOutcome }) {
  const { t } = useTranslation();
  const bodyLabel = (id: string) =>
    (bodyNameKey(id) ? t(bodyNameKey(id)!) : BODY_CATALOG.find((b) => b.id === id)?.name ?? id);
  const d = outcome.diagnostics;
  const rows: Array<[string, string]> = [
    [t('rlDiagSamples'), String(d.samples)],
    [t('rlDiagSpan'), fmt(d.durationDays, 4)],
    // Stated for every run, not only forks: a reader must never have to assume G.
    [t('rlDiagGravity'), gravityLabel(outcome.resolved.gravityScale ?? 1)],
    [t('rlDiagEnergy'), fmt(d.energyRelativeDrift, 3)],
    [t('rlDiagAngular'), fmt(d.angularMomentumRelativeDrift, 3)],
    [t('rlDiagMomentum'), fmt(d.linearMomentumDriftRatio, 3)],
    [t('rlDiagNetMomentum'), fmt(d.netLinearMomentumRatio, 3)],
    [t('rlDiagClosest'), fmt(d.minPairSeparationAU, 4)],
    [t('rlDiagClosestPair'), d.minPair ? `${bodyLabel(d.minPair[0])} – ${bodyLabel(d.minPair[1])}` : '—'],
    [t('rlDiagCollisions'), String(d.collisions)],
  ];
  return (
    <div className="mt-3 grid gap-3">
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-[12px] sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2 border-b border-ws-text-3/15 py-1">
            <dt className="text-ws-text-3">{k}</dt>
            <dd className="tabular-nums text-ws-text-2">{v}</dd>
          </div>
        ))}
      </dl>
      <div>
        <p className="text-[12px] font-medium text-ws-text">
          {t('rlChecksHeader', { status: t(CHECK_STATUS_KEYS[d.status] ?? 'rlCheckNotRun') })}
        </p>
        <ul className="mt-1 grid gap-1 text-[11px] text-ws-text-3">
          {d.checks.map((c) => (
            <li key={c.id}>
              <span className="text-ws-text-2">{t(CHECK_STATUS_KEYS[c.status] ?? 'rlCheckNotRun')}</span> — {c.description}
              {c.measured !== null && c.tolerance !== null
                ? ` ${t('rlChecksMeasured', { measured: fmt(c.measured, 3), tolerance: fmt(c.tolerance, 3) })}`
                : ''}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const CHECK_STATUS_KEYS: Record<string, string> = {
  pass: 'rlCheckPass',
  fail: 'rlCheckFail',
  'not-run': 'rlCheckNotRun',
};

/* ------------------------------------------------------------ NOVA explanation */

const EXPLANATION_LANGUAGES = [
  { id: 'en', label: 'English' },
  { id: 'si', label: 'සිංහල' },
  { id: 'ta', label: 'தமிழ்' },
] as const;

/**
 * Explanation panel. The facts come from explain.ts (structured codes and
 * numbers). The wording comes from translation keys, so switching language
 * re-renders the same facts; no text is generated at run time.
 */
function NovaExplanationPanel({
  outcome,
  scenarioName,
  comparison,
  isBaseline,
  language,
}: {
  outcome: RunOutcome;
  scenarioName: string;
  comparison: ComparisonResult | null;
  isBaseline: boolean;
  language: string;
}) {
  const { i18n } = useTranslation();
  const [lang, setLang] = useState<'en' | 'si' | 'ta'>(() => (['si', 'ta'].includes(language) ? (language as 'si' | 'ta') : 'en'));
  // Sinhala and Tamil bundles load on demand; bump a version once a bundle is registered.
  const [bundleVersion, bumpBundle] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let alive = true;
    ensureLocale(lang).then(() => {
      if (alive) bumpBundle();
    });
    return () => {
      alive = false;
    };
  }, [lang]);
  const fixed = useMemo(() => i18n.getFixedT(lang), [i18n, lang, bundleVersion]);
  const explanation: Explanation = useMemo(() => {
    const run = explainOutcome(outcome, scenarioName);
    if (!comparison) return run;
    const cmp = explainComparison(comparison, scenarioName, { isBaseline });
    const rank = { pass: 0, attention: 1, fail: 2 } as const;
    const worst = rank[run.verdict] >= rank[cmp.verdict] ? run.verdict : cmp.verdict;
    return { ...run, items: [...cmp.items, ...run.items], verdict: worst };
  }, [outcome, scenarioName, comparison, isBaseline]);

  const verdictKey = explanation.verdict === 'pass' ? 'nxVerdictPass' : explanation.verdict === 'attention' ? 'nxVerdictAttention' : 'nxVerdictFail';
  const sentence = (code: string, values: Record<string, unknown>) => {
    const fmtValues: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(values)) {
      if (typeof v === 'string') {
        // Body ids become catalogue names, so the sentence reads "Earth", not "earth".
        const key = bodyNameKey(v);
        fmtValues[k] = key ? fixed(key) : BODY_CATALOG.find((body) => body.id === v)?.name ?? v;
      } else if (typeof v !== 'number') {
        fmtValues[k] = v;
      } else if (Number.isInteger(v)) {
        fmtValues[k] = String(v);
      } else {
        fmtValues[k] = Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(2) : v.toFixed(3);
      }
    }
    return fixed(`nx${code}`, fmtValues);
  };
  const codeToKey: Record<string, string> = {
    'energy-ok': 'EnergyOk', 'energy-drift': 'EnergyDrift', 'momentum-ok': 'MomentumOk', 'momentum-drift': 'MomentumDrift',
    'angular-ok': 'AngularOk', 'angular-drift': 'AngularDrift', 'net-momentum-added': 'NetMomentumAdded',
    'close-approach': 'CloseApproach', collision: 'Collision', 'baseline-only': 'BaselineOnly',
    'no-divergence': 'NoDivergence', divergence: 'Divergence', 'comparable-window': 'ComparableWindow',
    'circular-limitation': 'CircularLimitation', 'gravity-changed': 'GravityChanged',
  };

  return (
    <section className="nova-card p-4" aria-labelledby="lab-nova-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lab-nova-title" className="text-[13px] font-semibold text-ws-text">{fixed('nxHeader')}</h2>
        <label className="flex items-center gap-2 text-[12px] text-ws-text-2">
          <span className="sr-only">{fixed('nxLangLabel')}</span>
          <select className="nova-field__input w-auto" value={lang} onChange={(e) => setLang(e.target.value as 'en' | 'si' | 'ta')} aria-label={fixed('nxLangLabel')}>
            {EXPLANATION_LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-2">
        <span className={`nova-chip normal-case tracking-normal ${explanation.verdict === 'pass' ? 'nova-chip--ok' : explanation.verdict === 'fail' ? 'nova-chip--danger' : ''}`} style={{ fontFamily: 'inherit' }}>{fixed(verdictKey)}</span>
      </p>
      <ul className="mt-3 grid gap-2 text-[12px] leading-relaxed text-ws-text-2">
        {explanation.items.map((item, i) => (
          <li key={`${item.code}-${i}`} className="flex gap-2">
            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${item.severity === 'ok' ? 'bg-emerald-400' : item.severity === 'fail' ? 'bg-red-400' : item.severity === 'warning' ? 'bg-amber-400' : 'bg-sky-400'}`} aria-hidden="true" />
            <span>{sentence(codeToKey[item.code] ?? '', item.values)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
