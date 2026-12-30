import type {CommunityMessage, MessageRetentionPeriod} from '../types';
import {formatRelativeTimePk} from './pakistanLocale';

const STORAGE_PREFIX = 'kevord_community_msgs_v1_';
const RETENTION_PREFIX = 'kevord_msg_retention_v1_';
const DELETED_IDS_KEY = 'kevord_community_deleted_ids_v1';
const MAX_DELETED_IDS_PER_COMMUNITY = 1000;

export const MESSAGE_RETENTION_OPTIONS: {
  id: MessageRetentionPeriod;
  label: string;
  days: number;
}[] = [
  {id: '1_day', label: 'Every day', days: 1},
  {id: '1_week', label: 'Every week', days: 7},
  {id: '1_month', label: 'Every month', days: 30},
  {id: '6_months', label: 'Half a year', days: 180},
  {id: '1_year', label: 'Every year', days: 365},
];

export const DEFAULT_MESSAGE_RETENTION: MessageRetentionPeriod = '1_month';

export function getRetentionDurationMs(period: MessageRetentionPeriod): number {
  const match = MESSAGE_RETENTION_OPTIONS.find((opt) => opt.id === period);
  const days = match ? match.days : 30;
  return days * 24 * 60 * 60 * 1000;
}

export function getMessageRetentionLabel(period: MessageRetentionPeriod): string {
  return (
    MESSAGE_RETENTION_OPTIONS.find((opt) => opt.id === period)?.label ??
    'Every month'
  );
}

export function loadUserMessageRetention(userId: string): MessageRetentionPeriod {
  if (!userId) return DEFAULT_MESSAGE_RETENTION;
  try {
    const raw = localStorage.getItem(`${RETENTION_PREFIX}${userId}`);
    if (
      raw === '1_day' ||
      raw === '1_week' ||
      raw === '1_month' ||
      raw === '6_months' ||
      raw === '1_year'
    ) {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_MESSAGE_RETENTION;
}

export function saveUserMessageRetention(
  userId: string,
  period: MessageRetentionPeriod
): void {
  if (!userId) return;
  try {
    localStorage.setItem(`${RETENTION_PREFIX}${userId}`, period);
  } catch {
    // Ignore storage write errors
  }
}

export function formatRelativeMessageTime(sentAtIso?: string): string {
  return formatRelativeTimePk(sentAtIso);
}

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

function isMessageFresh(msg: CommunityMessage, cutoffMs: number): boolean {
  if (!msg.sentAt) return true;
  const ts = Date.parse(msg.sentAt);
  if (!Number.isFinite(ts)) return true;
  return ts >= cutoffMs;
}

function normalizeMessage(msg: CommunityMessage): CommunityMessage {
  const sentAt = msg.sentAt || new Date().toISOString();
  return {
    ...msg,
    sentAt,
    timeAgo: formatRelativeMessageTime(sentAt),
  };
}

export function loadUserCommunityMessages(
  userId: string,
  retention: MessageRetentionPeriod = DEFAULT_MESSAGE_RETENTION
): Record<string, CommunityMessage[]> {
  if (!userId) return {};
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};

    const cutoffMs = Date.now() - getRetentionDurationMs(retention);
    const cleaned: Record<string, CommunityMessage[]> = {};
    let prunedAny = false;

    for (const [communityId, list] of Object.entries(
      parsed as Record<string, unknown>
    )) {
      if (!Array.isArray(list)) {
        prunedAny = true;
        continue;
      }
      const nextList: CommunityMessage[] = [];
      for (const item of list) {
        if (
          item &&
          typeof item === 'object' &&
          typeof (item as CommunityMessage).id === 'string' &&
          typeof (item as CommunityMessage).text === 'string'
        ) {
          const msg = item as CommunityMessage;
          if (isMessageFresh(msg, cutoffMs)) {
            nextList.push(normalizeMessage(msg));
          } else {
            prunedAny = true;
          }
        } else {
          prunedAny = true;
        }
      }
      if (nextList.length > 0) {
        cleaned[communityId] = nextList;
      }
    }

    if (prunedAny) {
      saveAllUserCommunityMessages(userId, cleaned);
    }

    return cleaned;
  } catch {
    return {};
  }
}

export function saveAllUserCommunityMessages(
  userId: string,
  byCommunity: Record<string, CommunityMessage[]>
): void {
  if (!userId) return;
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(byCommunity));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function appendUserCommunityMessage(
  userId: string,
  communityId: string,
  message: CommunityMessage,
  retention: MessageRetentionPeriod = DEFAULT_MESSAGE_RETENTION
): CommunityMessage[] {
  if (!userId || !communityId) return [normalizeMessage(message)];
  const current = loadUserCommunityMessages(userId, retention);
  const existingList = current[communityId] ?? [];
  const normalized = normalizeMessage(message);
  if (existingList.some((m) => m.id === normalized.id)) {
    return existingList;
  }
  const nextList = [...existingList, normalized];
  current[communityId] = nextList;
  saveAllUserCommunityMessages(userId, current);
  return nextList;
}

