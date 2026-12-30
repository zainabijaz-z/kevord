import {getSupabaseClient, isSupabaseConfigured} from './supabase';

const SESSION_STORAGE_KEY = 'kevord_active_session_id';
const SESSION_CHANNEL_NAME = 'kevord-session-guard';
const LOCAL_BC_NAME = 'kevord_session_guard_bc';
const DEFAULT_EVICTION_MESSAGE =
  'Someone else logged in to your account from another browser or device.';

type SessionReplacedListener = (message: string) => void;
const listeners = new Set<SessionReplacedListener>();

let activeSessionChannel: ReturnType<
  NonNullable<ReturnType<typeof getSupabaseClient>>['channel']
> | null = null;

function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getClientSessionId(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getOrCreateClientSessionId(): string {
  const existing = getClientSessionId();
  if (existing) return existing;
  const next = generateSessionId();
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
  return next;
}

export function rotateClientSessionId(): string {
  const next = generateSessionId();
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearClientSessionId(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function onSessionReplaced(listener: SessionReplacedListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitSessionReplaced(
  message = DEFAULT_EVICTION_MESSAGE
): void {
  for (const listener of listeners) {
    listener(message);
  }
}

export function broadcastSessionClaimed(userId: string, sessionId: string): void {
  if (!userId || !sessionId) return;
  const payload = {type: 'session_replaced', userId, sessionId};

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(LOCAL_BC_NAME);
      bc.postMessage(payload);
      bc.close();
    } catch {
      // ignore BroadcastChannel errors
    }
  }

  const supabase = getSupabaseClient();
  if (activeSessionChannel) {
    try {
      void activeSessionChannel.send({
        type: 'broadcast',
        event: 'session_replaced',
        payload,
      });
    } catch {
      // ignore realtime errors
    }
    return;
  }

  if (supabase && isSupabaseConfigured) {
    try {
      const tempChannel = supabase.channel(SESSION_CHANNEL_NAME, {
        config: {broadcast: {self: false}},
      });
      tempChannel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void tempChannel
            .send({
              type: 'broadcast',
              event: 'session_replaced',
              payload,
            })
            .finally(() => {
              void supabase.removeChannel(tempChannel);
            });
        }
      });
    } catch {
      // ignore realtime errors
    }
  }
}

export function subscribeToSessionReplacedBroadcast(
  onRemoteClaim: (payload: {userId: string; sessionId: string}) => void
): () => void {
  let localBc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      localBc = new BroadcastChannel(LOCAL_BC_NAME);
      localBc.onmessage = (event: MessageEvent) => {
        const data = event.data as {
          type?: string;
          userId?: string;
          sessionId?: string;
        } | null;
        if (
          data?.type === 'session_replaced' &&
          data.userId &&
          data.sessionId
        ) {
          onRemoteClaim({userId: data.userId, sessionId: data.sessionId});
        }
      };
    } catch {
      localBc = null;
    }
  }

  const supabase = getSupabaseClient();
  let sbChannel: ReturnType<
    NonNullable<typeof supabase>['channel']
  > | null = null;

  if (supabase && isSupabaseConfigured) {
    sbChannel = supabase
      .channel(SESSION_CHANNEL_NAME, {
        config: {broadcast: {self: false}},
      })
      .on('broadcast', {event: 'session_replaced'}, (event) => {
        const data = event.payload as {
          userId?: string;
          sessionId?: string;
        } | null;
        if (data?.userId && data?.sessionId) {
          onRemoteClaim({userId: data.userId, sessionId: data.sessionId});
        }
      })
      .subscribe();
    activeSessionChannel = sbChannel;
  }

  return () => {
    if (localBc) {
      try {
        localBc.close();
      } catch {
        // ignore close errors
      }
    }
    if (sbChannel && supabase) {
      if (activeSessionChannel === sbChannel) {
        activeSessionChannel = null;
      }
      void supabase.removeChannel(sbChannel);
    }
  };
}
