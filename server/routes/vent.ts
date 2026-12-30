import crypto from 'node:crypto';
import {Router, type Request, type Response} from 'express';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_MESSAGE_LENGTH = 2000;

interface VentMessageRow {
  id: string;
  thread_key: string;
  sender_id: string;
  recipient_id: string;
  text: string;
  deleted_for_everyone: boolean;
  edited_at?: string | null;
  created_at: string;
}

const memoryThreads = new Map<string, VentMessageRow[]>();
const editedAtFallbackById = new Map<string, string>();
const MAX_EDITED_FALLBACK = 2000;

function recordEditedAtFallback(messageId: string, editedAt: string): void {
  if (!messageId || !editedAt) return;
  if (editedAtFallbackById.size >= MAX_EDITED_FALLBACK) {
    editedAtFallbackById.clear();
  }
  editedAtFallbackById.set(messageId, editedAt);
}

function isMissingEditedAtError(error: {code?: string; message?: string} | null): boolean {
  if (!error) return false;
  return /edited_at/i.test(error.message ?? '');
}

function makeThreadKey(a: string, b: string): string {
  return [a.trim().toLowerCase(), b.trim().toLowerCase()].sort().join(':');
}

function formatTimePk(iso: string): string {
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

function mapRow(row: VentMessageRow) {
  const deleted = Boolean(row.deleted_for_everyone);
  const editedAt = row.edited_at || editedAtFallbackById.get(String(row.id)) || undefined;
  return {
    id: String(row.id),
    senderId: String(row.sender_id),
    recipientId: String(row.recipient_id),
    text: deleted ? '' : String(row.text ?? ''),
    deletedForEveryone: deleted,
    ...(editedAt && !deleted ? {editedAt: String(editedAt)} : {}),
    createdAt: String(row.created_at),
    timeLabel: formatTimePk(String(row.created_at)),
  };
}

function isMissingVentTableError(error: {code?: string; message?: string} | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /vent_messages|schema cache|does not exist/i.test(error.message ?? '')
  );
}

async function requireAuth(req: Request, res: Response) {
  const user = await verifyBearerUser(req.headers.authorization);
  if (!user) {
    res.status(401).json({error: 'Valid authentication session required.'});
    return null;
  }
  return user;
}