export function deleteUserCommunityMessage(
  userId: string,
  communityId: string,
  messageId: string,
  retention: MessageRetentionPeriod = DEFAULT_MESSAGE_RETENTION
): CommunityMessage[] {
  if (!userId || !communityId || !messageId) return [];
  const current = loadUserCommunityMessages(userId, retention);
  const existingList = current[communityId] ?? [];
  const nextList = existingList.filter((m) => m.id !== messageId);
  if (nextList.length === 0) {
    delete current[communityId];
  } else {
    current[communityId] = nextList;
  }
  saveAllUserCommunityMessages(userId, current);
  return nextList;
}

export function editUserCommunityMessage(
  userId: string,
  communityId: string,
  messageId: string,
  nextText: string,
  editedAt: string,
  retention: MessageRetentionPeriod = DEFAULT_MESSAGE_RETENTION
): CommunityMessage[] {
  if (!userId || !communityId || !messageId) return [];
  const current = loadUserCommunityMessages(userId, retention);
  const existingList = current[communityId] ?? [];
  const nextList = existingList.map((m) =>
    m.id === messageId ? {...m, text: nextText, editedAt} : m
  );
  current[communityId] = nextList;
  saveAllUserCommunityMessages(userId, current);
  return nextList;
}

export function pruneUserCommunityMessages(
  userId: string,
  retention: MessageRetentionPeriod
): Record<string, CommunityMessage[]> {
  return loadUserCommunityMessages(userId, retention);
}

export function removeCommunityLocalMessages(
  userId: string,
  communityId: string
): void {
  if (!userId || !communityId) return;
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CommunityMessage[]>;
    if (!parsed || typeof parsed !== 'object') return;
    if (communityId in parsed) {
      delete parsed[communityId];
      saveAllUserCommunityMessages(userId, parsed);
    }
  } catch {
    // Ignore errors
  }
}

export function clearUserCommunityMessages(userId: string): void {
  if (!userId) return;
  try {
    localStorage.removeItem(getStorageKey(userId));
  } catch {
    // Ignore errors
  }
}

const READ_STATE_PREFIX = 'kevord_community_read_v1_';
const MAX_STORED_READ_IDS = 2500;

export interface CommunityReadState {
  lastReadAt?: string;
  readIds: string[];
}

function getReadStateKey(userId: string): string {
  return `${READ_STATE_PREFIX}${userId}`;
}

export function loadUserCommunityReadState(
  userId: string
): Record<string, CommunityReadState> {
  if (!userId) return {};
  try {
    const raw = localStorage.getItem(getReadStateKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};

    const result: Record<string, CommunityReadState> = {};
    for (const [communityId, value] of Object.entries(
      parsed as Record<string, unknown>
    )) {
      if (!value || typeof value !== 'object') continue;
      const obj = value as {lastReadAt?: unknown; readIds?: unknown};
      const lastReadAt =
        typeof obj.lastReadAt === 'string' && obj.lastReadAt.trim()
          ? obj.lastReadAt
          : undefined;
      const readIds = Array.isArray(obj.readIds)
        ? obj.readIds.filter((id): id is string => typeof id === 'string')
        : [];
      result[communityId] = {
        lastReadAt,
        readIds: readIds.slice(-MAX_STORED_READ_IDS),
      };
    }
    return result;
  } catch {
    return {};
  }
}

export function saveUserCommunityReadState(
  userId: string,
  stateMap: Record<string, CommunityReadState>
): void {
  if (!userId) return;
  try {
    localStorage.setItem(getReadStateKey(userId), JSON.stringify(stateMap));
  } catch {
    // Ignore storage quota errors
  }
}

