/**
 * Space videos — the news hub’s video collection.
 *
 * Data comes from `/api/space-videos`, the same endpoint CosmoVision reads:
 * YouTube’s Data API when the server holds a key, the curated starter list
 * otherwise. The client re-validates the envelope and every id before it
 * renders, because an unchecked id would end up inside an iframe `src`.
 *
 * Honesty contract, the same one the rest of the hub keeps:
 *   - a curated answer says it is curated, because YouTube did not answer;
 *   - a failure says so and offers a retry, and no placeholder video is made up;
 *   - a video plays in place only when its 11-character id is valid, and the
 *     headline still links to YouTube so the source is one click away;
 *   - “Ask NOVA” quotes only the title, channel and description that arrived.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ExternalLink, Loader2, MessageSquare, Play } from 'lucide-react';
import { fillTemplate, formatDate } from './newsFormat';

/** Only what this collection actually uses. */
interface HubVideo {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string | null;
  durationSeconds: number | null;
  officialAgency: boolean;
}

type Feed =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: HubVideo[]; source: 'youtube' | 'curated' };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const WATCH_URL = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const THUMBNAIL_URL = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** `m:ss`, or `h:mm:ss` past an hour. Unknown durations render nothing. */
function formatDuration(seconds: number): string {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = whole % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
    : `${minutes}:${String(rest).padStart(2, '0')}`;
}

/**
 * Narrows one upstream entry. Everything is re-checked: the id decides whether
 * a player may exist at all, the thumbnail is rebuilt from that id rather than
 * trusted as a URL, and an unknown duration becomes `null` instead of `NaN`.
 */
export function toHubVideo(value: unknown): HubVideo | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as {
    id?: unknown;
    title?: unknown;
    description?: unknown;
    channelTitle?: unknown;
    publishedAt?: unknown;
    durationSeconds?: unknown;
    officialAgency?: unknown;
  };
  if (typeof candidate.id !== 'string' || !VIDEO_ID.test(candidate.id)) return null;
  if (typeof candidate.title !== 'string' || !candidate.title.trim()) return null;
  return {
    id: candidate.id,
    title: candidate.title.trim(),
    description: typeof candidate.description === 'string' ? candidate.description.trim() : '',
    channelTitle: typeof candidate.channelTitle === 'string' ? candidate.channelTitle.trim() : '',
    thumbnailUrl: THUMBNAIL_URL(candidate.id),
    publishedAt:
      typeof candidate.publishedAt === 'string' && Number.isFinite(Date.parse(candidate.publishedAt))
        ? candidate.publishedAt
        : null,
    durationSeconds: typeof candidate.durationSeconds === 'number' && Number.isFinite(candidate.durationSeconds)
      ? candidate.durationSeconds
      : null,
    officialAgency: candidate.officialAgency === true,
  };
}

