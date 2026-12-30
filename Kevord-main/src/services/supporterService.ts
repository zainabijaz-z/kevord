import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import type {SupporterItem, SupporterRelationshipStatus} from '../types';

export async function fetchSupporters(): Promise<SupporterItem[]> {
  if (!isSupabaseConfigured) return [];
  const res = await apiRequest<{supporters: SupporterItem[]}>('/api/supporters');
  return res.supporters ?? [];
}

export async function sendSupporterRequest(
  targetUserId: string
): Promise<SupporterRelationshipStatus> {
  const res = await apiRequest<{relationshipStatus: SupporterRelationshipStatus}>(
    '/api/supporters/request',
    {
      method: 'POST',
      body: JSON.stringify({targetUserId}),
    }
  );
  return res.relationshipStatus;
}

export async function respondToSupporterRequest(
  senderId: string,
  action: 'accept' | 'decline'
): Promise<SupporterRelationshipStatus> {
  const res = await apiRequest<{relationshipStatus: SupporterRelationshipStatus}>(
    '/api/supporters/respond',
    {
      method: 'POST',
      body: JSON.stringify({senderId, action}),
    }
  );
  return res.relationshipStatus;
}

export async function removeOrCancelSupporter(
  targetUserId: string
): Promise<SupporterRelationshipStatus> {
  const res = await apiRequest<{relationshipStatus: SupporterRelationshipStatus}>(
    `/api/supporters/${encodeURIComponent(targetUserId)}`,
    {
      method: 'DELETE',
    }
  );
  return res.relationshipStatus;
}

export async function fetchUserSupportersByAdmin(
  userId: string
): Promise<string[]> {
  if (!isSupabaseConfigured) return [];
  const res = await apiRequest<{supporterIds: string[]}>(
    `/api/supporters/user/${encodeURIComponent(userId)}`
  );
  return res.supporterIds ?? [];
}

export async function adminAddUserSupporter(
  userId: string,
  targetUserId: string
): Promise<string[]> {
  const res = await apiRequest<{supporterIds: string[]}>(
    '/api/supporters/admin/add',
    {
      method: 'POST',
      body: JSON.stringify({userId, targetUserId}),
    }
  );
  return res.supporterIds ?? [];
}

export async function adminRemoveUserSupporter(
  userId: string,
  targetUserId: string
): Promise<string[]> {
  const res = await apiRequest<{supporterIds: string[]}>(
    `/api/supporters/admin/${encodeURIComponent(userId)}/${encodeURIComponent(targetUserId)}`,
    {
      method: 'DELETE',
    }
  );
  return res.supporterIds ?? [];
}

export function subscribeToSupporterRequests(onChange: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!supabase || !isSupabaseConfigured) return () => {};

  const channel = supabase
    .channel(`axion-supporters-${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'supporter_requests',
      },
      () => onChange()
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
