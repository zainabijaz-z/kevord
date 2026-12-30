import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {Router, type Request, type Response} from 'express';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {isOfficialOwnerEmail} from '../lib/ownerAccess.ts';
import {formatRelativeTimePk} from '../lib/pakistanLocale.ts';
import {removeStorageFilesByUrls} from '../lib/storageCleanup.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

const allowMessageDeletionFallback = new Map<string, boolean>();
const DELETED_MSGS_STORE_PATH = path.join(
  os.tmpdir(),
  'kevord-community-deleted-msgs.json'
);
const MAX_DELETED_IDS_PER_COMMUNITY = 1000;

const messageSendersMap = new Map<string, {communityId: string; senderId: string}>();
let deletedMsgsCache: Record<string, string[]> | null = null;

function readDeletedMsgsStore(): Record<string, string[]> {
  if (deletedMsgsCache) return deletedMsgsCache;
  try {
    if (fs.existsSync(DELETED_MSGS_STORE_PATH)) {
      const raw = fs.readFileSync(DELETED_MSGS_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        deletedMsgsCache = parsed as Record<string, string[]>;
        return deletedMsgsCache;
      }
    }
  } catch {
    // start fresh
  }
  deletedMsgsCache = {};
  return deletedMsgsCache;
}

function writeDeletedMsgsStore(data: Record<string, string[]>): void {
  deletedMsgsCache = data;
  try {
    fs.writeFileSync(DELETED_MSGS_STORE_PATH, JSON.stringify(data), 'utf8');
  } catch {
    // keep in-memory cache authoritative for this process
  }
}

function getDeletedMessageIds(communityId: string): string[] {
  const store = readDeletedMsgsStore();
  return Array.isArray(store[communityId]) ? store[communityId] : [];
}

function recordDeletedMessageId(communityId: string, messageId: string): void {
  const store = readDeletedMsgsStore();
  const current = Array.isArray(store[communityId]) ? store[communityId] : [];
  if (current.includes(messageId)) return;
  const next = [...current, messageId].slice(-MAX_DELETED_IDS_PER_COMMUNITY);
  store[communityId] = next;
  writeDeletedMsgsStore(store);
}

function clearDeletedMessagesForCommunity(communityId: string): void {
  const store = readDeletedMsgsStore();
  if (communityId in store) {
    delete store[communityId];
    writeDeletedMsgsStore(store);
  }
}

function isMissingColumnError(
  err: {code?: string; message?: string} | null | undefined,
  column: string
): boolean {
  if (!err) return false;
  if (err.code === '42703' || err.code === 'PGRST204') return true;
  return String(err.message ?? '').toLowerCase().includes(column.toLowerCase());
}

function resolveAllowMessageDeletion(row: {
  id: string;
  allow_message_deletion?: boolean | null;
}): boolean {
  if (typeof row.allow_message_deletion === 'boolean') {
    return row.allow_message_deletion;
  }
  return allowMessageDeletionFallback.get(row.id) ?? true;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_DATA_IMAGE_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
  'data:image/gif;base64,',
];
const MAX_IMAGE_URL_LENGTH = 3_500_000;
const MAX_REPORTS_LOG = 1000;
const communityReportsLog: Array<{
  reportId: string;
  communityId: string;
  reporterId: string;
  reason: string;
  details: string | null;
  createdAt: string;
}> = [];

function formatRelativeTime(isoDate: string): string {
  return formatRelativeTimePk(isoDate);
}

function isSafeImageUrl(url: string | undefined): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_IMAGE_URL_LENGTH) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }
  const lower = trimmed.toLowerCase();
  return ALLOWED_DATA_IMAGE_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function computeInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'CM'
  );
}

async function getCallerRole(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  userId: string
): Promise<{isOwner: boolean; isAdmin: boolean; hasModAccess: boolean}> {
  const {data} = await admin
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  const row = data as {
    email?: string | null;
    is_owner?: boolean;
    is_manager?: boolean;
    is_admin?: boolean;
  } | null;
  const isOwner = Boolean(
    row?.is_owner || row?.is_manager || isOfficialOwnerEmail(row?.email)
  );
  const isAdmin = Boolean(row?.is_admin);
  return {isOwner, isAdmin, hasModAccess: isOwner || isAdmin};
}

