import { Bookmark, Copy, NotebookPen } from 'lucide-react';
import { clearUnsavedDraft, registerUnsavedDraft } from '../lib/pwaUpdate';
import { deviceCopy, isDeviceCommunity } from './deviceCommunity';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useAuth } from '../auth/AuthProvider';
import { selectCommunityFeed, type CommunityFeedScope, type CommunityFeedSort } from './feedUtils';
import { CommunityProfile, CommunityReports } from './CommunitySafety';
import ScienceGroups from './ScienceGroups';
import CommunityNotifications from './CommunityNotifications';
import AuthPanel from '../auth/AuthPanel';
import { getCloudClient } from '../data/supabaseClient';
import type { SupportedLanguage } from '../i18n/translations';

const copy = {
  en: { intro: 'Posts and comments are reviewed before appearing publicly. Never share your address, birthday or live location.', unavailable: 'Community is unavailable. The database may not be configured yet.', loading: 'Loading community…', retry: 'Try again', empty: 'No approved posts yet.', sign: 'Sign in to participate', write: 'Share an observation', publish: 'Submit for review', pending: 'Awaiting review', rejected: 'Not approved', edit: 'Edit', save: 'Save', cancel: 'Cancel', remove: 'Delete', confirm: 'Delete this post?', comment: 'Write a comment', comments: 'Comments', send: 'Submit comment', like: 'Like', unlike: 'Remove like', report: 'Report', reason: 'Why are you reporting this post?', submit: 'Send report', reported: 'Report submitted.', error: 'Could not complete the request. Please try again.', moderation: 'Moderation queue', approve: 'Approve', reject: 'Reject', noqueue: 'No items awaiting review.', privateNotice: 'Do not share personal information.', you: 'Your post', member: 'Community member', search: 'Filter loaded posts', allPosts: 'All posts', myPosts: 'My posts', feedFilters: 'Post filters', sortPosts: 'Sort posts', latest: 'Newest first', mostCommented: 'Most commented', refreshFeed: 'Refresh feed', noMatches: 'No posts match those filters.', clearFilters: 'Clear filters', characters: 'characters', more: 'Show more', saved: 'Submitted for review.' },
  si: { intro: 'පළ කිරීම් සහ අදහස් ප්‍රසිද්ධ වීමට පෙර පරීක්ෂා කෙරේ. ඔබේ ලිපිනය, උපන් දිනය හෝ සජීවී ස්ථානය බෙදා නොගන්න.', unavailable: 'ප්‍රජාව ලබා ගත නොහැක. දත්ත ගබඩාව තවම සකසා නොතිබිය හැක.', loading: 'ප්‍රජාව පූරණය වේ…', retry: 'නැවත උත්සාහ කරන්න', empty: 'තවම අනුමත පළ කිරීම් නැත.', sign: 'සහභාගී වීමට ඇතුළු වන්න', write: 'නිරීක්ෂණයක් බෙදාගන්න', publish: 'පරීක්ෂාවට යවන්න', pending: 'පරීක්ෂාව බලාපොරොත්තුවෙන්', rejected: 'අනුමත නොවීය', edit: 'සංස්කරණය', save: 'සුරකින්න', cancel: 'අවලංගු කරන්න', remove: 'මකන්න', confirm: 'මෙම පළ කිරීම මකන්නද?', comment: 'අදහසක් ලියන්න', comments: 'අදහස්', send: 'අදහස යවන්න', like: 'කැමතියි', unlike: 'කැමැත්ත ඉවත් කරන්න', report: 'වාර්තා කරන්න', reason: 'මෙය වාර්තා කරන්නේ ඇයි?', submit: 'වාර්තාව යවන්න', reported: 'වාර්තාව යවන ලදී.', error: 'ඉල්ලීම සම්පූර්ණ කළ නොහැක. නැවත උත්සාහ කරන්න.', moderation: 'පරීක්ෂණ පෝලිම', approve: 'අනුමත කරන්න', reject: 'ප්‍රතික්ෂේප කරන්න', noqueue: 'පරීක්ෂාවට කිසිවක් නැත.', privateNotice: 'පුද්ගලික තොරතුරු බෙදා නොගන්න.', you: 'ඔබේ පළ කිරීම', member: 'ප්‍රජා සාමාජික', search: 'පූරණය කළ පළ කිරීම් පෙරන්න', allPosts: 'සියලු පළ කිරීම්', myPosts: 'මගේ පළ කිරීම්', feedFilters: 'පළ කිරීම් පෙරහන්', sortPosts: 'පළ කිරීම් සකසන්න', latest: 'අලුත්ම පළමුව', mostCommented: 'වැඩිම අදහස් ඇති', refreshFeed: 'ප්‍රවාහය නැවුම් කරන්න', noMatches: 'මෙම පෙරහන්වලට ගැළපෙන පළ කිරීම් නැත.', clearFilters: 'පෙරහන් ඉවත් කරන්න', characters: 'අක්ෂර', more: 'තවත් පෙන්වන්න', saved: 'පරීක්ෂාවට යවන ලදී.' },
  ta: { intro: 'இடுகைகளும் கருத்துகளும் பொதுவில் தோன்றும் முன் மதிப்பாய்வு செய்யப்படும். முகவரி, பிறந்த தேதி அல்லது நேரடி இருப்பிடத்தைப் பகிர வேண்டாம்.', unavailable: 'சமூகம் கிடைக்கவில்லை. தரவுத்தளம் இன்னும் அமைக்கப்படாமல் இருக்கலாம்.', loading: 'சமூகம் ஏற்றப்படுகிறது…', retry: 'மீண்டும் முயற்சிக்கவும்', empty: 'இன்னும் அங்கீகரிக்கப்பட்ட இடுகைகள் இல்லை.', sign: 'பங்கேற்க உள்நுழையவும்', write: 'ஒரு அவதானிப்பைப் பகிருங்கள்', publish: 'மதிப்பாய்வுக்கு அனுப்பு', pending: 'மதிப்பாய்வுக்காகக் காத்திருக்கிறது', rejected: 'அங்கீகரிக்கப்படவில்லை', edit: 'திருத்து', save: 'சேமி', cancel: 'ரத்து செய்', remove: 'நீக்கு', confirm: 'இந்த இடுகையை நீக்கவா?', comment: 'கருத்தை எழுதுங்கள்', comments: 'கருத்துகள்', send: 'கருத்தை அனுப்பு', like: 'விருப்பம்', unlike: 'விருப்பத்தை நீக்கு', report: 'புகாரளி', reason: 'இந்த இடுகையை ஏன் புகாரளிக்கிறீர்கள்?', submit: 'புகாரை அனுப்பு', reported: 'புகார் அனுப்பப்பட்டது.', error: 'கோரிக்கையை முடிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.', moderation: 'மதிப்பாய்வுப் பட்டியல்', approve: 'அங்கீகரி', reject: 'நிராகரி', noqueue: 'மதிப்பாய்வுக்கு எதுவும் இல்லை.', privateNotice: 'தனிப்பட்ட தகவல்களைப் பகிர வேண்டாம்.', you: 'உங்கள் இடுகை', member: 'சமூக உறுப்பினர்', search: 'ஏற்றிய இடுகைகளை வடிகட்டு', allPosts: 'அனைத்து இடுகைகள்', myPosts: 'என் இடுகைகள்', feedFilters: 'இடுகை வடிகட்டிகள்', sortPosts: 'இடுகைகளை வரிசைப்படுத்து', latest: 'புதியவை முதலில்', mostCommented: 'அதிக கருத்துகள் முதலில்', refreshFeed: 'ஊட்டத்தைப் புதுப்பி', noMatches: 'இந்த வடிகட்டிகளுக்குப் பொருந்தும் இடுகைகள் இல்லை.', clearFilters: 'வடிகட்டிகளை நீக்கு', characters: 'எழுத்துகள்', more: 'மேலும் காட்டு', saved: 'மதிப்பாய்வுக்கு அனுப்பப்பட்டது.' },
} as const;
const moderationKinds: Record<SupportedLanguage, Record<string, string>> = { en: { post: 'Post', comment: 'Comment', profile: 'Display name', group: 'Group' }, si: { post: 'පළ කිරීම', comment: 'අදහස', profile: 'ප්‍රසිද්ධ නම', group: 'කණ්ඩායම' }, ta: { post: 'இடுகை', comment: 'கருத்து', profile: 'காட்சிப் பெயர்', group: 'குழு' } };
type Post = { id: string; author_id: string; body: string; status: string; created_at: string };
type Comment = { id: string; post_id: string; body: string; status: string };
type QueueItem = { id: string; kind: string; body: string; created_at: string };
const field = 'w-full rounded-xl border border-white/15 bg-black/25 px-4 py-3 text-sm text-ink placeholder:text-ink-4 focus:outline-none focus:ring-2 focus:ring-sky-400';
const button = 'rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm text-ink hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-50';

