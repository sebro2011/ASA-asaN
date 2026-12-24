import type { SpaceVideo } from './types';

const publishedTime = (video: SpaceVideo) => Date.parse(video.publishedAt ?? '') || 0;

/**
 * Newest publication date first. The sort is stable, so undated entries (the
 * starter collection) keep their own order, after every dated video.
 */
export function newestFirst(videos: readonly SpaceVideo[]): SpaceVideo[] {
  return [...videos].sort((a, b) => publishedTime(b) - publishedTime(a));
}
