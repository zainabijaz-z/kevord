import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import type {NotificationItem} from '../types';

export async function fetchNotifications(): Promise<NotificationItem[]> {
  if (!isSupabaseConfigured) return [];
  const res = await apiRequest<{notifications: NotificationItem[]}>(
    '/api/notifications'
  );
  return res.notifications;
}

export async function markAllNotificationsRead(): Promise<void> {
  if (!isSupabaseConfigured) return;
  await apiRequest('/api/notifications/read-all', {method: 'POST'});
}

export async function markNotificationRead(id: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  await apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
  });
}

export async function markNotificationUnread(id: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  await apiRequest(`/api/notifications/${encodeURIComponent(id)}/unread`, {
    method: 'POST',
  });
}

export async function deleteNotification(id: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  await apiRequest(`/api/notifications/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function deleteAllNotifications(): Promise<void> {
  if (!isSupabaseConfigured) return;
  await apiRequest('/api/notifications', {method: 'DELETE'});
}

export function subscribeToNotifications(
  userId: string | undefined,
  onUpdate: () => void
): () => void {
  const supabase = getSupabaseClient();
  if (!supabase || !isSupabaseConfigured || !userId) {
    return () => {};
  }

  const channel = supabase
    .channel(`axion-notifications-${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      },
      () => {
        onUpdate();
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
