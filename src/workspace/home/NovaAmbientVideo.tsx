/** Decorative, silent AI artwork. The video is a gently animated still image;
 * the poster remains available if playback is blocked or motion is reduced. */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pause, Play } from 'lucide-react';
import { useMediaQuery } from '../../app/hooks';
import { useTheme } from '../../app/theme';

export default function NovaAmbientVideo() {
  const { t } = useTranslation();
  const { reducedMotion } = useTheme();
  const systemReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const allowMotion = !reducedMotion && !systemReducedMotion;

  useEffect(() => {
    if (!allowMotion) setPlaying(false);
  }, [allowMotion]);

  const togglePlayback = () => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) {
      video.pause();
    } else {
      void video.play().catch(() => setPlaying(false));
    }
  };

  return (
    <>
      <div className="nova-ambient" aria-hidden="true">
        <img className="nova-ambient__media" src="/media/nova-ai-poster.jpg" alt="" />
        {allowMotion && !failed ? (
          <video
            ref={videoRef}
            className="nova-ambient__media"
            src="/media/nova-ai-ambient.mp4"
            poster="/media/nova-ai-poster.jpg"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            onPlaying={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() => { setPlaying(false); setFailed(true); }}
          />
        ) : null}
      </div>
      {allowMotion && !failed ? (
        <button
          type="button"
          className="nova-ambient__control"
          onClick={togglePlayback}
          aria-label={t(playing ? 'wsHomePauseVideo' : 'wsHomePlayVideo')}
          title={t(playing ? 'wsHomePauseVideo' : 'wsHomePlayVideo')}
        >
          {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
        </button>
      ) : null}
    </>
  );
}
