import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { moonPhase, toDateInputValue } from '../../workspace/modules/astronomy';
import { spaceSoundscape } from '../../utils/spaceSoundscape';

function MoonDisc({ fraction }: { fraction: number }) {
  const id = useId();
  const radius = Math.abs(Math.cos(2 * Math.PI * fraction)) * 50;
  // The illuminated limb is a semicircle. The projected terminator is an ellipse.
  const right = fraction < .5 ? 1 : 0;
  const arc = fraction >= .25 && fraction < .75 ? right : 1 - right;
  return (
    <svg viewBox="0 0 100 100" width="58" height="58" aria-hidden="true">
      <defs><clipPath id={id}><path d={`M50 0 A50 50 0 0 ${right} 50 100 A${radius} 50 0 0 ${arc} 50 0`} /></clipPath></defs>
      <image href="/images/orb-luna.webp" width="100" height="100" opacity=".24" />
      <image href="/images/orb-luna.webp" width="100" height="100" clipPath={`url(#${id})`} />
    </svg>
  );
}

export default function MoonCalendar({ ask }: { ask: (question: string) => void }) {
  const { t, i18n } = useTranslation();
  const [today, setToday] = useState(() => toDateInputValue(new Date()));
  const [chosen, setChosen] = useState('');
  const value = chosen || today;
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(toDateInputValue(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => setDraft(value), [value]);
  const date = new Date(value + 'T20:00:00');
  const phase = moonPhase(date)!;
  const select = (day: string) => {
    if (!day || day < '1900-01-01' || day > '2100-12-31') return;
    setChosen(day === today ? '' : day);
    setDraft(day);
    spaceSoundscape.cue('move');
  };
  const move = (offset: number) => {
    const next = new Date(date);
    next.setDate(next.getDate() + offset);
    select(toDateInputValue(next));
  };
  return (
    <section className="moon-calendar lg-surface" aria-label={t('orb_moonCalendar')}>
      <div className="moon-calendar__phase" aria-live="polite" aria-atomic="true">
        <MoonDisc fraction={phase.fraction} />
        <div>
          <p>{t('orb_moonCalendar')}</p>
          <h2>{t(phase.phaseKey)}</h2>
          <span>{t('wsMoonIllumination', { percent: Math.round(phase.illumination * 100) })}</span>
        </div>
      </div>
      <div className="moon-calendar__select">
        <div>
          <button type="button" onClick={() => move(-1)} aria-label={t('orb_prevDay')} disabled={value === '1900-01-01'}><ChevronLeft size={16} /></button>
          <label>
            <CalendarDays size={15} />
            {date.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })}
            <input type="date" aria-label={t('orb_date')} min="1900-01-01" max="2100-12-31" value={draft}
              onChange={event => {
                setDraft(event.target.value);
                if (event.target.validity.valid) select(event.target.value);
              }}
              onBlur={() => setDraft(value)}
            />
          </label>
          <button type="button" onClick={() => move(1)} aria-label={t('orb_nextDay')} disabled={value === '2100-12-31'}><ChevronRight size={16} /></button>
        </div>
        <span>{t('orb_estimate')}</span>
      </div>
      <div className="moon-calendar__links">
        <button type="button" disabled={value === today} onClick={() => select(today)}>{t('orb_tonight')}</button>
        <button type="button" className="lg-btn" onClick={() => ask(t('orb_phasePrompt', { date: value }))}><Sparkles size={15} />{t('navAskNova')}</button>
      </div>
    </section>
  );
}
