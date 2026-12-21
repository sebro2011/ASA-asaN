import { useState } from 'react';
import CommunityPage from '../../community/CommunityPage';
import type { AppLanguage } from '../../i18n';
import { classification, type Result } from './universe';
import { download, Panel } from './controls';

export default function ResearchCommunity({ lang, result }: { lang: AppLanguage; result?: Result }) {
  const [note, edit] = useState(() =>
    result
      ? [
          'Universe X · ' + classification(result.input),
          'Synthetic initial conditions · ' + result.input.bodies.length + ' bodies',
          'Gravity ' + result.input.gravity + ' × G · step ' + result.run.effectiveTimeStep_s + ' s',
          'Peak sampled relative energy error ' + result.run.summary.maxEnergyRelativeDrift,
          'Contacts ' + result.run.collisions.length,
          'How does the result change at half the time step?',
        ].join('\n')
      : '',
  );
  const [draft, prepare] = useState<string | null>(null);
  return (
    <>
      <div className="bx">
        <Panel title="Prepare a research discussion">
          <label>
            Draft · include method, uncertainties and source links
            <textarea value={note} maxLength={2000} onChange={(e) => edit(e.target.value)} />
          </label>
          <div className="bx-actions">
            <button disabled={!note.trim()} onClick={() => download('discussion.txt', note)}>
              Save locally
            </button>
            <button disabled={!note.trim() || draft !== null} onClick={() => prepare(note)}>
              Use in community form
            </button>
          </div>
          <small>
            Review before publishing. The community form requires account access and a configured service.
            Nothing is posted automatically.
          </small>
        </Panel>
      </div>
      {draft !== null && <CommunityPage lang={lang} initialDraft={draft} />}
      <a className="bx-community" href="/explore/community">
        Browse research groups and posts ↗
      </a>
    </>
  );
}
