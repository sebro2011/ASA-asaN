/**
 * NOVA Chat surface — the astronomy-focused AI workspace.
 *
 * Layout, left to right: a conversation rail (search, filter, pin/archive) and
 * the thread itself, with a sticky head, the transcript, and a floating composer
 * whose toolbar carries the provider and the five-level thinking ladder
 * (auto → flash → flash thinking → thinking → deep thinking).
 *
 * Astronomy is a first-class part of the surface, not a garnish: the empty state
 * offers four grounded space-science starters, and each one pre-selects the
 * thinking level that suits it. The starters ask for reasoning, named sources
 * and explicit uncertainty; none of them asks NOVA to pretend it has live
 * telemetry.
 *
 * Honesty notes:
 *  - local-model replies can stream; other replies use a typewriter effect;
 *  - retryable cloud writes are durable in the account-scoped outbox and shown
 *    by the sync badge; permanent failures are marked "not saved";
 *  - the model and provider that actually answered are recorded on the bubble.
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Aperture,
  Archive,
  ArchiveRestore,
  ArrowUp,
  Brain,
  Check,
  Copy,
  Leaf,
  Loader2,
  MessageSquarePlus,
  Pencil,
  Pin,
  FlaskConical,
  PinOff,
  RefreshCw,
  Rocket,
  Search,
  Square,
  Target,
  Telescope,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { spaceSoundscape } from '../../utils/spaceSoundscape';
import PwaStatusBanner from '../../ui/PwaStatusBanner';
import { deviceScienceReply, guideLanguage } from './deviceScience';
import { ensureLocale } from '../../i18n';
import { useAuth } from '../../auth/AuthProvider';
import { knowledgeRepo } from '../../data/repositories';
import { Link, navigate, readForgeReturnPath, useRoute } from '../../app/router';
import { useMediaQuery } from '../../app/hooks';
import { useTheme } from '../../app/theme';
import { formatMessageTime } from './messageTime';
import { useProviderConfig } from '../useProviderConfig';
import {
  chatErrorKey,
  classifyProviderStatus,
  compactHistoryWindow,
  describeChatFailure,
  describeFallbackChain,
  sendChat,
  type ChatProvider,
  type ChatTurn,
  type ProviderChipKind,
} from './chatClient';
import {
  formatCachedNasaCitationBlock,
  groundQueryWithCachedNasa,
} from './offlineGrounding';
import { useConversations, useThread } from './useChatData';
import { citedSources, withCitationReferences, withUncitedNasaResults } from './citations';
import { isChatLocalOnly } from './chatStorage';
import { readRecords } from '../modules/records';
import { cloudChunksToEvidence, mergeEvidence, retrieveDeviceLibrary } from './retrieval';
import { takePrompt, takeSavedSources, takeThinking } from './pendingPrompt';
import MessageBody from './MessageBody';
import ThinkingMenu from './ThinkingMenu';
import {
  isThinkingLevel,
  unavailableThinkingLevels,
  readThinkingPreference,
  thinkingMeta,
  writeThinkingPreference,
  type ThinkingLevel,
} from './thinking';
import { DEEP_SCIENCE_PROMPT, SCIENCE_PROMPTS, type SciencePromptId } from './sciencePrompts';
import { displayModelName } from '../../lib/modelLabels';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import ErrorBoundary from '../../ui/ErrorBoundary';
import NovaOrb from '../home/NovaOrb';
import {
  clearUnsavedDraft,
  registerUnsavedDraft,
} from '../../lib/pwaUpdate';
const ForgeSurface = lazyWithRetry(() => import('../../features/hypothesis-forge/ForgeSurfaceRoute'));

function providerStatusChipKey(kind: ProviderChipKind): string {
  switch (kind) {
    case 'local-loopback':
      return 'novaChipLocalLoopback';
    case 'offline-bundled':
      return 'novaChipOfflineEngine';
    case 'fallback':
      return 'novaChipFallbackActive';
    default:
      return 'novaChipLiveProvider';
  }
}

/** Literal keys, so the shell test can verify all three languages. */
function providerLabel(provider: ChatProvider, t: (key: string) => string): string {
  switch (provider) {
    case 'arena':
      return t('wsChatProvider_arena');
    case 'openrouter':
      return t('wsChatProvider_openrouter');
    case 'gemini':
      return t('wsChatProvider_gemini');
    case 'local':
      return t('wsChatProvider_local');
    default:
      return t('wsChatProvider_auto');
  }
}

function ScienceIcon({ id, size = 16 }: { id: SciencePromptId | 'deep'; size?: number }) {
  const props = { size, strokeWidth: 1.8, 'aria-hidden': true } as const;
  switch (id) {
    case 'mission':
      return <Rocket {...props} />;
    case 'sky':
      return <Telescope {...props} />;
    case 'neo':
      return <Target {...props} />;
    case 'earth':
      return <Leaf {...props} />;
    default:
      return <Brain {...props} />;
  }
}

/** Same four prompts as the dashboard, so the two surfaces teach one language. */
const SUGGESTIONS = ['wsHomeSuggestion1', 'wsHomeSuggestion2', 'wsHomeSuggestion3', 'wsHomeSuggestion4'];

