export type CommunityFeedPost = {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
};

export type CommunityFeedComment = { post_id: string };
export type CommunityFeedScope = 'all' | 'mine';
export type CommunityFeedSort = 'latest' | 'discussed';

/**
 * Search, scope and sort the posts already loaded by the community page.
 * "Most discussed" means the visible comment count (not likes or a global rank).
 */
export function selectCommunityFeed<T extends CommunityFeedPost>(
  posts: T[],
  comments: CommunityFeedComment[],
  options: { query: string; scope: CommunityFeedScope; sort: CommunityFeedSort; userId: string | null }
): T[] {
  const query = options.query.trim().toLocaleLowerCase();
  const commentCounts = new Map<string, number>();
  for (const comment of comments) commentCounts.set(comment.post_id, (commentCounts.get(comment.post_id) || 0) + 1);

  const timestamp = (value: string) => {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  return posts
    .filter((post) => (options.scope !== 'mine' || (!!options.userId && post.author_id === options.userId))
      && (!query || post.body.toLocaleLowerCase().includes(query)))
    .sort((left, right) => {
      if (options.sort === 'discussed') {
        const byDiscussion = (commentCounts.get(right.id) || 0) - (commentCounts.get(left.id) || 0);
        if (byDiscussion) return byDiscussion;
      }
      return timestamp(right.created_at) - timestamp(left.created_at) || right.id.localeCompare(left.id);
    });
}
