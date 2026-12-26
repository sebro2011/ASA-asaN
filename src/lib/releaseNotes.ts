/**
 * Release notes behind the Update Viewer ("What’s new").
 *
 * The panel is deliberately not a changelog that grows forever. It answers one
 * question — “what changed recently?” — so it obeys two rules:
 *
 *   1. Order comes from the posting date, never from the order of this file.
 *      `sortByPostedAt` puts the newest note first and keeps declaration order
 *      for notes posted on the same day.
 *   2. A note retires itself `RELEASE_NOTE_TTL_DAYS` (10) days after it was
 *      posted. `recentReleaseNotes` is the only reader the UI uses, so an old
 *      note cannot resurface; deleting it from this file is optional
 *      housekeeping, not a requirement for it to disappear.
 *
 * Dates are calendar days (`YYYY-MM-DD`) read as UTC midnight. That keeps the
 * window identical for every reader regardless of timezone: a note posted on
 * the 20th is visible through the 29th and gone on the 30th.
 *
 * Adding a note: keep the trilingual copy in step, give it a stable `id`
 * (tests and `data-*` hooks use it), and post-date it. Never “keep a note
 * alive” by editing `postedAt` — write a new note for the new change.
 */

import type { LucideIcon } from 'lucide-react';
import { Atom, Box, BrainCircuit, Clapperboard, Link2, RefreshCw, UsersRound, Wrench } from 'lucide-react';

/** How long a note stays in the Update Viewer after it was posted. */
export const RELEASE_NOTE_TTL_DAYS = 10;

const DAY_MS = 86_400_000;
export const RELEASE_NOTE_TTL_MS = RELEASE_NOTE_TTL_DAYS * DAY_MS;

/** The same sentence in the three languages the app ships. */
export interface ReleaseNoteCopy {
  en: string;
  si: string;
  ta: string;
}

export interface ReleaseNote {
  /** Stable, kebab-case; also the `data-update-*` attribute value. */
  id: string;
  /** `fix` notes land in “Fixed in this update”, `feature` notes below it. */
  kind: 'fix' | 'feature';
  icon: LucideIcon;
  /** Publishing day, `YYYY-MM-DD`, read as UTC midnight. */
  postedAt: string;
  /** In-app destination; only feature notes link anywhere. */
  href?: string;
  title: ReleaseNoteCopy;
  description: ReleaseNoteCopy;
}

/**
 * The notes themselves. Newest posting date first is the convention here, but
 * display order comes from `postedAt` at render time, so a note appended at the
 * bottom still appears in its correct place.
 */
