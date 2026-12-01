/**
 * Experiment Passport panel (COSMORA V3, 11.6).
 *
 * Export: builds a passport from the selected, computed run with the engine's
 * own buildPassport(), and saves it as a JSON file.
 * Import: reads a passport file, then runs the engine's reproducePassport(),
 * which recomputes the run from the file's inputs. Each stage (file, inputs,
 * engine version, outputs) is reported separately. Nothing here trusts a value
 * stored in the file; every displayed result is recomputed.
 */
import { useRef, useState } from 'react';
import { Download, Upload, ShieldCheck, ShieldAlert } from 'lucide-react';
import {
  buildPassport,
  MAX_PASSPORT_BYTES,
  parsePassportText,
  reproducePassport,
  type ExperimentPassport,
  type ReproductionReport,
} from '../../lib/realityFork/passport';
import type { ComparisonResult } from '../../lib/realityFork/experiment';
import type { BaselineUniverse } from '../../lib/realityFork/baseline';
import type { ScenarioTree } from '../../lib/realityFork/scenario';
import type { RunOutcome } from '../../lib/realityFork/lab';

const STATUS_TEXT: Record<ReproductionReport['status'], string> = {
  reproduced: 'Reproduced: inputs, trajectory checksum, stored summary and final state match.',
  'schema-mismatch': 'Not a COSMORA experiment passport of this schema.',
  'input-checksum-mismatch': 'The inputs in this file have been changed since the passport was made.',
  'engine-version-mismatch': 'Made with a different engine version. Outputs are not expected to match.',
  'output-mismatch': 'The inputs match, but the recomputed outputs differ from the recorded output checksum.',
  'output-payload-mismatch': 'The output checksum matches, but the stored summary or final state was edited.',
  'comparison-mismatch': 'Inputs and outputs match, but the stored comparison differs from the one recomputed from the inputs.',
  'inconsistent-inputs': 'The passport is missing data needed to recompute its comparison, or the data is malformed.',
};

export default function PassportPanel({
  outcome,
  baseline,
  tree,
  scenarioName,
  comparison,
}: {
  outcome: RunOutcome | null;
  baseline: BaselineUniverse;
  tree: ScenarioTree;
  scenarioName: string;
  /** Comparison for this exact outcome, or null. Stored in the passport only when it belongs to the exported run. */
  comparison?: ComparisonResult | null;
}) {
  const [busy, setBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [imported, setImported] = useState<{ name: string; passport: ExperimentPassport; report: ReproductionReport } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportPassport = async () => {
    if (!outcome) return;
    setBusy(true);
    setExportError(null);
    try {
      const node = tree.get(outcome.scenarioId);
      const passport = await buildPassport({
        scenarioId: outcome.scenarioId,
        parentScenarioId: node.parentId,
        name: scenarioName,
        note: node.note,
        resolved: outcome.resolved,
        baseline,
        run: outcome.run,
        checks: outcome.diagnostics.checks,
        rootSettings: tree.rootSettings,
        comparison: comparison ?? null,
      });
      const blob = new Blob([`${JSON.stringify(passport, null, 2)}\n`], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `cosmora-passport-${outcome.scenarioId.replace(/[^\w.-]+/g, '_')}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'The passport could not be built.');
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    setImportError(null);
    setImported(null);
    if (!file) return;
    if (file.size > MAX_PASSPORT_BYTES) {
      setImportError('This file is larger than the 5 MB passport limit.');
      return;
    }
    setBusy(true);
    try {
      const passport = parsePassportText(await file.text());
      const report = await reproducePassport(passport);
      setImported({ name: file.name, passport, report });
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'The passport could not be read.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const reproduced = imported?.report.status === 'reproduced';

  return (
    <section className="nova-card p-4" aria-labelledby="lab-passport-title">
      <h2 id="lab-passport-title" className="text-[13px] font-semibold text-ws-text">Experiment passport</h2>
      <p className="mt-1 text-[12px] leading-relaxed text-ws-text-3">
        A passport records the full inputs, the engine version and a checksum of the outputs. Importing one recomputes the run; it is not trusted as stored.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="nova-btn nova-btn--primary" onClick={exportPassport} disabled={!outcome || busy}>
          <Download size={13} strokeWidth={2} aria-hidden="true" /> Export passport (JSON)
        </button>
        <label className="nova-btn nova-btn--secondary cursor-pointer">
          <Upload size={13} strokeWidth={2} aria-hidden="true" /> Import and check passport
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => onFile(e.target.files?.[0])}
            disabled={busy}
          />
        </label>
      </div>
      {!outcome ? <p className="mt-2 text-[11px] text-ws-text-3">Compute a run first, then export its passport.</p> : null}
      {exportError ? <p className="nova-error mt-2" role="alert">{exportError}</p> : null}
      {importError ? <p className="nova-error mt-2" role="alert">{importError}</p> : null}

      {imported ? (
        <div className="mt-4 grid gap-2 text-[12px]" aria-live="polite">
          <p className="flex items-center gap-2 font-medium text-ws-text">
            {reproduced ? <ShieldCheck size={14} aria-hidden="true" /> : <ShieldAlert size={14} aria-hidden="true" />}
            {STATUS_TEXT[imported.report.status]}
          </p>
          <p className="text-ws-text-3">{imported.report.note}</p>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
            <div className="flex justify-between gap-2 border-b border-ws-text-3/15 py-1">
              <dt className="text-ws-text-3">File</dt>
              <dd className="truncate text-ws-text-2">{imported.name}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-ws-text-3/15 py-1">
              <dt className="text-ws-text-3">Scenario</dt>
              <dd className="truncate text-ws-text-2">{imported.passport.experiment?.name ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-ws-text-3/15 py-1">
              <dt className="text-ws-text-3">Engine</dt>
              <dd className="text-ws-text-2">{imported.passport.engineVersion ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-ws-text-3/15 py-1">
              <dt className="text-ws-text-3">Bodies</dt>
              <dd className="text-ws-text-2">{imported.passport.inputs?.bodies?.map((b) => b.name).join(', ') ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-ws-text-3/15 py-1">
              <dt className="text-ws-text-3">Input checksum matches</dt>
              <dd className="text-ws-text-2">{String(imported.report.inputChecksumMatches)}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-ws-text-3/15 py-1">
              <dt className="text-ws-text-3">Output checksum matches</dt>
              <dd className="text-ws-text-2">{String(imported.report.outputChecksumMatches)}</dd>
            </div>
          </dl>
          {imported.report.recomputedOutputChecksum ? (
            <p className="break-all font-mono text-[10px] text-ws-text-3">Recomputed output checksum: {imported.report.recomputedOutputChecksum}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