export function markCommunityMessagesRead(
  userId: string,
  communityId: string,
  messages: CommunityMessage[],
  currentMap?: Record<string, CommunityReadState>
): Record<string, CommunityReadState> {
  const baseMap = currentMap ?? loadUserCommunityReadState(userId);
  if (!userId || !communityId) return baseMap;

  const existing = baseMap[communityId];
  let latestTs = existing?.lastReadAt ? Date.parse(existing.lastReadAt) : 0;
  if (!Number.isFinite(latestTs)) latestTs = 0;

  const mergedIds: string[] = existing?.readIds ? [...existing.readIds] : [];
  const seen = new Set<string>(mergedIds);

  for (const msg of messages) {
    if (msg.id && !seen.has(msg.id)) {
      seen.add(msg.id);
      mergedIds.push(msg.id);
    }
    if (msg.sentAt) {
      const ts = Date.parse(msg.sentAt);
      if (Number.isFinite(ts) && ts > latestTs) {
        latestTs = ts;
      }
    }
  }

  const nowTs = Date.now();
  const nextLastReadAt =
    latestTs > 0 ? new Date(Math.max(latestTs, nowTs)).toISOString() : undefined;

  const nextMap: Record<string, CommunityReadState> = {
    ...baseMap,
    [communityId]: {
      lastReadAt: nextLastReadAt ?? existing?.lastReadAt,
      readIds: mergedIds.slice(-MAX_STORED_READ_IDS),
    },
  };
  saveUserCommunityReadState(userId, nextMap);
  return nextMap;
}

export function removeCommunityReadState(
  userId: string,
  communityId: string,
  currentMap?: Record<string, CommunityReadState>
): Record<string, CommunityReadState> {
  const baseMap = currentMap ?? loadUserCommunityReadState(userId);
  if (!userId || !communityId || !(communityId in baseMap)) return baseMap;
  const nextMap = {...baseMap};
  delete nextMap[communityId];
  saveUserCommunityReadState(userId, nextMap);
  return nextMap;
}

export function countUnreadCommunityMessages(
  messages: CommunityMessage[],
  currentUserId: string,
  readState?: CommunityReadState
): number {
  if (!messages || messages.length === 0) return 0;
  const readSet = new Set<string>(readState?.readIds ?? []);
  const lastReadTs = readState?.lastReadAt ? Date.parse(readState.lastReadAt) : NaN;
  const hasLastReadTs = Number.isFinite(lastReadTs);

  let unread = 0;
  for (const msg of messages) {
    // Only count messages sent by other people, never my own
    if (currentUserId && msg.senderId === currentUserId) continue;
    if (readSet.has(msg.id)) continue;
    if (hasLastReadTs && msg.sentAt) {
      const msgTs = Date.parse(msg.sentAt);
      if (Number.isFinite(msgTs) && msgTs <= lastReadTs) continue;
    }
    unread += 1;
  }
  return unread;
}

function readDeletedIdsStore(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(DELETED_IDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string[]> = {};
    for (const [communityId, ids] of Object.entries(
      parsed as Record<string, unknown>
    )) {
      if (Array.isArray(ids)) {
        out[communityId] = ids
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .slice(-MAX_DELETED_IDS_PER_COMMUNITY);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeDeletedIdsStore(store: Record<string, string[]>): void {
  try {
    localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadDeletedCommunityMessageIds(communityId: string): Set<string> {
  if (!communityId) return new Set();
  const store = readDeletedIdsStore();
  return new Set(store[communityId] ?? []);
}

export function recordDeletedCommunityMessageId(
  communityId: string,
  messageId: string
): void {
  if (!communityId || !messageId) return;
  const store = readDeletedIdsStore();
  const existing = store[communityId] ?? [];
  if (existing.includes(messageId)) return;
  store[communityId] = [...existing, messageId].slice(-MAX_DELETED_IDS_PER_COMMUNITY);
  writeDeletedIdsStore(store);
}

export function isCommunityMessageDeleted(
  communityId: string,
  messageId: string
): boolean {
  if (!communityId || !messageId) return false;
  return loadDeletedCommunityMessageIds(communityId).has(messageId);
}

export function pruneDeletedCommunityMessages(
  userId: string,
  communityId: string,
  deletedIds: string[],
  retention: MessageRetentionPeriod = DEFAULT_MESSAGE_RETENTION
): CommunityMessage[] {
  if (!communityId) return [];
  const store = readDeletedIdsStore();
  const mergedSet = new Set<string>(store[communityId] ?? []);
  let changedTombstones = false;
  for (const id of deletedIds) {
    if (typeof id === 'string' && id.trim() && !mergedSet.has(id)) {
      mergedSet.add(id);
      changedTombstones = true;
    }
  }
  if (changedTombstones) {
    store[communityId] = Array.from(mergedSet).slice(-MAX_DELETED_IDS_PER_COMMUNITY);
    writeDeletedIdsStore(store);
  }
  if (!userId) return [];
  const current = loadUserCommunityMessages(userId, retention);
  const existingList = current[communityId] ?? [];
  const nextList = existingList.filter((m) => !mergedSet.has(m.id));
  if (nextList.length !== existingList.length) {
    if (nextList.length === 0) {
      delete current[communityId];
    } else {
      current[communityId] = nextList;
    }
    saveAllUserCommunityMessages(userId, current);
  }
  return nextList;
}
