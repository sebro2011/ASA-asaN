/**
 * Catalogue body id → translation key.
 *
 * The engine names bodies in English (`sun`, `earth`); the Lab shows readers a
 * name in their own language. Ids without a key fall back to the engine's own
 * catalogue name, so a future body never renders as a bare id.
 */
export const BODY_NAME_KEYS: Record<string, string> = {
  sun: 'rlBodySun',
  mercury: 'rlBodyMercury',
  venus: 'rlBodyVenus',
  earth: 'rlBodyEarth',
  mars: 'rlBodyMars',
  jupiter: 'rlBodyJupiter',
};

/** Translation key for a body id, or null when the catalogue has no translation. */
export function bodyNameKey(id: string): string | null {
  return BODY_NAME_KEYS[id] ?? null;
}
