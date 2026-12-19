/**
 * Workspace data client singleton (local storage–backed).
 *
 * Remote Supabase has been replaced by `createLocalSupabaseClient()`, so all
 * Nova Workspace authentication, profiles, chats, projects, documents, tasks,
 * knowledge files, search, export/delete, and community features persist
 * locally in `localStorage`.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { createLocalSupabaseClient, LOCAL_AUTH_STORAGE_KEY } from './localSupabaseClient';

let clientPromise: Promise<SupabaseClient | null> | null = null;

/** localStorage-backed session key; namespaced so it is easy to audit/clear. */
export const AUTH_STORAGE_KEY = LOCAL_AUTH_STORAGE_KEY;

export async function getCloudClient(): Promise<SupabaseClient | null> {
  if (clientPromise) return clientPromise;
  clientPromise = Promise.resolve(createLocalSupabaseClient());
  return clientPromise;
}

/** Test/DI seam. */
export function resetCloudClient(): void {
  clientPromise = null;
}