export default function NewsVideos({ attempt, onAsk }: { attempt: number; onAsk: (prompt: string) => void }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language || 'en';
  const [feed, setFeed] = useState<Feed>({ status: 'loading' });
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<string[]>([]);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let alive = true;
    setFeed({ status: 'loading' });
    setPlayingId(null);
    void (async () => {
      try {
        const response = await fetch('/api/space-videos?mode=videos&category=all', { headers: { Accept: 'application/json' } });
        const payload = (await response.json()) as { items?: unknown; source?: unknown };
        if (!alive) return;
        const source = payload?.source === 'curated' ? 'curated' : payload?.source === 'youtube' ? 'youtube' : null;
        if (!response.ok || !source || !Array.isArray(payload.items)) {
          setFeed({ status: 'error' });
          return;
        }
        const items = payload.items.map(toHubVideo).filter((video): video is HubVideo => video !== null);
        setFeed({ status: 'ready', items, source });
      } catch {
        if (alive) setFeed({ status: 'error' });
      }
    })();
    return () => {
      alive = false;
    };
  }, [attempt, retryCount]);

  return (
    <section id="nova-news-panel-video-list" aria-labelledby="nova-videos-heading" className="nova-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="nova-videos-heading" className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-ws-text">
            <Play size={16} strokeWidth={1.9} aria-hidden="true" className="text-ws-accent-ink" />
            {t('wsNewsVideosTitle')}
          </h2>
          <p className="mt-1 max-w-[46rem] text-[11.5px] leading-relaxed text-ws-text-3">{t('wsNewsVideosSubtitle')}</p>
        </div>
        {feed.status === 'error' ? (
          <button type="button" className="nova-btn nova-btn--secondary" onClick={() => setRetryCount((value) => value + 1)}>
            {t('wsNewsRetry')}
          </button>
        ) : null}
      </div>

      {feed.status === 'ready' && feed.source === 'curated' ? (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ws-text-3">{t('wsNewsVideosCurated')}</p>
      ) : null}

      {feed.status === 'loading' ? (
        <p className="mt-3 flex items-center gap-2 text-[12px] text-ws-text-3" role="status">
          <Loader2 size={12} strokeWidth={2} className="nova-spin" aria-hidden="true" />
          {t('wsNewsVideosLoading')}
        </p>
      ) : null}

      {feed.status === 'error' ? (
        <p className="mt-3 flex items-center gap-2 text-[12px] text-ws-text-2" role="alert">
          <AlertTriangle size={12} strokeWidth={2} aria-hidden="true" />
          {t('wsNewsVideosError')}
        </p>
      ) : null}

      {feed.status === 'ready' && feed.items.length === 0 ? (
        <p className="mt-3 text-[12px] text-ws-text-3">{t('wsNewsVideosEmpty')}</p>
      ) : null}

      {feed.status === 'ready' && feed.items.length > 0 ? (
        <ul className="nova-news-grid mt-3 list-none p-0">
          {feed.items.map((video) => {
            const watchUrl = WATCH_URL(video.id);
            const playing = playingId === video.id;
            const prompt = fillTemplate(t('wsNewsVideoPrompt'), {
              title: video.title,
              channel: video.channelTitle || '—',
              description: video.description || '—',
            });
            return (
              <li key={video.id} className="nova-news-card" data-news-video={video.id}>
                {playing ? (
                  <div className="nova-news-card__video">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`}
                      title={video.title}
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    className="nova-news-card__media nova-video-card__trigger"
                    onClick={() => setPlayingId(video.id)}
                    aria-label={t('wsNewsPlayVideo')}
                  >
                    {brokenThumbs.includes(video.id) ? (
                      <span className="nova-news-card__image nova-news-card__image--fallback" aria-hidden="true">
                        <Play size={16} strokeWidth={1.8} aria-hidden="true" />
                        <span>{video.channelTitle || t('wsNewsVideosTitle')}</span>
                      </span>
                    ) : (
                      <img
                        className="nova-news-card__image"
                        src={video.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        data-news-video-thumb={video.id}
                        onError={() => setBrokenThumbs((ids) => (ids.includes(video.id) ? ids : [...ids, video.id]))}
                      />
                    )}
                    <span className="nova-news-card__play" aria-hidden="true">
                      <Play size={18} strokeWidth={0} fill="currentColor" />
                    </span>
                    {video.durationSeconds !== null ? (
                      <span className="nova-video-card__duration" aria-hidden="true">{formatDuration(video.durationSeconds)}</span>
                    ) : null}
                  </button>
                )}
                <div className="nova-news-card__body">
                  <p className="nova-news-card__meta">
                    <span>{video.channelTitle || t('wsNewsVideosTitle')}</span>
                    {video.publishedAt ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <time dateTime={video.publishedAt}>{formatDate(video.publishedAt, language)}</time>
                      </>
                    ) : null}
                    {video.officialAgency ? <span className="nova-news-video-flag">{t('wsNewsVideoAgency')}</span> : null}
                  </p>
                  <a className="nova-news-card__title" href={watchUrl} target="_blank" rel="noopener noreferrer">
                    {video.title}
                  </a>
                  {video.description ? <p className="nova-news-card__summary">{video.description}</p> : null}
                  <div className="nova-news-card__actions">
                    <button type="button" className="nova-btn nova-btn--secondary" onClick={() => onAsk(prompt)}>
                      <MessageSquare size={12} strokeWidth={2} aria-hidden="true" />
                      {t('wsNewsAsk')}
                    </button>
                    <a className="nova-news-card__link" href={watchUrl} target="_blank" rel="noopener noreferrer">
                      {t('wsNewsVideosOpen')}
                      <ExternalLink size={11} strokeWidth={2} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
