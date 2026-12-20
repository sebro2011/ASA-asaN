import { flushSync } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, ExternalLink, Film, Pause, Play, RotateCcw } from 'lucide-react';
import type { SpaceVideoCategory } from './types';
import './scienceReels.css';

// Only packaged NASA excerpts are playable here. No media URL comes from the query or feed.
const clips = [
  { id: 'star', category: 'solar-system', length: '0:10', source: 'sun/solar-storms-and-flares', credit: 'NASA · SDO',
    title: ['A flare on the Sun','සූර්යයා මත ගිනිදැල්ලක්','சூரியச் சுடரொளி'],
    caption: ['Watch the bright loops above the Sun. Magnetic energy is released as a sudden flash of radiation.', 'සූර්යයාට ඉහළින් දීප්තිමත් වළලු බලන්න. චුම්බක ශක්තිය හදිසියේ විකිරණ ලෙස මුදා හැරෙනවා.', 'சூரியனுக்கு மேலே ஒளிரும் வளைவுகளைப் பாருங்கள். காந்த ஆற்றல் திடீரெனக் கதிர்வீச்சாக வெளிப்படுகிறது.'] },
  { id: 'blackhole', category: 'universe', length: '0:15', source: 'svs/isolated-black-hole-visualization', credit: 'NASA · R. Hurt (Caltech/IPAC)',
    title: ['Around a black hole','කළු කුහරයක් වටා','கருந்துளையைச் சுற்றி'],
    caption: ['In this simulation, the stars appear to bend into arcs. Gravity curves the paths their light takes.', 'මේ සමාකරණයේ තරු චාප ලෙස පෙනෙනවා. ගුරුත්වය ඒවායේ ආලෝකය ගමන් කරන මඟ වක්‍ර කරනවා.', 'இந்த உருவகத்தில் விண்மீன்கள் வளைவுகளாகத் தெரிகின்றன. ஈர்ப்பு அவற்றின் ஒளிப் பாதையை வளைக்கிறது.'] },
  { id: 'hubble', category: 'missions', length: '0:20', source: 'mission/hubble', credit: 'NASA · Hubble',
    title: ['Hubble above Earth','පෘථිවියට ඉහළින් හබල්','பூமிக்கு மேலே ஹபிள்'],
    caption: ['The Hubble telescope orbits above most of the atmosphere. Its wide solar panels collect energy for its instruments.', 'වායුගෝලයේ වැඩි කොටසකට ඉහළින් හබල් දුරේක්ෂය කක්ෂගතව තිබෙනවා. සූර්ය පැනල උපකරණවලට ශක්තිය සපයනවා.', 'வளிமண்டலத்தின் பெரும்பகுதிக்கு மேலே ஹபிள் சுற்றுகிறது. அகலமான சூரியத் தகடுகள் கருவிகளுக்கு மின்சாரம் தருகின்றன.'] },
  { id: 'moon', category: 'solar-system', length: '0:20', source: 'moon/moon-phases', credit: 'NASA · SVS',
    title: ['A month of moonlight','මාසයක සඳ එළිය','ஒரு மாத நிலவொளி'],
    caption: ['Watch the boundary between lunar day and night cross the craters in this time-lapse simulation.', 'වේගවත් කළ මේ සමාකරණයේ සඳේ දිවා රෑ මායිම ආවාට හරහා ගමන් කරන හැටි බලන්න.', 'வேகப்படுத்திய இந்த உருவகத்தில் நிலவின் பகல் இரவு எல்லை பள்ளங்களைக் கடப்பதைக் காணுங்கள்.'] },
  { id: 'orbit', category: 'earth', length: '0:20', source: 'earth/earth-at-night', credit: 'NASA · SVS / Alex Kekesi',
    title: ['Earth after dark','රාත්‍රියේ පෘථිවිය','இரவில் பூமி'],
    caption: ['A 1999 visualization follows sunlight into night. The lights reveal patterns of human settlement.', '1999 දත්ත දෘශ්‍යකරණයක දිවා ආලෝකය මැකී යන විට මිනිස් ජනාවාසවල රටා මතු වෙනවා.', '1999 ஆம் ஆண்டின் காட்சிப்படுத்தலில் பகல் மறையும்போது விளக்குகள் குடியிருப்புகளின் பரவலைக் காட்டுகின்றன.'] },
  { id: 'eclipse', category: 'earth', length: '0:15', source: 'moon/eclipses', credit: 'NASA · SVS',
    title: ['The Moon’s shadow','සඳේ සෙවණැල්ල','நிலவின் நிழல்'],
    caption: ['Follow the narrow tip of the shadow. Only observers inside that path see the Sun completely covered.', 'සෙවණැල්ලේ සිහින් තුඩ බලන්න. සූර්යයා සම්පූර්ණයෙන්ම වැසී පෙනෙන්නේ ඒ පථයේ සිටින අයට පමණයි.', 'நிழலின் குறுகிய முனையைப் பின்தொடருங்கள். அந்தப் பாதையில் உள்ளவர்களுக்கு மட்டுமே முழுச் சூரிய கிரகணம் தெரியும்.'] }
] as const;

