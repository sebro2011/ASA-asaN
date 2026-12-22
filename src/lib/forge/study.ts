import { DATASETS, VARIABLES, datasetById } from './vocab';
import { buildPlan, type NasaKeyMode } from './planner';
import { hashString } from './interpreter';
import type { Investigation, LanguageCode, ResearchRequest, TimeResolution, VariableId } from './types';
import { local, type StudyKey } from '../../i18n/forgeStudy';

export const domains = {
  'earth-environment': 'earth',
  'space-weather': 'space',
  'near-earth-objects': 'neo',
  orbital: 'orbital',
} as const;
export const scopes: Record<string, StudyKey> = {
  'nasa-power': 'point',
  'noaa-swpc-kp': 'kp',
  'noaa-swpc-solar-wind': 'wind',
  'nasa-donki': 'cme',
  'nasa-neows': 'asteroid',
  'nova-iss-tle': 'iss',
};
export const claimFields = [
  'statement',
  'nullClaim',
  'alternative',
  'prediction',
  'observations',
  'falsification',
  'other',
  'assumptions',
  'limits',
] as const;
export type Claim = Record<(typeof claimFields)[number], string> & {
  id: string;
  x: VariableId | 'time' | '';
  y: VariableId | '';
  direction: 'positive' | 'negative' | '';
  threshold: string;
  datasets: string[];
  confirmed: boolean;
  archived: boolean;
};
export interface Brief {
  id: string;
  question: string;
  domain: keyof typeof domains | '';
  region: string;
  lat: string;
  lon: string;
  start: string;
  end: string;
  unit: TimeResolution | '';
}
export interface Study extends Brief {
  claims: Claim[];
  active: string;
}
export interface Design extends Brief {
  claim: Claim;
}
export const newClaim = (): Claim => ({
  id: crypto.randomUUID(),
  x: '',
  y: '',
  direction: '',
  threshold: '0.30',
  datasets: [],
  confirmed: false,
  archived: false,
  statement: '',
  nullClaim: '',
  alternative: '',
  prediction: '',
  observations: '',
  falsification: '',
  other: '',
  assumptions: '',
  limits: '',
});
export function newStudy(): Study {
  const claim = newClaim();
  return {
    id: crypto.randomUUID(),
    question: '',
    domain: '',
    region: '',
    lat: '',
    lon: '',
    start: '',
    end: '',
    unit: '',
    claims: [claim],
    active: claim.id,
  };
}
export function selectedDesign({ claims, active, ...brief }: Study, id = active): Design {
  return {
    ...brief,
    lat: brief.domain === 'earth-environment' ? brief.lat : '',
    lon: brief.domain === 'earth-environment' ? brief.lon : '',
    claim: claims.find((c) => c.id === id) ?? claims[0],
  };
}
export function required(d: Design) {
  return [...new Set(VARIABLES.filter((v) => v.id === d.claim.x || v.id === d.claim.y).map((v) => v.datasetId))];
}
export function sameDesign(a: Design | undefined, b: Design) {
  const keys = Object.keys({ ...b, ...b.claim }).sort();
  return !!a && JSON.stringify(a, keys) === JSON.stringify(b, keys);
}
export function lifecycle(d: Design, runs: Investigation[]): StudyKey | 'mixed' | 'not-supported' {
  if (d.claim.archived) return 'archived';
  if (check(d, 1)) return 'draft';
  if (check(d, 2)) return 'testable';
  const verdict = runs.find((r) => sameDesign(r.design, d))?.conclusion.verdict;
  return verdict === 'weakly-supported'
    ? 'supported'
    : verdict === 'mixed' || verdict === 'not-supported'
      ? verdict
      : 'needs';
}
function coordinate(v: string, limit: number) {
  return !!v.trim() && Number.isFinite(Number(v)) && Math.abs(Number(v)) <= limit;
}
function date(v: string, hour: boolean) {
  if (hour)
    return (
      /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) &&
      Number.isFinite(Date.parse(v + 'Z')) &&
      new Date(v + 'Z').toISOString().startsWith(v)
    );
  return /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
}
export function check(d: Design, step: number, page = 2): StudyKey | null {
  const c = d.claim;
  if (d.question.trim().length < 8 || !d.domain || !Object.hasOwn(domains, d.domain)) return 'needQuestion';
  if (!step && !page) return null;
  if (
    !d.region.trim() ||
    !date(d.start, d.unit === 'hour') ||
    !date(d.end, d.unit === 'hour') ||
    d.end < d.start ||
    !['hour', 'day', 'month'].includes(d.unit) ||
    (d.domain === 'earth-environment' && (!coordinate(d.lat, 90) || !coordinate(d.lon, 180)))
  )
    return 'needScope';
  if (!step && page === 1) return null;
  const valid = (id: string) =>
    VARIABLES.some((v) => v.id === id && datasetById(v.datasetId)?.domains.includes(d.domain || 'unsupported'));
  if (
    (c.x !== 'time' && !valid(c.x)) ||
    !valid(c.y) ||
    c.x === c.y ||
    !['positive', 'negative'].includes(c.direction)
  )
    return 'needMeasure';
  if (!step) return null;
  if (c.archived) return 'archived';
  if (
    claimFields.slice(0, 6).some((k) => !c[k].trim()) ||
    c.nullClaim.trim() === c.alternative.trim() ||
    !(Number(c.threshold) > 0 && Number(c.threshold) <= 1)
  )
    return 'needClaim';
  if (step === 1) return null;
  const ids = required(d);
  if (ids.length !== c.datasets.length || !ids.every((id) => c.datasets.includes(id))) return 'needSource';
  return null;
}

