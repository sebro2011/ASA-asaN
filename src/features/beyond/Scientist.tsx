import { useState, useRef, useEffect } from 'react';
import i18n, { ensureLocale, type AppLanguage } from '../../i18n';
import { LANGUAGES } from '../../ui/languages';
import { useAuth } from '../../auth/AuthProvider';
import { deviceScienceReply, guideLanguage } from '../../workspace/chat/deviceScience';
import { sendChat, type ChatTurn } from '../../workspace/chat/chatClient';
import MessageBody from '../../workspace/chat/MessageBody';
import { copy, interpret, prediction, seriesStats } from './research';
import { report, type Result } from './universe';
import { Panel, Plot, fmt, Range, download } from './controls';

export default function Scientist({ result, language }: { result?: Result; language: AppLanguage }) {
  const [lang, setLang] = useState(language),
    t = copy(lang);
  const [question, ask] = useState(''),
    [turns, chat] = useState<ChatTurn[]>([]);
  const [series, update] = useState(''),
    stats = seriesStats(series);
  const [mode, choose] = useState(0),
    [factor, adjust] = useState(2);
  const [doi, enter] = useState(''),
    [source, setSource] = useState(''),
    [state, status] = useState('');
  const [busy, wait] = useState(false);
  const { client } = useAuth();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const hypothesis = prediction(mode, factor, lang);
  async function explain() {
    if (!question.trim()) return;
    const history: ChatTurn[] = [...turns, { role: 'user', content: question }];
    await ensureLocale(guideLanguage(question, lang));
    const response = deviceScienceReply(history, lang, (key, lng) => i18n.t(key, { lng }));
    if (response.ok) {
      chat([...history, { role: 'assistant' as const, content: response.reply.text }].slice(-10));
      ask('');
    }
  }
  // An optional open-weight model may select a reviewed method. Generated text
  // cannot supply numbers, reference links or an unsupported scientific claim.
  async function suggest() {
    const c = (controller.current = new AbortController());
    wait(true);
    try {
      const token = (await client?.auth.getSession())?.data.session?.access_token;
      if (!token || token.startsWith('local-access-')) throw Error();
      const answer = await sendChat({
        lang: 'en',
        provider: 'local',
        accessToken: token,
        signal: c.signal,
        messages: [
          {
            role: 'user',
            content:
              'Select the closest experiment. Output only ORBIT, IMPACT or HORIZON. Topic: ' +
              question.slice(0, 500),
          },
        ],
      });
      const id =
        answer.ok && !answer.reply.fallback
          ? ['ORBIT', 'IMPACT', 'HORIZON'].indexOf(answer.reply.text.trim())
          : -1;
      if (id < 0) throw Error();
      choose(id);
      status('Local model selected a method. Prediction calculated on device.');
    } catch {
      choose(
        /impact|asteroid|ග්‍රහක|சிறுகோள்/iu.test(question)
          ? 1
          : /hole|horizon|කුහර|கருந்துளை/iu.test(question)
            ? 2
            : 0,
      );
      status('Device rules selected a method. No verified local model response.');
    } finally {
      wait(false);
    }
  }
  async function verify() {
    const c = (controller.current = new AbortController());
    wait(true);
    try {
      const response = await fetch('/api/observatory/doi?id=' + encodeURIComponent(doi.trim()), {
        signal: c.signal,
      });
      if (!response.ok) throw Error();
      const record = await response.json();
      setSource('Crossref · ' + record.doi + ' · ' + record.title);
    } catch {
      setSource('Unverified. Check the DOI or try again later.');
    } finally {
      wait(false);
    }
  }
  const summary = stats
    ? 'n = ' +
      stats.n +
      ' · x̄ = ' +
      fmt(stats.mean) +
      ' · s = ' +
      fmt(stats.sd) +
      ' · ' +
      t('Median', 'මධ්‍යස්ථය', 'இடைநிலை') +
      ' = ' +
      fmt(stats.median)
    : '';
  const title = t('Hypothesis · untested', 'උපකල්පනය · පරීක්ෂා කර නැත', 'கருதுகோள் · சோதிக்கப்படவில்லை');
  return (
    <div className="bx-split">
      <div className="bx-stack">
        <Panel title={t('Ask NOVA', 'NOVA ගෙන් අසන්න', 'NOVA விடம் கேளுங்கள்')}>
          <div className="bx-actions">
            {LANGUAGES.map((l) => (
              <button key={l.code} aria-pressed={lang === l.code} onClick={() => setLang(l.code)}>
                {l.native}
              </button>
            ))}
          </div>
          <div aria-live="polite">
            {turns.map((turn, i) =>
              turn.role === 'user' ? (
                <h4 key={i}>{turn.content}</h4>
              ) : (
                <MessageBody key={i} content={turn.content} />
              ),
            )}
          </div>
          <textarea
            maxLength={1500}
            value={question}
            onChange={(e) => ask(e.target.value)}
            aria-label={t('Question', 'ප්‍රශ්නය', 'கேள்வி')}
            placeholder={t('Why is Mars red?', 'අඟහරු රතු ඇයි?', 'செவ்வாய் ஏன் சிவப்பாக உள்ளது?')}
          />
          <div className="bx-actions">
            <button className="bx-primary" disabled={!question.trim()} onClick={explain}>
              {t('Ask on device', 'උපාංගයෙන් අසන්න', 'சாதனத்தில் கேளுங்கள்')}
            </button>
            <button disabled={busy || !question.trim()} onClick={suggest}>
              {t('Suggest experiment', 'පරීක්ෂණයක් යෝජනා කරන්න', 'சோதனையைப் பரிந்துரை')}
            </button>
            <a href="/forge">Hypothesis Forge ↗</a>
          </div>
          <small>
            {t(
              'Answers use bundled NOVA lessons. Suggest experiment sends up to 500 question characters to the configured local inference service when signed in. Device rules provide a fallback.',
              'පිළිතුරු සඳහා NOVA පාඩම් භාවිත වේ. ඇතුළු වූ විට පරීක්ෂණ යෝජනා සඳහා ප්‍රශ්නයේ අක්ෂර 500ක් දක්වා දේශීය ආකෘතියට යවයි. එය නොමැති නම් උපාංගයේ නීති භාවිත වේ.',
              'பதில்களுக்கு NOVA பாடங்கள் பயன்படும். உள்நுழைந்தால் சோதனைப் பரிந்துரைக்குக் கேள்வியின் முதல் 500 எழுத்துகள் வரை உள்ளூர் மாதிரிக்கு அனுப்பப்படும். அது கிடைக்காவிட்டால் சாதன விதிகள் பயன்படும்.',
            )}
          </small>
          {state && <p role="status">{state}</p>}
        </Panel>
        <Panel title={title}>
          <select aria-label="Variable" value={mode} onChange={(e) => choose(+e.target.value)}>
            <option value="0">G · Orbit</option>
            <option value="1">D · Impact</option>
            <option value="2">M · Horizon</option>
          </select>
          <Range
            label={t('Multiplier', 'ගුණකය', 'பெருக்கி')}
            min={0.1}
            max={4}
            step={0.1}
            value={factor}
            set={adjust}
          />
          <p className="bx-text">{hypothesis}</p>
          <a href={['#universe', '#impact', '#black-hole'][mode]}>
            {t('Test prediction', 'අනාවැකිය පරීක්ෂා කරන්න', 'கணிப்பைச் சோதிக்கவும்')} ↗
          </a>
        </Panel>
        <Panel title={t('Simulation review', 'අනුකරණ විශ්ලේෂණය', 'உருவகப்படுத்தல் ஆய்வு')}>
          {result ? (
            <p className="bx-text">{interpret(result, lang)}</p>
          ) : (
            <a href="#universe">
              {t(
                'Run Universe X to review its results',
                'ප්‍රතිඵල බැලීමට Universe X ධාවනය කරන්න',
                'முடிவுகளைக் காண Universe X இயக்கவும்',
              )}{' '}
              ↗
            </a>
          )}
        </Panel>
      </div>
      <div className="bx-stack">
        <Panel title={t('Analyze a series', 'දත්ත විශ්ලේෂණය', 'தரவு பகுப்பாய்வு')}>
          <label>
            {t(
              'Paste 2–1,000 values in common units',
              'එකම ඒකකයෙන් අගයන් 2–1,000 ඇතුළත් කරන්න',
              'ஒரே அலகில் 2–1,000 மதிப்புகளை இடவும்',
            )}
            <textarea maxLength={20000} value={series} onChange={(e) => update(e.target.value)} />
          </label>
          {stats ? (
            <>
              <Plot label={t('Input order', 'දත්ත අනුපිළිවෙළ', 'உள்ளீட்டு வரிசை')} data={stats.values} />
              <p>{summary}</p>
            </>
          ) : (
            series && (
              <p role="alert">
                {t(
                  'Use finite numbers separated by commas or spaces.',
                  'කොමා හෝ හිස්තැන් වලින් සංඛ්‍යා වෙන් කරන්න.',
                  'எண்களை காற்புள்ளி அல்லது இடைவெளியால் பிரிக்கவும்.',
                )}
              </p>
            )
          )}
          <small>
            x̄ = Σx/n · s² = Σ(x−x̄)²/(n−1).{' '}
            {t(
              'User input, unverified. No causal inference.',
              'තහවුරු නොකළ දත්ත. හේතුව නිගමනය කළ නොහැක.',
              'சரிபார்க்காத தரவு. காரணத்தை முடிவு செய்ய முடியாது.',
            )}
          </small>
        </Panel>
        <Panel title={t('Check a citation', 'මූලාශ්‍රය පරීක්ෂා කරන්න', 'மேற்கோளைச் சரிபார்க்கவும்')}>
          <label>
            Crossref DOI
            <input
              disabled={busy}
              value={doi}
              maxLength={165}
              onChange={(e) => {
                enter(e.target.value);
                setSource('');
              }}
            />
          </label>
          <button disabled={busy || !doi.trim()} onClick={verify}>
            {t('Check metadata', 'විස්තර පරීක්ෂා කරන්න', 'விவரங்களைச் சரிபார்க்கவும்')}
          </button>
          <p role="status">{source}</p>
          <small>
            {t(
              'A matching title and DOI confirm a metadata record only. Read the paper before using it as evidence.',
              'මාතෘකාව හා DOI ගැළපීමෙන් තහවුරු වන්නේ වාර්තාව පමණි. සාක්ෂි ලෙස භාවිතයට පෙර ලිපිය කියවන්න.',
              'தலைப்பும் DOI யும் பொருந்துவது பதிவை மட்டுமே உறுதிப்படுத்தும். ஆதாரமாகப் பயன்படுத்தும் முன் கட்டுரையைப் படிக்கவும்.',
            )}
          </small>
        </Panel>
        <button
          className="bx-primary"
          onClick={() =>
            download(
              'nova-research.txt',
              [
                'COSMORA • NOVA',
                title,
                hypothesis,
                stats
                  ? 'User supplied, unverified · sample SD\n' + summary + '\n' + stats.values.join(', ')
                  : '',
                result ? interpret(result, lang) + '\n' + report(result) : '',
                source ? 'Metadata only · ' + source : '',
              ].join('\n\n'),
            )
          }
        >
          {t('Download research report', 'පර්යේෂණ වාර්තාව බාගන්න', 'ஆய்வறிக்கையைப் பதிவிறக்கு')}
        </button>
      </div>
    </div>
  );
}