function relativeTime(iso: string, locale: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Date.now() - then;
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return locale.startsWith('si') ? 'දැන්' : locale.startsWith('ta') ? 'இப்போது' : 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d`;
  return new Date(iso).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

function useTypewriter(text: string, enabled: boolean) {
  const [shown, setShown] = useState(enabled ? '' : text);
  const [done, setDone] = useState(!enabled);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      setShown(text);
      setDone(true);
      return;
    }
    setShown('');
    setDone(false);
    let index = 0;
    const step = Math.max(1, Math.round(text.length / 140));
    timer.current = window.setInterval(() => {
      index = Math.min(text.length, index + step);
      setShown(text.slice(0, index));
      if (index >= text.length) {
        if (timer.current) {
          window.clearInterval(timer.current);
          timer.current = null;
        }
        setDone(true);
      }
    }, 16);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
      timer.current = null;
    };
  }, [text, enabled]);

  return { shown, done };
}

export default function ChatSurface() {
  const { t, i18n } = useTranslation();
  const { reducedMotion } = useTheme();
  const systemReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const shouldReduceMotion = reducedMotion || systemReducedMotion;
  const route = useRoute();
  const { client, user, profile, status: authStatus, outbox, syncNow, deviceOnly } = useAuth();
  const { providers, thinking: thinkingCatalogue } = useProviderConfig(!deviceOnly);
  const userId = user?.id ?? null;
  const conversationId = route.id ?? null;
  const repositoryWrites = useMemo(
    () => ({ outbox, ownerId: userId, onQueued: syncNow }),
    [outbox, syncNow, userId],
  );

  const conversations = useConversations(client, userId, repositoryWrites);
  const thread = useThread(client, userId, conversationId, repositoryWrites);

  // Two modes share one NOVA assistant: the conversational astronomy chat and
  // the evidence-based investigation workspace. Neither replaces the other.
  // Deep links to `/forge` open Hypothesis Forge directly and stay in sync with
  // browser history.
  const [mode, setMode] = useState<'chat' | 'forge'>(() => (route.mode === 'forge' ? 'forge' : 'chat'));
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (draft.trim()) {
      registerUnsavedDraft('nova-chat');
    } else {
      clearUnsavedDraft('nova-chat');
    }
    return () => {
      clearUnsavedDraft('nova-chat');
    };
  }, [draft]);
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [includeSavedSources, setIncludeSavedSources] = useState(false);
  const [useLiveResearch, setUseLiveResearch] = useState(true);
  const [nasaQuery, setNasaQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [showList, setShowList] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  // Read once per mount: the rail says where threads live, and it must not
  // claim they sync when the reader has asked for device-only.
  const [localOnly] = useState(isChatLocalOnly);
  const [provider, setProvider] = useState<ChatProvider>(
    (profile?.preferred_provider as ChatProvider | undefined) ?? 'auto',
  );
  const [thinking, setThinking] = useState<ThinkingLevel>(readThinkingPreference);
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [apodState, setApodState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [apodNotice, setApodNotice] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // Session-scoped live announcements (QA7-1): opening a saved thread or
  // switching conversations must keep historical replies/errors visible
  // without re-announcing them as fresh in-session events.
  const [liveStatus, setLiveStatus] = useState<{ id: string; text: string } | null>(null);
  const [liveError, setLiveError] = useState<{ id: string; text: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeSendTargetRef = useRef<string | null>(null);
  const pendingRef = useRef(false);
  const copyTimer = useRef<number | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  const transcript = useRef<HTMLDivElement>(null);
  const [writeFailed, setWriteFailed] = useState(false);
  const newest = thread.messages.at(-1)?.id;
  useEffect(() => {
    const node = transcript.current;
    if (!node || !newest) return;
    const last = node.querySelector<HTMLElement>('.nova-msg-list > li:last-child');
    if (last) node.scrollTop = Math.min(node.scrollHeight - node.clientHeight, node.scrollTop + last.getBoundingClientRect().top - node.getBoundingClientRect().top - 12);
  }, [newest]);
  const locale = i18n.language || 'en';
  const active = conversations.items.find((row) => row.id === conversationId) ?? null;

  const available: ChatProvider[] = useMemo(() => {
    const list: ChatProvider[] = ['auto'];
    if (providers?.arena) list.push('arena');
    if (providers?.openrouter) list.push('openrouter');
    if (providers?.gemini) list.push('gemini');
    if (providers?.local) list.push('local');
    return list;
  }, [providers]);

  const unavailable = useMemo(
    () => unavailableThinkingLevels(thinkingCatalogue?.levels),
    [thinkingCatalogue],
  );

  useEffect(() => {
    setMode(route.mode === 'forge' ? 'forge' : 'chat');
  }, [route.mode]);

  const openForge = useCallback(() => {
    setMode('forge');
    navigate('/forge');
  }, []);

  const exitForge = useCallback(() => {
    setMode('chat');
    navigate(readForgeReturnPath());
  }, []);

  useEffect(() => {
    // Switching between existing threads resets live-region announcements so
    // previous session events are not replayed on a different conversation.
    if (conversationId && conversationId === activeSendTargetRef.current) return;
    setLiveStatus(null);
    setLiveError(null);
  }, [conversationId]);

  useEffect(() => {
    if (!available.includes(provider)) setProvider('auto');
  }, [available, provider]);

  useEffect(() => {
    if (unavailable.includes(thinking)) setThinking('auto');
  }, [unavailable, thinking]);

  useEffect(() => {
    writeThinkingPreference(thinking);
  }, [thinking]);

  // Cancel any in-flight NOVA chat request when leaving the surface.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const visible = conversations.items.filter((row) =>
    showArchived
      ? row.archived
      : !row.archived && (!filter || row.title.toLowerCase().includes(filter.toLowerCase())),
  );
  const archivedCount = conversations.items.filter((row) => row.archived).length;

  const lastAssistant = [...thread.messages].reverse().find((row) => row.role === 'assistant');
  const currentThinking = thinkingMeta(thinking);

  const retrieveEvidence = useCallback(async (query: string) => {
    const device = retrieveDeviceLibrary(query, readRecords(), 3);
    let cloud: ReturnType<typeof cloudChunksToEvidence> = [];
    // Cloud knowledge retrieval is owner-scoped by Supabase RLS and is opt-in
    // through the composer checkbox; device-only chats skip this cloud read.
    if (!deviceOnly && provider !== 'local' && client && userId && !isChatLocalOnly()) {
      try {
        const chunks = await knowledgeRepo(client).retrieve(query, 3);
        cloud = cloudChunksToEvidence(chunks);
      } catch {
        // Search/index/RPC failures must not prevent the user's chat from working.
      }
    }
    return mergeEvidence(device, cloud);
  }, [client, userId, provider, deviceOnly]);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  /** Copy a bubble. Falls back to a hidden textarea when the API is blocked. */
  const copyMessage = useCallback(async (row: { id: string; content: string }) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(row.content);
      } else {
        const area = document.createElement('textarea');
        area.value = row.content;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      setCopiedId(row.id);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopiedId(null), 2_000);
    } catch {
      /* clipboard blocked — better silence than a false "copied" */
    }
  }, []);

  /**
   * Answer locally or ask the authenticated chat API, then record the reply. The request carries the
   * chosen thinking level, the provider and an AbortSignal so Stop can end it
   * immediately.
   */
  const requestReply = useCallback(
    async (history: ChatTurn[], targetId: string | null, level: ThinkingLevel, query: string, useSavedSources: boolean, nasaTerms: string) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setStreamingText('');

      try {
        const savedEvidence = useSavedSources ? await retrieveEvidence(query) : [];
        const cachedNasa = groundQueryWithCachedNasa(query, undefined, 2);
        const evidence = [...savedEvidence, ...cachedNasa.evidence].slice(0, 5);
        let accessToken: string | undefined;
        try {
          const sessionResult = !deviceOnly && client ? await client.auth.getSession() : null;
          const token = sessionResult?.data.session?.access_token;
          if (typeof token === 'string') accessToken = token;
        } catch {
          // The API rejects a missing session; never substitute a client-supplied user id.
        }
        const onDevice = deviceOnly || accessToken?.startsWith('local-access-');
        if (onDevice) await ensureLocale(guideLanguage(query, locale));
        const result = onDevice
          ? deviceScienceReply(history, locale, (key, lng) => i18n.t(key, { lng }), savedEvidence)
          : await sendChat({
          messages: history,
          lang: locale.slice(0, 2),
          accessToken,
          evidence,
          nasaQuery: nasaTerms,
          researchQuery: useLiveResearch ? query : '',
          provider,
          thinking: level,
          signal: controller.signal,
          ...(provider === 'local' ? { onDelta: (delta: string) => setStreamingText((value) => (value + delta).slice(0, 20_000)) } : {}),
        });
        abortRef.current = null;

        if (!result.ok && result.code === 'ABORTED') {
          // Nothing failed, so nothing is reported as an error: the transcript just
          // records that the answer was stopped.
          await thread.append({
            role: 'assistant',
            content: t('wsChatStopped'),
            conversationId: targetId ?? undefined,
          });
          return;
        }

        if (result.ok) {
          // A deterministic fallback must say so in the transcript, and the server
          // records the safe reason for each failed provider/runtime hop.
          const chain = describeFallbackChain(result.reply.fallbackChain);
          const offlineNote = result.reply.fallback
            ? [t('wsChatOfflineNote'), chain].filter(Boolean).join(' — ')
            : '';
          const cachedNasaCitations =
            (deviceOnly || result.reply.fallback) && cachedNasa.records.length > 0
              ? formatCachedNasaCitationBlock(
                  cachedNasa.records,
                  t('novaCachedNasaHeading', 'Cached NASA observations on this device (UTC):'),
                )
              : '';
          const nasaLabels = { nasaRetrieved: t('wsNasaRetrieved'), nasaCreated: t('wsNasaCreated'), nasaPublished: t('wsNasaPublished'), nasaStale: t('wsNasaStaleLabel') };
          const citedReply = withCitationReferences(result.reply.text, citedSources(result.reply.text, result.reply.sources), {
            heading: t('wsChatSourcesLabel'),
            device: t('wsChatSourceDevice'),
            private: t('wsChatSourcePrivate'),
            nasaSnapshot: t('wsChatNasaSnapshot'),
            ...nasaLabels,
          });
          const withSearchResults = withUncitedNasaResults(citedReply, result.reply.sources, { heading: t('wsNasaUncited'), ...nasaLabels });
          const search = result.reply.nasaSearch;
          const searchKey = search ? ({ fresh: 'wsNasaFresh', cached: 'wsNasaCached', stale: 'wsNasaStale', empty: 'wsNasaEmpty', unavailable: 'wsNasaUnavailable' } as const)[search.status] : null;
          const searchNote = searchKey ? [t('wsNasaMediaStatus'), t(searchKey), search?.retrievedAt || ''].filter(Boolean).join(' · ') : '';
          const science = search?.science;
          const scienceKey = science ? ({ fresh: 'wsNasaFresh', cached: 'wsNasaCached', stale: 'wsNasaStale', empty: 'wsNasaEmpty', unavailable: 'wsNasaUnavailable' } as const)[science.status] : null;
          const scienceNote = scienceKey ? [t('wsNasaScienceStatus'), t(scienceKey), science?.retrievedAt || ''].filter(Boolean).join(' · ') : '';
          const research = result.reply.research;
          const researchNote = research ? [
            t('wsNovaResearchStatus'),
            t(({ fresh: 'wsNovaResearchFresh', cached: 'wsNovaResearchCached', empty: 'wsNovaResearchEmpty', unavailable: 'wsNovaResearchUnavailable' } as const)[research.status]),
            research.retrievedAt || '',
          ].filter(Boolean).join(' · ') : '';
          const bodyParts = [withSearchResults, searchNote, scienceNote, researchNote, cachedNasaCitations, offlineNote].filter(Boolean);
          const saved = await thread.append({
            role: 'assistant',
            content: bodyParts.join(`${String.fromCharCode(10)}${String.fromCharCode(10)}`),
            provider: result.reply.provider,
            model: result.reply.model,
            conversationId: targetId ?? undefined,
          });
          setRevealingId(deviceOnly || provider === 'local' ? null : saved.row.id);
          spaceSoundscape.cue('reply');
          setLiveError(null);
          setLiveStatus({
            id: saved.row.id,
            text:
              result.reply.provider === 'local'
                ? t('novaReplyLocalFallback', 'NOVA replied using the local space knowledge engine.')
                : t('novaReplyArrived', 'NOVA replied.'),
          });
        } else {
          // Keep the cause on the bubble: provider, code and HTTP status, no secrets.
          const detail = describeChatFailure(result);
          const errorContent = detail ? `${t(chatErrorKey(result.code))}\n${detail}` : t(chatErrorKey(result.code));
          const saved = await thread.append({
            role: 'assistant',
            content: errorContent,
            isError: true,
            conversationId: targetId ?? undefined,
          });
          thread.markUnsaved(saved.row.id);
          setLiveStatus(null);
          setLiveError({ id: saved.row.id, text: errorContent });
        }
        void conversations.reload();
      } catch {
        setWriteFailed(true);
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        activeSendTargetRef.current = null;
        setStreamingText('');
        setSending(false);
      }
    },
    [client, deviceOnly, i18n, locale, provider, t, thread, conversations, retrieveEvidence, useLiveResearch],
  );

  const send = useCallback(
    async (override?: string, levelOverride?: ThinkingLevel, savedSourcesOverride?: boolean) => {
      const text = (override ?? draft).trim();
      if (!text || sending) return;
      setWriteFailed(false);
      const useSavedSources = savedSourcesOverride ?? includeSavedSources;
      if (savedSourcesOverride !== undefined) setIncludeSavedSources(savedSourcesOverride);
      const requested = levelOverride ?? thinking;
      const level: ThinkingLevel = unavailable.includes(requested) ? 'auto' : requested;
      if (levelOverride && level !== thinking) setThinking(level);
      setSending(true);
      setLiveStatus(null);
      setLiveError(null);
      setDraft('');
      setShowList(false);

      let targetId = conversationId;
      try {
        if (!targetId) {
          const title = text.replace(/\s+/g, ' ').slice(0, 60);
          const created = await conversations.create(title);
          targetId = created.id;
          activeSendTargetRef.current = targetId;
          navigate(`/chat/${created.id}`);
        } else {
          activeSendTargetRef.current = targetId;
        }

        await thread.append({ role: 'user', content: text, conversationId: targetId });
      } catch {
        setWriteFailed(true);
        setDraft(text);
        activeSendTargetRef.current = null;
        setSending(false);
        return;
      }

      const { messages: history } = compactHistoryWindow(
        [
          ...thread.messages.map((row) => ({ role: row.role, content: row.content })),
          { role: 'user' as const, content: text },
        ],
        useSavedSources ? { maxTextBytes: 10 * 1024, maxSerializedBytes: 15 * 1024 } : undefined,
      );

      setNasaQuery('');
      await requestReply(history, targetId, level, text, useSavedSources, nasaQuery.trim());
    },
    [draft, sending, thinking, unavailable, conversationId, conversations, thread, requestReply, includeSavedSources, nasaQuery, useLiveResearch],
  );

  /**
   * Regenerate: the superseded answer is deleted and asked again from the same
   * transcript, so history stays linear instead of stacking two replies.
   */
  const regenerate = useCallback(async () => {
    if (sending || !conversationId) return;
    const rows = thread.messages;
    const lastUser = [...rows].reverse().find((row) => row.role === 'user');
    if (!lastUser) return;
    const lastReply = [...rows].reverse().find((row) => row.role === 'assistant');
    if (lastReply) await thread.remove(lastReply.id);
    setSending(true);
    setLiveStatus(null);
    setLiveError(null);
    activeSendTargetRef.current = conversationId;
    const { messages: history } = compactHistoryWindow(
      rows
        .filter((row) => row.id !== lastReply?.id)
        .map((row) => ({ role: row.role, content: row.content })),
      includeSavedSources ? { maxTextBytes: 10 * 1024, maxSerializedBytes: 15 * 1024 } : undefined,
    );
    const nasaTerms = nasaQuery.trim();
    setNasaQuery('');
    await requestReply(history, conversationId, thinking, lastUser.content, includeSavedSources, nasaTerms);
  }, [sending, conversationId, thread, requestReply, thinking, includeSavedSources, nasaQuery, useLiveResearch]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  /** Put a prompt (and its level) into the composer, ready to edit. */
  const seedPrompt = useCallback((text: string, level: ThinkingLevel) => {
    setDraft(text);
    setThinking(level);
    setShowList(false);
    const composer = composerRef.current ?? document.getElementById('nova-chat-composer');
    (composer as HTMLTextAreaElement | null)?.focus();
  }, []);

  /** A science starter seeds the composer and pre-selects its level. */
  const applySciencePrompt = useCallback(
    (promptKey: string, level: ThinkingLevel) => seedPrompt(t(promptKey), level),
    [seedPrompt, t],
  );

  /**
   * Ground a question in real data: fetch today's NASA APOD and put its own
   * caption into the prompt. The caption is quoted verbatim and labelled, and a
   * cached reference entry is announced rather than passed off as live.
   */
  const groundWithApod = useCallback(async () => {
    if (apodState === 'loading') return;
    setApodState('loading');
    setApodNotice('');
    try {
      const response = await fetch('/api/apod', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('apod-unavailable');
      const payload = (await response.json()) as {
        data?: { title?: unknown; date?: unknown; explanation?: unknown };
        isFallback?: unknown;
      };
      const title = typeof payload?.data?.title === 'string' ? payload.data.title : '';
      if (!title) throw new Error('apod-empty');
      const explanation = typeof payload?.data?.explanation === 'string'
        ? payload.data.explanation.replace(/\s+/g, ' ').trim().slice(0, 700)
        : '';
      const date = typeof payload?.data?.date === 'string' ? payload.data.date.slice(0, 10) : '';
      seedPrompt(
        t('wsScienceApodPrompt', {
          title: title.slice(0, 160),
          date,
          explanation,
          interpolation: { escapeValue: false },
        }),
        'thinking',
      );
      setApodState('idle');
      if (payload?.isFallback === true) setApodNotice(t('wsScienceApodFallback'));
    } catch {
      setApodState('error');
    }
  }, [apodState, seedPrompt, t]);

  /**
   * A prompt typed on Home is handed over through sessionStorage. It is consumed
   * exactly once, and only after the conversation list has loaded, so "New chat"
   * is created by the same code path as a typed message.
   */
  useEffect(() => {
    if (pendingRef.current || conversationId) return;
    if (authStatus === 'loading') return;
    if (conversations.state !== 'ready') return;
    pendingRef.current = true;
    const pending = takePrompt();
    const pendingLevel = takeThinking();
    const includePendingSources = takeSavedSources();
    if (pending) {
      void send(
        pending,
        isThinkingLevel(pendingLevel) ? pendingLevel : undefined,
        includePendingSources,
      );
    }
  }, [authStatus, conversationId, conversations.state, send]);

  const reveal = useTypewriter(
    revealingId && lastAssistant?.id === revealingId ? lastAssistant.content : '',
    Boolean(revealingId && lastAssistant?.id === revealingId && !shouldReduceMotion),
  );

  // Once the reveal finishes, hand the message to the markdown renderer.
  useEffect(() => {
    if (revealingId && reveal.done) setRevealingId(null);
  }, [revealingId, reveal.done]);

  // The session state decides where conversations live (cloud vs. device), so
  // the surface waits one tick rather than briefly reading the wrong store.
  if (authStatus === 'loading') {
    return (
      <div className="nova-chat-shell">
        <div className="nova-card m-auto p-5 text-[12.5px] text-ws-text-3" role="status">
          {t('wsChatLoading')}
        </div>
      </div>
    );
  }

  if (mode === 'forge') {
    return (
      <div className="nova-chat-shell nova-chat-shell--forge">
        <section className="nova-chat-main" aria-label={t('hfTitle')}>
          <ErrorBoundary
            name="HypothesisForgeSurface"
            fallbackRender={(context) => (
              <div className="nova-card m-auto max-w-md p-6 text-center" role="alert">
                <p className="text-[13px] font-semibold text-ws-text">{t('hfTitle')}</p>
                <p className="mt-1.5 text-[12px] text-ws-text-3">
                  {t('destinationErrorBody')}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {context.canRetry ? (
                    <button
                      type="button"
                      onClick={context.retry}
                      className="rounded-lg px-3.5 py-2 text-[12px] font-medium"
                      style={{ background: 'var(--color-ws-accent-solid, #38bdf8)', color: '#03060e' }}
                    >
                      {t('retry')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={exitForge}
                    className="rounded-lg border border-ws-border px-3.5 py-2 text-[12px] font-medium text-ws-text"
                  >
                    {t('hfModeChat')}
                  </button>
                </div>
              </div>
            )}
          >
            <Suspense
              fallback={
                <div className="nova-card m-auto p-5 text-[12.5px] text-ws-text-3" role="status">
                  {t('hfLoadingSurface', 'Loading Hypothesis Forge…')}
                </div>
              }
            >
              <ForgeSurface onExitToChat={exitForge} />
            </Suspense>
          </ErrorBoundary>
        </section>
      </div>
    );
  }

  return (
    <div className="nova-chat-shell">
      {/* ------------------------------------------------------ conversation rail */}
      <aside
        className={`nova-chat-rail ${showList ? 'flex' : 'hidden'} md:flex`}
        aria-label={t('wsChatListTitle')}
      >
        <div className="nova-chat-rail__head">
          <p className="nova-chat-rail__title">{t('wsChatListTitle')}</p>
          <button
            type="button"
            onClick={() => { setShowList(false); navigate('/chat'); }}
            className="nova-btn nova-btn--primary nova-chat-rail__new"
          >
            <MessageSquarePlus size={14} strokeWidth={2.1} aria-hidden="true" />
            {t('wsChatNew')}
          </button>
          {showList && <button type="button" className="nova-icon-btn" onClick={() => setShowList(false)}
            aria-label={t('wsCommandClose')}><X size={16} /></button>}
        </div>

        {authStatus !== 'signed-in' || localOnly ? (
          <div className="nova-chat-guest">
            <p className="nova-chat-guest__title">{t('wsChatGuestTitle')}</p>
            <p className="nova-chat-guest__body">
              {authStatus === 'signed-in' ? t('wsChatLocalOnlyChipBody') : t('wsChatGuestBody')}
            </p>
            {authStatus === 'signed-in' ? (
              <Link to="/settings" className="nova-chat-guest__cta">
                {t('wsSettings')}
              </Link>
            ) : (
              <Link to="/profile" className="nova-chat-guest__cta">
                {t('wsChatGuestCta')}
              </Link>
            )}
          </div>
        ) : null}

        <div className="nova-chat-rail__search">
          <Search size={13} strokeWidth={1.9} aria-hidden="true" />
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={t('wsChatFilterPlaceholder')}
            aria-label={t('wsChatFilterPlaceholder')}
            className="nova-chat-rail__input"
          />
        </div>

        <div className="nova-chat-rail__tabs" role="group" aria-label={t('wsChatListTitle')}>
          <button
            type="button"
            className={`nova-chat-rail__tab ${showArchived ? '' : 'nova-chat-rail__tab--active'}`}
            aria-pressed={!showArchived}
            onClick={() => setShowArchived(false)}
          >
            <span>{t('wsChatListTitle')}</span>
          </button>
          <button
            type="button"
            className={`nova-chat-rail__tab ${showArchived ? 'nova-chat-rail__tab--active' : ''}`}
            aria-pressed={showArchived}
            onClick={() => setShowArchived(true)}
          >
            {t('wsChatArchivedToggle')}
            {archivedCount ? <span className="nova-chat-rail__count">{archivedCount}</span> : null}
          </button>
        </div>

        <div
          className="nova-chat-rail__scroll overflow-y-auto"
          role="region"
          aria-label={t('wsChatListTitle')}
          tabIndex={0}
        >
          {conversations.state === 'loading' && conversations.items.length === 0 ? (
            <p className="px-2 py-1.5 text-[12px] text-ws-text-3">{t('wsChatLoading')}</p>
          ) : null}

          {conversations.state === 'error' ? (
            <div className="nova-card m-1 p-3 text-[12px] text-ws-text-2">
              <p>{t('wsChatListError')}</p>
              <button type="button" onClick={() => void conversations.reload()} className="nova-link mt-2">
                {t('wsChatRetry')}
              </button>
            </div>
          ) : null}

          {visible.length === 0 && conversations.state === 'ready' ? (
            <p className="px-2 py-1.5 text-[12px] leading-relaxed text-ws-text-3">
              {showArchived ? t('wsChatEmptyArchive') : t('wsChatEmptyList')}
            </p>
          ) : null}

          <ul className="nova-chat-rail__list">
            {visible.map((row) => {
              const isActive = row.id === conversationId;
              return (
                <li key={row.id}>
                  <div
                    className={`nova-chat-rail__item group ${isActive ? 'nova-chat-rail__item--active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {renaming === row.id ? (
                      <form
                        className="flex flex-1 items-center gap-1"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void conversations.rename(row.id, renameDraft);
                          setRenaming(null);
                        }}
                      >
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(event) => setRenameDraft(event.target.value)}
                          aria-label={t('wsChatRename')}
                          className="nova-field h-7 flex-1 text-[12px]"
                        />
                        <button type="submit" aria-label={t('wsChatSave')} className="nova-icon-btn h-9 w-9 shrink-0 sm:h-7 sm:w-7">
                          <Check size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={t('wsChatCancel')}
                          onClick={() => setRenaming(null)}
                          className="nova-icon-btn h-9 w-9 shrink-0 sm:h-7 sm:w-7"
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <Link
                          to={`/chat/${row.id}`}
                          className="nova-chat-rail__link"
                          onClick={() => setShowList(false)}
                        >
                          <span className="nova-chat-rail__link-title">
                            {row.pinned ? (
                              <Pin size={11} className="shrink-0 text-ws-accent-ink" aria-hidden="true" />
                            ) : null}
                            <span className="truncate">{row.title}</span>
                          </span>
                          <span className="nova-chat-rail__link-time">
                            {relativeTime(row.last_message_at ?? row.updated_at, locale)}
                          </span>
                        </Link>

                        <span className="nova-chat-rail__actions">
                          <button
                            type="button"
                            className="nova-icon-btn h-9 w-9 sm:h-7 sm:w-7"
                            aria-label={row.pinned ? t('wsChatUnpin') : t('wsChatPin')}
                            onClick={() => void conversations.setPinned(row.id, !row.pinned)}
                          >
                            {row.pinned ? <PinOff size={13} aria-hidden="true" /> : <Pin size={13} aria-hidden="true" />}
                          </button>
                          <button
                            type="button"
                            className="nova-icon-btn h-9 w-9 sm:h-7 sm:w-7"
                            aria-label={t('wsChatRename')}
                            onClick={() => {
                              setRenaming(row.id);
                              setRenameDraft(row.title);
                            }}
                          >
                            <Pencil size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="nova-icon-btn h-9 w-9 sm:h-7 sm:w-7"
                            aria-label={showArchived ? t('wsChatUnarchive') : t('wsChatArchive')}
                            onClick={() => void conversations.setArchived(row.id, !row.archived)}
                          >
                            {showArchived ? (
                              <ArchiveRestore size={13} aria-hidden="true" />
                            ) : (
                              <Archive size={13} aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            className="nova-icon-btn h-9 w-9 sm:h-7 sm:w-7"
                            aria-label={t('wsChatDelete')}
                            onClick={() => {
                              void conversations.remove(row.id);
                              if (row.id === conversationId) navigate('/chat');
                            }}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </span>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>

      {/* --------------------------------------------------------------- thread */}
      <section className="nova-chat-main" aria-label={t('wsChatTitle')}>
        <header className="nova-chat-head">
          <button
            type="button"
            className="nova-btn nova-btn--ghost nova-chat-head__list md:hidden"
            onClick={() => setShowList((value) => !value)}
            aria-label={t('wsChatListTitle')}
          >
            <Archive size={17} strokeWidth={1.9} aria-hidden="true" />
          </button>

          <div className="nova-chat-head__titles">
            <h1 className="nova-chat-head__title">
              {active ? active.title : t('wsChatNew')}
              {active?.archived ? <span className="nova-chip ml-2">{t('wsChatArchivedChip')}</span> : null}
              {authStatus !== 'signed-in' ? (
                <span className="nova-chip ml-2">{t('wsChatGuestChip')}</span>
              ) : null}
            </h1>
            <p className="nova-chat-head__sub">
              <span className="nova-chat-head__dot" aria-hidden="true" />
              {deviceOnly ? t('wsChatGuestChip') : <>{t('wsChatTitle')} · {providerLabel(provider, t)}
                <span className="nova-chat-head__sep" aria-hidden="true">/</span>
                {t(currentThinking.labelKey)}</>}
            </p>
          </div>

          <div className="nova-chat-head__actions">
            <button
              type="button"
              className="nova-chat-mode"
              onClick={openForge}
              title={t('hfModeHint')}
              aria-label={t('hfModeHint')}
            >
              <FlaskConical size={14} strokeWidth={1.9} aria-hidden="true" />
              <span className="nova-chat-mode__label">{t('hfModeInvestigate')}</span>
            </button>
            <a className="nova-chat-mode" href="/explore/labs#nova" aria-label="NOVA Scientist" title="NOVA Scientist">
              <Brain size={14} aria-hidden="true"/><span className="nova-chat-mode__label">Scientist</span>
            </a>
            {!deviceOnly && <ThinkingMenu
              value={thinking}
              onChange={setThinking}
              unavailable={unavailable}
              className="nova-thinking--head"
            />}
            <button
              type="button"
              className="nova-icon-btn nova-chat-head__new"
              onClick={() => navigate('/chat')}
              aria-label={t('wsChatNew')}
              title={t('wsChatNew')}
            >
              <MessageSquarePlus size={16} strokeWidth={1.9} aria-hidden="true" />
            </button>
          </div>
        </header>

        <PwaStatusBanner inline />
        <div
          ref={transcript}
          className="nova-chat-thread overflow-y-auto"
          role="region"
          aria-label={t('wsChatThreadRegion')}
          tabIndex={0}
        >
          {!conversationId || thread.messages.length === 0 ? (
            <div className="nova-chat-empty">
              <div className="nova-chat-empty__orb">
                <NovaOrb state={sending ? 'generating' : 'idle'} size={96} />
              </div>
              <p className="nova-chat-empty__title">{t(deviceOnly ? 'orb_chatTitle' : 'wsChatEmptyThread')}</p>
              <p className="nova-chat-empty__body">{t(deviceOnly ? 'orb_skyHint' : 'wsChatEmptyThreadBody')}</p>

              {!deviceOnly && <>
              <div className="nova-science-grid">
                {SCIENCE_PROMPTS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    className="nova-science-card"
                    onClick={() => applySciencePrompt(card.promptKey, card.thinking)}
                  >
                    <span className="nova-science-card__icon" aria-hidden="true">
                      <ScienceIcon id={card.id} />
                    </span>
                    <span className="nova-science-card__title">{t(card.titleKey)}</span>
                    <span className="nova-science-card__body">{t(card.bodyKey)}</span>
                    <span className="nova-science-card__level">
                      {t(thinkingMeta(card.thinking).labelKey)}
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="nova-science-deep"
                onClick={() => applySciencePrompt(DEEP_SCIENCE_PROMPT.promptKey, DEEP_SCIENCE_PROMPT.thinking)}
              >
                <span className="nova-science-deep__icon" aria-hidden="true">
                  <ScienceIcon id="deep" size={17} />
                </span>
                <span className="min-w-0 text-left">
                  <span className="nova-science-deep__title">{t(DEEP_SCIENCE_PROMPT.titleKey)}</span>
                  <span className="nova-science-deep__body">{t(DEEP_SCIENCE_PROMPT.bodyKey)}</span>
                </span>
                <span className="nova-science-deep__level">
                  {t(thinkingMeta(DEEP_SCIENCE_PROMPT.thinking).labelKey)}
                </span>
              </button>

              <div className="nova-ground-row">
                <button
                  type="button"
                  className="nova-ground-btn"
                  onClick={() => void groundWithApod()}
                  aria-busy={apodState === 'loading'}
                  disabled={apodState === 'loading'}
                >
                  <span className="nova-ground-btn__icon" aria-hidden="true">
                    {apodState === 'loading' ? (
                      <Loader2 size={14} strokeWidth={2} className="nova-spin" />
                    ) : (
                      <Aperture size={14} strokeWidth={1.9} />
                    )}
                  </span>
                  <span className="min-w-0 text-left">
                    <span className="nova-ground-btn__title">
                      {apodState === 'loading' ? t('wsScienceApodLoading') : t('wsScienceApodTitle')}
                    </span>
                    <span className="nova-ground-btn__body">{t('wsScienceApodBody')}</span>
                  </span>
                </button>
                {apodState === 'error' ? (
                  <p className="nova-ground-note" role="status">{t('wsScienceApodError')}</p>
                ) : apodNotice ? (
                  <p className="nova-ground-note" role="status">{apodNotice}</p>
                ) : null}
              </div>

              </>}
              <div className="nova-chat-empty__suggestions">
                {(deviceOnly ? ['orb_auroraPrompt', 'orb_tonightPrompt', 'orb_compare', 'orb_weightPrompt', 'orb_webbPrompt', 'orb_climatePrompt'] : SUGGESTIONS).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="nova-chip-glass"
                    onClick={() => {
                      setDraft(t(key));
                      composerRef.current?.focus();
                    }}
                  >
                    {t(key)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="nova-msg-list">
              {thread.messages.map((row) => {
                const isUser = row.role === 'user';
                const isRevealing = row.id === revealingId && row.id === lastAssistant?.id && !shouldReduceMotion;
                const messageTime = formatMessageTime(row.created_at, locale);
                return (
                  <li
                    key={row.id}
                    className={`nova-msg ${isUser ? 'nova-msg--user' : 'nova-msg--assistant'} ${
                      row.is_error ? 'nova-msg--error' : ''
                    } ${isRevealing ? 'nova-msg--revealing' : ''}`}
                    data-role={row.role}
                  >
                    <span className="nova-msg__avatar" aria-hidden="true">
                      {isUser ? (
                        <span className="nova-msg__avatar-initial">
                          {(profile?.display_name || user?.email || 'U').slice(0, 1).toUpperCase()}
                        </span>
                      ) : (
                        <span className="nova-msg__avatar-nova">
                          <NovaOrb state={sending && row.id === lastAssistant?.id ? 'generating' : 'idle'} size={26} />
                        </span>
                      )}
                    </span>

                    <div className="nova-msg__body">
                      <div className="nova-msg__bubble">
                        {row.is_error ? (
                          <p className="nova-msg__text flex items-start gap-2 text-ws-text">
                            <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                            <span className="whitespace-pre-line">{row.content}</span>
                          </p>
                        ) : isUser ? (
                          <p className="nova-msg__text whitespace-pre-wrap text-ws-text">{row.content}</p>
                        ) : isRevealing ? (
                          <p className="nova-msg__text whitespace-pre-wrap text-ws-text">{reveal.shown}</p>
                        ) : (
                          <MessageBody content={row.content} />
                        )}
                      </div>

                      <div className="nova-msg__meta">
                        {messageTime ? (
                          <time className="nova-msg__time" dateTime={row.created_at} title={messageTime.full} aria-label={messageTime.full}>
                            {messageTime.short}
                          </time>
                        ) : null}
                        {!isUser && row.provider ? (
                          <>
                            <span
                              className="nova-chip text-[10px]"
                              data-provider-status={classifyProviderStatus(row.provider)}
                            >
                              {t(providerStatusChipKey(classifyProviderStatus(row.provider)))}
                            </span>
                            {row.provider !== 'local' && <span>{row.provider}</span>}
                          </>
                        ) : null}
                        {!isUser && displayModelName(row.model) ? <span>· {displayModelName(row.model)}</span> : null}
                        {thread.unsaved.includes(row.id) ? (
                          <span className="text-[color:var(--color-ws-danger)]">· {t('wsChatNotSaved')}</span>
                        ) : null}
                        {!isUser && !row.is_error ? (
                          <span className="nova-msg__actions">
                            <button
                              type="button"
                              className="nova-icon-btn h-9 w-9 sm:h-7 sm:w-7"
                              aria-label={t('wsChatCopy')}
                              title={t('wsChatCopy')}
                              onClick={() => void copyMessage(row)}
                            >
                              {copiedId === row.id ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                            </button>
                            {row.id === lastAssistant?.id && !sending ? (
                              <button
                                type="button"
                                className="nova-icon-btn h-9 w-9 sm:h-7 sm:w-7"
                                aria-label={t('wsChatRegenerate')}
                                title={t('wsChatRegenerate')}
                                onClick={() => void regenerate()}
                              >
                                <RefreshCw size={13} aria-hidden="true" />
                              </button>
                            ) : null}
                            <span className="sr-only" aria-live="polite">
                              {copiedId === row.id ? t('wsChatCopied') : ''}
                            </span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}

              {sending ? (
                <li className="nova-msg nova-msg--assistant nova-msg--pending" role="status">
                  <span className="nova-msg__avatar" aria-hidden="true">
                    <span className="nova-msg__avatar-nova">
                      <NovaOrb state="thinking" size={26} />
                    </span>
                  </span>
                  <div className="nova-msg__body">
                    {streamingText ? (
                      <p className="nova-msg__text whitespace-pre-wrap text-ws-text" aria-live="off">{streamingText.split(/(?:^|\n)\s*SUGGESTIONS\s*:/i)[0]}</p>
                    ) : (
                      <p className="nova-msg__pending">
                        <span className="nova-msg__dots" aria-hidden="true"><i /><i /><i /></span>
                        {t(currentThinking.statusKey)}
                      </p>
                    )}
                  </div>
                </li>
              ) : null}
            </ul>
          )}
          <div className="sr-only" role="status" aria-atomic="true">
            {!sending && liveStatus ? liveStatus.text : ''}
          </div>
          <div className="sr-only" role="alert" aria-atomic="true">
            {!sending && liveError ? liveError.text : ''}
          </div>
        </div>

        <form
          className="nova-composer nova-chat-composer"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          {writeFailed && <p role="alert">{t('orb_failed')}</p>}
          <label className="sr-only" htmlFor="nova-chat-composer">
            {t('wsChatComposerLabel')}
          </label>
          <textarea
            id="nova-chat-composer"
            ref={composerRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void send();
              }
            }}
            rows={2}
            placeholder={t('wsChatComposerPlaceholder')}
            className="nova-chat-composer__input"
          />
          {!deviceOnly && <div className="mt-2">
            <label className="nova-composer__tool">
              <input type="checkbox" id="nova-chat-live-research" checked={useLiveResearch}
                onChange={event => setUseLiveResearch(event.target.checked)} disabled={sending} />
              <span>{t('wsNovaResearchToggle')}</span>
            </label>
            <p className="mt-1 text-[11px] leading-relaxed text-ws-text-3">{t('wsNovaResearchPrivacy')}</p>
          </div>}
          {!deviceOnly && <details className="nova-chat-references">
            <summary>{t('wsNasaSearchLabel')}</summary>
            <label htmlFor="nova-nasa-search">{t('wsNasaSearchHint')}</label>
            <input type="search" id="nova-nasa-search" value={nasaQuery} maxLength={120}
              placeholder={t('wsNasaSearchPlaceholder')} onChange={event => setNasaQuery(event.target.value)} />
            <p>{t('wsChatSourcesHint')}</p>
          </details>}
          <div className="nova-chat-composer__bar">
            <div className="nova-chat-composer__controls">
              {!deviceOnly && <>
              <label className="nova-chat-composer__provider">
                <span className="sr-only">{t('wsChatProvider')}</span>
                <select
                  value={provider}
                  onChange={(event) => setProvider(event.target.value as ChatProvider)}
                  className="nova-chat-composer__select"
                  aria-label={t('wsChatProvider')}
                >
                  {available.map((item) => (
                    <option key={item} value={item}>
                      {providerLabel(item, t)}
                    </option>
                  ))}
                </select>
              </label>

              <ThinkingMenu value={thinking} onChange={setThinking} unavailable={unavailable} />
              </>}
              <label className="nova-composer__tool">
                <input type="checkbox" id="nova-chat-use-sources" checked={includeSavedSources}
                  onChange={event => setIncludeSavedSources(event.target.checked)} />
                {t('wsChatSourcesToggle')}
              </label>

              {!deviceOnly && <button
                type="button"
                className="nova-composer__tool"
                onClick={() => void groundWithApod()}
                aria-label={t('wsScienceApodTitle')}
                title={t('wsScienceApodBody')}
                aria-busy={apodState === 'loading'}
                disabled={apodState === 'loading'}
              >
                {apodState === 'loading' ? (
                  <Loader2 size={13} strokeWidth={2} aria-hidden="true" className="nova-spin" />
                ) : (
                  <Aperture size={13} strokeWidth={1.9} aria-hidden="true" />
                )}
                <span className="nova-composer__tool-label">{t('wsScienceApodTitle')}</span>
              </button>}
            </div>

            <div className="nova-chat-composer__actions">
              {sending ? (
                <button
                  type="button"
                  onClick={stop}
                  className="nova-btn nova-btn--secondary nova-chat-composer__stop"
                  aria-label={t('wsChatStop')}
                >
                  <Square size={11} strokeWidth={2.6} aria-hidden="true" />
                  {t('wsChatStop')}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="nova-chat-composer__send"
                  aria-label={t('wsChatSend')}
                  title={t('wsChatSend')}
                >
                  <ArrowUp size={16} strokeWidth={2.4} aria-hidden="true" />
                  <span className="sr-only">{t('wsChatSend')}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