export default function ScienceReels({ category, query }: {
  category: SpaceVideoCategory; query: string;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'si' ? 1 : i18n.language === 'ta' ? 2 : 0;
  const [chosen, setChosen] = useState(() => new URLSearchParams(location.search).get('clip'));
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const swipe = useRef<[number, number] | null>(null);
  const playlist = clips.filter(c => (category === 'all' || category === c.category) &&
    [c.id, ...c.title, ...c.caption, c.credit].join(' ').toLowerCase().includes(query.toLowerCase()));
  const index = Math.max(0, playlist.findIndex(c => c.id === chosen));
  const clip = playlist[index];
  useEffect(() => {
    const pause = () => { if (document.hidden) video.current?.pause(); };
    document.addEventListener('visibilitychange', pause);
    return () => document.removeEventListener('visibilitychange', pause);
  }, []);
  if (!clip) return null;
  const play = (el: HTMLVideoElement) => {
    setFailed(false);
    void el.play().catch(error => {
      if (error.name !== 'AbortError' && video.current === el && error.name !== 'NotAllowedError') setFailed(true);
    });
  };
  function choose(next: number) {
    const item = playlist[(next + playlist.length) % playlist.length];
    const el = video.current;
    if (!el || !item) return;
    // Commit the new src once inside the click. A second React src assignment
    // after play() would abort the pending playback on mobile browsers.
    flushSync(() => {
      setChosen(item.id);
      setPlaying(false);
    });
    if (el.readyState > 0) el.currentTime = 0;
    play(el);
    const url = new URL(location.href);
    url.searchParams.set('clip', item.id);
    history.replaceState(history.state, '', url);
  }
  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (failed) el.load();
    if (el.paused) play(el); else el.pause();
  };
  const hasMore = playlist.length > 1;
  return <section className="reel" aria-label={t('ssShorts')} onKeyDown={e => {
    if (e.target === video.current || !hasMore) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      choose(index + (e.key === 'ArrowRight' ? 1 : -1));
    }
  }}>
    <div className="reel-stage" style={{ backgroundImage: 'url(/shorts/' + clip.id + '.webp)' }}
      onTouchStart={e => {
        const touch = e.touches[0];
        swipe.current = e.touches.length === 1 && touch.clientY < e.currentTarget.getBoundingClientRect().bottom - 56
          ? [touch.clientX, touch.clientY] : null;
      }} onTouchEnd={e => {
        const start = swipe.current;
        swipe.current = null;
        if (!start || !hasMore) return;
        const dx = e.changedTouches[0].clientX - start[0];
        const dy = e.changedTouches[0].clientY - start[1];
        if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) choose(index + (dx < 0 ? 1 : -1));
      }}>
      <video ref={video} src={'/shorts/' + clip.id + '.mp4'} poster={'/shorts/' + clip.id + '.webp'}
        aria-label={clip.title[lang]} aria-describedby="reel-description" muted playsInline preload="none" controls
        onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onError={() => { setPlaying(false); setFailed(true); }} onEnded={() => {
          setPlaying(false);
          if (index < playlist.length - 1 && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) choose(index + 1);
        }} />
      {!playing && <button type="button" className="reel-play" onClick={toggle} aria-label={failed ? t('ssRetry') : t('ssPlay', { title: clip.title[lang] })}>
        {failed ? <RotateCcw/> : <Play fill="currentColor"/>}
      </button>}
    </div>
    <div className="reel-info">
      <div className="reel-count"><Film size={16}/>CosmoVision <span>0{index+1} / 0{playlist.length}</span></div>
      <div aria-live="polite"><h2>{clip.title[lang]}</h2><p id="reel-description">{clip.caption[lang]}</p></div>
      <a href={'https://science.nasa.gov/' + clip.source + '/'} target="_blank" rel="noopener noreferrer">{clip.credit} <ExternalLink size={12}/></a>
      {failed && <p role="alert">{t('ssPlayerError')}</p>}
      <div className="reel-controls">
        {hasMore && <button type="button" aria-label={t('ssPrevious')} onClick={() => choose(index-1)}><ChevronLeft/></button>}
        <button type="button" onClick={toggle}>{playing ? <Pause size={16}/> : <Play size={16} fill="currentColor"/>}{t(playing ? 'cvPause' : failed ? 'ssRetry' : 'cvPlay')}</button>
        {hasMore && <button type="button" aria-label={t('ssNext')} onClick={() => choose(index+1)}><ChevronRight/></button>}
      </div>
      {hasMore && <div className="reel-list">{playlist.map((c,i) =>
        <button key={c.id} type="button" title={c.title[lang]} aria-label={c.title[lang]} aria-pressed={i===index} onClick={()=>choose(i)}>
          <img src={'/shorts/' + c.id + '.webp'} alt=""/><small>{c.length}</small>
        </button>)}</div>}
    </div>
  </section>;
}