export default function CommunityPage({ lang, initialDraft = '' }: { lang: SupportedLanguage; initialDraft?: string }) {

  const auth = useAuth();
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const local = isDeviceCommunity(client);
  const labels = deviceCopy(lang);
  const t = { ...(copy[lang] || copy.en), ...(local ? labels.feed : {}), search: labels.search };
  const [posts, setPosts] = useState<Post[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [likes, setLikes] = useState<string[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [body, setBody] = useState(() => initialDraft.slice(0, 2000));
  const [search, setSearch] = useState('');
  const [feedScope, setFeedScope] = useState<CommunityFeedScope>('all');
  const [feedSort, setFeedSort] = useState<CommunityFeedSort>('latest');
  const [limit, setLimit] = useState(20);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [reporting, setReporting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const key = 'cosmora:community:bookmarks:' + (auth.user?.id || 'guest');
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  useEffect(() => {
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(key) || '[]');
      setBookmarks(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []);
    } catch { setBookmarks([]); }
  }, [key]);
  function toggleBookmark(id: string) {
    const next = bookmarks.includes(id) ? bookmarks.filter(item => item !== id) : [...bookmarks, id];
    try { localStorage.setItem(key, JSON.stringify(next)); setBookmarks(next); }
    catch { setMessage(t.error); }
  }
  const hasDraft = Boolean(body.trim() || editing || reason.trim() || Object.values(commentDraft).some(v => v.trim()));
  useEffect(() => {
    if (!hasDraft) return;
    registerUnsavedDraft('community-post');
    return () => clearUnsavedDraft('community-post');
  }, [hasDraft]);
  const [showAuth, setShowAuth] = useState(false);

  useEffect(() => { let alive = true; void getCloudClient().then(c => { if (alive) { setClient(c); if (!c) { setLoading(false); setUnavailable(true); } } }).catch(() => { if (alive) { setLoading(false); setUnavailable(true); } }); return () => { alive = false; }; }, []);
  const refresh = useCallback(async () => {
    if (!client) return;
    setLoading(true); setUnavailable(false);
    try {
      const result = await client.from('community_posts').select('id,author_id,body,status,created_at').order('created_at', { ascending: false }).limit(limit);
      if (result.error) { setUnavailable(true); setLoading(false); return; }
      const rows = (result.data || []) as Post[];
      const ids = rows.map(p => p.id);
      const [cr, lr, pr] = await Promise.all([
        ids.length ? client.from('community_comments').select('id,post_id,body,status').in('post_id', ids).order('created_at').limit(500) : Promise.resolve({ data: [], error: null }),
        auth.user && ids.length ? client.from('community_likes').select('post_id').in('post_id', ids) : Promise.resolve({ data: [], error: null }),
        rows.length ? client.from('community_profiles').select('user_id,display_name,status').in('user_id', [...new Set(rows.map(p => p.author_id))]) : Promise.resolve({ data: [], error: null }),
      ]);
      if (cr.error || lr.error || pr.error) { setUnavailable(true); setLoading(false); return; }
      setNames(Object.fromEntries((pr.data || []).filter(p => p.status === 'approved' || (local && p.status === 'local')).map(p => [p.user_id, p.display_name])));
      setPosts(rows); setComments((cr.data || []) as Comment[]); setLikes((lr.data || []).map((l: { post_id: string }) => l.post_id)); setLoading(false);
      if (!local && auth.user) { const q = await client.rpc('community_review_queue'); setQueue(q.error ? null : q.data as QueueItem[]); } else setQueue(null);
    } catch {
      setUnavailable(true);
      setLoading(false);
    }
  }, [client, auth.user?.id, limit, local]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { if (!auth.user?.id && feedScope === 'mine') setFeedScope('all'); }, [auth.user?.id, feedScope]);
  const visiblePosts = selectCommunityFeed(posts, comments, { query: search, bookmarks, names, scope: feedScope, sort: feedSort, userId: auth.user?.id || null });
  const commentsByPost = new Map<string, Comment[]>();
  for (const comment of comments) {
    const postComments = commentsByPost.get(comment.post_id) || [];
    postComments.push(comment);
    commentsByPost.set(comment.post_id, postComments);
  }
  const action = async (fn: () => PromiseLike<{ error: unknown }>, success?: string) => {
    if (!client || busy) return;
    setBusy(true); setMessage('');
    try { const result = await fn(); if (result.error || ('data' in result && result.data === false)) setMessage(t.error); else { if (success) setMessage(success); await refresh(); } } catch { setMessage(t.error); } finally { setBusy(false); }
  };
  const sendPost = (e: FormEvent) => { e.preventDefault(); const value = body.trim(); if (!value || !client) return; void action(async () => { const r = await client.from('community_posts').insert({ body: value }); if (!r.error) setBody(''); return r; }, t.saved); };
  if (loading && !posts.length) return <p role="status">{t.loading}</p>;
  if (unavailable) return <div className="surface p-6" role="alert"><p>{t.unavailable}</p><button className={`${button} mt-4`} onClick={() => { if (client) void refresh(); else void auth.retryConnection().then(() => window.location.reload()); }}>{t.retry}</button></div>;
  return <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
    <section aria-label={t.write} aria-busy={loading} className="min-w-0 space-y-4">
      <div className="surface p-5 sm:p-6"><p className="text-sm leading-relaxed text-ink-2">{t.intro}</p>
        {auth.user ? <form onSubmit={sendPost} className="mt-4 space-y-3"><label htmlFor="community-post" className="block text-sm font-medium">{t.write}</label><textarea id="community-post" className={field} value={body} onChange={e => setBody(e.target.value)} maxLength={2000} rows={4} required />
          {!body && <button type="button" className="inline-flex items-center gap-2 text-sm text-sky-200"
            onClick={() => { setBody(labels.prompt); document.getElementById('community-post')?.focus(); }}>
            <NotebookPen size={15}/>{labels.template}
          </button>}
          <p className="text-right text-xs text-ink-3">{body.length}/2000 {t.characters}</p><button className={button} disabled={busy || !body.trim()}>{t.publish}</button></form> : <><button className={`${button} mt-4`} onClick={() => setShowAuth(!showAuth)}>{t.sign}</button>{showAuth && <div className="mt-4"><AuthPanel onAuthenticated={() => setShowAuth(false)} /></div>}</>}
      </div>
      {client && <ScienceGroups client={client} userId={auth.user?.id || null} lang={lang} onChanged={() => void refresh()} />}
      {message && <p role="status" className="surface p-4 text-sm">{message}</p>}
      <div className="surface flex flex-wrap items-center gap-3 p-4" aria-busy={loading}>
        <label className="block w-full"><span className="sr-only">{t.search}</span><input className={field} value={search} onChange={e => setSearch(e.target.value)} placeholder={t.search} /></label>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t.feedFilters}>
          <button type="button" className={`${button} ${feedScope === 'all' ? 'border-sky-300/40 bg-sky-400/15 text-sky-100' : ''}`} aria-pressed={feedScope === 'all'} onClick={() => setFeedScope('all')}>{t.allPosts}</button>
          {auth.user && <button type="button" className={`${button} ${feedScope === 'mine' ? 'border-sky-300/40 bg-sky-400/15 text-sky-100' : ''}`} aria-pressed={feedScope === 'mine'} onClick={() => setFeedScope('mine')}>{t.myPosts}</button>}
          <button type="button" className={button} aria-pressed={feedScope === 'bookmarks'} onClick={() => setFeedScope('bookmarks')}>{labels.bookmarks}</button>
        </div>
        <label className="flex min-w-0 items-center gap-2"><span className="sr-only">{t.sortPosts}</span><select className={`${field} w-full sm:w-auto`} value={feedSort} onChange={e => setFeedSort(e.target.value as CommunityFeedSort)}><option value="latest">{t.latest}</option><option value="discussed">{t.mostCommented}</option></select></label>
        <button type="button" className={button} disabled={loading} onClick={() => void refresh()}>{t.refreshFeed}</button>
      </div>
      {posts.length === 0 && <p className="surface p-6 text-sm text-ink-2">{t.empty}</p>}
      {posts.length > 0 && visiblePosts.length === 0 && <div className="surface flex flex-wrap items-center justify-between gap-3 p-5 text-sm text-ink-2"><p>{t.noMatches}</p><button type="button" className={button} onClick={() => { setSearch(''); setFeedScope('all'); }}>{t.clearFilters}</button></div>}
      {visiblePosts.map(p => <article key={p.id} className="surface min-w-0 space-y-4 p-5 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3"><span>{names[p.author_id] || (p.author_id === auth.user?.id ? t.you : t.member)}</span><time dateTime={p.created_at}>{new Date(p.created_at).toLocaleDateString(lang)}</time></header>
        {p.status !== 'approved' && !(local && p.status === 'local') && <p className="text-xs text-amber-300">{p.status === 'pending' ? t.pending : t.rejected}</p>}
        {editing === p.id ? <form onSubmit={e => { e.preventDefault(); if (!client || !draft.trim()) return; void action(async () => { const r = await client.from('community_posts').update({ body: draft.trim() }).eq('id', p.id); if (!r.error) setEditing(null); return r; }, t.saved); }} className="space-y-2"><label className="sr-only" htmlFor={`edit-${p.id}`}>{t.edit}</label><textarea id={`edit-${p.id}`} className={field} value={draft} onChange={e => setDraft(e.target.value)} maxLength={2000} required /><p className="text-right text-xs text-ink-3">{draft.length}/2000 {t.characters}</p><button className={button} disabled={busy || !draft.trim()}>{t.save}</button> <button type="button" className={button} onClick={() => setEditing(null)}>{t.cancel}</button></form> : <p className="whitespace-pre-wrap break-words text-sm leading-7">{p.body}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button + ' inline-flex items-center gap-2'} aria-pressed={bookmarks.includes(p.id)} onClick={() => toggleBookmark(p.id)}>
            <Bookmark size={15} fill={bookmarks.includes(p.id) ? 'currentColor' : 'none'}/>{bookmarks.includes(p.id) ? labels.unmark : labels.bookmark}
          </button>
          <button type="button" className={button + ' inline-flex items-center gap-2'} onClick={async () => {
            try { await navigator.clipboard.writeText(p.body); setMessage(labels.copied); }
            catch { setMessage(t.error); }
          }}><Copy size={15}/>{labels.copy}</button>
        </div>
        {auth.user && <div className="flex flex-wrap gap-2">{p.author_id === auth.user.id ? <><button className={button} onClick={() => { setEditing(p.id); setDraft(p.body); }}>{t.edit}</button><button className={button} disabled={busy} onClick={() => { if (client && window.confirm(t.confirm)) void action(() => client.from('community_posts').delete().eq('id', p.id)); }}>{t.remove}</button></> : p.status === 'approved' && <><button className={button} disabled={busy} aria-pressed={likes.includes(p.id)} onClick={() => { if (!client) return; void action(() => likes.includes(p.id) ? client.from('community_likes').delete().eq('post_id', p.id) : client.from('community_likes').insert({ post_id: p.id })); }}>{likes.includes(p.id) ? t.unlike : t.like}</button><button className={button} onClick={() => { setReporting(p.id); setReason(''); }}>{t.report}</button></>}</div>}
        {reporting === p.id && <form className="space-y-2" onSubmit={e => { e.preventDefault(); if (!client) return; void action(async () => { const r = await client.from('community_reports').insert({ post_id: p.id, reason: reason.trim() }); if (!r.error) setReporting(null); return r; }, t.reported); }}><label htmlFor={`report-${p.id}`} className="block text-sm">{t.reason}</label><textarea id={`report-${p.id}`} className={field} minLength={5} maxLength={500} required value={reason} onChange={e => setReason(e.target.value)} /><button className={button} disabled={busy}>{t.submit}</button> <button type="button" className={button} onClick={() => setReporting(null)}>{t.cancel}</button></form>}
        <div className="space-y-3 border-t border-white/10 pt-4"><h3 className="text-sm font-medium">{t.comments} <span className="text-ink-3">({(commentsByPost.get(p.id) || []).length})</span></h3>{(commentsByPost.get(p.id) || []).map(c => <p key={c.id} className="rounded-xl bg-white/5 p-3 text-sm whitespace-pre-wrap break-words">{c.body} {c.status === 'pending' && <span className="text-xs text-amber-300">· {t.pending}</span>}</p>)}
        {auth.user && (p.status === 'approved' || (local && p.status === 'local')) && <form className="space-y-2" onSubmit={e => { e.preventDefault(); const value = (commentDraft[p.id] || '').trim(); if (!client || !value) return; void action(async () => { const r = await client.from('community_comments').insert({ post_id: p.id, body: value }); if (!r.error) setCommentDraft(old => ({ ...old, [p.id]: '' })); return r; }, t.saved); }}><label className="sr-only" htmlFor={`comment-${p.id}`}>{t.comment}</label><textarea id={`comment-${p.id}`} className={field} maxLength={1000} required placeholder={t.comment} value={commentDraft[p.id] || ''} onChange={e => setCommentDraft(old => ({ ...old, [p.id]: e.target.value }))} /><p className="text-right text-xs text-ink-3">{(commentDraft[p.id] || '').length}/1000 {t.characters}</p><button className={button} disabled={busy || !(commentDraft[p.id] || '').trim()}>{t.send}</button></form>}</div>
      </article>)}
      {posts.length >= limit && <button className={button} onClick={() => setLimit(n => n + 20)}>{t.more}</button>}
    </section>
    <aside className="space-y-4">{!local && client && auth.user && <CommunityNotifications key={`notifications-${auth.user.id}`} client={client} userId={auth.user.id} lang={lang} />}{client && auth.user && <CommunityProfile key={auth.user.id} client={client} userId={auth.user.id} lang={lang} onSaved={() => void refresh()} />}<div className="surface p-5 text-sm text-ink-2">{t.privateNotice}</div>{queue && client && <CommunityReports client={client} lang={lang} onResolved={() => void refresh()} />}{queue && <section className="surface space-y-3 p-5"><h2 className="font-medium">{t.moderation}</h2>{queue.length === 0 && <p className="text-sm text-ink-2">{t.noqueue}</p>}{queue.map(item => <div key={`${item.kind}-${item.id}`} className="space-y-2 border-t border-white/10 pt-3"><p className="text-xs text-ink-3">{(moderationKinds[lang] || moderationKinds.en)[item.kind]}</p><p className="break-words whitespace-pre-wrap text-sm">{item.body}</p><div className="flex gap-2"><button className={button} disabled={busy} onClick={() => client && void action(() => client.rpc('community_review', { item_id: item.id, item_kind: item.kind, decision: 'approved', expected_body: item.body }))}>{t.approve}</button><button className={button} disabled={busy} onClick={() => client && void action(() => client.rpc('community_review', { item_id: item.id, item_kind: item.kind, decision: 'rejected', expected_body: item.body }))}>{t.reject}</button></div></div>)}</section>}</aside>
  </div>;
}
