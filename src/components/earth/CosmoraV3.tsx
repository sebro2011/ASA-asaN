import { useEffect, useState } from 'react';
import { BrainCircuit, Download, RefreshCw } from 'lucide-react';
import type { AppLanguage } from '../../i18n';
import { latestHistory, loadCity, monthKey, predict, replayScores, type City, type CityModel, type Target } from '../../lib/earth/cosmoraV3';
import { SRI_LANKA_PLACES } from '../../lib/earth/geocode';
import { fetchPowerDataset } from '../../lib/earth/power';
import { Panel, SectionHeading } from './EarthPanel';
import './cosmoraV3.css';

const cities = {
  colombo: ['Colombo', 'කොළඹ', 'கொழும்பு'],
  kandy: ['Kandy', 'මහනුවර', 'கண்டி'],
  jaffna: ['Jaffna', 'යාපනය', 'யாழ்ப்பாணம்']
};

export default function CosmoraV3({ lang, area }: {
  lang: AppLanguage; area: { latitude: number; longitude: number }
}) {
  const [city, choose] = useState<City>(() => {
    const place = SRI_LANKA_PLACES.find(p => p.latitude === area.latitude && p.longitude === area.longitude);
    return (Object.keys(cities) as City[]).find(id => cities[id][0] === place?.name) ?? 'colombo';
  });
  const [model, setModel] = useState<CityModel>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [target, setTarget] = useState<Target>('temp');
  const index = lang === 'si' ? 1 : lang === 'ta' ? 2 : 0;
  const tr = (en: string, si: string, ta: string) => [en, si, ta][index];
  useEffect(() => {
    let active = true;
    setFailed(false);
    loadCity(city).then(data => { if (active) setModel(data); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [city, attempt]);

  return <Panel className="v3-lab" aria-label="Cosmora AI v3">
    <SectionHeading icon={BrainCircuit} title="Cosmora AI v3" subtitle={tr(
      'Monthly climate experiment · Sri Lanka', 'මාසික දේශගුණ පරීක්ෂණය · ශ්‍රී ලංකාව', 'மாதாந்திர காலநிலைச் சோதனை · இலங்கை')} />
    <div className="v3-row">
      <select aria-label={tr('City','නගරය','நகரம்')} value={city} onChange={e => choose(e.target.value as City)}>
        {Object.entries(cities).map(([key, names]) => <option key={key} value={key}>{names[index]}</option>)}
      </select>
      <button type="button" aria-pressed={target === 'temp'} onClick={() => setTarget('temp')}>{tr('Temperature','උෂ්ණත්වය','வெப்பநிலை')}</button>
      <button type="button" aria-pressed={target === 'rain'} onClick={() => setTarget('rain')}>{tr('Rainfall rate','වර්ෂාපතන වේගය','மழை வீதம்')}</button>
    </div>
    {failed ? <p role="alert">{tr('Model unavailable.','ආකෘතිය ලබාගත නොහැක.','மாதிரி கிடைக்கவில்லை.')} <button onClick={() => retry(n => n + 1)}>{tr('Retry','නැවත උත්සාහ කරන්න','மீண்டும் முயல்க')}</button></p>
      : model?.city === city ? <Experiment key={city} model={model} target={target} tr={tr} />
      : <p role="status">{tr('Loading model…','ආකෘතිය පූරණය වෙමින්…','மாதிரி ஏற்றப்படுகிறது…')}</p>}
  </Panel>;
}

function Experiment({ model, target, tr }: {
  model: CityModel; target: Target; tr: (en: string, si: string, ta: string) => string;
}) {
  const [month, setMonth] = useState(59);
  const [request, setRequest] = useState(0);
  const [latest, setLatest] = useState<ReturnType<typeof latestHistory>>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const year = new Date().getUTCFullYear();
    setLoading(true);
    setLatest(null);
    setFailed(false);
    fetchPowerDataset({
      placeLabel: model.city, latitude: model.lat, longitude: model.lon, startYear: year - 3, endYear: year,
      parameters: ['T2M', 'PRECTOTCORR'], signal: controller.signal, force: true
    }).then(response => {
      if (controller.signal.aborted) return;
      const window = latestHistory(response.data?.rows ?? []);
      if (!window) throw new Error('Incomplete monthly series');
      predict(model, 'temp', window.history, window.end);
      predict(model, 'rain', window.history, window.end);
      setLatest(window);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [model, request]);

  const { replay, actual, modelError, seasonalError } = replayScores(model, target);
  const end = latest?.end ?? 240 + month;
  const history = latest?.history ?? model.history.slice(month + 1, month + 24);
  const { value, members, baseline } = predict(model, target, history, end);
  const unit = target === 'temp' ? '°C' : 'mm/day';
  const fmt = (x: number) => x.toFixed(2) + ' ' + unit;
  const low = Math.floor(Math.min(...actual, ...replay));
  const high = Math.ceil(Math.max(...actual, ...replay));
  const x = (i: number) => 10 + 580 * i / 59;
  const y = (v: number) => 146 - 132 * (v - low) / Math.max(high - low, 1);
  const line = (values: number[]) => values.map((v, i) => x(i) + ',' + y(v)).join(' ');
  const csv = ['month,ai_v3,power,seasonal_mean,unit', ...replay.map((v, i) =>
    [monthKey(i + 240), v, actual[i], model.models[target].baseline[i % 12], unit].join(','))].join('\n');
  const seasonal = tr('Seasonal mean','මාසික සාමාන්‍යය','மாதச் சராசரி');
  const archive = tr('Historical replay', 'පසුගිය මාස පරීක්ෂාව', 'வரலாற்றுச் சோதனை');
  return <>
    <div className="v3-row">
      <button type="button" disabled={loading} onClick={() => { setLatest(null); setFailed(false); }} aria-pressed={!latest}>{archive}</button>
      <button type="button" disabled={loading} aria-pressed={!!latest} onClick={() => setRequest(n => n + 1)}>
        <RefreshCw size={14}/>{loading ? 'NASA POWER…' : tr('Use latest data','නවතම දත්ත ගන්න','புதிய தரவைப் பயன்படுத்து')}
      </button>
    </div>
    {failed && <p role="alert">{tr('Recent POWER data is incomplete or unavailable. Historical replay is still available.',
      'මෑත POWER දත්ත අසම්පූර්ණයි හෝ ලබාගත නොහැක. පසුගිය මාස පරීක්ෂා කළ හැකිය.',
      'புதிய POWER தரவு முழுமையாகக் கிடைக்கவில்லை. வரலாற்றுத் தரவைப் பயன்படுத்தலாம்.')}</p>}
    <div aria-live="polite">
      <p>{latest ? tr('Experimental estimate','පර්යේෂණාත්මක ඇස්තමේන්තුව','சோதனை மதிப்பீடு') : archive} · <strong>{monthKey(end)}</strong> · {tr('Inputs through','භාවිත කළ අවසන් මාසය','உள்ளீடு வரை')} <span className="whitespace-nowrap">{monthKey(end - 1)}</span></p>
      <div className="v3-stats">
        <div>AI v3<strong>{target === 'rain' && value < 0 ? tr('Out of range','පරාසයෙන් පිටත','வரம்பிற்கு வெளியே') : fmt(value)}</strong></div>
        {!latest && <div>NASA POWER<strong>{fmt(actual[month])}</strong></div>}
        <div>{seasonal}<strong>{fmt(baseline)}</strong></div>
      </div>
    </div>
    <details>
      <summary>{tr('How it works','ගණනය කරන ආකාරය','செயல்முறை')} · GRU + LSTM + MLP</summary>
      <p>{members.map((v,i) => ['GRU','LSTM','MLP'][i] + ' ' + fmt(v)).join(' · ')}</p>
      <p>{tr('An equal average of three networks trained on 2000–2019 POWER data. Each estimate uses 23 preceding months. The reference averages the same calendar month in 2001–2019.',
        '2000–2019 POWER දත්ත මත පුහුණු කළ ජාල තුනක සමාන බර සහිත සාමාන්‍යයකි. එක් අගයක් සඳහා පෙර මාස 23 යොදා ගනී. සැසඳීම සඳහා 2001–2019 එම මාසයේ සාමාන්‍යය යොදා ගනී.',
        '2000–2019 POWER தரவில் பயிற்சி பெற்ற மூன்று வலைகளின் சம சராசரி. ஒவ்வொரு மதிப்பீடும் முந்தைய 23 மாதங்களைப் பயன்படுத்துகிறது. ஒப்பீட்டுக்கு 2001–2019 இல் அதே மாதத்தின் சராசரி பயன்படுகிறது.')}</p>
      <a href={model.url} target="_blank" rel="noopener noreferrer">NASA POWER · {model.lat}°, {model.lon}° ↗</a> · {model.retrieved.slice(0,10)} · Seed {model.seed}
    </details>
    <div className="v3-chart">
      <div className="v3-row"><strong>{archive} · 2020–2024</strong>
        <a href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)} download={'cosmora-v3-' + model.city + '-' + target + '.csv'}><Download size={14}/> CSV</a></div>
      <div className="v3-row"><span className="text-cyan-300">━ AI v3</span><span className="text-amber-200">┄ NASA POWER</span><span>{low}–{high} {unit}</span></div>
      <svg viewBox="0 0 600 160" aria-hidden="true" fill="none" strokeWidth="2.5">
        {[0,12,24,36,48,59].map(i => <path key={i} d={'M'+x(i)+' 4v150'} stroke="#33465c" strokeWidth="1"/>)}
        <polyline points={line(actual)} stroke="#fcd68e" strokeDasharray="5 3"/>
        <polyline points={line(replay)} stroke="#68dfff"/>
        {!latest && <><path d={'M'+x(month)+' 4v150'} stroke="#fff" strokeWidth="1.5"/>
          <circle cx={x(month)} cy={y(actual[month])} r="5" fill="#fcd68e"/>
          <circle cx={x(month)} cy={y(value)} r="5" fill="#68dfff"/></>}
      </svg>
      <input type="range" min="0" max="59" value={month} aria-label={archive} aria-valuetext={monthKey(month+240)}
        disabled={loading} onChange={e => { setMonth(Number(e.target.value)); setLatest(null); setFailed(false); }}/>
      <div className="flex justify-between"><span>2020-01</span><span>2024-12</span></div>
      <p>{tr('Mean absolute error over 60 months. Lower is better.', 'මාස 60ක මධ්‍යන්‍ය නිරපේක්ෂ දෝෂය. අඩු අගය වඩා හොඳයි.', '60 மாதங்களின் சராசரி முழுப் பிழை. குறைந்த மதிப்பு சிறந்தது.')}</p>
      <p>AI v3 <strong>{fmt(modelError)}</strong> · {seasonal} <strong>{fmt(seasonalError)}</strong></p>
    </div>
    <p>{tr('Research use only. POWER provides grid estimates. For weather warnings, follow official local guidance.',
      'පර්යේෂණ සඳහා පමණි. POWER ලබා දෙන්නේ ජාලක ඇස්තමේන්තුයි. කාලගුණ අනතුරු ඇඟවීම් සඳහා නිල උපදෙස් අනුගමනය කරන්න.',
      'ஆராய்ச்சிக்கு மட்டும். POWER தரவு கட்ட மதிப்பீடுகள். வானிலை எச்சரிக்கைகளுக்கு அதிகாரப்பூர்வ அறிவுறுத்தல்களைப் பின்பற்றவும்.')}</p>
  </>;
}
