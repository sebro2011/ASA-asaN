/**
 * Server-side authentication boundary for NOVA chat APIs.
 *
 * The browser route guard is only a UI boundary. Every request is also checked
 * here so callers cannot bypass account requirements by posting directly to an
 * API path. Supabase Auth verifies the bearer token; client-supplied user IDs
 * and decoded-but-unverified JWT claims are never trusted.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { readWorkspaceCloudConfig, type WorkspaceCloudConfig } from './workspaceCloudConfig.ts';

type EnabledCloudConfig = Extract<WorkspaceCloudConfig, { enabled: true }>;

type AuthFailure = {
  ok: false;
  status: 401 | 503;
  code: 'AUTH_REQUIRED' | 'AUTH_UNAVAILABLE';
  message: string;
};

export type WorkspaceChatAuthResult =
  | { ok: true; userId: string }
  | AuthFailure;

export type WorkspaceTokenVerifier = (
  token: string,
  config: EnabledCloudConfig,
) => Promise<string | null>;

export interface WorkspaceChatAuthDependencies {
  readConfig?: () => WorkspaceCloudConfig;
  verifyToken?: WorkspaceTokenVerifier;
}

const AUTH_REQUIRED: AuthFailure = {
  ok: false,
  status: 401,
  code: 'AUTH_REQUIRED',
  message: 'A signed-in workspace account is required.',
};

const AUTH_UNAVAILABLE: AuthFailure = {
  ok: false,
  status: 503,
  code: 'AUTH_UNAVAILABLE',
  message: 'Workspace authentication is temporarily unavailable.',
};

let authClientCache: { key: string; client: SupabaseClient } | null = null;

/** A bounded RFC 6750 bearer value; rejects arrays, whitespace, and header injection. */
export function parseWorkspaceBearerToken(authorization: unknown): string | null {
  if (typeof authorization !== 'string' || authorization.length > 8_200) return null;
  const match = /^Bearer ([A-Za-z0-9._~+\/-]+={0,})$/i.exec(authorization);
  if (!match || match[0] !== authorization || match[1].length < 20) return null;
  return match[1];
}

function getAuthClient(config: EnabledCloudConfig): SupabaseClient {
  const key = `${config.url}\u0000${config.publishableKey}`;
  if (authClientCache?.key === key) return authClientCache.client;

  const client = createClient(config.url, config.publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
  authClientCache = { key, client };
  return client;
}

async function verifyWithSupabase(token: string, config: EnabledCloudConfig): Promise<string | null> {
  const { data, error } = await getAuthClient(config).auth.getUser(token);
  if (error) {
    // Keep only the status for safe classification; never log or return the
    // provider message, which may contain request details.
    const failure = new Error('Supabase session verification failed') as Error & { status?: number };
    if (typeof error.status === 'number') failure.status = error.status;
    throw failure;
  }
  return typeof data.user?.id === 'string' && data.user.id ? data.user.id : null;
}

function isInvalidCredential(error: unknown): boolean {
  const status = Number((error as { status?: unknown } | null)?.status);
  return status === 400 || status === 401 || status === 403 || status === 404;
}

/**
 * Create an authenticator with injectable config and verifier for deterministic
 * tests. Production always calls Supabase Auth's `getUser(token)` endpoint.
 */
export function createWorkspaceChatAuthenticator(
  dependencies: WorkspaceChatAuthDependencies = {},
): (authorization: unknown) => Promise<WorkspaceChatAuthResult> {
  const readConfig = dependencies.readConfig ?? (() => readWorkspaceCloudConfig());
  const verifyToken = dependencies.verifyToken ?? verifyWithSupabase;

  return async (authorization: unknown): Promise<WorkspaceChatAuthResult> => {
    const token = parseWorkspaceBearerToken(authorization);
    if (!token) return AUTH_REQUIRED;

    let config: WorkspaceCloudConfig;
    try {
      config = readConfig();
    } catch {
      return AUTH_UNAVAILABLE;
    }
    if (!config.enabled) return AUTH_UNAVAILABLE;

    try {
      const userId = await verifyToken(token, config);
      return userId ? { ok: true, userId } : AUTH_REQUIRED;
    } catch (error) {
      return isInvalidCredential(error) ? AUTH_REQUIRED : AUTH_UNAVAILABLE;
    }
  };
}

/** Shared production authenticator for Express and Vercel adapters. */
export const authenticateWorkspaceChat = createWorkspaceChatAuthenticator();