async function buildCommunityPayload(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  communityIds?: string[]
) {
  let query = admin
    .from('communities')
    .select('*')
    .order('created_at', {ascending: false});

  if (communityIds && communityIds.length > 0) {
    query = query.in('id', communityIds);
  }

  const {data: communityRows, error} = await query;
  if (error) throw new Error('Failed to load communities.');

  const rows = communityRows ?? [];
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const {data: memberRows} = await admin
    .from('community_members')
    .select('community_id, user_id, role, joined_at')
    .in('community_id', ids)
    .order('joined_at', {ascending: true});

  const profileIds = new Set<string>();
  for (const c of rows) profileIds.add(c.owner_id);
  for (const m of memberRows ?? []) profileIds.add(m.user_id);

  const profileMap = new Map<
    string,
    {id: string; full_name: string; initials: string; headline: string}
  >();

  if (profileIds.size > 0) {
    const {data: profiles} = await admin
      .from('profiles')
      .select('id, full_name, initials, headline')
      .in('id', Array.from(profileIds));

    for (const p of profiles ?? []) {
      profileMap.set(p.id, p);
    }
  }

  return rows.map((c) => {
    const ownerProfile = profileMap.get(c.owner_id);
    const membersForGroup = (memberRows ?? [])
      .filter((m) => m.community_id === c.id)
      .map((m) => {
        const p = profileMap.get(m.user_id);
        return {
          id: m.user_id,
          name: p?.full_name ?? 'Member',
          initials: p?.initials ?? 'M',
          role: p?.headline?.split('|')[0]?.trim() || m.role || 'Member',
        };
      });

    if (!membersForGroup.some((m) => m.id === c.owner_id)) {
      membersForGroup.unshift({
        id: c.owner_id,
        name: ownerProfile?.full_name ?? 'Member',
        initials: ownerProfile?.initials ?? 'M',
        role: ownerProfile?.headline?.split('|')[0]?.trim() || 'Owner',
      });
    }

    return {
      id: c.id,
      initials: c.initials,
      name: c.name,
      category: c.category,
      ownerId: c.owner_id,
      ownerName: ownerProfile?.full_name ?? 'Member',
      avatarUrl: c.avatar_url ?? undefined,
      bannerUrl: c.banner_url ?? undefined,
      shadeVariant: ((c.shade_variant ?? 0) % 3) as 0 | 1 | 2,
      inviteOnly: Boolean(c.invite_only),
      allowMessageDeletion: resolveAllowMessageDeletion(
        c as {id: string; allow_message_deletion?: boolean | null}
      ),
      membersCount: `${membersForGroup.length} ${membersForGroup.length === 1 ? 'member' : 'members'}`,
      creatorLabel: c.category,
      description: c.description,
      members: membersForGroup,
      // Chat messages are stored on each member's device, not in the database
      messages: [],
      deletedMessageIds: getDeletedMessageIds(c.id),
    };
  });
}

