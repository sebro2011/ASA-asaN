import { reviewKey } from '../../lib/forge/memory';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, FileJson, Printer } from 'lucide-react';
import type { EvidencePassport } from '../../lib/forge/passport';
import {
  buildPassport,
  metricText,
  passportToHtml,
  passportToJson,
  passportToMarkdown,
  reportBlocks,
  sourceUrl,
  statusText,
} from '../../lib/forge/passport';
import type { CounterEvidenceFinding, Investigation, LanguageCode } from '../../lib/forge/types';
import { local } from '../../i18n/forgeStudy';
import { classificationLabel } from '../../lib/forge/strings';
import { guidance } from '../../lib/forge/actions';
import { EvidenceChart, RelationshipScatter, TimeSeriesChart, seriesOptionsFrom } from './ForgeCharts';

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function PdfDownload({ passport }: { passport: EvidencePassport }) {
  const { t } = useTranslation(),
    w = local(passport.language);
  const [state, set] = useState<'ready' | 'busy' | 'error'>('ready');
  async function save() {
    set('busy');
    try {
      const response = await fetch('/api/forge/passport.pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blocks: reportBlocks(passport) }),
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) throw Error();
      const file = await response.blob();
      if ((await file.slice(0, 5).text()) !== '%PDF-') throw Error();
      download(
        file,
        'NOVA-' +
          passport.investigationId.replace(/[^a-z0-9-]/gi, '') +
          '-' +
          passport.investigationDate.slice(0, 10) +
          '.pdf',
      );
      set('ready');
    } catch {
      set('error');
    }
  }
  return (
    <div className="fg-pdf">
      <button type="button" className="forge-btn forge-btn--primary" onClick={save} disabled={state === 'busy'}>
        <Download aria-hidden size={16} />
        {state === 'busy' ? t('hfLoading') : state === 'error' ? t('hfRetry') + ' · PDF' : w('pdf')}
      </button>
      <small>{w('pdfNotice')}</small>
      {state === 'error' && <p role="alert">{w('pdfError')}</p>}
    </div>
  );
}
export function PassportDownloads({ run }: { run: Investigation }) {
  const { t } = useTranslation(),
    p = buildPassport(run);
  const [failed, setFailed] = useState(false);
  const print = () => {
    const win = window.open('', '_blank');
    if (!win) {
      setFailed(true);
      return;
    }
    win.opener = null;
    win.document.write(passportToHtml(p));
    win.document.close();
    win.print();
  };
  return (
    <div className="fg-row">
      <PdfDownload passport={p} />
      <button
        type="button"
        onClick={() => download(new Blob([passportToJson(p)], { type: 'application/json' }), run.id + '.json')}
      >
        <FileJson size={16} aria-hidden />
        {t('hfDownloadJson')}
      </button>
      <button
        type="button"
        onClick={() => download(new Blob([passportToMarkdown(p)], { type: 'text/markdown' }), run.id + '.md')}
      >
        {t('hfDownloadMarkdown')}
      </button>
      <button type="button" onClick={print}>
        <Printer size={16} aria-hidden />
        {t('hfPrintPdf')}
      </button>
      {failed && <span role="alert">{t('hfErrorGeneric')}</span>}
    </div>
  );
}