export const releaseNotes: ReleaseNote[] = [
  {
    id: 'cosmora-ai-v3',
    kind: 'feature',
    icon: BrainCircuit,
    postedAt: '2026-12-26',
    href: '/explore/earth#cosmora-v3',
    title: { en: 'Cosmora AI v3', si: 'Cosmora AI v3', ta: 'Cosmora AI v3' },
    description: {
      en: 'Compare monthly temperature and rainfall estimates for three cities against NASA POWER.',
      si: 'නගර තුනක මාසික උෂ්ණත්වය හා වැසි ඇස්තමේන්තු NASA POWER සමඟ සසඳන්න.',
      ta: 'மூன்று நகரங்களுக்கான வெப்பநிலை, மழை மதிப்பீடுகளை NASA POWER உடன் ஒப்பிடுக.',
    },
  },
  {
    id: 'update-checks',
    kind: 'fix',
    icon: RefreshCw,
    postedAt: '2026-12-25',
    title: { en: 'Reliable update checks', si: 'විශ්වාසනීය යාවත්කාලීන පරීක්ෂණ', ta: 'நம்பகமான புதுப்பிப்பு சரிபார்ப்புகள்' },
    description: {
      en: 'An update already waiting in the browser is recognised before another network check.',
      si: 'වෙබ් පිවිසුමේ දැනටමත් බලා සිටින යාවත්කාලීනයක් ජාල පරීක්ෂණයකට පෙර හඳුනා ගනී.',
      ta: 'உலாவியில் ஏற்கனவே காத்திருக்கும் புதுப்பிப்பு, மற்றொரு பிணையச் சரிபார்ப்புக்கு முன் கண்டறியப்படும்.',
    },
  },
  {
    id: 'deep-links',
    kind: 'fix',
    icon: Link2,
    postedAt: '2026-12-25',
    title: { en: 'Deep-link navigation', si: 'ආழ සබැඳි සංචාලනය', ta: 'ஆழ இணைப்பு வழிசெலுத்தல்' },
    description: {
      en: 'What’s New feature links stay in this tab and preserve their section anchors.',
      si: '“අලුත් දේ” විශේෂාංග සබැඳි මේ ටැබ් එකේම රැඳී, අදාළ කොටසේ සබැඳිය රැක ගනී.',
      ta: '“புதியவை” அம்ச இணைப்புகள் இந்த தாவலிலேயே தங்கி, பிரிவு இணைப்புகளைப் பாதுகாக்கும்.',
    },
  },
  {
    id: 'dialog-controls',
    kind: 'fix',
    icon: Wrench,
    postedAt: '2026-12-25',
    title: { en: 'Update dialog accessibility', si: 'යාවත්කාලීන සංවාදය ප්‍රවේශීයකරණය', ta: 'புதுப்பிப்பு உரையாடல் அணுகல்தன்மை' },
    description: {
      en: 'The dialog exposes its open state and announces update-check progress.',
      si: 'සංවාදය විවෘත තත්ත්වය පෙන්වන අතර යාවත්කාලීන පරීක්ෂාවේ ප්‍රගතිය නිවේදනය කරයි.',
      ta: 'உரையாடல் அதன் திறந்த நிலையை வெளியிட்டு, புதுப்பிப்பு சரிபார்ப்பு முன்னேற்றத்தை அறிவிக்கும்.',
    },
  },
  {
    id: 'science-labs',
    kind: 'feature',
    icon: Atom,
    postedAt: '2026-12-24',
    href: '/explore/labs#gravity',
    title: { en: 'Science Labs', si: 'Science Labs', ta: 'Science Labs' },
    description: {
      en: 'Test a jump on different worlds and compare the flight paths.',
      si: 'විවිධ ලෝකවල පැනීමක් අත්හදා බලා ගමන් මාර්ග සසඳන්න.',
      ta: 'வெவ்வேறு உலகங்களில் குதித்துப் பாதைகளை ஒப்பிடுக.',
    },
  },
  {
    id: 'cosmovision',
    kind: 'feature',
    icon: Clapperboard,
    postedAt: '2026-12-22',
    href: '/cosmovision',
    title: { en: 'CosmoVision', si: 'CosmoVision', ta: 'CosmoVision' },
    description: {
      en: 'Switch to YouTube controls if the custom player stalls.',
      si: 'වාදකය නතර වුණොත් YouTube පාලක වෙත මාරු වන්න.',
      ta: 'காணொளி நின்றுவிட்டால் YouTube கட்டுப்பாடுகளுக்கு மாறுங்கள்.',
    },
  },
  {
    id: 'space-lab-3d',
    kind: 'feature',
    icon: Box,
    postedAt: '2026-12-21',
    href: '/explore/ar',
    title: { en: '3D Space Lab', si: '3D Space Lab', ta: '3D Space Lab' },
    description: {
      en: 'Retry a model or scan its QR code on an AR-capable phone.',
      si: 'ආකෘතිය නැවත පූරණය කරන්න හෝ AR සහිත දුරකථනයකින් QR කේතය කියවන්න.',
      ta: 'மாதிரியை மீண்டும் ஏற்றுக அல்லது AR உள்ள தொலைபேசியில் QR குறியீட்டை ஸ்கேன் செய்க.',
    },
  },
  {
    id: 'community-bookmarks',
    kind: 'feature',
    icon: UsersRound,
    postedAt: '2026-12-19',
    href: '/explore/community',
    title: { en: 'Community', si: 'Community', ta: 'Community' },
    description: {
      en: 'Bookmark observations and search posts, names and comments on this device.',
      si: 'නිරීක්ෂණ සුරකින්න. මෙම උපාංගයේ පළ කිරීම්, නම් සහ අදහස් සොයන්න.',
      ta: 'குறிப்புகளைச் சேமித்து இந்தச் சாதனத்தில் பதிவுகள், பெயர்கள், கருத்துகளைத் தேடுக.',
    },
  },
];

/**
 * UTC midnight of a note’s posting day, or `NaN` when the date is malformed.
 * A malformed date is treated as stale by `isReleaseNoteVisible`, so a typo
 * hides a note instead of pinning it to the panel forever.
 */
export function postedTime(note: Pick<ReleaseNote, 'postedAt'>): number {
  return Date.parse(`${note.postedAt}T00:00:00Z`);
}

/** True while the note is younger than the retention window. */
export function isReleaseNoteVisible(note: ReleaseNote, now: number = Date.now()): boolean {
  const posted = postedTime(note);
  if (!Number.isFinite(posted)) return false;
  return now - posted < RELEASE_NOTE_TTL_MS;
}

/** Newest posting date first; equal dates keep their declaration order. */
export function sortByPostedAt(notes: readonly ReleaseNote[]): ReleaseNote[] {
  const key = (note: ReleaseNote) => {
    const posted = postedTime(note);
    return Number.isFinite(posted) ? posted : Number.NEGATIVE_INFINITY;
  };
  // `Array.prototype.sort` is stable per spec, so same-day notes stay in the
  // order they were written instead of shuffling between renders.
  return [...notes].sort((a, b) => key(b) - key(a));
}

/**
 * The list the Update Viewer renders: notes still inside their 10-day window,
 * newest first.
 */
export function recentReleaseNotes(notes: readonly ReleaseNote[], now: number = Date.now()): ReleaseNote[] {
  return sortByPostedAt(notes.filter((note) => isReleaseNoteVisible(note, now)));
}

/**
 * Milliseconds until the next note retires, or `null` when nothing is left to
 * expire. The open dialog schedules a re-render on this boundary so a note
 * never outlives its window because the panel was left open.
 */
export function msUntilNextExpiry(notes: readonly ReleaseNote[], now: number = Date.now()): number | null {
  let soonest: number | null = null;
  for (const note of notes) {
    const remaining = postedTime(note) + RELEASE_NOTE_TTL_MS - now;
    if (!Number.isFinite(remaining) || remaining <= 0) continue;
    if (soonest === null || remaining < soonest) soonest = remaining;
  }
  return soonest;
}

/**
 * Localised posting day (`26 Dec 2026` in en, the Sinhala and Tamil calendars
 * in si/ta). The UTC date is passed straight to `toLocaleDateString` so the
 * label cannot slide a day for readers west of Greenwich.
 */
export function formatPostedDate(postedAt: string, lang: string): string {
  const date = new Date(`${postedAt}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return postedAt;
  return date.toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
