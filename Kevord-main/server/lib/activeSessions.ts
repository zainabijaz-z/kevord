import fs from 'fs';
import os from 'os';
import path from 'path';
import type {SupabaseClient} from '@supabase/supabase-js';
import {broadcastLiveEvent} from './liveEvents.ts';
import {invalidateVerifiedTokenCacheForUser} from './supabaseAdmin.ts';

const STORE_PATH = path.join(os.tmpdir(), 'kevord-active-sessions.json');

let cache: Record<string, string> | null = null;

function readStore(): Record<string, string> {
  if (cache) return cache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        cache = parsed as Record<string, string>;
        return cache;
      }
    }
  } catch {
    // start fresh
  }
  cache = {};
  return cache;
}

function writeStore(data: Record<string, string>): void {
  cache = data;
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(data), 'utf8');
  } catch {
    // keep in-memory cache authoritative for this process
  }
}

export function extractMetadataSessionId(
  userMetadata?: Record<string, unknown> | null
): string | null {
  const raw = userMetadata?.active_session_id;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return null;
}

export async function claimActiveSession(
  userId: string,
  sessionId: string,
  admin?: SupabaseClient | null,
  existingMetadata?: Record<string, unknown> | null
): Promise<string> {
  const cleanSessionId = sessionId.trim();
  const store = readStore();
  const previousLocal = store[userId];
  const previousMeta = extractMetadataSessionId(existingMetadata);
  const previous = previousMeta || previousLocal;

  store[userId] = cleanSessionId;
  writeStore(store);

  if (admin) {
    try {
      let baseMeta: Record<string, unknown> =
        existingMetadata && typeof existingMetadata === 'object'
          ? {...existingMetadata}
          : {};
      if (!existingMetadata) {
        const {data: userData} = await admin.auth.admin.getUserById(userId);
        if (
          userData?.user?.user_metadata &&
          typeof userData.user.user_metadata === 'object'
        ) {
          baseMeta = {...(userData.user.user_metadata as Record<string, unknown>)};
        }
      }
      await admin.auth.admin.updateUserById(userId, {
        user_metadata: {
          ...baseMeta,
          active_session_id: cleanSessionId,
          active_session_updated_at: new Date().toISOString(),
        },
      });
    } catch {
      // Keep local cache authoritative if metadata write transiently fails
    }
  }

  // Drop any cached token snapshot for this user so the new active_session_id takes effect immediately
  invalidateVerifiedTokenCacheForUser(userId);

  // Always broadcast when claiming a session so any other browser/device on this account logs out immediately
  if (previous !== cleanSessionId || !previous) {
    broadcastLiveEvent('session_replaced', {
      userId,
      sessionId: cleanSessionId,
    });
  }
  return cleanSessionId;
}

export function getActiveSessionId(
  userId: string,
  userMetadata?: Record<string, unknown> | null
): string | null {
  const metaSessionId = extractMetadataSessionId(userMetadata);
  if (metaSessionId) {
    const store = readStore();
    if (store[userId] !== metaSessionId) {
      store[userId] = metaSessionId;
      writeStore(store);
    }
    return metaSessionId;
  }
  const store = readStore();
  return store[userId] ?? null;
}

export function isSessionActive(
  userId: string,
  sessionId: string,
  userMetadata?: Record<string, unknown> | null
): boolean {
  const active = getActiveSessionId(userId, userMetadata);
  if (!active) return true;
  if (!sessionId || !sessionId.trim()) return false;
  return active === sessionId.trim();
}

export async function releaseActiveSession(
  userId: string,
  sessionId?: string,
  admin?: SupabaseClient | null,
  options?: {broadcast?: boolean; existingMetadata?: Record<string, unknown> | null}
): Promise<void> {
  const store = readStore();
  const activeLocal = store[userId];
  const activeMeta = extractMetadataSessionId(options?.existingMetadata);
  const active = activeMeta || activeLocal;

  if (sessionId && active && active !== sessionId.trim()) {
    return;
  }

  if (activeLocal && (!sessionId || activeLocal === sessionId.trim())) {
    delete store[userId];
    writeStore(store);
  }

  if (admin) {
    try {
      let baseMeta: Record<string, unknown> =
        options?.existingMetadata && typeof options.existingMetadata === 'object'
          ? {...options.existingMetadata}
          : {};
      if (!options?.existingMetadata) {
        const {data: userData} = await admin.auth.admin.getUserById(userId);
        if (
          userData?.user?.user_metadata &&
          typeof userData.user.user_metadata === 'object'
        ) {
          baseMeta = {...(userData.user.user_metadata as Record<string, unknown>)};
        }
      }
      const metaSid = extractMetadataSessionId(baseMeta);
      if (!sessionId || !metaSid || metaSid === sessionId.trim()) {
        await admin.auth.admin.updateUserById(userId, {
          user_metadata: {
            ...baseMeta,
            active_session_id: null,
            active_session_updated_at: new Date().toISOString(),
          },
        });
      }
    } catch {
      // ignore transient metadata cleanup errors
    }
  }

  invalidateVerifiedTokenCacheForUser(userId);

  if (options?.broadcast) {
    broadcastLiveEvent('session_replaced', {
      userId,
      sessionId: `revoked-${Date.now()}`,
    });
  }
}
