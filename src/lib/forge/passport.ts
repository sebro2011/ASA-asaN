/**
 * NOVA HYPOTHESIS FORGE — Evidence Passport.
 *
 * A reproducible record of one investigation. The JSON package is the canonical
 * artefact: it contains every prompt-independent input (question, language,
 * window, thresholds, analyses with their parameters and results), every
 * evidence item with the rule that produced it, and provenance for each source
 * (official URL, retrieval timestamp, payload hash).
 *
 * Four renderings are produced from the same object:
 *   - JSON   — machine-readable, for reproducibility;
 *   - Markdown — plain text for review or issue trackers;
 *   - PDF    — typeset from the same localized blocks as the text exports;
 *   - HTML   — printable in the browser ("Save as PDF"), self-contained.
 *
 * The passport never labels itself a peer-reviewed paper and never omits the
 * contradicting evidence section, even when it is empty.
 */

import { guidance } from './actions';
import { sourceUrl } from './sourceUrl';
export { sourceUrl } from './sourceUrl';
import { datasetById } from './vocab';
import { hypothesisForgeCopy } from '../../i18n/hypothesisForge';
import { local } from '../../i18n/forgeStudy';
import type { Investigation, LanguageCode, SourceStatus, CounterEvidenceFinding } from './types';
import { FORGE_MODEL_VERSION, FORGE_SCHEMA_TAG } from './types';
import { ALPHA, EFFECT_FLOOR, MIN_CORRELATION_N, MIN_THRESHOLD_N, MIN_TREND_N } from './evidence';
import { forgeText } from './strings';

export const PASSPORT_VERSION = 'nova-evidence-passport/1';

export interface PassportEvidence {
  id: string;
  classification: string;
  strength: string;
  datasetTitle: string;
  organisation: string;
  sourceUrl: string;
  retrievedAt: string;
  observationStart: string | null;
  observationEnd: string | null;
  measurements: string;
  units: string;
  rule: string;
  values: Record<string, number | string | null>;
}

export interface EvidencePassport {
  schema: typeof FORGE_SCHEMA_TAG;
  passportVersion: string;
  modelVersion: typeof FORGE_MODEL_VERSION;
  generatedAt: string;
  investigationId: string;
  language: LanguageCode;
  design?: Investigation['design'];
  hypotheses: Investigation['hypotheses'];
  observations: Investigation['datasets'];
  alignedPairs: Array<Pick<Investigation['analyses'][number], 'id' | 'pairs'>>;
  researchQuestion: string;
  hypothesis: {
    id: string | null;
    statement: string;
    status: string;
    nullHypothesisConsidered: boolean;
    falsificationCriteria: string[];
    alternativeExplanations: string[];
  };
  investigationDate: string;
  timeWindow: { start: string; end: string; resolution: string; label: string; assumed: boolean };
  region: { name: string; latitude: number | null; longitude: number | null; source: string };
  dataSources: Array<{
    datasetId: string;
    title: string;
    organisation: string;
    documentationUrl: string;
    sourceUrl: string | null;
    retrievedAt: string | null;
    observationStart: string | null;
    observationEnd: string | null;
    payloadHash: string;
    recordCount: number;
    status: SourceStatus;
    attribution: string;
    detail: string | null;
    limitations: string[];
  }>;
  analysis: {
    methods: Array<{
      id: string;
      label: string;
      inputVariables: string[];
      datasetRefs: string[];
      assumptions: string[];
      parameters: Record<string, unknown>;
      results: Record<string, unknown>;
      sampleSize: number;
      limitations: string[];
      skipped: boolean;
      skipReason?: string;
    }>;
    thresholds: {
      alpha: number;
      minCorrelationN: number;
      minThresholdN: number;
      minTrendN: number;
      effectFloor: number;
    };
  };
  evidence: {
    supporting: PassportEvidence[];
    contradicting: PassportEvidence[];
    neutral: PassportEvidence[];
    insufficient: PassportEvidence[];
  };
  uncertainty: Array<CounterEvidenceFinding & ReturnType<typeof guidance>>;
  limitations: string[];
  conclusion: {
    verdict: string;
    title: string;
    summary: string;
    causalCaveat: string;
    counts: {
      supporting: number;
      contradicting: number;
      neutral: number;
      insufficient: number;
    };
  };
  reproducibility: {
    instructions: string;
    engine: string;
    api: { investigate: string; interpret: string; catalogue: string };
    request: unknown;
    planDatasetIds: string[];
    deterministic: true;
  };
  disclaimer: string;
  generatedNotice: string;
  imagery: Investigation['imagery'];
}

