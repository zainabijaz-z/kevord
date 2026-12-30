import {emitSessionReplaced, getClientSessionId} from './sessionGuard';
import {getSupabaseClient} from './supabase';

export interface BackendHealthStatus {
  ok: boolean;
  supabaseConfigured: boolean;
  hasClientConfig: boolean;
  missingEnv: string[];
}

export async function fetchBackendHealth(): Promise<BackendHealthStatus> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Backend server is unreachable');
  }
  return res.json();
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const supabase = getSupabaseClient();
  if (supabase) {
    const {
      data: {session},
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      headers.set('Authorization', `Bearer ${session.access_token}`);
    }
  }

  const clientSessionId = getClientSessionId();
  if (clientSessionId && !headers.has('X-Session-Id')) {
    headers.set('X-Session-Id', clientSessionId);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (
      res.status === 401 &&
      payload?.code === 'SESSION_REPLACED' &&
      !path.startsWith('/api/auth/session/claim') &&
      !path.startsWith('/api/auth/session/release')
    ) {
      emitSessionReplaced(
        typeof payload?.error === 'string'
          ? payload.error
          : 'Someone else logged in to your account from another browser or device.'
      );
    }
    throw new Error(
      typeof payload?.error === 'string'
        ? payload.error
        : `Request failed (${res.status})`
    );
  }

  return payload as T;
}
