import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import type {FeedPost, UserProfile} from '../types';

export async function fetchMyProfile(): Promise<UserProfile | null> {
  if (!isSupabaseConfigured) return null;
  const res = await apiRequest<{profile: UserProfile}>('/api/profiles/me');
  return res.profile;
}

export async function updateMyProfile(
  updates: Partial<UserProfile>
): Promise<UserProfile> {
  const res = await apiRequest<{profile: UserProfile}>('/api/profiles/me', {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
  return res.profile;
}

export async function sendPresenceHeartbeat(): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    await apiRequest('/api/profiles/heartbeat', {method: 'POST'});
  } catch {
    // Ignore transient heartbeat errors
  }
}

export async function sendPresenceOffline(): Promise<void> {
  if (!isSupabaseConfigured) return;
  const supabase = getSupabaseClient();
  if (!supabase) return;
  try {
    const {
      data: {session},
    } = await supabase.auth.getSession();
    if (!session?.access_token) return;
    await fetch('/api/profiles/offline', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      keepalive: true,
    });
  } catch {
    // Ignore transient offline errors during unload
  }
}

export function subscribeToOnlinePresence(
  userId: string,
  onChange: (onlineIds: Set<string>) => void
): () => void {
  const supabase = getSupabaseClient();
  if (!supabase || !isSupabaseConfigured || !userId) {
    return () => {};
  }

  const channel = supabase.channel('axion-online-presence', {
    config: {
      presence: {
        key: userId,
      },
    },
  });

  const emit = () => {
    const state = channel.presenceState();
    const nextOnline = new Set<string>(Object.keys(state));
    nextOnline.add(userId);
    onChange(nextOnline);
  };

  channel
    .on('presence', {event: 'sync'}, emit)
    .on('presence', {event: 'join'}, emit)
    .on('presence', {event: 'leave'}, emit)
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({userId, online: true});
        emit();
      }
    });

  return () => {
    void channel.untrack().catch(() => {});
    void supabase.removeChannel(channel);
  };
}

export async function fetchProfileDirectory(): Promise<UserProfile[]> {
  if (!isSupabaseConfigured) return [];
  const res = await apiRequest<{profiles: UserProfile[]}>('/api/profiles');
  return res.profiles;
}

export async function fetchVerifiedPassportDetails(
  passportId: string
): Promise<{passport: UserProfile | null; posts: FeedPost[]}> {
  const res = await fetch(
    `/api/passport/verify/${encodeURIComponent(passportId)}`,
    {cache: 'no-store'}
  );
  if (!res.ok) return {passport: null, posts: []};
  const payload = (await res.json()) as {
    passport?: UserProfile;
    posts?: FeedPost[];
  };
  return {
    passport: payload.passport ?? null,
    posts: Array.isArray(payload.posts) ? payload.posts : [],
  };
}

export async function fetchVerifiedPassportById(
  passportId: string
): Promise<UserProfile | null> {
  const result = await fetchVerifiedPassportDetails(passportId);
  return result.passport;
}

export interface PersistedUserSettings {
  emailDigest: boolean;
  liveSessionReminders: boolean;
  jobMatchAlerts: boolean;
  publicPassport: boolean;
  openToRecruiters: boolean;
  twoFactorEnabled: boolean;
}

export async function fetchUserSettings(): Promise<PersistedUserSettings | null> {
  if (!isSupabaseConfigured) return null;
  const res = await apiRequest<{settings: PersistedUserSettings}>(
    '/api/profiles/settings'
  );
  return res.settings;
}

export async function updateUserSettings(
  updates: Partial<Omit<PersistedUserSettings, 'twoFactorEnabled'>>
): Promise<PersistedUserSettings | null> {
  if (!isSupabaseConfigured) return null;
  const res = await apiRequest<{settings: PersistedUserSettings}>(
    '/api/profiles/settings',
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }
  );
  return res.settings;
}

export async function deleteUserByAdmin(userId: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  await apiRequest(`/api/profiles/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}

export async function updateUserBadgesByAdmin(
  userId: string,
  badges: {
    isOwner?: boolean;
    isManager?: boolean;
    isAdmin?: boolean;
    isInstructor?: boolean;
    isVerified?: boolean;
    passportType?: 'talent' | 'employer' | 'both' | null;
    hasSilverPassport?: boolean;
    hasGoldenPassport?: boolean;
  }
): Promise<UserProfile> {
  const res = await apiRequest<{profile: UserProfile}>(
    `/api/profiles/${encodeURIComponent(userId)}/badges`,
    {
      method: 'PATCH',
      body: JSON.stringify(badges),
    }
  );
  return res.profile;
}

export function subscribeToProfileUpdates(onUpdate: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!supabase || !isSupabaseConfigured) {
    return () => {};
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      onUpdate();
    }, 120);
  };

  const channel = supabase
    .channel('axion-profiles-realtime')
    .on('postgres_changes', {event: '*', schema: 'public', table: 'profiles'}, trigger)
    .subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    void supabase.removeChannel(channel);
  };
}
