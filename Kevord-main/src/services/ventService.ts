import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import type {VentMessage} from '../types';

const OPEN_CHATS_STORAGE_PREFIX = 'kevord_vent_open_chats_v1:';
const DEMO_MSGS_STORAGE_PREFIX = 'kevord_vent_demo_msgs_v1:';

export function readOpenVentPeerIds(userId: string): string[] {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${OPEN_CHATS_STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
  } catch {
    return [];
  }
}

export function saveOpenVentPeerIds(userId: string, peerIds: string[]): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      `${OPEN_CHATS_STORAGE_PREFIX}${userId}`,
      JSON.stringify(Array.from(new Set(peerIds)))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function readDemoVentMessages(userId: string, peerId: string): VentMessage[] {
  if (!userId || !peerId || typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${DEMO_MSGS_STORAGE_PREFIX}${userId}:${peerId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VentMessage[]) : [];
  } catch {
    return [];
  }
}

export function saveDemoVentMessages(
  userId: string,
  peerId: string,
  messages: VentMessage[]
): void {
  if (!userId || !peerId || typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      `${DEMO_MSGS_STORAGE_PREFIX}${userId}:${peerId}`,
      JSON.stringify(messages.slice(-200))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function formatVentTimePk(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-PK', {
      timeZone: 'Asia/Karachi',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}

const LAST_READ_STORAGE_PREFIX = 'kevord_vent_last_read_v1:';
const EDITED_MAP_STORAGE_KEY = 'kevord_vent_edited_v1';

export function readVentEditedMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(EDITED_MAP_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function markVentMessageEdited(messageId: string, editedAt: string): void {
  if (!messageId || !editedAt || typeof window === 'undefined') return;
  try {
    const current = readVentEditedMap();
    const keys = Object.keys(current);
    if (keys.length > 500) {
      delete current[keys[0]];
    }
    current[messageId] = editedAt;
    localStorage.setItem(EDITED_MAP_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

export interface VentConversationSummary {
  peerId: string;
  lastMessage: VentMessage;
  incomingTimestamps: string[];
}

export function readVentLastReadMap(userId: string): Record<string, string> {
  if (!userId || typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`${LAST_READ_STORAGE_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveVentLastReadMap(userId: string, map: Record<string, string>): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${LAST_READ_STORAGE_PREFIX}${userId}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchVentConversations(): Promise<VentConversationSummary[]> {
  const res = await apiRequest<{conversations: VentConversationSummary[]}>(
    '/api/vent/conversations'
  );
  return Array.isArray(res.conversations) ? res.conversations : [];
}

export async function fetchVentMessages(peerId: string): Promise<VentMessage[]> {
  const res = await apiRequest<{messages: VentMessage[]}>(
    `/api/vent/messages/${encodeURIComponent(peerId)}`
  );
  return Array.isArray(res.messages) ? res.messages : [];
}

export async function sendVentMessage(
  peerId: string,
  text: string
): Promise<VentMessage> {
  const res = await apiRequest<{message: VentMessage}>(
    `/api/vent/messages/${encodeURIComponent(peerId)}`,
    {
      method: 'POST',
      body: JSON.stringify({text}),
    }
  );
  return res.message;
}

export async function editVentMessage(
  messageId: string,
  text: string
): Promise<VentMessage> {
  const res = await apiRequest<{message: VentMessage}>(
    `/api/vent/messages/${encodeURIComponent(messageId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({text}),
    }
  );
  return res.message;
}

export async function deleteVentMessage(messageId: string): Promise<void> {
  await apiRequest<{deletedMessageId: string}>(
    `/api/vent/messages/${encodeURIComponent(messageId)}`,
    {
      method: 'DELETE',
    }
  );
}

const VENT_RT_CHANNEL_NAME = 'kevord-vent-meta-live';
const VENT_LOCAL_BC_NAME = 'kevord_vent_meta_bc';

export type VentRealtimeEventType =
  | 'vent_message'
  | 'vent_message_edited'
  | 'vent_message_deleted';

export interface VentRealtimeEvent {
  type: VentRealtimeEventType;
  senderId: string;
  recipientId: string;
  messageId?: string;
}

let activeVentChannel: ReturnType<
  NonNullable<ReturnType<typeof getSupabaseClient>>['channel']
> | null = null;

// Broadcast metadata only (no private message content over shared channels)
export function broadcastVentEvent(evt: VentRealtimeEvent): void {
  if (!evt.senderId || !evt.recipientId) return;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(VENT_LOCAL_BC_NAME);
      bc.postMessage(evt);
      bc.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
  if (activeVentChannel) {
    try {
      void activeVentChannel.send({
        type: 'broadcast',
        event: 'vent_event',
        payload: evt,
      });
    } catch {
      // Ignore realtime errors
    }
  }
}

export function subscribeToVentBroadcast(
  onEvent: (evt: VentRealtimeEvent) => void
): () => void {
  let localBc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      localBc = new BroadcastChannel(VENT_LOCAL_BC_NAME);
      localBc.onmessage = (event: MessageEvent) => {
        const data = event.data as Partial<VentRealtimeEvent> | null;
        if (data?.type && data.senderId && data.recipientId) {
          onEvent(data as VentRealtimeEvent);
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
      .channel(VENT_RT_CHANNEL_NAME, {
        config: {broadcast: {self: false}},
      })
      .on('broadcast', {event: 'vent_event'}, (event) => {
        const data = event.payload as Partial<VentRealtimeEvent> | null;
        if (data?.type && data.senderId && data.recipientId) {
          onEvent(data as VentRealtimeEvent);
        }
      })
      .subscribe();
    activeVentChannel = sbChannel;
  }

  return () => {
    if (localBc) {
      try {
        localBc.close();
      } catch {
        // Ignore close errors
      }
    }
    if (sbChannel && supabase) {
      if (activeVentChannel === sbChannel) {
        activeVentChannel = null;
      }
      void supabase.removeChannel(sbChannel);
    }
  };
}