// The HTTP boundary copies known scalar fields only. Drafts, notes, other claims,
// arbitrary URLs and unrelated project history never enter a request.
export function parseDesign(raw: unknown): Design | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>,
    c = obj.claim as Record<string, unknown>;
  if (
    !c ||
    typeof c !== 'object' ||
    !Array.isArray(c.datasets) ||
    c.datasets.length > 2 ||
    !c.datasets.every((id) => typeof id === 'string' && DATASETS.some((item) => item.id === id)) ||
    typeof c.confirmed !== 'boolean' ||
    c.archived !== false
  )
    return null;
  const pick = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.map((k) => [k, o[k]]));
  const b = pick(obj, ['id', 'question', 'domain', 'region', 'lat', 'lon', 'start', 'end', 'unit']);
  const h = pick(c, ['id', 'x', 'y', 'direction', 'threshold', ...claimFields]);
  if (
    [...Object.values(b), ...Object.values(h)].some(
      (v) => typeof v !== 'string' || v.length > 1200 || v.includes('\0'),
    ) ||
    ![b.id, h.id].every((v) => /^[a-z0-9-]{1,64}$/i.test(String(v)))
  )
    return null;
  const design = {
    ...b,
    claim: { ...h, archived: false, confirmed: c.confirmed, datasets: [...c.datasets] },
  } as Design;
  return check(design, 2) ? null : design;
}
/** Regular UTC slots only. Event catalogues have no expected denominator. */
export function expectedSlots(id: string, range: ResearchRequest['timeRange']): number | null {
  const start = new Date(range.start),
    end = new Date(range.end);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) return null;
  if (id === 'nasa-power')
    return 12 * (end.getUTCFullYear() - start.getUTCFullYear()) + end.getUTCMonth() - start.getUTCMonth() + 1;
  const step = id === 'noaa-swpc-kp' ? 10800000 : id === 'noaa-swpc-solar-wind' ? 60000 : null;
  if (!step) return null;
  return Math.floor(end.getTime() / step) - Math.ceil(start.getTime() / step) + 1;
}

export function prepare(d: Design, language: LanguageCode, now: Date, mode: NasaKeyMode) {
  const c = d.claim,
    label = local(language);
  const start = d.start + (d.unit === 'hour' ? ':00.000Z' : 'T00:00:00.000Z'),
    end = d.end + (d.unit === 'hour' ? ':59.999Z' : 'T23:59:59.999Z');
  const request: ResearchRequest = {
    id: hashString(JSON.stringify(d)),
    question: d.question,
    version: 'forge/1',
    language,
    domain: d.domain || 'unsupported',
    objective: c.statement,
    timeRange: {
      start,
      end,
      resolution: d.unit || 'day',
      origin: 'explicit-date',
      label: d.start + ' - ' + d.end,
      assumed: false,
    },
    region: {
      name: d.region,
      latitude: d.domain === 'earth-environment' ? Number(d.lat) : null,
      longitude: d.domain === 'earth-environment' ? Number(d.lon) : null,
      source: d.domain === 'earth-environment' ? 'user' : 'none',
    },
    variables: VARIABLES.filter((v) => v.id === c.x || v.id === c.y).map((v) => ({
      id: v.id,
      unit: v.unit,
      datasetId: v.datasetId,
      role: v.id === c.x ? 'independent' : 'dependent',
    })),
    requiredDatasets: c.datasets,
    methods: [
      'missing-data',
      'descriptive',
      ...(c.x === 'time' ? ['trend' as const] : ['correlation' as const, 'cross-correlation' as const]),
    ],
    expectedOutput: c.prediction,
    followUp: false,
    interpretationConfidence: 'high',
    notes: [c.assumptions, c.limits].filter(Boolean),
  };
  const plan = buildPlan(request, { now, nasaKeyMode: mode }, 1);
  const days = (Date.parse(end) - Date.parse(start) + 1) / 86400000;
  let block = check(d, 2);
  plan.limitations = [];
  for (const item of plan.datasets) {
    const source = datasetById(item.datasetId)!;
    item.expectedLimitations = [label(scopes[source.id] ?? 'imagery')];
    plan.limitations.push(...item.expectedLimitations);
    const earliest = source.coverage.earliest;
    if (
      (earliest && d.start < earliest) ||
      Date.parse(end) > now.getTime() ||
      (source.coverage.rollingDays && Date.parse(start) < now.getTime() - source.coverage.rollingDays * 86400000)
    ) {
      if (item.coverage === 'in-range') item.coverage = 'partial';
    }
    if (item.coverage !== 'in-range') block ??= 'needRange';
    if (!item.compatible) block ??= 'needSource';
    if (item.requiresKey && mode === 'none') block ??= 'needKey';
    if (
      (source.id === 'nasa-power' &&
        (d.unit !== 'month' || !d.start.endsWith('-01') || new Date(Date.parse(end) + 1).getUTCDate() !== 1)) ||
      (source.id === 'nasa-neows' && (days > 7 || d.unit !== 'day')) ||
      (source.id === 'nasa-donki' && (days > 30 || d.unit === 'month')) ||
      (source.id.startsWith('noaa') && d.unit !== 'hour')
    )
      block ??= 'cadenceBlock';
  }
  plan.executable = !block;
  plan.blockingReason = block ? label(block) : undefined;
  return { request, plan, block };
}