export function ActionItem({
  finding,
  runId,
  lang,
}: {
  finding: CounterEvidenceFinding;
  runId: string;
  lang: LanguageCode;
}) {
  const { t } = useTranslation(),
    w = local(lang),
    g = guidance(finding.kind, lang);
  const key = reviewKey(runId, finding.id);
  const [review, setReview] = useState<{ done: boolean; note: string }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (typeof saved?.note === 'string' && typeof saved.done === 'boolean') return saved;
    } catch {
      /* unavailable device storage */
    }
    return { done: false, note: '' };
  });
  const [error, setError] = useState(false);
  function update(change: Partial<typeof review>) {
    const next = { ...review, ...change };
    setReview(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setError(false);
    } catch {
      setError(true);
    }
  }
  return (
    <div className="fg-action">
      <p>
        <strong>{w('impact')}</strong> {g.impact}
      </p>
      <p>
        <strong>{t('frNextStep')}</strong> {g.action}
      </p>
      <p>
        <strong>{w('change')}</strong> {g.change}
      </p>
      <label>
        <input type="checkbox" checked={review.done} onChange={(e) => update({ done: e.target.checked })} />
        {review.done ? w('done') : w('pending')}
      </label>
      <label>
        {t('hfNoteLabel')} · {finding.id}
        <input
          className="forge-input"
          maxLength={800}
          value={review.note}
          onChange={(e) => update({ note: e.target.value })}
        />
      </label>
      {error && <p role="alert">{t('hfNotSaved')}</p>}
    </div>
  );
}