function toPassportEvidence(investigation: Investigation): PassportEvidence[] {
  return investigation.evidence.map((item) => ({
    id: item.id,
    classification: item.classification,
    strength: item.strength,
    datasetTitle: item.datasetTitle,
    organisation: item.organisation,
    sourceUrl: item.sourceUrl,
    retrievedAt: item.retrievedAt,
    observationStart: item.observationStart,
    observationEnd: item.observationEnd,
    measurements: item.measurements,
    units: item.units,
    rule: item.rule,
    values: item.values,
  }));
}

export function buildPassport(investigation: Investigation, generatedAt?: string): EvidencePassport {
  const language = investigation.language;
  const selected =
    investigation.hypotheses.find((hypothesis) => hypothesis.id === investigation.selectedHypothesisId) ?? null;
  const evidence = toPassportEvidence(investigation);

  return {
    schema: FORGE_SCHEMA_TAG,
    passportVersion: PASSPORT_VERSION,
    modelVersion: FORGE_MODEL_VERSION,
    generatedAt: generatedAt ?? new Date().toISOString(),
    investigationId: investigation.id,
    language,
    design: investigation.design,
    hypotheses: investigation.hypotheses,
    observations: investigation.datasets,
    alignedPairs: investigation.analyses.filter((a) => a.pairs).map(({ id, pairs }) => ({ id, pairs })),
    researchQuestion: investigation.question,
    hypothesis: {
      id: selected?.id ?? null,
      statement: selected ? selected.userStatement || selected.statement : '',
      status: selected?.status ?? 'none',
      nullHypothesisConsidered: investigation.hypotheses.some((hypothesis) => hypothesis.isNull),
      falsificationCriteria: selected?.falsificationCriteria ?? [],
      alternativeExplanations: selected?.alternativeExplanations ?? [],
    },
    investigationDate: investigation.createdAt,
    timeWindow: {
      start: investigation.request.timeRange.start,
      end: investigation.request.timeRange.end,
      resolution: investigation.request.timeRange.resolution,
      label: investigation.request.timeRange.label,
      assumed: investigation.request.timeRange.assumed,
    },
    region: {
      name: investigation.request.region.name,
      latitude: investigation.request.region.latitude,
      longitude: investigation.request.region.longitude,
      source: investigation.request.region.source,
    },
    dataSources: investigation.datasets.map((result) => {
      const series = result.series[0];
      const ds = datasetById(result.datasetId);
      return {
        datasetId: result.datasetId,
        title: ds?.title ?? result.datasetId,
        attribution: ds?.attribution ?? result.datasetId,
        organisation: ds?.organisation ?? 'Other',
        documentationUrl: result.documentationUrl,
        sourceUrl: series?.provenance.sourceUrl ?? null,
        retrievedAt: series?.provenance.retrievedAt ?? null,
        observationStart: series?.provenance.observationStart ?? null,
        observationEnd: series?.provenance.observationEnd ?? null,
        payloadHash: series?.provenance.payloadHash ?? '',
        recordCount: result.series.reduce(
          (total, entry) => total + entry.observations.filter((o) => !o.missing).length,
          0,
        ),
        status: result.status,
        detail: result.detail ?? null,
        limitations: series
          ? result.series.flatMap((entry) => entry.provenance.processingHistory).slice(0, 3)
          : [],
      };
    }),
    analysis: {
      methods: investigation.analyses.map((analysis) => ({
        id: analysis.id,
        label: analysis.methodLabel,
        inputVariables: analysis.inputVariables,
        datasetRefs: analysis.datasetRefs,
        assumptions: analysis.assumptions,
        parameters: analysis.parameters,
        results: analysis.results,
        sampleSize: analysis.sampleSize,
        limitations: analysis.limitations,
        skipped: analysis.skipped,
        skipReason: analysis.skipReason,
      })),
      thresholds: {
        alpha: ALPHA,
        minCorrelationN: MIN_CORRELATION_N,
        minThresholdN: MIN_THRESHOLD_N,
        minTrendN: MIN_TREND_N,
        effectFloor: investigation.design ? Number(investigation.design.claim.threshold) : EFFECT_FLOOR,
      },
    },
    evidence: {
      supporting: evidence.filter((item) => item.classification === 'supporting'),
      contradicting: evidence.filter((item) => item.classification === 'contradicting'),
      neutral: evidence.filter((item) => item.classification === 'neutral'),
      insufficient: evidence.filter((item) => item.classification === 'insufficient'),
    },
    uncertainty: investigation.counterEvidence.findings.map((finding) => ({
      id: finding.id,
      ...guidance(finding.kind, language),
      kind: finding.kind,
      severity: finding.severity,
      title: finding.title,
      detail: finding.detail,
    })),
    limitations: investigation.limitations,
    conclusion: {
      verdict: investigation.conclusion.verdict,
      title: investigation.conclusion.title,
      summary: investigation.conclusion.summary,
      causalCaveat: investigation.conclusion.causalCaveat,
      counts: {
        supporting: investigation.conclusion.supportingCount,
        contradicting: investigation.conclusion.contradictingCount,
        neutral: investigation.conclusion.neutralCount,
        insufficient: investigation.conclusion.insufficientCount,
      },
    },
    reproducibility: {
      instructions: forgeText(language, 'passport_reproduce'),
      engine: [FORGE_SCHEMA_TAG, FORGE_MODEL_VERSION, investigation.design ? 'study/1' : ''].join(' ').trim(),
      api: {
        investigate: 'POST /api/forge/investigate',
        interpret: 'POST /api/forge/interpret',
        catalogue: 'GET /api/forge/catalogue',
      },
      request: investigation.request,
      planDatasetIds: investigation.plan.datasets
        .filter((dataset) => dataset.compatible)
        .map((dataset) => dataset.datasetId),
      deterministic: true,
    },
    disclaimer: forgeText(language, 'passport_disclaimer'),
    generatedNotice: investigation.design
      ? local(language)('generated')
      : forgeText(language, 'passport_generated_notice'),
    imagery: investigation.imagery,
  };
}

