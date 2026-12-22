import type { ChatCitation } from './chatClient';

export interface CitedChatSource {
  /** The original evidence-list index used by the answer's [Source N] marker. */
  number: number;
  source: ChatCitation;
}

const MARKDOWN_LABEL_PUNCTUATION = new Set(['\\', '`', '*', '_', '{', '}', '[', ']', '(', ')', '#', '+', '-', '.', '!', '|', '>', '~']);

function escapeMarkdownLabel(value: string): string {
  return [...value.replace(/\s+/g, ' ').trim()]
    .map((character) => MARKDOWN_LABEL_PUNCTUATION.has(character) ? `\\${character}` : character)
    .join('');
}

/** Keep each saved source's original index; filtering must never renumber citations. */
export function citedSources(content: string, sources: ChatCitation[]): CitedChatSource[] {
  const cited = new Set(
    [...content.matchAll(/\[Source\s+(\d+)\]/gi)].map((match) => Number(match[1])).filter(Number.isInteger),
  );
  return sources.flatMap((source, index) =>
    cited.has(index + 1) ? [{ number: index + 1, source }] : [],
  );
}

/** Append only cited source references using their original answer-visible number. */
export function withCitationReferences(
  content: string,
  sources: CitedChatSource[],
  labels: { heading: string; device: string; private: string; nasaSnapshot?: string; nasaRetrieved?: string; nasaCreated?: string; nasaPublished?: string; nasaStale?: string },
): string {
  if (!sources.length) return content;
  const newline = String.fromCharCode(10);
  const references = sources.map(({ number, source }) => {
    if ((source.source === 'nasa-live' || source.source === 'nasa-science-live' || source.source === 'research-live') && source.url && source.retrievedAt) {
      const createdLabel = source.source === 'nasa-live' ? (labels.nasaCreated || 'media created') : (labels.nasaPublished || 'published');
      const dates = [source.createdAt ? `${createdLabel} ${source.createdAt.slice(0, 10)}` : '', `${labels.nasaRetrieved || 'retrieved'} ${source.retrievedAt}`, source.stale ? (labels.nasaStale || 'stale cache') : ''].filter(Boolean).join(' · ');
      return `- **[Source ${number}]** [${escapeMarkdownLabel(source.title)}](${source.url}) — ${dates}`;
    }
    if (source.source === 'nasa-reference' && source.url) {
      return `- **[Source ${number}]** [${escapeMarkdownLabel(source.title)}](${source.url}) — ${source.reviewedAt ? `${source.reviewedAt} ` : ''}(${labels.nasaSnapshot || 'static reference; not live'})`;
    }
    const location = source.source === 'device-library' ? labels.device : labels.private;
    return `- **[Source ${number}]** ${escapeMarkdownLabel(source.title)} — ${location}`;
  });
  return `${content.trim()}${newline}${newline}**${labels.heading}**${newline}${references.join(newline)}`;
}

/** Display uncited search hits without pretending the model used them. */
export function withUncitedNasaResults(content: string, sources: ChatCitation[], labels: { heading: string; nasaRetrieved: string; nasaCreated: string; nasaPublished: string; nasaStale: string }): string {
  const cited = new Set(citedSources(content, sources).map((item) => item.number));
  const uncited = sources.flatMap((source, index) => (source.source === 'nasa-live' || source.source === 'nasa-science-live' || source.source === 'research-live') && !cited.has(index + 1) ? [{ number: index + 1, source }] : []);
  if (!uncited.length) return content;
  return withCitationReferences(content, uncited, { ...labels, device: '', private: '' });
}
