import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import type {
  CommunityCategory,
  CommunityGroup,
  CommunityMessage,
} from '../types';

export async function fetchCommunities(): Promise<CommunityGroup[]> {
  if (!isSupabaseConfigured) return [];
  const res = await apiRequest<{communities: CommunityGroup[]}>(
    '/api/communities'
  );
  return res.communities;
}

export async function createCommunity(data: {
  name: string;
  category: CommunityCategory | string;
  description: string;
  avatarUrl?: string;
  bannerUrl?: string;
  inviteOnly: boolean;
  initialMemberIds: string[];
}): Promise<CommunityGroup> {
  const res = await apiRequest<{community: CommunityGroup}>('/api/communities', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.community;
}

export async function joinCommunity(
  communityId: string
): Promise<CommunityGroup> {
  const res = await apiRequest<{community: CommunityGroup}>(
    `/api/communities/${encodeURIComponent(communityId)}/join`,
    {method: 'POST'}
  );
  return res.community;
}

export async function leaveCommunity(
  communityId: string
): Promise<CommunityGroup | null> {
  const res = await apiRequest<{community: CommunityGroup | null}>(
    `/api/communities/${encodeURIComponent(communityId)}/leave`,
    {method: 'POST'}
  );
  return res.community;
}

export async function sendCommunityMessage(
  communityId: string,
  text: string
): Promise<CommunityMessage> {
  const res = await apiRequest<{message: CommunityMessage}>(
    `/api/communities/${encodeURIComponent(communityId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({text}),
    }
  );
  return res.message;
}

export async function editCommunityMessage(
  communityId: string,
  messageId: string,
  text: string
): Promise<{communityId: string; messageId: string; text: string; editedAt: string}> {
  return apiRequest(
    `/api/communities/${encodeURIComponent(communityId)}/messages/${encodeURIComponent(messageId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({text}),
    }
  );
}

export async function deleteCommunityMessage(
  communityId: string,
  messageId: string
): Promise<void> {
  await apiRequest(
    `/api/communities/${encodeURIComponent(communityId)}/messages/${encodeURIComponent(messageId)}`,
    {method: 'DELETE'}
  );
}

export async function addCommunityMember(
  communityId: string,
  memberId: string
): Promise<CommunityGroup> {
  const res = await apiRequest<{community: CommunityGroup}>(
    `/api/communities/${encodeURIComponent(communityId)}/members`,
    {
      method: 'POST',
      body: JSON.stringify({memberId}),
    }
  );
  return res.community;
}

export async function removeCommunityMember(
  communityId: string,
  memberId: string
): Promise<CommunityGroup> {
  const res = await apiRequest<{community: CommunityGroup}>(
    `/api/communities/${encodeURIComponent(communityId)}/members/${encodeURIComponent(memberId)}`,
    {method: 'DELETE'}
  );
  return res.community;
}

export async function updateCommunity(
  communityId: string,
  updates: Partial<
    Pick<
      CommunityGroup,
      | 'name'
      | 'category'
      | 'description'
      | 'avatarUrl'
      | 'bannerUrl'
      | 'inviteOnly'
      | 'allowMessageDeletion'
      | 'ownerId'
    >
  >
): Promise<CommunityGroup> {
  const res = await apiRequest<{community: CommunityGroup}>(
    `/api/communities/${encodeURIComponent(communityId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }
  );
  return res.community;
}

export async function deleteCommunity(communityId: string): Promise<void> {
  await apiRequest(`/api/communities/${encodeURIComponent(communityId)}`, {
    method: 'DELETE',
  });
}

export async function reportCommunity(
  communityId: string,
  reason: string,
  details?: string
): Promise<void> {
  await apiRequest(
    `/api/communities/${encodeURIComponent(communityId)}/report`,
    {
      method: 'POST',
      body: JSON.stringify({reason, details: details?.trim() || undefined}),
    }
  );
}

const CHAT_BROADCAST_CHANNEL_NAME = 'kevord-community-chat-broadcast';
const LOCAL_BC_NAME = 'kevord_community_chat_bc';

type IncomingMessageHandler = (payload: {
  communityId: string;
  message: CommunityMessage;
}) => void;

type IncomingMessageDeleteHandler = (payload: {
  communityId: string;
  messageId: string;
}) => void;

let activeBroadcastChannel: ReturnType<
  NonNullable<ReturnType<typeof getSupabaseClient>>['channel']
> | null = null;

export function broadcastCommunityMessage(
  communityId: string,
  message: CommunityMessage
): void {
  const payload = {communityId, message};
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(LOCAL_BC_NAME);
      bc.postMessage(payload);
      bc.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
  if (activeBroadcastChannel) {
    try {
      void activeBroadcastChannel.send({
        type: 'broadcast',
        event: 'new_message',
        payload,
      });
    } catch {
      // Ignore realtime broadcast errors
    }
  }
}

export function broadcastCommunityMessageDelete(
  communityId: string,
  messageId: string
): void {
  const payload = {type: 'delete_message', communityId, messageId};
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(LOCAL_BC_NAME);
      bc.postMessage(payload);
      bc.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
  if (activeBroadcastChannel) {
    try {
      void activeBroadcastChannel.send({
        type: 'broadcast',
        event: 'delete_message',
        payload: {communityId, messageId},
      });
    } catch {
      // Ignore realtime broadcast errors
    }
  }
}

type IncomingMessageEditHandler = (payload: {
  communityId: string;
  messageId: string;
  text: string;
  editedAt: string;
}) => void;

export function broadcastCommunityMessageEdit(
  communityId: string,
  messageId: string,
  text: string,
  editedAt: string
): void {
  const payload = {type: 'edit_message', communityId, messageId, text, editedAt};
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(LOCAL_BC_NAME);
      bc.postMessage(payload);
      bc.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
  if (activeBroadcastChannel) {
    try {
      void activeBroadcastChannel.send({
        type: 'broadcast',
        event: 'edit_message',
        payload: {communityId, messageId, text, editedAt},
      });
    } catch {
      // Ignore realtime broadcast errors
    }
  }
}

export function subscribeToCommunityBroadcast(
  onMessage: IncomingMessageHandler,
  onDeleteMessage?: IncomingMessageDeleteHandler,
  onEditMessage?: IncomingMessageEditHandler
): () => void {
  let localBc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      localBc = new BroadcastChannel(LOCAL_BC_NAME);
      localBc.onmessage = (event: MessageEvent) => {
        const data = event.data as {
          type?: string;
          communityId?: string;
          messageId?: string;
          text?: string;
          editedAt?: string;
          message?: CommunityMessage;
        } | null;
        if (
          data?.type === 'edit_message' &&
          data.communityId &&
          data.messageId &&
          typeof data.text === 'string'
        ) {
          onEditMessage?.({
            communityId: data.communityId,
            messageId: data.messageId,
            text: data.text,
            editedAt: data.editedAt || new Date().toISOString(),
          });
          return;
        }
        if (
          data?.type === 'delete_message' &&
          data.communityId &&
          data.messageId
        ) {
          onDeleteMessage?.({
            communityId: data.communityId,
            messageId: data.messageId,
          });
          return;
        }
        if (data?.communityId && data?.message?.id && data?.message?.text) {
          onMessage({communityId: data.communityId, message: data.message});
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
      .channel(CHAT_BROADCAST_CHANNEL_NAME, {
        config: {broadcast: {self: false}},
      })
      .on('broadcast', {event: 'new_message'}, (event) => {
        const data = event.payload as {
          communityId?: string;
          message?: CommunityMessage;
        } | null;
        if (data?.communityId && data?.message?.id && data?.message?.text) {
          onMessage({communityId: data.communityId, message: data.message});
        }
      })
      .on('broadcast', {event: 'edit_message'}, (event) => {
        const data = event.payload as {
          communityId?: string;
          messageId?: string;
          text?: string;
          editedAt?: string;
        } | null;
        if (data?.communityId && data?.messageId && typeof data.text === 'string') {
          onEditMessage?.({
            communityId: data.communityId,
            messageId: data.messageId,
            text: data.text,
            editedAt: data.editedAt || new Date().toISOString(),
          });
        }
      })
      .on('broadcast', {event: 'delete_message'}, (event) => {
        const data = event.payload as {
          communityId?: string;
          messageId?: string;
        } | null;
        if (data?.communityId && data?.messageId) {
          onDeleteMessage?.({
            communityId: data.communityId,
            messageId: data.messageId,
          });
        }
      })
      .subscribe();
    activeBroadcastChannel = sbChannel;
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
      if (activeBroadcastChannel === sbChannel) {
        activeBroadcastChannel = null;
      }
      void supabase.removeChannel(sbChannel);
    }
  };
}

export function subscribeToCommunityMessages(
  onUpdate: () => void
): () => void {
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
    .channel('kevord-communities-meta-realtime')
    .on('postgres_changes', {event: '*', schema: 'public', table: 'communities'}, trigger)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'community_members'}, trigger)
    .subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    void supabase.removeChannel(channel);
  };
}