export function createCommunitiesRouter(): Router {
  const router = Router();

  const requireAuth = async (req: Request, res: Response) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return null;
    }
    return user;
  };

  // GET /api/communities
  router.get('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    try {
      const [all, callerRole] = await Promise.all([
        buildCommunityPayload(admin),
        getCallerRole(admin, user.id),
      ]);
      const communities = all.map((g) => {
        const isMember =
          callerRole.hasModAccess ||
          g.ownerId === user.id ||
          g.members.some((m) => m.id === user.id);
        return isMember ? g : {...g, messages: []};
      });
      res.json({communities});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load communities.',
      });
    }
  });

  // POST /api/communities
  router.post('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const name = String(req.body?.name ?? '').trim();
    const rawCategory = String(req.body?.category ?? 'General').trim();
    const category = rawCategory ? rawCategory.slice(0, 40) : 'General';
    const description =
      String(req.body?.description ?? '').trim() ||
      'Community workspace for focused collaboration.';
    const inviteOnly = Boolean(req.body?.inviteOnly);
    const avatarUrl = isSafeImageUrl(req.body?.avatarUrl)
      ? req.body.avatarUrl.trim()
      : null;
    const bannerUrl = isSafeImageUrl(req.body?.bannerUrl)
      ? req.body.bannerUrl.trim()
      : null;

    if (name.length < 2 || name.length > 80) {
      res
        .status(400)
        .json({error: 'Community name must be between 2 and 80 characters.'});
      return;
    }
    if (description.length > 1000) {
      res
        .status(400)
        .json({error: 'Community description must be 1000 characters or fewer.'});
      return;
    }

    const {count} = await admin
      .from('communities')
      .select('id', {count: 'exact', head: true});
    const shadeVariant = (count ?? 0) % 3;

    const {data: inserted, error: insertError} = await admin
      .from('communities')
      .insert({
        owner_id: user.id,
        name,
        initials: computeInitials(name),
        category,
        description,
        avatar_url: avatarUrl,
        banner_url: bannerUrl,
        shade_variant: shadeVariant,
        invite_only: inviteOnly,
      })
      .select('*')
      .single();

    if (insertError || !inserted) {
      res.status(500).json({error: 'Failed to create community.'});
      return;
    }

    const initialMemberIds: string[] = Array.isArray(req.body?.initialMemberIds)
      ? req.body.initialMemberIds
          .map((id: unknown) => String(id ?? '').trim())
          .filter((id: string) => UUID_REGEX.test(id) && id !== user.id)
      : [];

    const uniqueExtraIds = Array.from(new Set(initialMemberIds));
    const memberInserts = [
      {community_id: inserted.id, user_id: user.id, role: 'owner'},
      ...uniqueExtraIds.map((uid) => ({
        community_id: inserted.id,
        user_id: uid,
        role: 'member',
      })),
    ];

    await admin
      .from('community_members')
      .upsert(memberInserts, {onConflict: 'community_id,user_id'});

    if (uniqueExtraIds.length > 0) {
      const {data: ownerProfile} = await admin
        .from('profiles')
        .select('full_name')
        .eq('id', user.id)
        .maybeSingle();
      const ownerName = ownerProfile?.full_name ?? 'A community owner';
      await admin.from('notifications').insert(
        uniqueExtraIds.map((uid) => ({
          user_id: uid,
          actor_id: user.id,
          title: `${ownerName} added you to ${name}`,
          target_tab: 'community',
        }))
      );
    }

    try {
      const [created] = await buildCommunityPayload(admin, [inserted.id]);
      broadcastLiveEvent('communities');
      res.status(201).json({community: created});
    } catch {
      res.status(500).json({error: 'Community created, but failed to reload.'});
    }
  });

  // POST /api/communities/:id/join
  router.post('/:id/join', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const communityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(communityId)) {
      res.status(400).json({error: 'Invalid community ID.'});
      return;
    }

    const [{data: community}, callerRole] = await Promise.all([
      admin
        .from('communities')
        .select('id, owner_id, name, invite_only')
        .eq('id', communityId)
        .maybeSingle(),
      getCallerRole(admin, user.id),
    ]);

    if (!community) {
      res.status(404).json({error: 'Community not found.'});
      return;
    }
    if (
      community.invite_only &&
      community.owner_id !== user.id &&
      !callerRole.hasModAccess
    ) {
      res.status(403).json({error: 'This community is invite-only.'});
      return;
    }

    const {error: joinError} = await admin.from('community_members').upsert(
      {
        community_id: communityId,
        user_id: user.id,
        role: community.owner_id === user.id ? 'owner' : 'member',
      },
      {onConflict: 'community_id,user_id'}
    );

    if (joinError) {
      res.status(500).json({error: 'Failed to join community.'});
      return;
    }

    if (community.owner_id !== user.id) {
      const {data: actor} = await admin
        .from('profiles')
        .select('full_name')
        .eq('id', user.id)
        .maybeSingle();
      await admin.from('notifications').insert({
        user_id: community.owner_id,
        actor_id: user.id,
        title: `${actor?.full_name ?? 'A member'} joined ${community.name}`,
        target_tab: 'community',
      });
    }

    try {
      const [updated] = await buildCommunityPayload(admin, [communityId]);
      broadcastLiveEvent('communities');
      res.json({community: updated});
    } catch {
      res.status(500).json({error: 'Joined community, but failed to reload.'});
    }
  });

  // POST /api/communities/:id/leave
  router.post('/:id/leave', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const communityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(communityId)) {
      res.status(400).json({error: 'Invalid community ID.'});
      return;
    }

    const {data: community} = await admin
      .from('communities')
      .select('id, owner_id')
      .eq('id', communityId)
      .maybeSingle();

    if (!community) {
      res.status(404).json({error: 'Community not found.'});
      return;
    }
    if (community.owner_id === user.id) {
      res
        .status(400)
        .json({error: 'Community owners cannot leave their own community.'});
      return;
    }

    await admin
      .from('community_members')
      .delete()
      .eq('community_id', communityId)
      .eq('user_id', user.id);

    try {
      const [updated] = await buildCommunityPayload(admin, [communityId]);
      broadcastLiveEvent('communities');
      res.json({community: updated ? {...updated, messages: []} : null});
    } catch {
      res.status(500).json({error: 'Left community, but failed to reload.'});
    }
  });

  // POST /api/communities/:id/messages
  router.post('/:id/messages', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const communityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(communityId)) {
      res.status(400).json({error: 'Invalid community ID.'});
      return;
    }

    const text = String(req.body?.text ?? '').trim();
    if (!text || text.length > 2000) {
      res
        .status(400)
        .json({error: 'Message must be between 1 and 2000 characters.'});
      return;
    }

    const [{data: community}, {data: membership}, callerRole] =
      await Promise.all([
        admin
          .from('communities')
          .select('id, owner_id')
          .eq('id', communityId)
          .maybeSingle(),
        admin
          .from('community_members')
          .select('user_id')
          .eq('community_id', communityId)
          .eq('user_id', user.id)
          .maybeSingle(),
        getCallerRole(admin, user.id),
      ]);

    if (!community) {
      res.status(404).json({error: 'Community not found.'});
      return;
    }
    if (community.owner_id !== user.id && !membership && !callerRole.hasModAccess) {
      res
        .status(403)
        .json({error: 'Join this community before sending messages.'});
      return;
    }

    // Messages are NOT stored in the database; validate membership & return ephemeral payload for local storage + broadcast
    const {data: senderProfile} = await admin
      .from('profiles')
      .select('full_name, initials')
      .eq('id', user.id)
      .maybeSingle();

    const sentAt = new Date().toISOString();
    const messagePayload = {
      id: crypto.randomUUID(),
      senderId: user.id,
      senderName: senderProfile?.full_name ?? 'Member',
      senderInitials: senderProfile?.initials ?? 'M',
      text,
      timeAgo: 'Just now',
      sentAt,
    };
    messageSendersMap.set(messagePayload.id, {
      communityId,
      senderId: user.id,
    });
    if (messageSendersMap.size > 5000) {
      const oldestKey = messageSendersMap.keys().next().value;
      if (oldestKey) messageSendersMap.delete(oldestKey);
    }
    broadcastLiveEvent('community_message', {
      communityId: req.params.id,
      message: messagePayload,
    });
    res.status(201).json({
      message: messagePayload,
    });
  });

  // PATCH /api/communities/:id/messages/:messageId
  router.patch('/:id/messages/:messageId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const communityId = String(req.params.id ?? '').trim();
    const messageId = String(req.params.messageId ?? '').trim();
    const text = String(req.body?.text ?? '').trim().slice(0, 2000);
    if (!UUID_REGEX.test(communityId)) {
      res.status(400).json({error: 'Invalid community ID.'});
      return;
    }
    if (!messageId || messageId.length > 120) {
      res.status(400).json({error: 'Invalid message ID.'});
      return;
    }
    if (!text) {
      res.status(400).json({error: 'Message text cannot be empty.'});
      return;
    }

    const [{data: community}, {data: membership}, callerRole] =
      await Promise.all([
        admin.from('communities').select('id, owner_id').eq('id', communityId).maybeSingle(),
        admin
          .from('community_members')
          .select('user_id')
          .eq('community_id', communityId)
          .eq('user_id', user.id)
          .maybeSingle(),
        getCallerRole(admin, user.id),
      ]);

    if (!community) {
      res.status(404).json({error: 'Community not found.'});
      return;
    }
    if (
      community.owner_id !== user.id &&
      !membership &&
      !callerRole.hasModAccess
    ) {
      res.status(403).json({error: 'Only community members can edit messages.'});
      return;
    }

    const recorded = messageSendersMap.get(messageId);
    if (
      recorded &&
      recorded.communityId === communityId &&
      recorded.senderId !== user.id
    ) {
      res.status(403).json({error: 'You can only edit your own messages.'});
      return;
    }

    const editedAt = new Date().toISOString();
    broadcastLiveEvent('community_message_edited', {
      communityId,
      messageId,
      message: {id: messageId, text, editedAt},
    });
    res.json({ok: true, communityId, messageId, text, editedAt});
  });

  // DELETE /api/communities/:id/messages/:messageId
  router.delete('/:id/messages/:messageId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const communityId = String(req.params.id ?? '').trim();
    const messageId = String(req.params.messageId ?? '').trim();
    if (!UUID_REGEX.test(communityId)) {
      res.status(400).json({error: 'Invalid community ID.'});
      return;
    }
    if (!messageId || messageId.length > 120) {
      res.status(400).json({error: 'Invalid message ID.'});
      return;
    }

    const [{data: community}, {data: membership}, callerRole] =
      await Promise.all([
        admin
          .from('communities')
          .select('*')
          .eq('id', communityId)
          .maybeSingle(),
        admin
          .from('community_members')
          .select('user_id')
          .eq('community_id', communityId)
          .eq('user_id', user.id)
          .maybeSingle(),
        getCallerRole(admin, user.id),
      ]);

    if (!community) {
      res.status(404).json({error: 'Community not found.'});
      return;
    }
    if (
      community.owner_id !== user.id &&
      !membership &&
      !callerRole.hasModAccess
    ) {
      res
        .status(403)
        .json({error: 'Only community members can delete messages.'});
      return;
    }
    const canDelete = resolveAllowMessageDeletion(
      community as {id: string; allow_message_deletion?: boolean | null}
    );
    if (!canDelete) {
      res
        .status(403)
        .json({error: 'Message deletion is disabled in this community.'});
      return;
    }

    const recorded = messageSendersMap.get(messageId);
    if (
      recorded &&
      recorded.communityId === communityId &&
      recorded.senderId !== user.id &&
      community.owner_id !== user.id &&
      !callerRole.hasModAccess
    ) {
      res
        .status(403)
        .json({error: 'You can only delete your own messages unless you manage this community.'});
      return;
    }

    recordDeletedMessageId(communityId, messageId);
    messageSendersMap.delete(messageId);

    broadcastLiveEvent('community_message_deleted', {
      communityId,
      messageId,
      deletedBy: user.id,
    });
    res.json({ok: true, communityId, messageId});
  });

  // POST /api/communities/:id/members
  router.post('/:id/members', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const communityId = String(req.params.id ?? '').trim();
    const memberId = String(req.body?.memberId ?? '').trim();
    if (!UUID_REGEX.test(communityId) || !UUID_REGEX.test(memberId)) {
      res.status(400).json({error: 'Invalid community or member ID.'});
      return;
    }

    const [{data: community}, callerRole] = await Promise.all([
      admin
        .from('communities')
        .select('id, owner_id, name')
        .eq('id', communityId)
        .maybeSingle(),
      getCallerRole(admin, user.id),
    ]);

    if (!community) {
      res.status(404).json({error: 'Community not found.'});
      return;
    }
    if (community.owner_id !== user.id && !callerRole.hasModAccess) {
      res.status(403).json({error: 'Only the community owner can add members.'});
      return;
    }

    const {error: upsertError} = await admin.from('community_members').upsert(
      {
        community_id: communityId,
        user_id: memberId,
        role: 'member',
      },
      {onConflict: 'community_id,user_id'}
    );

    if (upsertError) {
      res.status(500).json({error: 'Failed to add member.'});
      return;
    }

    if (memberId !== user.id) {
      const {data: ownerProfile} = await admin
        .from('profiles')
        .select('full_name')
        .eq('id', user.id)
        .maybeSingle();
      await admin.from('notifications').insert({
        user_id: memberId,
        actor_id: user.id,
        title: `${ownerProfile?.full_name ?? 'Owner'} added you to ${community.name}`,
        target_tab: 'community',
      });
    }

    try {
      const [updated] = await buildCommunityPayload(admin, [communityId]);
      broadcastLiveEvent('communities');
      res.json({community: updated});
    } catch {
      res.status(500).json({error: 'Member added, but failed to reload.'});
    }
  });

  // DELETE /api/communities/:id/members/:memberId
  router.delete('/:id/members/:memberId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const communityId = String(req.params.id ?? '').trim();
    const memberId = String(req.params.memberId ?? '').trim();
    if (!UUID_REGEX.test(communityId) || !UUID_REGEX.test(memberId)) {
      res.status(400).json({error: 'Invalid community or member ID.'});
      return;
    }

    const [{data: community}, callerRole] = await Promise.all([
      admin
        .from('communities')
        .select('id, owner_id')
        .eq('id', communityId)
        .maybeSingle(),
      getCallerRole(admin, user.id),
    ]);

    if (!community) {
      res.status(404).json({error: 'Community not found.'});
      return;
    }
    if (community.owner_id !== user.id && !callerRole.hasModAccess) {
      res
        .status(403)
        .json({error: 'Only the community owner can remove members.'});
      return;
    }
    if (memberId === community.owner_id) {
      res.status(400).json({error: 'Cannot remove the community owner.'});
      return;
    }

    await admin
      .from('community_members')
      .delete()
      .eq('community_id', communityId)
      .eq('user_id', memberId);

    try {
      const [updated] = await buildCommunityPayload(admin, [communityId]);
      broadcastLiveEvent('communities');
      res.json({community: updated});
    } catch {
      res.status(500).json({error: 'Member removed, but failed to reload.'});
    }
  });

  // PATCH /api/communities/:id
  router.patch('/:id', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const communityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(communityId)) {
      res.status(400).json({error: 'Invalid community ID.'});
      return;
    }

    const [{data: existing}, callerRole] = await Promise.all([
      admin.from('communities').select('*').eq('id', communityId).maybeSingle(),
      getCallerRole(admin, user.id),
    ]);

    if (!existing) {
      res.status(404).json({error: 'Community not found.'});
      return;
    }
    if (existing.owner_id !== user.id && !callerRole.hasModAccess) {
      res
        .status(403)
        .json({error: 'Only the community owner can update settings.'});
      return;
    }

    const updates: Record<string, unknown> = {};
    if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
      const nextName = req.body.name.trim().slice(0, 80);
      updates.name = nextName;
      updates.initials = computeInitials(nextName);
    }
    if (typeof req.body?.category === 'string' && req.body.category.trim().length > 0) {
      updates.category = req.body.category.trim().slice(0, 40);
    }
    if (typeof req.body?.description === 'string') {
      updates.description = req.body.description.trim().slice(0, 1000);
    }
    if (typeof req.body?.inviteOnly === 'boolean') {
      updates.invite_only = req.body.inviteOnly;
    }
    let nextAllowMessageDeletion: boolean | undefined;
    if (typeof req.body?.allowMessageDeletion === 'boolean') {
      nextAllowMessageDeletion = req.body.allowMessageDeletion;
      updates.allow_message_deletion = nextAllowMessageDeletion;
    }
    if (req.body?.avatarUrl !== undefined) {
      updates.avatar_url = isSafeImageUrl(req.body.avatarUrl)
        ? req.body.avatarUrl.trim()
        : null;
    }
    if (req.body?.bannerUrl !== undefined) {
      updates.banner_url = isSafeImageUrl(req.body.bannerUrl)
        ? req.body.bannerUrl.trim()
        : null;
    }
    const requestedOwnerId =
      typeof req.body?.ownerId === 'string' ? req.body.ownerId.trim() : '';
    if (requestedOwnerId && requestedOwnerId !== existing.owner_id) {
      if (!callerRole.isOwner) {
        res
          .status(403)
          .json({error: 'Only Account Owners can transfer community ownership.'});
        return;
      }
      if (!UUID_REGEX.test(requestedOwnerId)) {
        res.status(400).json({error: 'Invalid community owner ID.'});
        return;
      }
      const {data: nextOwnerRow} = await admin
        .from('profiles')
        .select('id')
        .eq('id', requestedOwnerId)
        .maybeSingle();
      if (!nextOwnerRow) {
        res.status(404).json({error: 'Selected owner user not found.'});
        return;
      }
      updates.owner_id = requestedOwnerId;
      await Promise.all([
        admin
          .from('community_members')
          .update({role: 'member'})
          .eq('community_id', communityId)
          .eq('user_id', existing.owner_id),
        admin.from('community_members').upsert(
          {
            community_id: communityId,
            user_id: requestedOwnerId,
            role: 'owner',
          },
          {onConflict: 'community_id,user_id'}
        ),
      ]);
    }

    if (Object.keys(updates).length > 0) {
      const {error: updateError} = await admin
        .from('communities')
        .update(updates)
        .eq('id', communityId);
      if (updateError) {
        if (
          nextAllowMessageDeletion !== undefined &&
          isMissingColumnError(updateError, 'allow_message_deletion')
        ) {
          allowMessageDeletionFallback.set(
            communityId,
            nextAllowMessageDeletion
          );
          delete updates.allow_message_deletion;
          if (Object.keys(updates).length > 0) {
            const {error: retryError} = await admin
              .from('communities')
              .update(updates)
              .eq('id', communityId);
            if (retryError) {
              res
                .status(500)
                .json({error: 'Failed to update community settings.'});
              return;
            }
          }
        } else {
          res.status(500).json({error: 'Failed to update community settings.'});
          return;
        }
      } else if (nextAllowMessageDeletion !== undefined) {
        allowMessageDeletionFallback.set(communityId, nextAllowMessageDeletion);
      }
    }

    const removedUrls: Array<string | null | undefined> = [];
    if (
      updates.avatar_url !== undefined &&
      existing.avatar_url &&
      updates.avatar_url !== existing.avatar_url
    ) {
      removedUrls.push(existing.avatar_url);
    }
    if (
      updates.banner_url !== undefined &&
      existing.banner_url &&
      updates.banner_url !== existing.banner_url
    ) {
      removedUrls.push(existing.banner_url);
    }
    if (removedUrls.length > 0) {
      await removeStorageFilesByUrls(admin, removedUrls);
    }

    try {
      const [updated] = await buildCommunityPayload(admin, [communityId]);
      broadcastLiveEvent('communities');
      res.json({community: updated});
    } catch {
      res.status(500).json({error: 'Community updated, but failed to reload.'});
    }
  });

  // DELETE /api/communities/:id
  router.delete('/:id', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const communityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(communityId)) {
      res.status(400).json({error: 'Invalid community ID.'});
      return;
    }

    const [{data: existing}, callerRole] = await Promise.all([
      admin
        .from('communities')
        .select('id, owner_id, avatar_url, banner_url')
        .eq('id', communityId)
        .maybeSingle(),
      getCallerRole(admin, user.id),
    ]);

    if (!existing) {
      res.status(404).json({error: 'Community not found.'});
      return;
    }
    if (existing.owner_id !== user.id && !callerRole.hasModAccess) {
      res
        .status(403)
        .json({error: 'Only the community owner can delete this community.'});
      return;
    }
    if (existing.owner_id !== user.id && !callerRole.isOwner) {
      const ownerRole = await getCallerRole(admin, existing.owner_id);
      if (ownerRole.isOwner) {
        res
          .status(403)
          .json({error: 'Only an Account Owner can delete an Owner community.'});
        return;
      }
    }

    const {error} = await admin
      .from('communities')
      .delete()
      .eq('id', communityId);

    if (error) {
      res.status(500).json({error: 'Failed to delete community.'});
      return;
    }

    allowMessageDeletionFallback.delete(communityId);
    clearDeletedMessagesForCommunity(communityId);
    await removeStorageFilesByUrls(admin, [
      existing.avatar_url,
      existing.banner_url,
    ]);

    broadcastLiveEvent('communities');
    res.json({deletedId: communityId});
  });

  // POST /api/communities/:id/report
  router.post('/:id/report', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const communityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(communityId)) {
      res.status(400).json({error: 'Invalid community ID.'});
      return;
    }

    const reason = String(req.body?.reason ?? '').trim();
    const rawDetails =
      typeof req.body?.details === 'string' ? req.body.details.trim() : '';
    const details = rawDetails ? rawDetails.slice(0, 500) : null;

    if (!reason || reason.length > 120) {
      res
        .status(400)
        .json({error: 'Please provide a valid report reason (1–120 characters).'});
      return;
    }

    const {data: community} = await admin
      .from('communities')
      .select('id')
      .eq('id', communityId)
      .maybeSingle();

    if (!community) {
      res.status(404).json({error: 'Community not found.'});
      return;
    }

    const reportId = crypto.randomUUID();
    communityReportsLog.push({
      reportId,
      communityId,
      reporterId: user.id,
      reason,
      details,
      createdAt: new Date().toISOString(),
    });
    if (communityReportsLog.length > MAX_REPORTS_LOG) {
      communityReportsLog.splice(0, communityReportsLog.length - MAX_REPORTS_LOG);
    }

    res.status(201).json({ok: true, reportId});
  });

  return router;
}
