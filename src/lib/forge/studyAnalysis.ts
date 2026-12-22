import type {
  AnalysisResult,
  DatasetResult,
  EvidenceItem,
  Hypothesis,
  Investigation,
  NormalizedSeries,
  Observation,
  ResearchPlan,
  ResearchRequest,
} from './types';
import { type Design } from './study';
import { local } from '../../i18n/forgeStudy';
import { correlationTest, describe, linearRegression } from './analysis';
import { classifyCorrelation, ALPHA, MIN_CORRELATION_N, MIN_TREND_N } from './evidence';
import { buildCounterEvidence } from './counterEvidence';
import { conclude } from './orchestrator';
import { forgeText, METHOD_LABEL_KEYS, variableLabel } from './strings';
import { correlate } from './science/stats';
import { datasetById } from './vocab';

const minute = 60000,
  hour = 60 * minute;
function nextTime(t: number, id: string) {
  const date = new Date(t);
  if (id === 'nasa-power') return date.setUTCMonth(date.getUTCMonth() + 1);
  if (id === 'noaa-swpc-kp') return t + 3 * hour;
  if (id === 'noaa-swpc-solar-wind') return t + minute;
  return null;
}

// Build a UTC grid from the request, not just the first/last returned records.
// No interpolation, nearest-neighbour reuse or implicit change of date range.
function windowSeries(s: NormalizedSeries, r: ResearchRequest): NormalizedSeries {
  const start = Date.parse(r.timeRange.start),
    end = Date.parse(r.timeRange.end);
  const inside = s.observations.filter((o) => Date.parse(o.time) >= start && Date.parse(o.time) <= end);
  const byTime = new Map<number, Observation | null>();
  for (const o of inside) {
    const stamp = Date.parse(o.time);
    // Repeated regular timestamps are ambiguous and cannot count twice.
    if (byTime.has(stamp)) byTime.set(stamp, null);
    else byTime.set(stamp, o);
  }
  const regular = nextTime(start, s.datasetId) !== null;
  const observations: Observation[] = regular ? [] : inside;
  const first = s.datasetId === 'noaa-swpc-kp' ? Math.ceil(start / (3 * hour)) * 3 * hour : start;
  if (regular)
    for (let t = first; t <= end; t = nextTime(t, s.datasetId)!) {
      observations.push(
        byTime.get(t) ?? { time: new Date(t).toISOString(), missing: true, unit: s.unit, value: null, raw: null },
      );
    }
  const present = observations.filter((o) => !o.missing && Number.isFinite(o.value));
  const count = observations.length - present.length;
  return {
    ...s,
    observations,
    label: variableLabel(r.language, s.variableId),
    missing: {
      count,
      expected: regular ? observations.length : null,
      fraction: observations.length ? count / observations.length : 1,
      method: regular ? 'UTC-grid' : 'returned-events',
    },
    provenance: {
      ...s.provenance,
      observationStart: present[0]?.time ?? null,
      observationEnd: present.at(-1)?.time ?? null,
      processingHistory: [local(r.language)('handling')],
    },
    status: !present.length ? 'unavailable' : count ? 'partial' : s.status,
  };
}
export function evaluateStudy(
  d: Design,
  r: ResearchRequest,
  plan: ResearchPlan,
  received: DatasetResult[],
  createdAt: string,
  id: string,
): Investigation {
  const lang = r.language,
    w = local(lang),
    c = d.claim,
    trend = c.x === 'time',
    floor = Number(c.threshold);
  const datasets = received.map((result): DatasetResult => {
    const series = result.series
      .filter((s) => s.variableId === c.x || s.variableId === c.y)
      .map((s) => windowSeries(s, r));
    const needs = r.variables.filter((v) => v.datasetId === result.datasetId).length;
    const status =
      !series.length || series.every((s) => s.status === 'unavailable')
        ? 'unavailable'
        : series.length < needs || series.some((s) => s.status === 'partial' || s.status === 'unavailable')
          ? 'partial'
          : result.status;
    const detail =
      result.errorCode === 'SOURCE_INVALID_PAYLOAD'
        ? forgeText(lang, 'error_source_invalid')
        : result.errorCode === 'SOURCE_TIMEOUT'
          ? forgeText(lang, 'error_source_timeout')
          : status === 'unavailable'
            ? result.errorCode
              ? w('sourceError')
              : forgeText(lang, 'rule_no_data')
            : status === 'partial'
              ? w('partial')
              : undefined;
    return { ...result, status, series, detail };
  });
  const all = datasets.flatMap((x) => x.series),
    x = all.find((s) => s.variableId === c.x),
    y = all.find((s) => s.variableId === c.y);
  const sources = datasets.map((result) => {
    const ds = datasetById(result.datasetId)!;
    return {
      datasetId: ds.id,
      title: ds.title,
      organisation: ds.organisation,
      status: result.status,
      detail: result.detail ?? null,
      errorCode: result.errorCode ?? null,
      documentationUrl: ds.documentationUrl,
      recordCount: result.series.reduce((n, s) => n + s.observations.length - s.missing.count, 0),
      retrievedAt: result.series[0]?.provenance.retrievedAt ?? null,
    };
  });
  const hypotheses: Hypothesis[] = [false, true].map((isNull) => ({
    version: 'forge/1',
    id: isNull ? c.id + '-null' : c.id,
    template: isNull ? 'null-association' : trend ? 'trend' : 'lead-lag',
    question: d.question,
    statement: isNull ? c.nullClaim : c.statement,
    explanation: isNull ? c.nullClaim : c.alternative,
    independentVariables: [c.x],
    dependentVariables: [c.y],
    requiredObservations: [c.observations],
    expectedRelationship: {
      type: isNull ? 'none' : c.direction || 'none',
      lagHours: null,
      effectThreshold: floor,
    },
    alternativeExplanations: c.other ? [c.other] : [],
    falsificationCriteria: [c.falsification],
    limitations: [c.limits, ...plan.limitations].filter(Boolean),
    testMethod: trend ? 'trend' : 'correlation',
    isNull,
    status: 'edited',
  }));
  const analyses: AnalysisResult[] = [];
  function analysis(
    method: AnalysisResult['method'],
    inputs: NormalizedSeries[],
    n: number,
    results: AnalysisResult['results'],
    parameters: AnalysisResult['parameters'],
    reason?: string,
  ) {
    const a: AnalysisResult = {
      id: 'AN-' + (analyses.length + 1),
      method,
      methodLabel: forgeText(lang, METHOD_LABEL_KEYS[method]),
      inputVariables: inputs.map((s) => s.variableId),
      datasetRefs: inputs.map((s) => s.id),
      sampleSize: n,
      results,
      parameters,
      skipped: !!reason,
      skipReason: reason,
      assumptions: [],
      limitations: [w('handling')],
    };
    analyses.push(a);
    return a;
  }
  for (const s of all) {
    const values = s.observations.flatMap((o) => (o.missing || o.value === null ? [] : [o.value]));
    const params = {
      unit: s.unit,
      cadence:
        s.datasetId === 'nasa-power'
          ? '1 mo'
          : s.datasetId === 'noaa-swpc-kp'
            ? '3 h'
            : s.datasetId === 'noaa-swpc-solar-wind'
              ? '1 min'
              : w('events'),
    };
    analysis(
      'missing-data',
      [s],
      s.observations.length,
      {
        present: values.length,
        missing: s.missing.count,
        expected: s.missing.expected,
        coveragePercent: s.missing.expected ? (100 * values.length) / s.missing.expected : null,
      },
      params,
    );
    analysis(
      'descriptive',
      [s],
      values.length,
      { ...describe(values) },
      params,
      values.length ? undefined : forgeText(lang, 'rule_no_data'),
    );
  }
  const sameEvents = x?.datasetId === 'nasa-neows' && y?.datasetId === x.datasetId;
  const incompatible =
    !trend &&
    !!x &&
    !!y &&
    x.datasetId !== y.datasetId &&
    (x.missing.expected === null || y.missing.expected === null || x.cadence !== y.cadence);
  const byTime = new Map(y?.observations.map((o) => [Date.parse(o.time), o]));
  const elapsed = (o: Observation) => {
    const t = Date.parse(o.time),
      start = Date.parse(r.timeRange.start);
    if (d.unit === 'month')
      return (
        (new Date(t).getUTCFullYear() - new Date(start).getUTCFullYear()) * 12 +
        new Date(t).getUTCMonth() -
        new Date(start).getUTCMonth()
      );
    return (t - start) / (d.unit === 'hour' ? hour : 24 * hour);
  };
  function align(lag: boolean) {
    if (incompatible) return [];
    return ((trend ? y : x)?.observations ?? []).flatMap((o, i) => {
      const stamp = Date.parse(o.time);
      const time = lag && x ? nextTime(stamp, x.datasetId) : stamp;
      const response = trend ? o : sameEvents ? y?.observations[i] : time !== null ? byTime.get(time) : undefined;
      if (
        !response ||
        response.missing ||
        response.value === null ||
        o.missing ||
        o.value === null ||
        Date.parse(response.time) !== time
      )
        return [];
      return [{ x: trend ? elapsed(o) : o.value, y: response.value, time: o.time, responseTime: response.time }];
    });
  }
  const pairs = align(false),
    minN = trend ? MIN_TREND_N : MIN_CORRELATION_N;
  const incomplete = datasets.some((ds) => !['live', 'cached'].includes(ds.status));
  const limits = [forgeText(lang, 'limitation_autocorr'), forgeText(lang, 'limitation_causality'), w('handling')];
  const test = (p: typeof pairs) =>
    correlationTest(
      p.map((v) => v.x),
      p.map((v) => v.y),
    );
  const primary = test(pairs);
  const skip = incompatible
    ? w('mismatch')
    : incomplete
      ? w('partial')
      : primary.n < minN || primary.r === null
        ? w('noPairs')
        : !c.confirmed
          ? w('noAssumptions')
          : undefined;
  const params = {
    minN,
    minR: floor,
    alpha: ALPHA,
    expected: c.direction,
    x: c.x,
    y: c.y,
    xUnit: trend ? d.unit : (x?.unit ?? null),
    yUnit: y?.unit ?? null,
    alignment: 'UTC',
    assumptionsConfirmed: c.confirmed,
  };
  const regression =
    trend && !skip
      ? linearRegression(
          pairs.map((v) => v.x),
          pairs.map((v) => v.y),
        )
      : null;
  const results: AnalysisResult['results'] = {
    n: primary.n,
    r: skip ? null : primary.r,
    p: skip ? null : primary.p,
  };
  if (regression) Object.assign(results, regression);
  if (!skip && !trend) {
    const { interval } = correlate(
      pairs.map((v) => v.x),
      pairs.map((v) => v.y),
      { x: x!.unit, y: y!.unit },
    ).value;
    if (interval) Object.assign(results, { fisher95Lower: interval[0], fisher95Upper: interval[1] });
  }
  const main = analysis(trend ? 'trend' : 'correlation', all, pairs.length, results, params, skip);
  main.pairs = pairs;
  main.inputVariables = [c.x, c.y];
  main.assumptions = [
    ...['assumption_linear', 'assumption_independence', 'assumption_normal'].map((k) => forgeText(lang, k)),
    c.assumptions,
  ].filter(Boolean);
  main.limitations = limits;
  const subset = pairs.slice(0, Math.floor(pairs.length * 0.75)),
    short = test(subset);
  const stricter = Math.min(1, floor + 0.1);
  const sensitivity = analysis(
    main.method,
    all,
    short.n,
    {
      r: skip || short.n < minN ? null : short.r,
      stricterEffectMet: skip ? null : Number(Math.abs(primary.r!) >= stricter),
    },
    { ...params, windowFraction: 0.75, stricter },
    skip ?? (short.n < minN || short.r === null ? w('noPairs') : undefined),
  );
  sensitivity.methodLabel = w('robustness');
  sensitivity.assumptions = main.assumptions;
  if (!trend) {
    const lagPairs = sameEvents ? [] : align(true),
      lag = test(lagPairs);
    const lagSkip =
      skip ?? (sameEvents ? w('mismatch') : lag.n < minN || lag.r === null ? w('noPairs') : undefined);
    const a = analysis(
      'cross-correlation',
      all,
      lag.n,
      { r: lagSkip ? null : lag.r },
      {
        ...params,
        lag: 1,
        lagUnit: x?.datasetId === 'nasa-power' ? 'month' : x?.datasetId === 'noaa-swpc-kp' ? '3h' : 'min',
      },
      lagSkip,
    );
    a.methodLabel = w('lag');
    a.assumptions = main.assumptions;
    a.pairs = lagPairs;
    if (sameEvents) a.parameters.lagUnit = null;
  }
  const verdict = classifyCorrelation({
    n: primary.n,
    r: skip ? null : primary.r,
    p: skip ? null : primary.p,
    expected: c.direction || 'none',
    language: lang,
    minR: floor,
  });
  const evidence: EvidenceItem[] = [
    {
      id: 'EV-1',
      datasetId: d.claim.datasets.join('+'),
      datasetTitle: sources.map((s) => s.title).join(' + '),
      organisation: sources[0].organisation,
      sourceUrl: all[0]?.provenance.sourceUrl ?? sources[0].documentationUrl,
      documentationUrl: sources[0].documentationUrl,
      retrievedAt: sources[0].retrievedAt ?? '',
      observationStart: pairs[0]?.time ?? null,
      observationEnd: pairs.at(-1)?.responseTime ?? null,
      measurements: all.map((s) => s.label).join(' / '),
      units: all.map((s) => s.unit).join(' / '),
      processing: w('handling'),
      quality: incomplete ? w('partial') : w('done'),
      limitations: limits,
      hypothesisIds: [c.id],
      classification: verdict.classification,
      strength: verdict.strength,
      rule: (skip ?? verdict.rule) + ' · ' + w('rule'),
      analysisId: main.id,
      values: { ...verdict.values, minN, alpha: ALPHA, expected: c.direction },
    },
  ];
  const counterEvidence = buildCounterEvidence({
    request: r,
    plan,
    datasets,
    analyses,
    evidence,
    hypotheses: [hypotheses[0]],
    language: lang,
  });
  if (!skip && verdict.classification === 'contradicting') {
    counterEvidence.findings.unshift({
      id: 'CE-direction',
      kind: 'falsification',
      severity: 'high',
      title: forgeText(lang, 'ce_falsification_title'),
      detail: verdict.rule,
    });
    counterEvidence.severity = 'high';
  }
  if (incomplete || incompatible) {
    counterEvidence.findings.unshift({
      id: 'CE-quality',
      kind: incompatible ? 'temporal-mismatch' : 'data-gap',
      severity: 'high',
      title: w('quality'),
      detail: skip!,
    });
    counterEvidence.severity = 'high';
    counterEvidence.dataGapDetected = incomplete;
  }
  const conclusion = conclude(r, hypotheses, hypotheses[0], evidence, analyses, lang);
  if (conclusion.verdict === 'weakly-supported') conclusion.title = w('supported');
  if (skip) conclusion.summary = w('gapTest');
  else if (verdict.classification === 'neutral') conclusion.summary = w('neutral');
  const limitations = [
    ...new Set(
      [...plan.limitations, ...limits, c.limits, skip, ...sources.map((s) => s.detail)].filter(
        (v): v is string => !!v,
      ),
    ),
  ];
  return {
    id,
    createdAt,
    version: 'forge/1',
    language: lang,
    question: d.question,
    design: d,
    request: r,
    plan,
    datasets,
    analyses,
    evidence,
    hypotheses,
    selectedHypothesisId: c.id,
    conclusion,
    counterEvidence,
    sources,
    limitations,
    imagery: [],
  };
}