/* ------------------------------------------------------------- serialisation */

export function passportToJson(passport: EvidencePassport): string {
  return JSON.stringify(passport, null, 2);
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function statusText(lang: LanguageCode, status: SourceStatus) {
  const h = hypothesisForgeCopy[lang],
    w = local(lang);
  return {
    'not-requested': h.hfContextOnly,
    'out-of-coverage': h.hfCoverageOut,
    partial: h.hfCoveragePartial,
    live: w('live'),
    cached: w('cached'),
    unavailable: w('unavailable'),
  }[status];
}
export const metricText = (values: Record<string, unknown>) =>
  Object.entries(values)
    .map(([k, v]) => k + ' = ' + (typeof v === 'number' ? Number(v.toPrecision(7)) : (v ?? '—')))
    .join('  ·  ');
export type ReportBlock = { kind: 'title' | 'section' | 'text' | 'link' | 'label'; text: string };
export function reportBlocks(p: EvidencePassport): ReportBlock[] {
  const lang = p.language,
    h = hypothesisForgeCopy[lang],
    w = local(lang),
    c = p.design?.claim;
  const blocks: ReportBlock[] = [];
  const add = (text: string, kind: ReportBlock['kind'] = 'text') => {
    if (text) blocks.push({ kind, text });
  };
  const section = (id: string) => add(forgeText(lang, 'passport_section_' + id), 'section');
  const row = (label: string, value?: string | null) => {
    if (value) add(label + '  ·  ' + value);
  };
  const link = (url?: string | null) => add(sourceUrl(url) ?? '', 'link');
  add(forgeText(lang, 'passport_title'), 'title');
  add([p.investigationId, p.investigationDate, p.reproducibility.engine].join('  ·  '));
  section('question');
  add(p.researchQuestion);
  // Earlier passport exports did not include a design, observation grid or time window.
  if (p.region || p.timeWindow)
    add(
      [
        p.region?.name,
        p.region?.latitude,
        p.region?.longitude,
        p.timeWindow?.start,
        p.timeWindow?.end,
        p.timeWindow && 'UTC',
      ]
        .filter((s) => s != null)
        .join('  ·  '),
    );
  section('hypothesis');
  add(p.hypothesis.statement || '—', 'label');
  for (const other of (p.hypotheses ?? []).filter((o) => o.id !== p.hypothesis.id))
    row(other.isNull ? h.hfNullHypothesis : other.id, other.userStatement || other.statement);
  if (c) {
    row(w('alternative'), c.alternative);
    row(h.hfExpectedOutput, c.prediction);
    row(h.hfRequiredObservations, c.observations);
    row(h.hfAssumptionsLabel, c.assumptions);
    row(h.hfExpectedRelationship, c.x + ' / ' + c.y + ' · ' + (c.direction ? w(c.direction) : '—'));
  }
  row(h.hfFalsification, p.hypothesis.falsificationCriteria.join(' '));
  row(h.hfAlternatives, p.hypothesis.alternativeExplanations?.join(' '));
  section('conclusion');
  add(p.conclusion.title, 'label');
  add(p.conclusion.summary);
  add(p.conclusion.causalCaveat);
  section('sources');
  for (const ds of p.dataSources) {
    add(ds.title, 'label');
    add(ds.attribution || ds.organisation);
    link(ds.documentationUrl);
    add((statusText(lang, ds.status) ?? ds.status) + '  ·  ' + w('count') + ' = ' + ds.recordCount);
    if (ds.detail) add(ds.detail);
    for (const s of p.observations?.find((o) => o.datasetId === ds.datasetId)?.series ?? []) {
      const v = s.provenance;
      add(
        [
          s.variableId,
          s.unit,
          h.hfCoverage + ' ' + (s.observations.length - s.missing.count) + ' / ' + (s.missing.expected ?? '?'),
          w('missing') + ' ' + s.missing.count,
        ].join(' · '),
      );
      row(h.hfObservationPeriod, [v.observationStart ?? '—', v.observationEnd ?? '—'].join(' - '));
      row(h.hfRetrieved, v.retrievedAt + '  ·  FNV-1a ' + v.payloadHash);
      link(v.sourceUrl);
    }
  }
  section('methods');
  if (p.analysis.thresholds) add(metricText(p.analysis.thresholds));
  if (c) {
    add(w('handling'));
    add(w('explain'));
  }
  for (const a of p.analysis.methods) {
    add(a.id + ' · ' + a.label + ' · n = ' + a.sampleSize, 'label');
    add(a.datasetRefs.join(' + '));
    add(metricText(a.parameters));
    if (a.skipped) row(h.hfSkipped, a.skipReason);
    add(metricText(a.results));
    add(a.assumptions.join(' '));
    add(a.limitations.join(' '));
  }
  for (const group of ['supporting', 'contradicting', 'neutral', 'insufficient'] as const) {
    if (group === 'neutral' || group === 'insufficient')
      add(group === 'neutral' ? h.hfNeutral : h.hfInsufficient, 'section');
    else section(group);
    if (!p.evidence[group]?.length) add(forgeText(lang, 'passport_none'));
    for (const e of p.evidence[group] ?? []) {
      add([e.id, e.datasetTitle].filter(Boolean).join(' · '), 'label');
      link(e.sourceUrl);
      row(h.hfRetrieved, e.retrievedAt);
      add([e.measurements, e.units].filter(Boolean).join(' · '));
      add(e.rule);
      if (e.values) add(metricText(e.values));
    }
  }
  section('uncertainty');
  add(w('priority'));
  for (const f of p.uncertainty) {
    add(
      f.title + ' · ' + { low: h.hfSeverityLow, medium: h.hfSeverityMedium, high: h.hfSeverityHigh }[f.severity],
      'label',
    );
    add(f.detail);
    add(f.impact);
    row(w('actions'), f.action);
    add(f.change);
  }
  section('limitations');
  p.limitations.forEach((s) => add(s));
  section('reproducibility');
  add(p.reproducibility.instructions);
  add([p.passportVersion, p.generatedAt].filter(Boolean).join(' · '));
  add(p.generatedNotice);
  add(p.disclaimer);
  for (const image of p.imagery) {
    add(image.title + ' · ' + image.date + ' · ' + image.attribution);
    link(image.wmsUrl);
  }
  return blocks;
}
export function passportToMarkdown(p: EvidencePassport) {
  return reportBlocks(p)
    .map(({ kind, text }) => {
      if (kind === 'link') return '<' + text + '>';
      const marker = { title: '# ', section: '## ', label: '### ', text: '' }[kind];
      return (
        marker +
        escapeHtml(text)
          .replace(/([\\`*_\[\]#|])/g, '\\$1')
          .replace(/[\r\n]+/g, ' ')
      );
    })
    .join('\n\n');
}
export function passportToHtml(p: EvidencePassport) {
  return (
    '<!doctype html><html lang="' +
    escapeHtml(p.language) +
    '"><meta charset="utf-8"><title>NOVA</title><style>body{font:15px/1.6 system-ui;max-width:52rem;margin:auto;overflow-wrap:anywhere}h2,h3{break-after:avoid;color:#124574}a{color:#115584}p{white-space:pre-wrap}</style><main>' +
    reportBlocks(p)
      .map(({ kind, text }) => {
        const tag = { title: 'h1', section: 'h2', label: 'h3', text: 'p', link: 'a' }[kind];
        return (
          '<' +
          tag +
          (kind === 'link' ? ' href="' + escapeHtml(text) + '" rel="noopener noreferrer"' : '') +
          '>' +
          escapeHtml(text) +
          '</' +
          tag +
          '>'
        );
      })
      .join('\n') +
    p.imagery
      .map((image) => {
        const url = sourceUrl(image.wmsUrl);
        if (!url || new URL(url).hostname !== 'gibs.earthdata.nasa.gov') return '';
        return (
          '<figure><img style="max-width:100%" referrerpolicy="no-referrer" alt="' +
          escapeHtml(image.title) +
          '" src="' +
          escapeHtml(url) +
          '"><figcaption>' +
          escapeHtml(image.attribution) +
          '</figcaption></figure>'
        );
      })
      .join('') +
    '</main></html>'
  );
}
