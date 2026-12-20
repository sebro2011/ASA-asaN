import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { AudioLines, ChevronDown, VolumeX } from 'lucide-react';
import { SOUNDS, spaceSoundscape as sound } from '../utils/spaceSoundscape';
import type { SupportedLanguage } from '../i18n/translations';

const labels = {
  en: { play: 'Play soundscape', stop: 'Stop soundscape', volume: 'Volume', cues: 'Interaction sounds', title: 'Sound settings', orbit: 'Orbit', aurora: 'Aurora', drift: 'Deep space', error: 'Audio unavailable on this device.' },
  si: { play: 'ශබ්දය සක්‍රිය කරන්න', stop: 'ශබ්දය නවත්වන්න', volume: 'ශබ්ද මට්ටම', cues: 'ක්‍රියා සඳහා ශබ්ද', title: 'ශබ්ද සැකසුම්', orbit: 'කක්ෂය', aurora: 'ධ්‍රැව ආලෝකය', drift: 'ගැඹුරු අවකාශය', error: 'මෙම උපාංගයේ ශබ්දය ලබාගත නොහැක.' },
  ta: { play: 'ஒலியை இயக்கு', stop: 'ஒலியை நிறுத்து', volume: 'ஒலி அளவு', cues: 'செயல் ஒலிகள்', title: 'ஒலி அமைப்புகள்', orbit: 'சுற்றுப்பாதை', aurora: 'துருவ ஒளி', drift: 'ஆழ்வெளி', error: 'இந்தச் சாதனத்தில் ஒலி கிடைக்கவில்லை.' },
};

export function AmbientSoundscapeControl({ lang, className = '' }: { lang: SupportedLanguage; className?: string }) {
  const { playing: isPlaying, scene, cues, volume, unavailable } = useSyncExternalStore(sound.subscribe, sound.snapshot, sound.snapshot);
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const text = labels[lang] || labels.en;
  const title = isPlaying ? text.stop : text.play;

  useEffect(() => {
    if (!expanded) return;
    const dismiss = (event: Event) => {
      if (!container.current?.contains(event.target as Node)) setExpanded(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [expanded]);

  return (
    <div ref={container} className={`sky-sound ${className}`} onKeyDown={event => {
      if (event.key === 'Escape' && expanded) {
        event.stopPropagation();
        setExpanded(false);
        trigger.current?.focus();
      }
    }}>
      <button type="button" aria-pressed={isPlaying} aria-label={title} title={title}
        onClick={() => { sound.toggle(); if (sound.snapshot().unavailable) setExpanded(true); }}>
        {isPlaying && volume > 0 ? <AudioLines size={18} /> : <VolumeX size={17} />}
      </button>
      <button ref={trigger} type="button" aria-label={text.title} title={text.title}
        aria-controls={id} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <ChevronDown size={13} />
      </button>
      {expanded && (
        <div className="sky-sound__panel" id={id} role="group" aria-label={text.title}>
          <strong>{text.title}</strong>
          {unavailable && <p role="alert">{text.error}</p>}
          <div className="sky-sound__scenes">
            {SOUNDS.map(key => <button type="button" key={key} aria-pressed={scene === key}
              onClick={() => sound.setScene(key)}>{text[key]}</button>)}
          </div>
          <label>{text.volume}<output>{volume}%</output>
            <input type="range" min="0" max="100" value={volume} aria-label={text.volume}
              onChange={event => sound.setVolume(event.currentTarget.valueAsNumber)} />
          </label>
          <label>{text.cues}<input type="checkbox" checked={cues} onChange={event => sound.setCues(event.currentTarget.checked)} /></label>
        </div>
      )}
    </div>
  );
}
export default AmbientSoundscapeControl;
