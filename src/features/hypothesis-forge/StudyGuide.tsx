import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Check, LockKeyhole, Plus, Telescope } from 'lucide-react';
import { local } from '../../i18n/forgeStudy';
import {
  check,
  claimFields,
  domains,
  lifecycle,
  newClaim,
  newStudy,
  prepare,
  required,
  sameDesign,
  expectedSlots,
  scopes,
  selectedDesign,
  type Claim,
  type Design,
  type Study,
} from '../../lib/forge/study';
import { DATASETS, datasetById, VARIABLES } from '../../lib/forge/vocab';
import { runStudy, type ForgeCatalogue } from '../../lib/forge/client';
import { variableLabel } from '../../lib/forge/strings';
import { sourceUrl, statusText } from '../../lib/forge/passport';
import type { Investigation, LanguageCode } from '../../lib/forge/types';
import { StudyResults, VersionDifference } from './StudyResults';

const steps = [
  'question',
  'hypothesis',
  'select',
  'coverage',
  'fetch',
  'quality',
  'analysis',
  'evidence',
  'actions',
  'passport',
] as const;
const pages = ['question', 'scope', 'measure'] as const;
const storageKey = 'nova.forge.studies.v1';
const codes: Record<string, string> = {
  temperature: 'T2M',
  precipitation: 'PRECTOTCORR',
  kp: 'Kp',
  solar_wind_speed: 'proton_speed',
};
const labels = {
  statement: 'frFStatement',
  nullClaim: 'hfNullHypothesis',
  alternative: '',
  prediction: 'frFPredictions',
  observations: 'hfRequiredObservations',
  falsification: 'hfFalsification',
  other: 'hfAlternatives',
  assumptions: 'hfAssumptionsLabel',
  limits: 'hfLimitationsTitle',
};
function drafts(): Study[] {
  try {
    const values = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (
      Array.isArray(values) &&
      values.length &&
      values.every((s) => s && typeof s.question === 'string' && s.claims?.some((c: Claim) => c.id === s.active))
    )
      return values;
  } catch {
    /* start in memory */
  }
  return [newStudy()];
}

function Catalogue({
  design,
  lang,
  mode,
  preview,
  onChange,
  run,
}: {
  design: Design;
  lang: LanguageCode;
  mode?: 'key' | 'demo' | 'none';
  preview: boolean;
  onChange: (ids: string[]) => void;
  run?: Investigation;
}) {
  const { t } = useTranslation(),
    w = local(lang);
  const [filter, search] = useState('');
  const needed = required(design),
    chosen = design.claim.datasets;
  const now = new Date(),
    plan = prepare(design, lang, now, mode ?? 'none').plan;
  const datasets = DATASETS.filter((ds) =>
    preview
      ? chosen.includes(ds.id)
      : [
          ds.title,
          ds.organisation,
          ds.id,
          ...ds.variables.map((v) => v.id + ' ' + (codes[v.id] ?? '') + ' ' + variableLabel(lang, v.id)),
        ]
          .join(' ')
          .toLowerCase()
          .includes(filter.trim().toLowerCase()),
  ).sort((a, b) => Number(needed.includes(b.id)) - Number(needed.includes(a.id)));
  return (
    <>
      <p>{w('preview')}</p>
      {preview && chosen.length > 1 && (
        <p className="fg-prompt" role="status">
          {w('mismatch')}
        </p>
      )}
      {preview && !design.claim.confirmed && <p className="fg-prompt">{w('noAssumptions')}</p>}
      {!preview && (
        <label>
          {w('search')}
          <input type="search" value={filter} onChange={(e) => search(e.target.value)} />
        </label>
      )}
      {!datasets.length && <p role="status">{w('needSource')}</p>}
      {datasets.map((ds) => {
        const active = chosen.includes(ds.id),
          matches = needed.includes(ds.id);
        const info = plan.datasets.find((p) => p.datasetId === ds.id);
        const status = run?.sources.find((s) => s.datasetId === ds.id)?.status;
        const start =
          ds.coverage.earliest ??
          new Date(now.getTime() - (ds.coverage.rollingDays ?? 0) * 86400000).toISOString().slice(0, 16);
        const state = info
          ? {
              partial: 'hfCoveragePartial',
              'out-of-coverage': 'hfCoverageOut',
              'in-range': 'hfCoverageIn',
              unknown: 'hfCoverageUnknown',
            }[info.coverage]
          : null;
        const slots = preview && plan.executable ? expectedSlots(ds.id, plan.retrievalWindow) : null;
        const cadence =
          ds.id === 'nasa-power'
            ? w('month')
            : ds.id === 'noaa-swpc-kp'
              ? '3 h'
              : ds.id === 'noaa-swpc-solar-wind'
                ? '1 min'
                : ds.id === 'nova-iss-tle'
                  ? w('series')
                  : ds.variables.length
                    ? w('events')
                    : w('day');
        return (
          <article key={ds.id} className={'fg-box' + (active ? ' fg-selected' : '')}>
            <label className="fg-choice">
              {!preview && (
                <input
                  type="checkbox"
                  disabled={!matches && !active}
                  checked={active}
                  onChange={() => onChange(active ? chosen.filter((id) => id !== ds.id) : [...chosen, ds.id])}
                />
              )}
              {ds.title}
            </label>
            <p>
              {ds.attribution} ·{' '}
              <a href={sourceUrl(ds.documentationUrl)} target="_blank" rel="noopener noreferrer">
                {t('hfDocs')}
              </a>
            </p>
            <p>{w(scopes[ds.id] ?? 'imagery')}</p>
            <p>
              {t('hfCoverage')} · {start} — {ds.coverage.latest ?? now.toISOString().slice(0, 16)} UTC ·{' '}
              {w('cadence')} · {cadence}
            </p>
            {preview && (
              <p>
                {plan.retrievalWindow.label} UTC · {t('hfExpected')} · {w('count')} ={' '}
                {slots ?? t('hfCoverageUnknown')}
              </p>
            )}
            {ds.variables.map((v) => (
              <p key={v.id}>
                <code>
                  {codes[v.id] ?? v.id} ({v.unit})
                </code>{' '}
                · {variableLabel(lang, v.id)}
              </p>
            ))}
            <div className="fg-row">
              <small>{matches ? t('hfCompatible') : t('hfContextOnly')}</small>
              <small>
                {ds.access === 'open'
                  ? w('open')
                  : t('hfKeyNeeded') +
                    ' · ' +
                    (!mode
                      ? t('hfCoverageUnknown')
                      : mode === 'key'
                        ? t('hfKeyReady')
                        : mode === 'demo'
                          ? w('demo')
                          : w('unavailable'))}
              </small>
              {state && <small>{t(state)}</small>}
              {status && <small>{statusText(lang, status)}</small>}
            </div>
          </article>
        );
      })}
    </>
  );
}

