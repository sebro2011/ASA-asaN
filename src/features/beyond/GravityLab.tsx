import { useEffect, useState } from 'react';
import { Download, Pause, Play, RotateCcw } from 'lucide-react';
import type { AppLanguage } from '../../i18n';
import { download, fmt, Panel, Range } from './controls';
import { jump } from './physics';

const worlds = [
  ['Moon', 'චන්ද්‍රයා', 'நிலா', 1.62],
  ['Mars', 'අඟහරු', 'செவ்வாய்', 3.71],
  ['Venus', 'සිකුරු', 'வெள்ளி', 8.87],
  ['Mercury', 'බුධ', 'புதன்', 3.7]
] as const;

export default function GravityLab({ lang }: { lang: AppLanguage }) {
  const locale = lang === 'si' ? 1 : lang === 'ta' ? 2 : 0;
  const tr = (en: string, si: string, ta: string) => [en, si, ta][locale];
  const [world, setWorld] = useState(0);
  const [speed, setSpeed] = useState(5);
  const [angle, setAngle] = useState(45);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const earth = tr('Earth', 'පෘථිවිය', 'பூமி');
  const name = worlds[world][locale];
  const gravity = worlds[world][3];
  const flights = [jump(speed, angle, 9.81), jump(speed, angle, gravity)];
  const duration = flights[1].time;
  const scale = Math.min(550 / flights[1].range, 205 / flights[1].height);
  const toScreen = ([x, y]: number[]) => [36 + scale * x, 249 - scale * y];
  const reset = () => { setPlaying(false); setElapsed(0); };
  useEffect(() => {
    if (!playing) return;
    let frame: number;
    let last = performance.now();
    function tick(now: number) {
      const delta = (now - last) / 1000;
      last = now;
      setElapsed(t => Math.min(duration, t + delta));
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);
  useEffect(() => { if (elapsed >= duration) setPlaying(false); }, [elapsed, duration]);

  const distance = tr('Range', 'දුර', 'தூரம்');
  const height = tr('Peak height', 'උපරිම උස', 'உச்ச உயரம்');
  const time = tr('Flight time', 'ගතවන කාලය', 'பறக்கும் நேரம்');
  const question = tr('How far could you jump?', 'ඔබට කොපමණ දුරක් පනින්න පුළුවන්ද?', 'எவ்வளவு தூரம் குதிக்க முடியும்?');
  const colors = ['#7de6ff', '#ffb779'];
  function exportRun() {
    const rows = ['world,gravity_m_s2,speed_m_s,angle_deg,time_s,x_m,y_m'];
    for (let i = 0; i <= 100; i++) {
      const t = duration * i / 100;
      flights.forEach((f, j) => rows.push([j ? worlds[world][0] : 'Earth', j ? gravity : 9.81, speed, angle, t, ...f.position(t)].join(',')));
    }
    download('gravity-' + worlds[world][0] + '.csv', rows.join('\n'), 'text/csv');
  }
  return <div className="bx-split">
    <Panel title={question}>
      <div className="bx-space">
        <svg role="img" aria-label={earth + ' vs ' + name + ' · ' + distance + ' ' + flights.map(f => fmt(f.range) + ' m').join(' / ')} viewBox="0 0 620 290">
          {Array.from({ length: 5 }, (_, i) => <path key={i} stroke="#86b1de30" d={'M24 ' + (49 + 50*i) + 'h572'}/>)}
          <path d="M0 249H620V290H0Z" fill="#18334f"/>
          <path d="M0 249H620" stroke="#7ea3cf"/>
          {flights.map((f, j) => {
            const [cx, cy] = toScreen(f.position(elapsed));
            return <g key={j} fill={colors[j]}>
              <polyline points={Array.from({length:81}, (_,i) => toScreen(f.position(f.time*i/80)).join(',')).join(' ')}
                fill="none" stroke={colors[j]} strokeWidth={3} strokeDasharray={j ? '8 5' : undefined}/>
              <circle cx={cx} cy={cy} r={j ? 7 : 10} fill={colors[j]} stroke="#062034" strokeWidth="2"/>
              <path stroke={colors[j]} strokeWidth="3" d={'M'+toScreen(f.position(f.time))[0]+' 250v13'}/>
            </g>;
          })}
        </svg>
      </div>
      <div className="bx-actions">
        <button className="bx-primary" onClick={() => { if (elapsed >= duration) setElapsed(0); setPlaying(!playing); }}>
          {playing ? <Pause size={16}/> : <Play size={16}/>}{playing ? tr('Pause','නවත්වන්න','இடைநிறுத்து') : tr('Jump','පනින්න','குதி')}
        </button>
        <button onClick={reset} aria-label={tr('Rewind','මුලට යන්න','மீட்டமை')}><RotateCcw size={16}/></button>
        <button onClick={exportRun}><Download size={16}/> CSV</button>
      </div>
      <Range label={tr('Time','කාලය','நேரம்')} value={Number(elapsed.toFixed(2))} min={0} max={Math.ceil(duration * 100) / 100} step={0.01} unit="s"
        set={t => { setPlaying(false); setElapsed(Math.min(t, duration)); }}/>
      <table className="bx-jump-table">
        <thead><tr><th>g · m/s²</th><th>{earth} · 9.81</th><th>{name} · {gravity}</th></tr></thead>
        <tbody>{([['range', distance, 'm'], ['height', height, 'm'], ['time', time, 's']] as const).map(([key,label,unit]) =>
          <tr key={key}><th scope="row">{label}</th>{flights.map((f,i) => <td key={i}>{f[key].toFixed(2)} {unit}</td>)}</tr>)}</tbody>
      </table>
    </Panel>
    <Panel title={tr('Launch conditions','ආරම්භක තත්ත්ව','தொடக்க நிலைகள்')}>
      <div className="bx-actions">{worlds.map((w,i) => <button key={w[0]} aria-pressed={i===world} className={i===world ? 'bx-primary' : ''}
        onClick={() => { reset(); setWorld(i); }}>{w[locale]}</button>)}</div>
      <Range label={tr('Takeoff speed','ආරම්භක වේගය','தொடக்க வேகம்')} min={1} max={12} step={0.5} value={speed} unit="m/s" set={s => { reset(); setSpeed(s); }}/>
      <Range label={tr('Launch angle','කෝණය','கோணம்')} min={5} max={85} value={angle} unit="°" set={a => { reset(); setAngle(a); }}/>
      <p>{tr('Try 30° and 60° at the same speed. Which jump lasts longer?','එකම වේගයෙන් 30° සහ 60° උත්සාහ කරන්න. වැඩි කාලයක් ගුවනේ රැඳෙන්නේ කුමන පිම්මේද?', 'ஒரே வேகத்தில் 30°, 60° முயல்க. எதில் அதிக நேரம் காற்றில் இருப்பீர்கள்?')}</p>
      <p>R = v² sin(2θ) / g</p>
      <small>{tr('Same takeoff and landing height. Constant surface gravity, no air resistance. Both paths share one scale.',
        'ආරම්භක සහ අවසන් උස සමානයි. ගුරුත්වය නියතයි. වායු ප්‍රතිරෝධය සලකා නැහැ. මාර්ග දෙකටම එකම පරිමාණයයි.',
        'தொடக்கமும் முடிவும் ஒரே உயரத்தில். மாறா ஈர்ப்பு, காற்றுத் தடை இல்லை. இரு பாதைகளுக்கும் ஒரே அளவுகோல்.')}</small>
      <a target="_blank" rel="noopener noreferrer" href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/">NASA · Planetary Fact Sheet ↗</a>
    </Panel>
  </div>;
}