async function areAcceptedSupporters(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  userA: string,
  userB: string
): Promise<boolean> {
  const {data} = await admin
    .from('supporter_requests')
    .select('id')
    .eq('status', 'accepted')
    .or(
      `and(sender_id.eq.${userA},recipient_id.eq.${userB}),and(sender_id.eq.${userB},recipient_id.eq.${userA})`
    )
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

export function createVentRouter(): Router {
  const router = Router();

  // Summarize all Vent conversations involving the signed-in user (for auto-opening chats & unread counts)
  router.get('/conversations', async (req, res) => {
    const admin = getSupabaseAdmin();

    const buildSummary = (rows: VentMessageRow[], myId: string) => {
      const byPeer = new Map<
        string,
        {
          peerId: string;
          lastMessage: ReturnType<typeof mapRow>;
          incomingTimestamps: string[];
        }
      >();

      for (const row of rows) {
        const peerId = row.sender_id === myId ? row.recipient_id : row.sender_id;
        if (!peerId || peerId === myId) continue;
        const mapped = mapRow(row);
        const entry = byPeer.get(peerId);
        if (!entry) {
          byPeer.set(peerId, {
            peerId,
            lastMessage: mapped,
            incomingTimestamps:
              row.sender_id !== myId && !row.deleted_for_everyone
                ? [String(row.created_at)]
                : [],
          });
        } else {
          if (String(row.created_at) >= entry.lastMessage.createdAt) {
            entry.lastMessage = mapped;
          }
          if (row.sender_id !== myId && !row.deleted_for_everyone) {
            entry.incomingTimestamps.push(String(row.created_at));
          }
        }
      }

      return Array.from(byPeer.values()).sort((a, b) =>
        b.lastMessage.createdAt.localeCompare(a.lastMessage.createdAt)
      );
    };

    if (!admin) {
      const allRows: VentMessageRow[] = [];
      for (const list of memoryThreads.values()) {
        for (const r of list) {
          if (r.sender_id === 'demo-self' || r.recipient_id === 'demo-self') {
            allRows.push(r);
          }
        }
      }
      res.json({conversations: buildSummary(allRows, 'demo-self')});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;

    let {data, error} = await admin
      .from('vent_messages')
      .select('id, thread_key, sender_id, recipient_id, text, deleted_for_everyone, edited_at, created_at')
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
      .order('created_at', {ascending: false})
      .limit(400);

    if (error && isMissingEditedAtError(error)) {
      const retry = await admin
        .from('vent_messages')
        .select('id, thread_key, sender_id, recipient_id, text, deleted_for_everyone, created_at')
        .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
        .order('created_at', {ascending: false})
        .limit(400);
      data = retry.data as typeof data;
      error = retry.error;
    }

    if (error) {
      if (isMissingVentTableError(error)) {
        const allRows: VentMessageRow[] = [];
        for (const list of memoryThreads.values()) {
          for (const r of list) {
            if (r.sender_id === user.id || r.recipient_id === user.id) {
              allRows.push(r);
            }
          }
        }
        res.json({conversations: buildSummary(allRows, user.id), tablePending: true});
        return;
      }
      res.status(500).json({error: 'Failed to load conversations.'});
      return;
    }

    res.json({
      conversations: buildSummary((data ?? []) as VentMessageRow[], user.id),
    });
  });

  // Fetch all messages in a direct Vent conversation with a supporter
  router.get('/messages/:peerId', async (req, res) => {
    const admin = getSupabaseAdmin();
    const peerId = String(req.params.peerId ?? '').trim();
    if (!peerId) {
      res.status(400).json({error: 'Peer user ID is required.'});
      return;
    }

    if (!admin) {
      const threadKey = makeThreadKey('demo-self', peerId);
      const rows = memoryThreads.get(threadKey) ?? [];
      res.json({messages: rows.map(mapRow)});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;
    if (!UUID_REGEX.test(peerId) || peerId === user.id) {
      res.status(400).json({error: 'Invalid supporter user ID.'});
      return;
    }

    const threadKey = makeThreadKey(user.id, peerId);
    let {data, error} = await admin
      .from('vent_messages')
      .select('id, thread_key, sender_id, recipient_id, text, deleted_for_everyone, edited_at, created_at')
      .eq('thread_key', threadKey)
      .order('created_at', {ascending: true})
      .limit(300);

    if (error && isMissingEditedAtError(error)) {
      const retry = await admin
        .from('vent_messages')
        .select('id, thread_key, sender_id, recipient_id, text, deleted_for_everyone, created_at')
        .eq('thread_key', threadKey)
        .order('created_at', {ascending: true})
        .limit(300);
      data = retry.data as typeof data;
      error = retry.error;
    }

    if (error) {
      if (isMissingVentTableError(error)) {
        const rows = memoryThreads.get(threadKey) ?? [];
        res.json({messages: rows.map(mapRow), tablePending: true});
        return;
      }
      res.status(500).json({error: 'Failed to load messages.'});
      return;
    }

    res.json({
      messages: (data ?? []).map((row) => mapRow(row as VentMessageRow)),
    });
  });

  // Send a direct message to an accepted supporter
  router.post('/messages/:peerId', async (req, res) => {
    const admin = getSupabaseAdmin();
    const peerId = String(req.params.peerId ?? '').trim();
    const rawText = String(req.body?.text ?? '').trim();

    if (!peerId) {
      res.status(400).json({error: 'Supporter ID is required.'});
      return;
    }
    if (!rawText) {
      res.status(400).json({error: 'Message text cannot be empty.'});
      return;
    }
    const text = rawText.slice(0, MAX_MESSAGE_LENGTH);

    if (!admin) {
      const now = new Date().toISOString();
      const threadKey = makeThreadKey('demo-self', peerId);
      const row: VentMessageRow = {
        id: crypto.randomUUID(),
        thread_key: threadKey,
        sender_id: 'demo-self',
        recipient_id: peerId,
        text,
        deleted_for_everyone: false,
        created_at: now,
      };
      const existing = memoryThreads.get(threadKey) ?? [];
      memoryThreads.set(threadKey, [...existing, row]);
      res.status(201).json({message: mapRow(row)});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;
    if (!UUID_REGEX.test(peerId) || peerId === user.id) {
      res.status(400).json({error: 'Invalid supporter user ID.'});
      return;
    }

    const isSupporter = await areAcceptedSupporters(admin, user.id, peerId);
    if (!isSupporter) {
      res.status(403).json({error: 'You can only message accepted supporters.'});
      return;
    }

    const threadKey = makeThreadKey(user.id, peerId);
    const now = new Date().toISOString();
    const {data, error} = await admin
      .from('vent_messages')
      .insert({
        thread_key: threadKey,
        sender_id: user.id,
        recipient_id: peerId,
        text,
        deleted_for_everyone: false,
        created_at: now,
      })
      .select('id, thread_key, sender_id, recipient_id, text, deleted_for_everyone, created_at')
      .single();

    if (error || !data) {
      if (isMissingVentTableError(error)) {
        const fallbackRow: VentMessageRow = {
          id: crypto.randomUUID(),
          thread_key: threadKey,
          sender_id: user.id,
          recipient_id: peerId,
          text,
          deleted_for_everyone: false,
          created_at: now,
        };
        const existing = memoryThreads.get(threadKey) ?? [];
        memoryThreads.set(threadKey, [...existing, fallbackRow]);
        broadcastLiveEvent('vent_message', {
          senderId: user.id,
          recipientId: peerId,
          messageId: fallbackRow.id,
        });
        res.status(201).json({message: mapRow(fallbackRow)});
        return;
      }
      res.status(500).json({error: 'Could not send message.'});
      return;
    }

    const saved = data as VentMessageRow;
    // Broadcast metadata only (no private DM content over the shared SSE stream)
    broadcastLiveEvent('vent_message', {
      senderId: user.id,
      recipientId: peerId,
      messageId: saved.id,
    });
    res.status(201).json({message: mapRow(saved)});
  });

  // Edit one of your own non-deleted Vent messages
  router.patch('/messages/:messageId', async (req, res) => {
    const admin = getSupabaseAdmin();
    const messageId = String(req.params.messageId ?? '').trim();
    const rawText = String(req.body?.text ?? '').trim();
    if (!messageId) {
      res.status(400).json({error: 'Message ID is required.'});
      return;
    }
    if (!rawText) {
      res.status(400).json({error: 'Message text cannot be empty.'});
      return;
    }
    const text = rawText.slice(0, MAX_MESSAGE_LENGTH);
    const editedAt = new Date().toISOString();

    if (!admin) {
      for (const [key, list] of memoryThreads.entries()) {
        const idx = list.findIndex(
          (m) => m.id === messageId && m.sender_id === 'demo-self' && !m.deleted_for_everyone
        );
        if (idx !== -1) {
          const updated = {...list[idx], text, edited_at: editedAt};
          const next = [...list];
          next[idx] = updated;
          memoryThreads.set(key, next);
          res.json({message: mapRow(updated)});
          return;
        }
      }
      res.status(404).json({error: 'Message not found.'});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;
    if (!UUID_REGEX.test(messageId)) {
      res.status(400).json({error: 'Invalid message ID.'});
      return;
    }

    const {data: existing, error: fetchErr} = await admin
      .from('vent_messages')
      .select('id, thread_key, sender_id, recipient_id, text, deleted_for_everyone, created_at')
      .eq('id', messageId)
      .maybeSingle();

    if (fetchErr && isMissingVentTableError(fetchErr)) {
      for (const [key, list] of memoryThreads.entries()) {
        const idx = list.findIndex(
          (m) => m.id === messageId && m.sender_id === user.id && !m.deleted_for_everyone
        );
        if (idx !== -1) {
          const updated = {...list[idx], text, edited_at: editedAt};
          const next = [...list];
          next[idx] = updated;
          memoryThreads.set(key, next);
          broadcastLiveEvent('vent_message_edited', {
            senderId: user.id,
            recipientId: updated.recipient_id,
            messageId,
          });
          res.json({message: mapRow(updated)});
          return;
        }
      }
      res.status(404).json({error: 'Message not found.'});
      return;
    }

    if (!existing) {
      res.status(404).json({error: 'Message not found.'});
      return;
    }

    const row = existing as VentMessageRow;
    if (row.sender_id !== user.id) {
      res.status(403).json({error: 'You can only edit your own messages.'});
      return;
    }
    if (row.deleted_for_everyone) {
      res.status(400).json({error: 'Cannot edit a deleted message.'});
      return;
    }

    // Attempt to save text + edited_at; gracefully fall back to text-only if edited_at column hasn't been added yet
    let updateErr: {message?: string} | null = null;
    const withEditedAt = await admin
      .from('vent_messages')
      .update({text, edited_at: editedAt})
      .eq('id', messageId)
      .eq('sender_id', user.id);
    if (withEditedAt.error) {
      if (/edited_at/i.test(withEditedAt.error.message ?? '')) {
        const textOnly = await admin
          .from('vent_messages')
          .update({text})
          .eq('id', messageId)
          .eq('sender_id', user.id);
        updateErr = textOnly.error;
      } else {
        updateErr = withEditedAt.error;
      }
    }

    if (updateErr) {
      res.status(500).json({error: 'Failed to edit message.'});
      return;
    }

    recordEditedAtFallback(messageId, editedAt);
    const updatedRow: VentMessageRow = {...row, text, edited_at: editedAt};
    broadcastLiveEvent('vent_message_edited', {
      senderId: user.id,
      recipientId: row.recipient_id,
      messageId,
    });
    res.json({message: mapRow(updatedRow)});
  });

  // Delete one of your own Vent messages for everyone in the conversation
  router.delete('/messages/:messageId', async (req, res) => {
    const admin = getSupabaseAdmin();
    const messageId = String(req.params.messageId ?? '').trim();
    if (!messageId) {
      res.status(400).json({error: 'Message ID is required.'});
      return;
    }

    if (!admin) {
      for (const [key, list] of memoryThreads.entries()) {
        const idx = list.findIndex((m) => m.id === messageId && m.sender_id === 'demo-self');
        if (idx !== -1) {
          const updated = {...list[idx], text: '', deleted_for_everyone: true};
          const next = [...list];
          next[idx] = updated;
          memoryThreads.set(key, next);
          res.json({deletedMessageId: messageId});
          return;
        }
      }
      res.status(404).json({error: 'Message not found.'});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;
    if (!UUID_REGEX.test(messageId)) {
      res.status(400).json({error: 'Invalid message ID.'});
      return;
    }

    const {data: existing, error: fetchErr} = await admin
      .from('vent_messages')
      .select('id, sender_id, recipient_id')
      .eq('id', messageId)
      .maybeSingle();

    if (fetchErr && isMissingVentTableError(fetchErr)) {
      for (const [key, list] of memoryThreads.entries()) {
        const idx = list.findIndex((m) => m.id === messageId && m.sender_id === user.id);
        if (idx !== -1) {
          const target = list[idx];
          const updated = {...target, text: '', deleted_for_everyone: true};
          const next = [...list];
          next[idx] = updated;
          memoryThreads.set(key, next);
          broadcastLiveEvent('vent_message_deleted', {
            senderId: user.id,
            recipientId: target.recipient_id,
            messageId,
          });
          res.json({deletedMessageId: messageId});
          return;
        }
      }
      res.status(404).json({error: 'Message not found.'});
      return;
    }

    if (!existing) {
      res.status(404).json({error: 'Message not found.'});
      return;
    }

    const row = existing as {id: string; sender_id: string; recipient_id: string};
    if (row.sender_id !== user.id) {
      res.status(403).json({error: 'You can only delete your own messages.'});
      return;
    }

    const {error: updateErr} = await admin
      .from('vent_messages')
      .update({text: '', deleted_for_everyone: true})
      .eq('id', messageId)
      .eq('sender_id', user.id);

    if (updateErr) {
      res.status(500).json({error: 'Failed to delete message.'});
      return;
    }

    broadcastLiveEvent('vent_message_deleted', {
      senderId: user.id,
      recipientId: row.recipient_id,
      messageId,
    });
    res.json({deletedMessageId: messageId});
  });

  return router;
}