interface Props {
  lang: LanguageCode;
  catalogue: ForgeCatalogue | null;
  runs: Investigation[];
  current: Investigation | null;
  onResult: (value: Investigation) => void;
  retryCatalogue: () => void;
  step: number;
  move: (n: number) => void;
}
export function StudyGuide({ lang, catalogue, runs, current, onResult, retryCatalogue, step, move }: Props) {
  const { t } = useTranslation(),
    w = local(lang);
  const [list, setList] = useState(drafts);
  const [page, setPage] = useState(0);
  const [error, setError] = useState(''),
    [savingError, setSavingError] = useState(false),
    [busy, setBusy] = useState(false);
  const focus = useRef<HTMLHeadingElement>(null);
  const study = list[0],
    d = selectedDesign(study),
    c = d.claim;
  const result =
    current?.design && sameDesign(current.design, d) ? current : runs.find((r) => sameDesign(r.design, d));
  const versions = runs.filter((r) => r.design?.id === d.id && r.design.claim.id === c.id);
  const previous = result ? versions[versions.findIndex((r) => r.id === result.id) + 1] : undefined;
  const mode = catalogue?.capabilities.nasaKey;
  const { plan, block } = prepare(d, lang, new Date(), mode ?? 'none');
  const issue = step <= 2 ? check(d, step, page) : step <= 4 ? block : null;
  const reached = check(d, 0, 1)
    ? 0
    : check(d, 0) && step !== 1
      ? 0
      : check(d, 1)
        ? 1
        : check(d, 2)
          ? 2
          : result
            ? 9
            : block
              ? 3
              : 4;
  const visible = step === 2 ? 2 : Math.min(reached, step);
  const problem = visible !== step ? (check(d, visible, page) ?? (visible >= 3 ? block : null)) : issue;
  const title = visible === 0 ? pages[page] : steps[visible];
  const changed = useRef(false);
  useEffect(() => {
    if (changed.current) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(list));
        setSavingError(false);
      } catch {
        setSavingError(true);
      }
    }
  }, [list]);
  function save(next: Study) {
    changed.current = true;
    setList([next, ...list.filter((s) => s.id !== next.id)]);
    setError('');
  }
  function update(p: Partial<Study>) {
    save({ ...study, ...p });
  }
  function edit(p: Partial<Claim>) {
    update({ claims: study.claims.map((h) => (h.id === c.id ? { ...h, ...p } : h)) });
  }
  function go(n: number, sub = 0) {
    move(n);
    setPage(sub);
    setError('');
    requestAnimationFrame(() => {
      focus.current?.focus({ preventScroll: true });
      focus.current?.scrollIntoView({ block: 'nearest' });
    });
  }
  function swap(s: Study) {
    save(s);
    go(0);
  }
  function status(id: string) {
    const value = lifecycle(selectedDesign(study, id), runs);
    return value === 'mixed'
      ? t('hfVerdictMixed')
      : value === 'not-supported'
        ? t('hfVerdictNotSupported')
        : w(value);
  }
  async function retrieve() {
    if (block || busy) return;
    setBusy(true);
    setError('');
    const response = await runStudy(d, lang);
    setBusy(false);
    if (!response.ok) {
      setError(
        response.code === 'TIMEOUT'
          ? t('hfErrorTimeout')
          : response.code === 'RATE_LIMITED'
            ? t('hfErrorRateLimit')
            : response.code === 'INVALID_REQUEST'
              ? w('needRange')
              : w('sourceError'),
      );
      return;
    }
    onResult(response.data.investigation);
    go(5);
  }
  const fields = claimFields.map((k) => ({ k, name: k === 'alternative' ? w('alternative') : t(labels[k]) }));
  const variables = VARIABLES.filter((v) =>
    datasetById(v.datasetId)?.domains.includes(d.domain || 'unsupported'),
  );
  const options = variables.map((v) => (
    <option key={v.id} value={v.id}>
      {variableLabel(lang, v.id)} · {codes[v.id] ?? v.id} ({v.id === 'kp' ? 'Kp' : v.unit})
    </option>
  ));
  const measure = (
    <div className="fg-grid">
      <label>
        {t('hfIndependent')}
        <select
          value={c.x}
          onChange={(e) => edit({ x: e.target.value as Claim['x'], datasets: [], confirmed: false })}
        >
          <option value="">—</option>
          <option value="time">{w('time')}</option>
          {options}
        </select>
      </label>
      <label>
        {t('hfDependent')}
        <select
          value={c.y}
          onChange={(e) => edit({ y: e.target.value as Claim['y'], datasets: [], confirmed: false })}
        >
          <option value="">—</option>
          {options}
        </select>
      </label>
      <label>
        {t('hfExpectedRelationship')}
        <select value={c.direction} onChange={(e) => edit({ direction: e.target.value as Claim['direction'] })}>
          <option value="">—</option>
          <option value="positive">{w('positive')}</option>
          <option value="negative">{w('negative')}</option>
        </select>
      </label>
    </div>
  );
  return (
    <div className="fg" lang={lang}>
      <div className="fg-top">
        <div className="fg-row">
          <Telescope size={20} aria-hidden />
          <strong>{w('guide')}</strong>
        </div>
        <div className="fg-row">
          {list.length > 1 && (
            <select
              disabled={busy}
              aria-label={w('study')}
              value={study.id}
              onChange={(e) => swap(list.find((s) => s.id === e.target.value)!)}
            >
              {list.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.question.slice(0, 48) || t('frUntitled')}
                </option>
              ))}
            </select>
          )}
          {(list.length > 1 || study.question) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!window.confirm(w('confirmDelete'))) return;
                changed.current = true;
                setList(list.length > 1 ? list.slice(1) : [newStudy()]);
                go(0);
              }}
            >
              {w('removeDraft')}
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => swap(newStudy())}>
            <Plus size={16} aria-hidden />
            {t('hfNewInvestigation')}
          </button>
        </div>
      </div>
      {savingError && <p role="alert">{t('hfNotSaved')}</p>}
      <div className="fg-body">
        <label className="fg-navlist">
          <select aria-label={w('guide')} value={visible} onChange={(e) => go(Number(e.target.value))}>
            {steps.map((s, i) => (
              <option key={s} value={i} disabled={(i > reached && i !== visible) || busy}>
                {i + 1} · {w(s)} ·{' '}
                {i > reached ? w('locked') : i < Math.min(reached, visible) ? w('done') : w('available')}
              </option>
            ))}
          </select>
        </label>
        <nav aria-label={w('guide')}>
          {steps.map((s, i) => {
            const locked = i > reached,
              done = i < Math.min(reached, visible) || (i === 9 && !!result && visible === 9);
            return (
              <button
                key={s}
                type="button"
                aria-current={i === visible ? 'step' : undefined}
                disabled={locked || busy}
                onClick={() => go(i)}
              >
                <span>
                  {done ? (
                    <Check size={15} aria-hidden />
                  ) : locked ? (
                    <LockKeyhole size={13} aria-hidden />
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="sr-only">{locked ? w('locked') : done ? w('done') : w('available')} </span>
                {w(s)}
              </button>
            );
          })}
        </nav>
        <div className="fg-main">
          <div className="fg-track">
            <progress value={visible + 1} max={10} aria-label={w('guide')} />
            <span>{visible + 1} / 10</span>
          </div>
          <h2 tabIndex={-1} ref={focus}>
            {w(title)}
            {!visible && <small>{page + 1} / 3</small>}
          </h2>
          {visible === 0 && page === 0 && (
            <>
              {result && (
                <button type="button" onClick={() => go(9)}>
                  {w('passport')} · {result.createdAt.slice(0, 10)}
                </button>
              )}
              <p>{w('prompt')}</p>
              <label>
                {t('hfQuestionLabel')}
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={study.question}
                  onChange={(e) => update({ question: e.target.value })}
                />
              </label>
              <label>
                {t('hfDomain')}
                <select
                  value={study.domain}
                  onChange={(e) => update({ domain: e.target.value as Study['domain'] })}
                >
                  <option value="">—</option>
                  {Object.entries(domains).map(([id, name]) => (
                    <option key={id} value={id}>
                      {w(name)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {visible === 0 && page === 1 && (
            <>
              <label>
                {t('hfRegion')}
                <input maxLength={120} value={d.region} onChange={(e) => update({ region: e.target.value })} />
              </label>
              {d.domain === 'earth-environment' ? (
                <div className="fg-grid">
                  {(['lat', 'lon'] as const).map((k) => (
                    <label key={k}>
                      {w(k === 'lat' ? 'latitude' : 'longitude')}
                      <input
                        type="number"
                        min={k === 'lat' ? -90 : -180}
                        max={k === 'lat' ? 90 : 180}
                        step="any"
                        value={d[k]}
                        onChange={(e) => update({ [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <p>{w('nonlocal')}</p>
              )}
              <label>
                {t('frUnit')} · UTC
                <select
                  value={d.unit}
                  onChange={(e) => update({ unit: e.target.value as Study['unit'], start: '', end: '' })}
                >
                  <option value="">—</option>
                  {(['hour', 'day', 'month'] as const).map((k) => (
                    <option value={k} key={k}>
                      {w(k)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="fg-grid">
                {(['start', 'end'] as const).map((k) => (
                  <label key={k}>
                    {w(k)} · UTC
                    <input
                      type={d.unit === 'hour' ? 'datetime-local' : 'date'}
                      value={d[k]}
                      onChange={(e) => update({ [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <p>
                {variables
                  .map((v) => v.datasetId)
                  .filter((v, i, a) => a.indexOf(v) === i)
                  .map((id) => datasetById(id)?.programme + ' · ' + w(scopes[id]))
                  .join(' / ')}
              </p>
            </>
          )}
          {visible === 0 && page === 2 && (
            <>
              {measure}
              {fields.slice(-2).map(({ k, name }) => (
                <label key={k}>
                  {name} ({w('optional')})
                  <textarea
                    rows={2}
                    maxLength={1200}
                    value={c[k]}
                    onChange={(e) => edit({ [k]: e.target.value })}
                  />
                </label>
              ))}
              {!problem && <p role="status">{w('ready')}</p>}
            </>
          )}
          {visible === 1 && (
            <>
              <p>{d.question}</p>
              <div className="fg-row">
                {study.claims.map((h, i) => (
                  <button
                    key={h.id}
                    type="button"
                    aria-pressed={c.id === h.id}
                    onClick={() => update({ active: h.id })}
                  >
                    H{i + 1} · {status(h.id)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const added = { ...newClaim(), x: c.x, y: c.y, direction: c.direction };
                    update({ claims: [...study.claims, added], active: added.id });
                  }}
                >
                  <Plus size={15} aria-hidden />
                  {t('frNewHypothesis')}
                </button>
                <button type="button" onClick={() => edit({ archived: !c.archived })}>
                  {t(c.archived ? 'frUnarchive' : 'frArchive')}
                </button>
              </div>
              {study.claims.length > 1 && (
                <details>
                  <summary>{t('frCompare')}</summary>
                  <div role="region" aria-label={t('frCompare')} className="forge-tablewrap" tabIndex={0}>
                    <table className="fg-table">
                      <thead>
                        <tr>
                          <th>{t('frHypotheses')}</th>
                          {study.claims.map((h, i) => (
                            <th key={h.id}>
                              H{i + 1} · {status(h.id)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          ...fields,
                          { k: 'x', name: t('hfIndependent') },
                          { k: 'y', name: t('hfDependent') },
                          { k: 'direction', name: t('hfExpectedRelationship') },
                          { k: 'threshold', name: w('threshold') },
                          { k: 'datasets', name: t('hfDataset') },
                        ].map(({ k, name }) => (
                          <tr key={k}>
                            <th scope="row">{name}</th>
                            {study.claims.map((h) => (
                              <td key={h.id}>
                                {k === 'direction' && h.direction
                                  ? w(h.direction)
                                  : String(h[k as keyof Claim]) || '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
              <fieldset disabled={c.archived}>
                {measure}
                <div className="fg-grid">
                  {fields.map(({ k, name }, i) => (
                    <label key={k}>
                      {name} {i >= 6 ? '(' + w('optional') + ')' : '*'}
                      <textarea
                        required={i < 6}
                        rows={2}
                        maxLength={1200}
                        value={c[k]}
                        onChange={(e) => edit({ [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <p>{w('rule')}</p>
                <label>
                  {w('threshold')}
                  <input
                    type="number"
                    min={0.01}
                    max={1}
                    step="0.01"
                    value={c.threshold}
                    onChange={(e) => edit({ threshold: e.target.value })}
                  />
                </label>
                <label className="fg-choice">
                  <input
                    type="checkbox"
                    checked={c.confirmed}
                    onChange={(e) => edit({ confirmed: e.target.checked })}
                  />
                  {w('confirm')}
                </label>
              </fieldset>
            </>
          )}
          {(visible === 2 || visible === 3) && (
            <Catalogue
              design={d}
              lang={lang}
              mode={mode}
              preview={visible === 3}
              onChange={(datasets) => edit({ datasets })}
              run={result}
            />
          )}
          {visible >= 2 && visible <= 4 && !mode && (
            <button type="button" onClick={retryCatalogue}>
              {t('hfRetry')} · {t('hfCatalogue')}
            </button>
          )}
          {visible === 4 && (
            <>
              <p>{d.question}</p>
              <h3>{c.statement}</h3>
              <p>
                {plan.retrievalWindow.label} UTC · {d.region}
              </p>
              {plan.datasets.map((ds) => (
                <p key={ds.datasetId}>{ds.title}</p>
              ))}
              <p>
                {w('rule')} · |r| ≥ {c.threshold}
              </p>
              <button type="button" className="fg-primary" disabled={busy || !!block} onClick={retrieve}>
                {busy ? t('hfRunning') : error ? t('hfRetry') : t('hfRun')}
              </button>
              <div role="status">{busy && t('hfRunning')}</div>
            </>
          )}
          {visible >= 5 && result && <StudyResults key={result.id} run={result} step={visible} />}
          {visible >= 5 && result && previous && (
            <details>
              <summary>
                {w('changes')} · {t('frVersions')} ({versions.length})
              </summary>
              <VersionDifference left={previous} right={result} lang={lang} />
            </details>
          )}
          {visible === 2 && reached < 2 && (
            <button type="button" onClick={() => go(reached)}>
              {w(steps[reached])}
            </button>
          )}
          {visible === 3 && (
            <button type="button" onClick={() => go(0, 1)}>
              {w('checkScope')}
            </button>
          )}
          {problem && (
            <p className="fg-prompt" role="status">
              {w(problem)}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="fg-controls">
            {(visible > 0 || page > 0) && (
              <button
                disabled={busy}
                type="button"
                onClick={() => (visible === 0 ? go(0, page - 1) : go(visible - 1, visible === 1 ? 2 : 0))}
              >
                <ArrowLeft size={16} aria-hidden />
                {w('back')}
              </button>
            )}
            {visible !== 4 && visible !== 9 && (
              <button
                type="button"
                className="fg-primary"
                disabled={!!problem}
                onClick={() => (visible === 0 && page < 2 ? go(0, page + 1) : go(visible + 1))}
              >
                {w('next')}
                <ArrowRight size={16} aria-hidden />
              </button>
            )}
            {visible === 9 && (
              <button type="button" onClick={() => go(3)}>
                {w('coverage')}
              </button>
            )}
          </div>
          <small>{w('privacy')}</small>
        </div>
      </div>
    </div>
  );
}
