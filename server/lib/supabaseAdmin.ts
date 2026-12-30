import crypto from 'node:crypto';
import {createClient, type SupabaseClient, type User} from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
const TOKEN_CACHE_TTL_MS = 20_000;
const TOKEN_CACHE_MAX_ENTRIES = 500;
const verifiedTokenCache = new Map<string, {user: User; expiresAt: number}>();

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function clearVerifiedTokenCache(): void {
  verifiedTokenCache.clear();
}

export function invalidateVerifiedTokenCacheForUser(userId: string): void {
  if (!userId) return;
  for (const [key, entry] of verifiedTokenCache.entries()) {
    if (entry.user?.id === userId) {
      verifiedTokenCache.delete(key);
    }
  }
}

export function normalizeSupabaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
}

export function getSupabaseConfigStatus() {
  const url = normalizeSupabaseUrl(process.env.VITE_SUPABASE_URL ?? '');
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  const missingEnv: string[] = [];
  if (!url) missingEnv.push('VITE_SUPABASE_URL');
  if (!anonKey) missingEnv.push('VITE_SUPABASE_ANON_KEY');
  if (!serviceRoleKey) missingEnv.push('SUPABASE_SERVICE_ROLE_KEY');

  return {
    configured: missingEnv.length === 0,
    hasClientConfig: Boolean(url && anonKey),
    missingEnv,
    url,
    serviceRoleKey,
  };
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (cachedAdminClient) return cachedAdminClient;
  const {url, serviceRoleKey} = getSupabaseConfigStatus();
  if (!url || !serviceRoleKey) return null;

  cachedAdminClient = createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return cachedAdminClient;
}

export async function verifyBearerUser(
  authorizationHeader?: string,
  options?: {forceRefresh?: boolean}
): Promise<User | null> {
  const admin = getSupabaseAdmin();
  if (!admin || !authorizationHeader?.startsWith('Bearer ')) return null;
  const token = authorizationHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  const key = hashToken(token);
  const now = Date.now();
  if (!options?.forceRefresh) {
    const cached = verifiedTokenCache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.user;
    }
  }

  const {data, error} = await admin.auth.getUser(token);
  if (error || !data?.user) {
    verifiedTokenCache.delete(key);
    return null;
  }

  if (verifiedTokenCache.size >= TOKEN_CACHE_MAX_ENTRIES) {
    const firstKey = verifiedTokenCache.keys().next().value;
    if (firstKey) verifiedTokenCache.delete(firstKey);
  }
  verifiedTokenCache.set(key, {
    user: data.user,
    expiresAt: now + TOKEN_CACHE_TTL_MS,
  });
  return data.user;
}

export async function verifyUserPassword(
  email: string,
  password: string
): Promise<User | null> {
  const {url} = getSupabaseConfigStatus();
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !anonKey) return null;

  const client = createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const {data, error} = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data?.user) return null;
  return data.user;
}
