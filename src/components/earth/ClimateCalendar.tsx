import { useState } from 'react';
import { Download, TrendingUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { monthlyComparison } from '../../lib/earth/monthlyComparison';
import type { PowerDataset } from '../../lib/earth/types';

function number(value: number | null, signed = false) {
  if (value === null) return '—';
  return new Intl.NumberFormat('en', { maximumFractionDigits: 2, signDisplay: signed ? 'exceptZero' : 'auto' }).format(value);
}

export default function ClimateCalendar({ data }: { data: PowerDataset }) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const say = (en: string, si: string, ta: string) => lang === 'si' ? si : lang === 'ta' ? ta : en;
  const [parameter, setParameter] = useState('T2M');
  const [chosen, setChosen] = useState<number>();
  const [selected, setSelected] = useState<number>();
  const metrics = [
    ['T2M', say('Temperature', 'උෂ්ණත්වය', 'வெப்பநிலை'), '°C'],
    ['PRECTOTCORR', say('Rain rate', 'වර්ෂාපතන අනුපාතය', 'மழை வீதம்'), 'mm/day'],
    ['RH2M', say('Humidity', 'ආර්ද්‍රතාවය', 'ஈரப்பதம்'), '%'],
    ['WS2M', say('Wind speed', 'සුළං වේගය', 'காற்றின் வேகம்'), 'm/s'],
  ].filter(([code]) => data.available.includes(code));
  const active = metrics.find(([code]) => code === parameter) || metrics[0];
  if (!active) return null;
  const [code, metric, unit] = active;
  const years = [...new Set(data.rows.filter(r => Number.isFinite(r.values[code])).map(r => r.year))].sort((a,b) => b-a);
  if (!years.length) return null;
  const year = chosen && years.includes(chosen) ? chosen : years[0];
  const months = monthlyComparison(data.rows, code, year);
  const limit = Math.max(.01, ...months.map(m => Math.abs(m.delta ?? 0)));
  const current = months[(selected ?? [...months].reverse().find(m => m.value !== null)?.month ?? 1) - 1];
  const label = (month: number, length: 'short' | 'long' = 'short') =>
    new Date(year,month - 1,1).toLocaleDateString(lang, { month: length });
  const prior = say('Earlier years', 'පෙර වසර', 'முந்தைய ஆண்டுகள்');
  const change = say('Difference','වෙනස','வேறுபாடு');
  const yearLabel = say('Year','වසර','ஆண்டு');
  const differenceUnit = code === 'RH2M' ? say('percentage points','ප්‍රතිශත ලකුණු','சதவீதப் புள்ளிகள்') : unit;
  const csv = [
    'latitude,longitude,parameter,unit,year,month,value,previous_mean,years_available,difference,difference_unit',
    ...months.map(m => [data.latitude,data.longitude,code,unit,year,m.month,m.value,m.baseline,m.count,m.delta,code === 'RH2M' ? 'percentage points' : unit].join(',')),
  ].join('\r\n');
  return <section className="clim" aria-labelledby="clim-title">
    <div className="clim-head">
      <div><small>NASA POWER · {data.latitude.toFixed(3)}°, {data.longitude.toFixed(3)}°</small>
        <h3 id="clim-title"><TrendingUp size={22}/>{say('Monthly climate comparison','මාසික දේශගුණ සැසඳීම','மாதாந்திர காலநிலை ஒப்பீடு')}</h3></div>
      <div>
        <select aria-label={yearLabel} value={year} onChange={e => { setChosen(+e.target.value); setSelected(undefined); }}>
          {years.map(y => <option key={y}>{y}</option>)}
        </select>
        <a download={`NASA-POWER-${code}-${year}.csv`} href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)}><Download size={15}/> CSV</a>
      </div>
    </div>
    <div className="clim-options">{metrics.map(([key,name]) => <button type="button" key={key} aria-pressed={key === code}
      onClick={() => { setParameter(key); setSelected(undefined); }}>{name}</button>)}</div>
    <p>{say('Select a month to compare its value with the average for that month in earlier years at this grid cell.',
      'මෙම ස්ථානයේ පෙර වසරවල එම මාසයේ සාමාන්‍යය සමඟ සසඳන්න මාසයක් තෝරන්න.',
      'இந்தப் பகுதியில் அதே மாதத்தின் முந்தைய ஆண்டுகளின் சராசரியுடன் ஒப்பிட ஒரு மாதத்தைத் தேர்ந்தெடுக்கவும்.')}</p>
    <div className="clim-grid">{months.map(m => <button type="button" key={m.month}
      aria-pressed={m.month === current.month} onClick={() => setSelected(m.month)}
      aria-label={label(m.month,'long') + ' · ' + metric + ' ' + number(m.value) + ' ' + unit + ' · ' + change + ' ' + number(m.delta,true)}>
      <span>{label(m.month)}</span>
      <i>{m.delta !== null && <b style={{height: Math.max(1,Math.abs(m.delta) / limit * 47) + '%',
        ...(m.delta > 0 ? {bottom:'50%',background:'#fab38a'} : {top:'50%',background: m.delta === 0 ? '#c3cde5' : '#71d1ff'})}}/>}</i>
      <strong>{number(m.delta,true)}</strong>
    </button>)}</div>
    <dl aria-live="polite">
      <div><dt>{label(current.month,'long')} {year}</dt><dd>{number(current.value)} {unit}</dd></div>
      <div><dt>{prior} · {current.count}</dt><dd>{number(current.baseline)} {unit}</dd></div>
      <div><dt>{change}</dt><dd>{number(current.delta,true)} {differenceUnit}</dd></div>
    </dl>
    <p>{years.at(-1)}–{year} · {say('Missing values appear as a dash. A single month cannot establish a trend.',
       'දත්ත නැති තැන් ඉරකින් දැක්වෙනවා. එක් මාසයකින් ප්‍රවණතාවක් තීරණය කළ නොහැකියි.',
       'தரவு இல்லாத இடங்களில் கோடு காட்டப்படும். ஒரு மாதத்திலிருந்து போக்கை உறுதி செய்ய இயலாது.')}</p>
  </section>;
}
