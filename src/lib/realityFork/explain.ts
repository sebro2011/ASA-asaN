/**
 * Structured explanations for a Reality-Fork run or comparison (COSMORA V3, 11.4).
 *
 * Output is data only: a finite set of codes, severities and numeric values.
 * No free text is produced here. The UI turns each code into a sentence through
 * translation keys, so every language shows the same facts and no model
 * generates the wording. Nothing in this file calls a network or an AI provider.
 */
import type { ComparisonResult } from './experiment';
import type { RunOutcome } from './lab';
import { AU_M } from './units';

export type ExplanationSeverity = 'ok' | 'info' | 'warning' | 'fail';

export type ExplanationCode =
  | 'energy-ok'
  | 'energy-drift'
  | 'momentum-ok'
  | 'momentum-drift'
  | 'angular-ok'
  | 'angular-drift'
  | 'net-momentum-added'
  | 'gravity-changed'
  | 'close-approach'
  | 'collision'
  | 'baseline-only'
  | 'no-divergence'
  | 'divergence'
  | 'comparable-window'
  | 'circular-limitation';

export interface ExplanationItem {
  code: ExplanationCode;
  severity: ExplanationSeverity;
  /** Named numeric or string facts used by the sentence template. */
  values: Record<string, number | string>;
}

export interface Explanation {
  scenarioName: string;
  items: ExplanationItem[];
  /** Overall verdict derived from the items; the UI shows it as a chip. */
  verdict: 'pass' | 'attention' | 'fail';
}

/** Closest-approach distance (AU) below which the Lab reports a close approach. */
export const CLOSE_APPROACH_AU = 0.05;

export function explainOutcome(outcome: RunOutcome, scenarioName: string): Explanation {
  const d = outcome.diagnostics;
  const items: ExplanationItem[] = [];
  const energyCheck = d.checks.find((c) => c.id === 'energy-drift');
  const momentumCheck = d.checks.find((c) => c.id === 'momentum-drift');
  const angularCheck = d.checks.find((c) => c.id === 'angular-momentum-drift');

  if (energyCheck) {
    items.push({
      code: energyCheck.status === 'pass' ? 'energy-ok' : 'energy-drift',
      severity: energyCheck.status === 'pass' ? 'ok' : 'fail',
      values: { measured: energyCheck.measured ?? 0, tolerance: energyCheck.tolerance ?? 0 },
    });
  }
  if (momentumCheck) {
    items.push({
      code: momentumCheck.status === 'pass' ? 'momentum-ok' : 'momentum-drift',
      severity: momentumCheck.status === 'pass' ? 'ok' : 'fail',
      values: { measured: momentumCheck.measured ?? 0, tolerance: momentumCheck.tolerance ?? 0 },
    });
  }
  if (angularCheck) {
    items.push({
      code: angularCheck.status === 'pass' ? 'angular-ok' : 'angular-drift',
      severity: angularCheck.status === 'pass' ? 'ok' : 'fail',
      values: { measured: angularCheck.measured ?? 0, tolerance: angularCheck.tolerance ?? 0 },
    });
  }
  // A fork that changed gravity says so once, with the factor, so the reader
  // never has to reverse-engineer why the trajectory moved.
  const gravityScale = outcome.resolved?.gravityScale ?? 1;
  if (Number.isFinite(gravityScale) && gravityScale !== 1) {
    items.push({ code: 'gravity-changed', severity: 'info', values: { factor: gravityScale } });
  }
  // A deliberate change that adds net momentum is expected, not an error. Say so.
  if (d.netLinearMomentumRatio > 1e-9) {
    items.push({ code: 'net-momentum-added', severity: 'info', values: { ratio: d.netLinearMomentumRatio } });
  }
  if (d.minPair && d.minPairSeparationAU < CLOSE_APPROACH_AU) {
    items.push({
      code: 'close-approach',
      severity: 'warning',
      values: { a: d.minPair[0], b: d.minPair[1], au: d.minPairSeparationAU },
    });
  }
  if (d.collisions > 0) {
    items.push({ code: 'collision', severity: 'warning', values: { count: d.collisions } });
  }
  items.push({
    code: 'circular-limitation',
    severity: 'info',
    values: {},
  });

  return { scenarioName, items, verdict: verdictOf(items) };
}

export function explainComparison(
  comparison: ComparisonResult,
  scenarioName: string,
  options: { isBaseline: boolean },
): Explanation {
  const items: ExplanationItem[] = [];
  if (options.isBaseline) {
    items.push({ code: 'baseline-only', severity: 'info', values: {} });
  } else {
    const diverging = comparison.bodies
      .filter((b) => b.divergenceTime_s !== null)
      .sort((x, y) => (x.divergenceTime_s ?? Infinity) - (y.divergenceTime_s ?? Infinity));
    if (diverging.length === 0) {
      items.push({ code: 'no-divergence', severity: 'ok', values: { threshold: comparison.divergenceThreshold_m / AU_M } });
    } else {
      for (const b of diverging) {
        items.push({
          code: 'divergence',
          severity: 'info',
          values: {
            body: b.id,
            day: (b.divergenceTime_s ?? 0) / 86400,
            maxAU: b.maxPositionDiff_m / AU_M,
          },
        });
      }
    }
  }
  items.push({
    code: 'comparable-window',
    severity: 'info',
    values: { samples: comparison.comparableSamples, days: (comparison.tEnd_s - comparison.tStart_s) / 86400 },
  });
  return { scenarioName, items, verdict: verdictOf(items) };
}

function verdictOf(items: ExplanationItem[]): Explanation['verdict'] {
  if (items.some((i) => i.severity === 'fail')) return 'fail';
  if (items.some((i) => i.severity === 'warning')) return 'attention';
  return 'pass';
}