export function VersionDifference({
  left,
  right,
  lang,
}: {
  left: Investigation;
  right: Investigation;
  lang: LanguageCode;
}) {
  const { t } = useTranslation(),
    w = local(lang);
  function rows(i: Investigation) {
    const c = i.design?.claim;
    return [
      i.question,
      c?.statement ?? i.hypotheses.find((h) => h.id === i.selectedHypothesisId)?.statement,
      i.datasets.map((d) => d.datasetId).join(', '),
      [i.request.region.name, i.request.region.latitude, i.request.region.longitude].join(' '),
      [i.request.timeRange.start, i.request.timeRange.end, i.request.timeRange.resolution].join(' '),
      [c?.assumptions, c?.confirmed, ...new Set(i.analyses.flatMap((a) => a.assumptions))].join(' '),
      c?.limits ?? i.limitations.join(' '),
      metricText(buildPassport(i).analysis.thresholds),
      i.analyses.map((a) => a.methodLabel + ' ' + metricText(a.parameters)).join(' / '),
      i.datasets.flatMap((d) => d.series.map((s) => s.provenance.payloadHash)).join(', '),
      i.analyses.map((a) => a.id + ' ' + (a.skipReason ?? metricText(a.results))).join(' / '),
      i.conclusion.title,
    ];
  }
  const a = rows(left),
    b = rows(right);
  const labels = [
    t('hfQuestion'),
    t('frFStatement'),
    t('hfDataset'),
    t('hfRegion'),
    t('hfPeriod'),
    t('hfAssumptionsLabel'),
    t('hfLimitationsTitle'),
    w('threshold'),
    t('hfMethods'),
    t('frPayloadHash'),
    t('hfResults'),
    t('hfConclusion'),
  ];
  return (
    <div className="forge-tablewrap" tabIndex={0} role="region" aria-label={w('changes')}>
      <table className="fg-table">
        <caption>{w('changes')}</caption>
        <thead>
          <tr>
            <th>{t('frChanged')}</th>
            <th>{left.createdAt}</th>
            <th>{right.createdAt}</th>
          </tr>
        </thead>
        <tbody>
          {labels.map((l, i) => (
            <tr key={l}>
              <th scope="row">
                {a[i] === b[i] ? '=' : 'Δ'} {l}
              </th>
              <td>{a[i] || '—'}</td>
              <td>{b[i] || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Summary({ run }: { run: Investigation }) {
  const { t } = useTranslation(),
    w = local(run.language);
  const high = run.counterEvidence.findings
    .slice()
    .sort((a, b) => ({ high: 0, medium: 1, low: 2 })[a.severity] - { high: 0, medium: 1, low: 2 }[b.severity])[0];
  const selected = run.hypotheses.find((h) => h.id === run.selectedHypothesisId);
  const primary = run.analyses.find((a) => a.pairs);
  return (
    <article className="fg-summary" lang={run.language}>
      <small>
        {t('hfConclusion')} · {run.createdAt.slice(0, 10)}
      </small>
      <h3>{run.conclusion.title}</h3>
      <p>{run.question}</p>
      <p>
        <strong>{t('frFStatement')}</strong> · {selected?.userStatement || selected?.statement}
      </p>
      {run.sources.map((s) => (
        <p key={s.datasetId}>
          {s.title} · {statusText(run.language, s.status)} · {w('count')} {s.recordCount} {s.detail}
        </p>
      ))}
      <p>
        {run.conclusion.summary} {primary?.skipReason}
      </p>
      <p>{run.conclusion.causalCaveat}</p>
      {run.design?.claim.limits && <p>{run.design.claim.limits}</p>}
      {run.design && <p>{w('generated')}</p>}
      {high && (
        <>
          <p>{high.detail}</p>
          <p>
            <strong>{t('frNextStep')}</strong> · {guidance(high.kind, run.language).action}
          </p>
        </>
      )}
    </article>
  );
}

function Sources({ run }: { run: Investigation }) {
  const { t } = useTranslation(),
    w = local(run.language);
  return (
    <>
      {run.datasets.map((d, i) => (
        <article className="fg-box" key={d.datasetId}>
          <a href={sourceUrl(d.documentationUrl)} target="_blank" rel="noopener noreferrer">
            {run.sources[i].title}
          </a>
          <p>
            {statusText(run.language, d.status)} · {d.errorCode} {d.detail}
          </p>
          {d.series.map((s) => (
            <div key={s.id}>
              <h4>
                {s.variableId} · {s.label} ({s.unit})
              </h4>
              <p>
                {w('count')} {s.observations.length - s.missing.count} / {s.missing.expected ?? '?'} ·{' '}
                {w('missing')} {s.missing.count}
              </p>
              {s.missing.expected != null && s.missing.expected > 0 && (
                <meter
                  aria-label={t('hfCoverage') + ' ' + s.variableId}
                  max={s.missing.expected}
                  value={s.missing.expected - s.missing.count}
                />
              )}
              <p>
                {t('hfObservationPeriod')} · {s.provenance.observationStart ?? '—'} /{' '}
                {s.provenance.observationEnd ?? '—'}
              </p>
              <p>
                {t('hfRetrieved')} · {s.provenance.retrievedAt} · {s.provenance.payloadHash}
              </p>
              <a href={sourceUrl(s.provenance.sourceUrl)} target="_blank" rel="noopener noreferrer">
                {s.provenance.attribution}
              </a>
            </div>
          ))}
        </article>
      ))}
    </>
  );
}

function Advanced({ run }: { run: Investigation }) {
  const { t } = useTranslation(),
    w = local(run.language);
  const all = run.datasets.flatMap((d) => d.series);
  return (
    <details className="fg-box">
      <summary>{w('advanced')}</summary>
      <p>{t('hfNotationNote')} · r = Σ(dx·dy) / √(Σdx²·Σdy²) · slope = Σ(dx·dy) / Σdx²</p>
      <p>{w('explain')}</p>
      <p>
        {t('hfLabMean')} (mean) · {t('hfLabMedian')} (median) · {t('hfLabSd')} (sd) · {t('hfSamples')} (n)
      </p>
      {all.map((s) => (
        <TimeSeriesChart
          key={s.id}
          options={seriesOptionsFrom([s])}
          t={t}
          language={run.language}
          title={s.label + ' · ' + s.unit + ' · n = ' + (s.observations.length - s.missing.count)}
          hint={w('axis')}
        />
      ))}
      {run.analyses.map((a) => (
        <article key={a.id} className="fg-box">
          <h4>
            {a.methodLabel} · n = {a.sampleSize}
          </h4>
          <p>{a.datasetRefs.join(' + ')}</p>
          <p>{metricText(a.parameters)}</p>
          <p>{a.skipped ? t('hfSkipped') + ' · ' + a.skipReason : metricText(a.results)}</p>
          <p>{a.assumptions.join(' ')}</p>
          <p>{a.limitations.join(' ')}</p>
          {!!a.pairs?.length && (
            <>
              <RelationshipScatter
                pairs={a.pairs}
                t={t}
                language={run.language}
                xUnit={a.parameters.x + ' (' + a.parameters.xUnit + ')'}
                yUnit={a.parameters.y + ' (' + a.parameters.yUnit + ')'}
              />
              <details>
                <summary>
                  {t('hfLabPairsAvailable')} · {a.pairs.length}
                </summary>
                <div className="forge-tablewrap" tabIndex={0}>
                  <table className="fg-table">
                    <thead>
                      <tr>
                        <th>UTC (x)</th>
                        <th>x</th>
                        <th>UTC (y)</th>
                        <th>y</th>
                      </tr>
                    </thead>
                    <tbody>
                      {a.pairs.map((v, i) => (
                        <tr key={i}>
                          <td>{v.time}</td>
                          <td>{v.x}</td>
                          <td>{v.responseTime}</td>
                          <td>{v.y}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </article>
      ))}
      <Sources run={run} />
    </details>
  );
}

export function StudyResults({ run, step }: { run: Investigation; step: number }) {
  const { t } = useTranslation(),
    w = local(run.language);
  const { conclusion: v } = run;
  if (step === 5)
    return (
      <>
        <Summary run={run} />
        <p>{w('handling')}</p>
        <Sources run={run} />
      </>
    );
  if (step === 6)
    return (
      <>
        <Summary run={run} />
        <Advanced run={run} />
      </>
    );
  if (step === 7)
    return (
      <>
        <div className="fg-counts">
          {(['supporting', 'contradicting', 'neutral', 'insufficient'] as const).map((k) => (
            <span key={k}>
              {classificationLabel(run.language, k)} <strong>{v[`${k}Count` as const]}</strong>
            </span>
          ))}
        </div>
        <div className="forge-tablewrap" role="region" aria-label={t('hfTabEvidence')} tabIndex={0}>
          <table className="fg-table">
            <thead>
              <tr>
                <th>{t('hfEvidenceLegend')}</th>
                <th>{t('hfSource')}</th>
                <th>{t('hfRule')}</th>
              </tr>
            </thead>
            <tbody>
              {run.evidence.map((e) => (
                <tr key={e.id}>
                  <th scope="row">{classificationLabel(run.language, e.classification)}</th>
                  <td>
                    <a href={sourceUrl(e.documentationUrl)} target="_blank" rel="noopener noreferrer">
                      {e.datasetTitle}
                    </a>
                    <br />
                    {e.retrievedAt || '—'}
                    <br />
                    {e.quality}
                    <br />
                    {e.measurements} · {e.units}
                    <br />
                    {e.observationStart ?? '—'} / {e.observationEnd ?? '—'}
                  </td>
                  <td>
                    {e.rule}
                    <br />
                    {metricText(e.values)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Sources run={run} />
        <EvidenceChart evidence={run.evidence} t={t} language={run.language} />
      </>
    );
  if (step === 8)
    return (
      <>
        <p>{w('priority')}</p>
        <ul>
          {run.limitations.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
        {run.counterEvidence.findings.map((f) => (
          <article key={run.id + f.id} className="fg-box">
            <h4>
              {f.title} ·{' '}
              {t({ high: 'hfSeverityHigh', medium: 'hfSeverityMedium', low: 'hfSeverityLow' }[f.severity])}
            </h4>
            <p>{f.detail}</p>
            <ActionItem finding={f} runId={run.id} lang={run.language} />
          </article>
        ))}
      </>
    );
  return (
    <>
      <Summary run={run} />
      <PassportDownloads run={run} />
      <Advanced run={run} />
      <small>
        {run.id} · {buildPassport(run).reproducibility.engine}
      </small>
    </>
  );
}
