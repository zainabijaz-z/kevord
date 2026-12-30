import crypto from 'node:crypto';
import {Router, type Request, type Response} from 'express';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {isOfficialOwnerEmail} from '../lib/ownerAccess.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

export type StaffRole = 'owner' | 'admin' | 'support_admin' | 'editor' | null;
export type OfficialSection =
  | 'feed'
  | 'updates'
  | 'news'
  | 'events'
  | 'guidelines'
  | 'rules';
export type SupportStatus = 'new' | 'in_progress' | 'resolved' | 'archived';

export interface SupportAttachment {
  id: string;
  name: string;
  type: string;
  sizeBytes: number;
  url: string;
}

export interface OfficialComment {
  id: string;
  authorId: string;
  authorName: string;
  authorInitials: string;
  authorRole?: string;
  text: string;
  createdAt: string;
}

export interface OfficialPostRecord {
  id: string;
  section: OfficialSection;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  commentsEnabled: boolean;
  pinned: boolean;
  eventDate?: string;
  eventLocation?: string;
  reactions: string[]; // user IDs
  comments: OfficialComment[];
  createdAt: string;
}

export interface SupportMessageRecord {
  id: string;
  ticketId: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'owner' | 'admin' | 'support_admin';
  body: string;
  attachments: SupportAttachment[];
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  userName: string;
  userInitials: string;
  category: string;
  subject: string;
  status: SupportStatus;
  assignedToId?: string;
  assignedToName?: string;
  lastMessagePreview?: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

const VALID_SECTIONS = new Set<OfficialSection>([
  'feed',
  'updates',
  'news',
  'events',
  'guidelines',
  'rules',
]);

function isSameCalendarDay(aIso: string, bIso: string): boolean {
  const a = new Date(aIso);
  const b = new Date(bIso);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

const VALID_STATUSES = new Set<SupportStatus>([
  'new',
  'in_progress',
  'resolved',
  'archived',
]);

const SUPPORT_CATEGORIES = new Set([
  'Account & Access',
  'E-Passport Verification',
  'Marketplace & Orders',
  'Collaboration & Teams',
  'Trust & Safety',
  'Technical Issue',
  'General Inquiry',
]);

const MAX_ATTACHMENT_BYTES = 1_500_000;
const MAX_ATTACHMENTS_PER_MSG = 3;

function sanitizeAttachmentUrl(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s.slice(0, 2048);
  // Allow strictly scoped safe data URLs for small image/pdf uploads
  if (
    /^data:(image\/(png|jpeg|jpg|webp|gif)|application\/pdf|text\/plain);base64,/i.test(
      s
    ) &&
    s.length <= 2_100_000
  ) {
    return s;
  }
  return null;
}

function sanitizeAttachments(raw: unknown): SupportAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: SupportAttachment[] = [];
  for (const item of raw.slice(0, MAX_ATTACHMENTS_PER_MSG)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = sanitizeAttachmentUrl(obj.url);
    if (!url) continue;
    const sizeBytes = Math.max(0, Math.min(MAX_ATTACHMENT_BYTES, Number(obj.sizeBytes) || 0));
    const name = String(obj.name ?? 'attachment').trim().slice(0, 120) || 'attachment';
    const type = String(obj.type ?? 'application/octet-stream').trim().slice(0, 80);
    out.push({
      id: String(obj.id || crypto.randomUUID()),
      name,
      type,
      sizeBytes,
      url,
    });
  }
  return out;
}

function makeInitials(name: string): string {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function isMissingTableError(error: {code?: string; message?: string} | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /official_posts|official_followers|support_tickets|support_messages|staff_role|schema cache|does not exist/i.test(
      error.message ?? ''
    )
  );
}

// Seed baseline official records in memory for preview/unconfigured environments
const memoryOfficialPosts: OfficialPostRecord[] = [
  {
    id: 'off-1',
    section: 'feed',
    title: 'Welcome to the redesigned KEVORD ecosystem',
    body: 'We have unified Learning Space, Marketplace, Collaboration, and our Official Support center under a cleaner, faster interface. Your existing communities, courses, opportunities, E-Passports, and supporter connections remain completely intact.',
    authorId: 'kevord-official',
    authorName: 'KEVORD Official',
    authorRole: 'Owner',
    commentsEnabled: true,
    pinned: true,
    reactions: ['demo-self'],
    comments: [
      {
        id: 'oc-1',
        authorId: 'sup-7',
        authorName: 'Nadia Brooks',
        authorInitials: 'NB',
        text: 'The new sidebar structure and Six-Cube App Launcher make jumping between courses and projects effortless.',
        createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
  },
  {
    id: 'off-2',
    section: 'updates',
    title: 'Product Update: Support Messaging & Credentials Hub',
    body: 'Members can now open private, categorized support conversations with file attachments and live status tracking directly from Contact & Support. Verified certificates, skill verification, and awards are now organized in Credentials & Achievements, while identity verification stays dedicated to E-Passport.',
    authorId: 'kevord-official',
    authorName: 'KEVORD Official',
    authorRole: 'Editor',
    commentsEnabled: true,
    pinned: false,
    reactions: [],
    comments: [],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
  },
  {
    id: 'off-3',
    section: 'news',
    title: 'Q1 Ecosystem Expansion: Organizations & Skill Exchange',
    body: 'Teams and verified employers can now create Organization pages discoverable via global search, and members can trade mentorship or specialized reviews through Skill Exchange.',
    authorId: 'kevord-official',
    authorName: 'KEVORD Official',
    authorRole: 'Admin',
    commentsEnabled: true,
    pinned: false,
    reactions: [],
    comments: [],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 52).toISOString(),
  },
  {
    id: 'off-4',
    section: 'events',
    title: 'KEVORD Global Architecture Summit',
    body: 'Join engineering leads, product designers, and verified community mentors for live architecture teardowns, portfolio reviews, and hiring spotlights.',
    authorId: 'kevord-official',
    authorName: 'KEVORD Official',
    authorRole: 'Owner',
    commentsEnabled: true,
    pinned: false,
    eventDate: 'Jan 18, 2027 · 6:00 PM PKT',
    eventLocation: 'Live Online & Regional Hubs',
    reactions: [],
    comments: [],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
  },
  {
    id: 'off-5',
    section: 'guidelines',
    title: 'Community Standards & Verification Integrity',
    body: '1. Be constructive, respectful, and transparent in discussions and team workspaces.\n2. Share authentic credentials, projects, and work histories—misrepresenting verification results in removal.\n3. Keep Marketplace listings clear on deliverables, timelines, and pricing.\n4. Protect member privacy; never disclose confidential client or support thread information.',
    authorId: 'kevord-official',
    authorName: 'KEVORD Official',
    authorRole: 'Owner',
    commentsEnabled: false,
    pinned: true,
    reactions: [],
    comments: [],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 120).toISOString(),
  },
  {
    id: 'off-6',
    section: 'rules',
    title: 'KEVORD Platform Rules & Regulations',
    body: '1. Maintain one verified account per individual; impersonation or account sharing is prohibited.\n2. Do not post spam, fraudulent listings, misleading credentials, or harmful external links.\n3. Respect intellectual property and confidentiality inside communities, collaborations, and marketplace orders.\n4. Harassment, hate speech, and abusive conduct may lead to immediate suspension.\n5. Decisions regarding E-Passport verification and moderation follow documented platform review standards.',
    authorId: 'kevord-official',
    authorName: 'KEVORD Official',
    authorRole: 'Owner',
    commentsEnabled: false,
    pinned: true,
    reactions: [],
    comments: [],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 140).toISOString(),
  },
];

const memoryFollowers = new Set<string>();
const memoryTickets = new Map<string, SupportTicketRecord>();
const memorySupportMessages = new Map<string, SupportMessageRecord[]>();
const memoryStaffRoles = new Map<string, StaffRole>([
  ['demo-self', 'owner'],
  ['sup-7', 'admin'],
  ['sup-8', 'support_admin'],
  ['sup-23', 'editor'],
]);

function resolveStaffRole(profile: {
  email?: string | null;
  is_owner?: boolean | null;
  is_manager?: boolean | null;
  is_admin?: boolean | null;
  staff_role?: string | null;
}): StaffRole {
  if (isOfficialOwnerEmail(profile.email)) return 'owner';
  const explicit = String(profile.staff_role ?? '').trim().toLowerCase();
  if (
    explicit === 'owner' ||
    explicit === 'admin' ||
    explicit === 'support_admin' ||
    explicit === 'editor'
  ) {
    return explicit;
  }
  if (profile.is_owner) return 'owner';
  if (profile.is_manager || profile.is_admin) return 'admin';
  return null;
}

export function canPublishOfficial(role: StaffRole): boolean {
  return role === 'owner' || role === 'admin' || role === 'editor';
}

export function canManageSupportInbox(role: StaffRole): boolean {
  return role === 'owner' || role === 'admin' || role === 'support_admin';
}

async function resolveCallerContext(req: Request): Promise<{
  authenticated: boolean;
  userId: string;
  name: string;
  initials: string;
  role: StaffRole;
  isOfficialOwner: boolean;
  isDemo: boolean;
}> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    const demoRole = memoryStaffRoles.get('demo-self') ?? 'owner';
    return {
      authenticated: true,
      userId: 'demo-self',
      name: 'KEVORD Official',
      initials: 'KV',
      role: demoRole,
      isOfficialOwner: true,
      isDemo: true,
    };
  }

  const user = await verifyBearerUser(req.headers.authorization);
  if (!user) {
    return {
      authenticated: false,
      userId: '',
      name: '',
      initials: '',
      role: null,
      isOfficialOwner: false,
      isDemo: false,
    };
  }

  const withRole = await admin
    .from('profiles')
    .select('id, email, full_name, initials, is_owner, is_manager, is_admin, staff_role')
    .eq('id', user.id)
    .maybeSingle();

  let row = withRole.data as {
    id?: string;
    email?: string | null;
    full_name?: string;
    initials?: string;
    is_owner?: boolean;
    is_manager?: boolean;
    is_admin?: boolean;
    staff_role?: string | null;
  } | null;

  if (withRole.error) {
    const fallback = await admin
      .from('profiles')
      .select('id, email, full_name, initials, is_owner, is_manager, is_admin')
      .eq('id', user.id)
      .maybeSingle();
    row = fallback.data as typeof row;
  }

  const resolvedEmail = String(row?.email || user.email || '');
  const isOfficialOwner = isOfficialOwnerEmail(resolvedEmail);
  const name = String(row?.full_name || user.email?.split('@')[0] || 'Member');
  const initials = String(row?.initials || makeInitials(name));
  const role = resolveStaffRole({...(row ?? {}), email: resolvedEmail});
  return {
    authenticated: true,
    userId: user.id,
    name,
    initials,
    role,
    isOfficialOwner,
    isDemo: false,
  };
}

function mapDbOfficialPost(row: Record<string, unknown>): OfficialPostRecord {
  const sectionRaw = String(row.section ?? 'feed') as OfficialSection;
  return {
    id: String(row.id),
    section: VALID_SECTIONS.has(sectionRaw) ? sectionRaw : 'feed',
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    authorId: String(row.author_id ?? 'kevord-official'),
    authorName: String(row.author_name ?? 'KEVORD Official'),
    authorRole: String(row.author_role ?? 'Official'),
    commentsEnabled: row.comments_enabled !== false,
    pinned: Boolean(row.pinned),
    eventDate: row.event_date ? String(row.event_date) : undefined,
    eventLocation: row.event_location ? String(row.event_location) : undefined,
    reactions: Array.isArray(row.reactions)
      ? (row.reactions as unknown[]).map(String)
      : [],
    comments: Array.isArray(row.comments)
      ? (row.comments as OfficialComment[])
      : [],
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapDbTicket(
  row: Record<string, unknown>,
  messages: SupportMessageRecord[] = []
): SupportTicketRecord {
  const statusRaw = String(row.status ?? 'new') as SupportStatus;
  const lastMsg = messages[messages.length - 1];
  return {
    id: String(row.id),
    userId: String(row.user_id),
    userName: String(row.user_name ?? 'Member'),
    userInitials: String(row.user_initials ?? 'MB'),
    category: String(row.category ?? 'General Inquiry'),
    subject: String(row.subject ?? ''),
    status: VALID_STATUSES.has(statusRaw) ? statusRaw : 'new',
    assignedToId: row.assigned_to_id ? String(row.assigned_to_id) : undefined,
    assignedToName: row.assigned_to_name ? String(row.assigned_to_name) : undefined,
    lastMessagePreview: lastMsg ? lastMsg.body.slice(0, 140) : undefined,
    messageCount: messages.length,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function mapDbSupportMessage(row: Record<string, unknown>): SupportMessageRecord {
  const rawRole = String(row.sender_role ?? 'user');
  const senderRole =
    rawRole === 'owner' || rawRole === 'admin' || rawRole === 'support_admin'
      ? rawRole
      : 'user';
  const senderIsOfficial =
    rawRole === 'owner' || String(row.sender_name ?? '').trim() === 'KEVORD Official';
  return {
    id: String(row.id),
    ticketId: String(row.ticket_id),
    senderId: senderIsOfficial ? 'kevord-official' : String(row.sender_id),
    senderName: senderIsOfficial
      ? 'KEVORD Official'
      : String(row.sender_name ?? 'Member'),
    senderRole,
    body: String(row.body ?? ''),
    attachments: sanitizeAttachments(row.attachments),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function createOfficialRouter(): Router {
  const router = Router();

  // Public feed + follower summary
  router.get('/feed', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const caller = await resolveCallerContext(req);
    const admin = getSupabaseAdmin();

    if (!admin) {
      res.json({
        posts: [...memoryOfficialPosts].sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.createdAt.localeCompare(a.createdAt);
        }),
        followersCount: memoryFollowers.size,
        isFollowing: caller.authenticated ? memoryFollowers.has(caller.userId) : false,
        callerRole: caller.role,
        canPublish: canPublishOfficial(caller.role),
        canManageSupport: canManageSupportInbox(caller.role),
      });
      return;
    }

    const [postsRes, followersRes, isFollowingRes] = await Promise.all([
      admin
        .from('official_posts')
        .select('*')
        .order('pinned', {ascending: false})
        .order('created_at', {ascending: false})
        .limit(120),
      admin.from('official_followers').select('user_id', {count: 'exact', head: true}),
      caller.authenticated
        ? admin
            .from('official_followers')
            .select('user_id')
            .eq('user_id', caller.userId)
            .maybeSingle()
        : Promise.resolve({data: null, error: null}),
    ]);

    if (postsRes.error && isMissingTableError(postsRes.error)) {
      res.json({
        posts: [...memoryOfficialPosts].sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.createdAt.localeCompare(a.createdAt);
        }),
        followersCount: memoryFollowers.size,
        isFollowing: caller.authenticated ? memoryFollowers.has(caller.userId) : false,
        callerRole: caller.role,
        canPublish: canPublishOfficial(caller.role),
        canManageSupport: canManageSupportInbox(caller.role),
      });
      return;
    }

    if (postsRes.error) {
      res.status(500).json({error: 'Failed to load official updates.'});
      return;
    }

    res.json({
      posts: (postsRes.data ?? []).map((r) =>
        mapDbOfficialPost(r as Record<string, unknown>)
      ),
      followersCount: followersRes.count ?? 0,
      isFollowing: Boolean(isFollowingRes.data),
      callerRole: caller.role,
      canPublish: canPublishOfficial(caller.role),
      canManageSupport: canManageSupportInbox(caller.role),
    });
  });

  // Follow / unfollow KEVORD Official
  router.post('/follow', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Sign in to follow KEVORD Official.'});
      return;
    }
    const admin = getSupabaseAdmin();
    if (!admin) {
      let isFollowing = false;
      if (memoryFollowers.has(caller.userId)) {
        memoryFollowers.delete(caller.userId);
        isFollowing = false;
      } else {
        memoryFollowers.add(caller.userId);
        isFollowing = true;
      }
      res.json({isFollowing, followersCount: memoryFollowers.size});
      return;
    }

    const existing = await admin
      .from('official_followers')
      .select('user_id')
      .eq('user_id', caller.userId)
      .maybeSingle();

    if (existing.error && isMissingTableError(existing.error)) {
      const next = !memoryFollowers.has(caller.userId);
      if (next) memoryFollowers.add(caller.userId);
      else memoryFollowers.delete(caller.userId);
      res.json({isFollowing: next, followersCount: memoryFollowers.size});
      return;
    }

    let isFollowing = false;
    if (existing.data) {
      await admin.from('official_followers').delete().eq('user_id', caller.userId);
      isFollowing = false;
    } else {
      await admin.from('official_followers').insert({user_id: caller.userId});
      isFollowing = true;
    }
    const countRes = await admin
      .from('official_followers')
      .select('user_id', {count: 'exact', head: true});
    res.json({isFollowing, followersCount: countRes.count ?? 0});
  });

  // Publish an official post (strict RBAC: owner, admin, editor)
  router.post('/posts', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    if (!canPublishOfficial(caller.role)) {
      res.status(403).json({
        error: 'Only Owners, Admins, and Editors can publish official announcements.',
      });
      return;
    }

    const sectionRaw = String(req.body?.section ?? 'feed') as OfficialSection;
    const section: OfficialSection = VALID_SECTIONS.has(sectionRaw) ? sectionRaw : 'feed';
    const title = String(req.body?.title ?? '').trim().slice(0, 160);
    const body = String(req.body?.body ?? '').trim().slice(0, 4000);
    const commentsEnabled = req.body?.commentsEnabled !== false;
    const pinned = Boolean(req.body?.pinned);
    const eventDate = String(req.body?.eventDate ?? '').trim().slice(0, 120) || undefined;
    const eventLocation =
      String(req.body?.eventLocation ?? '').trim().slice(0, 160) || undefined;

    if (!title || !body) {
      res.status(400).json({error: 'Title and content are required.'});
      return;
    }

    const roleLabel =
      caller.role === 'owner'
        ? 'Owner'
        : caller.role === 'editor'
          ? 'Editor'
          : 'Admin';

    const isOfficialActor = caller.isOfficialOwner || caller.role === 'owner';
    const admin = getSupabaseAdmin();
    if (!admin) {
      const created: OfficialPostRecord = {
        id: `off-${crypto.randomUUID().slice(0, 8)}`,
        section,
        title,
        body,
        authorId: 'kevord-official',
        authorName: 'KEVORD Official',
        authorRole: roleLabel,
        commentsEnabled,
        pinned,
        eventDate,
        eventLocation,
        reactions: [],
        comments: [],
        createdAt: new Date().toISOString(),
      };
      memoryOfficialPosts.unshift(created);
      res.status(201).json({post: created});
      return;
    }

    const {data, error} = await admin
      .from('official_posts')
      .insert({
        section,
        title,
        body,
        author_id: isOfficialActor ? null : caller.userId,
        author_name: 'KEVORD Official',
        author_role: roleLabel,
        comments_enabled: commentsEnabled,
        pinned,
        event_date: eventDate ?? null,
        event_location: eventLocation ?? null,
        reactions: [],
        comments: [],
      })
      .select('*')
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        const created: OfficialPostRecord = {
          id: `off-${crypto.randomUUID().slice(0, 8)}`,
          section,
          title,
          body,
          authorId: 'kevord-official',
          authorName: 'KEVORD Official',
          authorRole: roleLabel,
          commentsEnabled,
          pinned,
          eventDate,
          eventLocation,
          reactions: [],
          comments: [],
          createdAt: new Date().toISOString(),
        };
        memoryOfficialPosts.unshift(created);
        res.status(201).json({post: created});
        return;
      }
      res.status(500).json({error: 'Failed to publish official post.'});
      return;
    }

    broadcastLiveEvent('official_update', {section, postId: (data as {id?: string}).id});
    res.status(201).json({post: mapDbOfficialPost(data as Record<string, unknown>)});
  });

  // Delete an official post (strict RBAC: owner, admin, editor)
  router.delete('/posts/:id', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    if (!canPublishOfficial(caller.role)) {
      res.status(403).json({error: 'Not authorized to remove official posts.'});
      return;
    }
    const postId = String(req.params.id ?? '').trim();
    const admin = getSupabaseAdmin();
    if (!admin) {
      const idx = memoryOfficialPosts.findIndex((p) => p.id === postId);
      if (idx === -1) {
        res.status(404).json({error: 'Official post not found.'});
        return;
      }
      memoryOfficialPosts.splice(idx, 1);
      res.json({deletedId: postId});
      return;
    }

    const {error} = await admin.from('official_posts').delete().eq('id', postId);
    if (error && isMissingTableError(error)) {
      const idx = memoryOfficialPosts.findIndex((p) => p.id === postId);
      if (idx !== -1) memoryOfficialPosts.splice(idx, 1);
      res.json({deletedId: postId});
      return;
    }
    if (error) {
      res.status(500).json({error: 'Failed to delete official post.'});
      return;
    }
    res.json({deletedId: postId});
  });

  // React to an official post
  router.post('/posts/:id/react', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Sign in to react to official posts.'});
      return;
    }
    const postId = String(req.params.id ?? '').trim();
    const admin = getSupabaseAdmin();

    const toggleInArray = (arr: string[]) =>
      arr.includes(caller.userId)
        ? arr.filter((id) => id !== caller.userId)
        : [...arr, caller.userId];

    if (!admin) {
      const target = memoryOfficialPosts.find((p) => p.id === postId);
      if (!target) {
        res.status(404).json({error: 'Official post not found.'});
        return;
      }
      target.reactions = toggleInArray(target.reactions);
      res.json({post: target});
      return;
    }

    const {data, error} = await admin
      .from('official_posts')
      .select('*')
      .eq('id', postId)
      .maybeSingle();

    if (error && isMissingTableError(error)) {
      const target = memoryOfficialPosts.find((p) => p.id === postId);
      if (!target) {
        res.status(404).json({error: 'Official post not found.'});
        return;
      }
      target.reactions = toggleInArray(target.reactions);
      res.json({post: target});
      return;
    }
    if (!data) {
      res.status(404).json({error: 'Official post not found.'});
      return;
    }
    const current = Array.isArray((data as {reactions?: unknown}).reactions)
      ? ((data as {reactions: unknown[]}).reactions).map(String)
      : [];
    const nextReactions = toggleInArray(current);
    const updated = await admin
      .from('official_posts')
      .update({reactions: nextReactions})
      .eq('id', postId)
      .select('*')
      .single();
    if (updated.error || !updated.data) {
      res.status(500).json({error: 'Failed to update reaction.'});
      return;
    }
    res.json({post: mapDbOfficialPost(updated.data as Record<string, unknown>)});
  });

  // Comment on an official post where enabled
  router.post('/posts/:id/comments', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Sign in to comment on official posts.'});
      return;
    }
    const postId = String(req.params.id ?? '').trim();
    const text = String(req.body?.text ?? '').trim().slice(0, 1000);
    if (!text) {
      res.status(400).json({error: 'Comment cannot be empty.'});
      return;
    }
    const commentAsOfficial = caller.isOfficialOwner || caller.role === 'owner';
    const newComment: OfficialComment = {
      id: `oc-${crypto.randomUUID().slice(0, 8)}`,
      authorId: commentAsOfficial ? 'kevord-official' : caller.userId,
      authorName: commentAsOfficial ? 'KEVORD Official' : caller.name,
      authorInitials: commentAsOfficial ? 'KV' : caller.initials,
      authorRole: commentAsOfficial ? 'Owner' : (caller.role ?? undefined),
      text,
      createdAt: new Date().toISOString(),
    };

    const admin = getSupabaseAdmin();
    if (!admin) {
      const target = memoryOfficialPosts.find((p) => p.id === postId);
      if (!target) {
        res.status(404).json({error: 'Official post not found.'});
        return;
      }
      if (!target.commentsEnabled) {
        res.status(403).json({error: 'Comments are disabled for this post.'});
        return;
      }
      target.comments = [...target.comments, newComment];
      res.status(201).json({post: target});
      return;
    }

    const {data, error} = await admin
      .from('official_posts')
      .select('*')
      .eq('id', postId)
      .maybeSingle();

    if (error && isMissingTableError(error)) {
      const target = memoryOfficialPosts.find((p) => p.id === postId);
      if (!target) {
        res.status(404).json({error: 'Official post not found.'});
        return;
      }
      if (!target.commentsEnabled) {
        res.status(403).json({error: 'Comments are disabled for this post.'});
        return;
      }
      target.comments = [...target.comments, newComment];
      res.status(201).json({post: target});
      return;
    }

    if (!data) {
      res.status(404).json({error: 'Official post not found.'});
      return;
    }
    const row = data as Record<string, unknown>;
    if (row.comments_enabled === false) {
      res.status(403).json({error: 'Comments are disabled for this post.'});
      return;
    }
    const nextComments = [
      ...(Array.isArray(row.comments) ? (row.comments as OfficialComment[]) : []),
      newComment,
    ];
    const updated = await admin
      .from('official_posts')
      .update({comments: nextComments})
      .eq('id', postId)
      .select('*')
      .single();
    if (updated.error || !updated.data) {
      res.status(500).json({error: 'Failed to save comment.'});
      return;
    }
    res.status(201).json({post: mapDbOfficialPost(updated.data as Record<string, unknown>)});
  });

  // ── SUPPORT MESSAGING SYSTEM (PRIVATE + RBAC) ─────────────────────────

  // List support staff (for assignment dropdown — strictly support staff only)
  router.get('/support/staff', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    if (!canManageSupportInbox(caller.role)) {
      res.status(403).json({error: 'Support inbox permission required.'});
      return;
    }
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.json({
        staff: [
          {id: 'kevord-official', name: 'Kevord', initials: 'KV', role: 'owner'},
        ],
      });
      return;
    }

    const withRole = await admin
      .from('profiles')
      .select('id, email, full_name, initials, is_owner, is_manager, is_admin, staff_role')
      .limit(200);
    let rows = (withRole.data ?? []) as Array<Record<string, unknown>>;
    if (withRole.error) {
      const fb = await admin
        .from('profiles')
        .select('id, email, full_name, initials, is_owner, is_manager, is_admin')
        .limit(200);
      rows = (fb.data ?? []) as Array<Record<string, unknown>>;
    }
    const staff = rows
      .map((r) => {
        const email = r.email ? String(r.email) : null;
        const isOfficial = isOfficialOwnerEmail(email);
        const role = resolveStaffRole({
          email,
          is_owner: Boolean(r.is_owner),
          is_manager: Boolean(r.is_manager),
          is_admin: Boolean(r.is_admin),
          staff_role: r.staff_role ? String(r.staff_role) : null,
        });
        return {
          id: isOfficial ? 'kevord-official' : String(r.id),
          name: isOfficial ? 'KEVORD Official' : String(r.full_name || 'Staff'),
          initials: isOfficial ? 'KV' : String(r.initials || makeInitials(String(r.full_name || 'ST'))),
          role,
        };
      })
      .filter((s) => s.role && canManageSupportInbox(s.role));
    const dedupedStaff = Array.from(
      new Map(staff.map((s) => [s.id, s])).values()
    );
    res.json({staff: dedupedStaff});
  });

  // List support tickets:
  // - Regular users & Editors see ONLY their own conversations.
  // - Owners, Admins, and Support Admins can query the full inbox with status/assignment filters.
  router.get('/support/tickets', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Sign in to view your support requests.'});
      return;
    }
    const isStaff = canManageSupportInbox(caller.role);
    const scope = String(req.query.scope ?? (isStaff ? 'inbox' : 'mine'));
    const statusFilter = String(req.query.status ?? 'all').toLowerCase();

    const applyFilters = (list: SupportTicketRecord[]) => {
      let filtered = list;
      if (!isStaff || scope === 'mine') {
        filtered = filtered.filter((t) => t.userId === caller.userId);
      }
      if (statusFilter === 'assigned') {
        filtered = filtered.filter((t) => Boolean(t.assignedToId));
      } else if (VALID_STATUSES.has(statusFilter as SupportStatus)) {
        filtered = filtered.filter((t) => t.status === statusFilter);
      }
      return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    };

    const admin = getSupabaseAdmin();
    if (!admin) {
      res.json({
        tickets: applyFilters(Array.from(memoryTickets.values())),
        isSupportStaff: isStaff,
        callerRole: caller.role,
      });
      return;
    }

    let query = admin
      .from('support_tickets')
      .select('*')
      .order('updated_at', {ascending: false})
      .limit(200);
    if (!isStaff || scope === 'mine') {
      query = query.eq('user_id', caller.userId);
    }
    const {data: ticketRows, error} = await query;

    if (error && isMissingTableError(error)) {
      res.json({
        tickets: applyFilters(Array.from(memoryTickets.values())),
        isSupportStaff: isStaff,
        callerRole: caller.role,
      });
      return;
    }
    if (error) {
      res.status(500).json({error: 'Failed to load support conversations.'});
      return;
    }

    const ids = (ticketRows ?? []).map((r) => String((r as {id: string}).id));
    const msgsByTicket = new Map<string, SupportMessageRecord[]>();
    if (ids.length > 0) {
      const msgRes = await admin
        .from('support_messages')
        .select('*')
        .in('ticket_id', ids)
        .order('created_at', {ascending: true});
      if (!msgRes.error && Array.isArray(msgRes.data)) {
        for (const m of msgRes.data) {
          const mapped = mapDbSupportMessage(m as Record<string, unknown>);
          const arr = msgsByTicket.get(mapped.ticketId) ?? [];
          arr.push(mapped);
          msgsByTicket.set(mapped.ticketId, arr);
        }
      }
    }

    const mapped = (ticketRows ?? []).map((r) => {
      const id = String((r as {id: string}).id);
      return mapDbTicket(r as Record<string, unknown>, msgsByTicket.get(id) ?? []);
    });

    res.json({
      tickets: applyFilters(mapped),
      isSupportStaff: isStaff,
      callerRole: caller.role,
    });
  });

  // Create a new support conversation
  router.post('/support/tickets', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Sign in to contact KEVORD Support.'});
      return;
    }
    const rawCat = String(req.body?.category ?? 'General Inquiry').trim();
    const category = SUPPORT_CATEGORIES.has(rawCat) ? rawCat : 'General Inquiry';
    const subject = String(req.body?.subject ?? '').trim().slice(0, 140);
    const body = String(req.body?.message ?? '').trim().slice(0, 4000);
    const attachments = sanitizeAttachments(req.body?.attachments);

    if (!subject || !body) {
      res.status(400).json({error: 'Subject and message are required.'});
      return;
    }

    const now = new Date().toISOString();
    const admin = getSupabaseAdmin();
    if (!admin) {
      const ticketId = `sup-${crypto.randomUUID().slice(0, 8)}`;
      const message: SupportMessageRecord = {
        id: `sm-${crypto.randomUUID().slice(0, 8)}`,
        ticketId,
        senderId: caller.userId,
        senderName: caller.name,
        senderRole: 'user',
        body,
        attachments,
        createdAt: now,
      };
      const ticket: SupportTicketRecord = {
        id: ticketId,
        userId: caller.userId,
        userName: caller.name,
        userInitials: caller.initials,
        category,
        subject,
        status: 'new',
        lastMessagePreview: body.slice(0, 140),
        messageCount: 1,
        createdAt: now,
        updatedAt: now,
      };
      memoryTickets.set(ticketId, ticket);
      memorySupportMessages.set(ticketId, [message]);
      res.status(201).json({ticket, messages: [message]});
      return;
    }

    const tInsert = await admin
      .from('support_tickets')
      .insert({
        user_id: caller.userId,
        user_name: caller.name,
        user_initials: caller.initials,
        category,
        subject,
        status: 'new',
      })
      .select('*')
      .single();

    if (tInsert.error) {
      if (isMissingTableError(tInsert.error)) {
        const ticketId = `sup-${crypto.randomUUID().slice(0, 8)}`;
        const message: SupportMessageRecord = {
          id: `sm-${crypto.randomUUID().slice(0, 8)}`,
          ticketId,
          senderId: caller.userId,
          senderName: caller.name,
          senderRole: 'user',
          body,
          attachments,
          createdAt: now,
        };
        const ticket: SupportTicketRecord = {
          id: ticketId,
          userId: caller.userId,
          userName: caller.name,
          userInitials: caller.initials,
          category,
          subject,
          status: 'new',
          lastMessagePreview: body.slice(0, 140),
          messageCount: 1,
          createdAt: now,
          updatedAt: now,
        };
        memoryTickets.set(ticketId, ticket);
        memorySupportMessages.set(ticketId, [message]);
        res.status(201).json({ticket, messages: [message]});
        return;
      }
      res.status(500).json({error: 'Could not create support request.'});
      return;
    }

    const ticketRow = tInsert.data as Record<string, unknown>;
    const ticketId = String(ticketRow.id);
    const mInsert = await admin
      .from('support_messages')
      .insert({
        ticket_id: ticketId,
        sender_id: caller.userId,
        sender_name: caller.name,
        sender_role: 'user',
        body,
        attachments,
      })
      .select('*')
      .single();

    const message = mInsert.data
      ? mapDbSupportMessage(mInsert.data as Record<string, unknown>)
      : {
          id: `sm-${crypto.randomUUID().slice(0, 8)}`,
          ticketId,
          senderId: caller.userId,
          senderName: caller.name,
          senderRole: 'user' as const,
          body,
          attachments,
          createdAt: now,
        };

    broadcastLiveEvent('support_updated', {ticketId});
    res.status(201).json({ticket: mapDbTicket(ticketRow, [message]), messages: [message]});
  });

  // Fetch single support ticket + conversation history (STRICT authorization!)
  router.get('/support/tickets/:id', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const ticketId = String(req.params.id ?? '').trim();
    const isStaff = canManageSupportInbox(caller.role);

    const admin = getSupabaseAdmin();
    if (!admin) {
      const ticket = memoryTickets.get(ticketId);
      if (!ticket) {
        res.status(404).json({error: 'Conversation not found.'});
        return;
      }
      if (ticket.userId !== caller.userId && !isStaff) {
        res.status(403).json({error: 'You do not have permission to view this conversation.'});
        return;
      }
      res.json({
        ticket,
        messages: memorySupportMessages.get(ticketId) ?? [],
      });
      return;
    }

    const tRes = await admin
      .from('support_tickets')
      .select('*')
      .eq('id', ticketId)
      .maybeSingle();

    if (tRes.error && isMissingTableError(tRes.error)) {
      const ticket = memoryTickets.get(ticketId);
      if (!ticket) {
        res.status(404).json({error: 'Conversation not found.'});
        return;
      }
      if (ticket.userId !== caller.userId && !isStaff) {
        res.status(403).json({error: 'You do not have permission to view this conversation.'});
        return;
      }
      res.json({
        ticket,
        messages: memorySupportMessages.get(ticketId) ?? [],
      });
      return;
    }

    if (!tRes.data) {
      res.status(404).json({error: 'Conversation not found.'});
      return;
    }
    const ticketRow = tRes.data as Record<string, unknown>;
    if (String(ticketRow.user_id) !== caller.userId && !isStaff) {
      res.status(403).json({error: 'You do not have permission to view this conversation.'});
      return;
    }

    const mRes = await admin
      .from('support_messages')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', {ascending: true});
    const messages = (mRes.data ?? []).map((m) =>
      mapDbSupportMessage(m as Record<string, unknown>)
    );
    res.json({
      ticket: mapDbTicket(ticketRow, messages),
      messages,
    });
  });

  // Reply to a support conversation (strict ownership OR support staff!)
  router.post('/support/tickets/:id/messages', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const ticketId = String(req.params.id ?? '').trim();
    const body = String(req.body?.body ?? '').trim().slice(0, 4000);
    const attachments = sanitizeAttachments(req.body?.attachments);
    if (!body && attachments.length === 0) {
      res.status(400).json({error: 'Message or attachment is required.'});
      return;
    }
    const isStaff = canManageSupportInbox(caller.role);
    const senderRole: SupportMessageRecord['senderRole'] =
      isStaff && (caller.role === 'owner' || caller.role === 'admin' || caller.role === 'support_admin')
        ? caller.role
        : 'user';

    const now = new Date().toISOString();
    const admin = getSupabaseAdmin();
    if (!admin) {
      const ticket = memoryTickets.get(ticketId);
      if (!ticket) {
        res.status(404).json({error: 'Conversation not found.'});
        return;
      }
      if (ticket.userId !== caller.userId && !isStaff) {
        res.status(403).json({error: 'Not authorized to reply to this conversation.'});
        return;
      }
      if (
        ticket.userId === caller.userId &&
        !isStaff &&
        !isSameCalendarDay(ticket.createdAt, now)
      ) {
        res.status(400).json({
          error:
            'This conversation is from an earlier day. Please create a New Support Request to message our team today.',
        });
        return;
      }
      const replyAsOfficial =
        ticket.userId !== caller.userId && (caller.isOfficialOwner || caller.role === 'owner');
      const msg: SupportMessageRecord = {
        id: `sm-${crypto.randomUUID().slice(0, 8)}`,
        ticketId,
        senderId: replyAsOfficial ? 'kevord-official' : caller.userId,
        senderName:
          replyAsOfficial
            ? 'KEVORD Official'
            : isStaff && ticket.userId !== caller.userId
              ? `${caller.name} (Support)`
              : caller.name,
        senderRole: ticket.userId === caller.userId ? 'user' : senderRole,
        body,
        attachments,
        createdAt: now,
      };
      const prev = memorySupportMessages.get(ticketId) ?? [];
      memorySupportMessages.set(ticketId, [...prev, msg]);
      const updatedTicket: SupportTicketRecord = {
        ...ticket,
        status: isStaff && ticket.status === 'new' && ticket.userId !== caller.userId ? 'in_progress' : ticket.status,
        lastMessagePreview: (body || attachments[0]?.name || '').slice(0, 140),
        messageCount: prev.length + 1,
        updatedAt: now,
      };
      memoryTickets.set(ticketId, updatedTicket);
      res.status(201).json({ticket: updatedTicket, message: msg});
      return;
    }

    const tRes = await admin
      .from('support_tickets')
      .select('*')
      .eq('id', ticketId)
      .maybeSingle();

    if (tRes.error && isMissingTableError(tRes.error)) {
      const ticket = memoryTickets.get(ticketId);
      if (!ticket) {
        res.status(404).json({error: 'Conversation not found.'});
        return;
      }
      if (ticket.userId !== caller.userId && !isStaff) {
        res.status(403).json({error: 'Not authorized to reply to this conversation.'});
        return;
      }
      if (
        ticket.userId === caller.userId &&
        !isStaff &&
        !isSameCalendarDay(ticket.createdAt, now)
      ) {
        res.status(400).json({
          error:
            'This conversation is from an earlier day. Please create a New Support Request to message our team today.',
        });
        return;
      }
      const replyAsOfficial =
        ticket.userId !== caller.userId && (caller.isOfficialOwner || caller.role === 'owner');
      const msg: SupportMessageRecord = {
        id: `sm-${crypto.randomUUID().slice(0, 8)}`,
        ticketId,
        senderId: replyAsOfficial ? 'kevord-official' : caller.userId,
        senderName: replyAsOfficial ? 'KEVORD Official' : caller.name,
        senderRole: ticket.userId === caller.userId ? 'user' : senderRole,
        body,
        attachments,
        createdAt: now,
      };
      const prev = memorySupportMessages.get(ticketId) ?? [];
      memorySupportMessages.set(ticketId, [...prev, msg]);
      const updatedTicket: SupportTicketRecord = {
        ...ticket,
        status: isStaff && ticket.status === 'new' && ticket.userId !== caller.userId ? 'in_progress' : ticket.status,
        lastMessagePreview: (body || attachments[0]?.name || '').slice(0, 140),
        messageCount: prev.length + 1,
        updatedAt: now,
      };
      memoryTickets.set(ticketId, updatedTicket);
      res.status(201).json({ticket: updatedTicket, message: msg});
      return;
    }

    if (!tRes.data) {
      res.status(404).json({error: 'Conversation not found.'});
      return;
    }
    const ticketRow = tRes.data as Record<string, unknown>;
    const isTicketOwner = String(ticketRow.user_id) === caller.userId;
    if (!isTicketOwner && !isStaff) {
      res.status(403).json({error: 'Not authorized to reply to this conversation.'});
      return;
    }
    if (
      isTicketOwner &&
      !isStaff &&
      !isSameCalendarDay(String(ticketRow.created_at ?? ''), now)
    ) {
      res.status(400).json({
        error:
          'This conversation is from an earlier day. Please create a New Support Request to message our team today.',
      });
      return;
    }

    const effectiveRole = isTicketOwner ? 'user' : senderRole;
    const replyAsOfficial =
      !isTicketOwner && (caller.isOfficialOwner || caller.role === 'owner');
    const mRes = await admin
      .from('support_messages')
      .insert({
        ticket_id: ticketId,
        sender_id: caller.userId,
        sender_name: replyAsOfficial
          ? 'KEVORD Official'
          : !isTicketOwner
            ? `${caller.name} (Support)`
            : caller.name,
        sender_role: effectiveRole,
        body,
        attachments,
      })
      .select('*')
      .single();

    if (mRes.error || !mRes.data) {
      res.status(500).json({error: 'Failed to send reply.'});
      return;
    }

    const nextStatus =
      !isTicketOwner && String(ticketRow.status) === 'new'
        ? 'in_progress'
        : String(ticketRow.status);
    await admin
      .from('support_tickets')
      .update({status: nextStatus, updated_at: now})
      .eq('id', ticketId);

    broadcastLiveEvent('support_updated', {ticketId});
    const mappedMsg = mapDbSupportMessage(mRes.data as Record<string, unknown>);
    res.status(201).json({
      message: mappedMsg,
      status: nextStatus,
    });
  });

  // Update ticket status or assignment (strictly Owner, Admin, Support Admin)
  router.patch('/support/tickets/:id', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    if (!canManageSupportInbox(caller.role)) {
      res.status(403).json({error: 'Only support staff can manage ticket status or assignment.'});
      return;
    }
    const ticketId = String(req.params.id ?? '').trim();
    const rawStatus = req.body?.status ? String(req.body.status).toLowerCase() : undefined;
    const assignedToId =
      req.body?.assignedToId === null
        ? null
        : typeof req.body?.assignedToId === 'string'
          ? req.body.assignedToId.trim()
          : undefined;
    const assignedToName =
      typeof req.body?.assignedToName === 'string'
        ? req.body.assignedToName.trim().slice(0, 120)
        : undefined;

    if (rawStatus && !VALID_STATUSES.has(rawStatus as SupportStatus)) {
      res.status(400).json({error: 'Invalid support status.'});
      return;
    }

    const now = new Date().toISOString();
    const admin = getSupabaseAdmin();
    if (!admin) {
      const existing = memoryTickets.get(ticketId);
      if (!existing) {
        res.status(404).json({error: 'Conversation not found.'});
        return;
      }
      const next: SupportTicketRecord = {
        ...existing,
        ...(rawStatus ? {status: rawStatus as SupportStatus} : {}),
        ...(assignedToId !== undefined
          ? {
              assignedToId: assignedToId ?? undefined,
              assignedToName: assignedToId ? assignedToName || 'Assigned Staff' : undefined,
            }
          : {}),
        updatedAt: now,
      };
      memoryTickets.set(ticketId, next);
      res.json({ticket: next});
      return;
    }

    const patch: Record<string, unknown> = {updated_at: now};
    if (rawStatus) patch.status = rawStatus;
    if (assignedToId !== undefined) {
      patch.assigned_to_id = assignedToId;
      patch.assigned_to_name = assignedToId ? assignedToName || 'Support Staff' : null;
    }

    const {data, error} = await admin
      .from('support_tickets')
      .update(patch)
      .eq('id', ticketId)
      .select('*')
      .maybeSingle();

    if (error && isMissingTableError(error)) {
      const existing = memoryTickets.get(ticketId);
      if (!existing) {
        res.status(404).json({error: 'Conversation not found.'});
        return;
      }
      const next: SupportTicketRecord = {
        ...existing,
        ...(rawStatus ? {status: rawStatus as SupportStatus} : {}),
        ...(assignedToId !== undefined
          ? {
              assignedToId: assignedToId ?? undefined,
              assignedToName: assignedToId ? assignedToName || 'Assigned Staff' : undefined,
            }
          : {}),
        updatedAt: now,
      };
      memoryTickets.set(ticketId, next);
      res.json({ticket: next});
      return;
    }

    if (error || !data) {
      res.status(404).json({error: 'Conversation not found.'});
      return;
    }
    broadcastLiveEvent('support_updated', {ticketId});
    res.json({ticket: mapDbTicket(data as Record<string, unknown>)});
  });

  // Update staff role assignments (strictly Owner or Admin for non-owner roles)
  router.patch('/staff-roles/:userId', async (req: Request, res: Response) => {
    const caller = await resolveCallerContext(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    if (caller.role !== 'owner' && caller.role !== 'admin') {
      res.status(403).json({error: 'Only Owners or Admins can assign staff roles.'});
      return;
    }
    const targetId = String(req.params.userId ?? '').trim();
    const rawRole = req.body?.role === null ? null : String(req.body?.role ?? '').trim().toLowerCase();
    const allowedRoles = new Set(['owner', 'admin', 'support_admin', 'editor']);
    if (rawRole !== null && !allowedRoles.has(rawRole)) {
      res.status(400).json({error: 'Invalid staff role.'});
      return;
    }
    if (rawRole === 'owner' && caller.role !== 'owner') {
      res.status(403).json({error: 'Only an Owner can grant the Owner role.'});
      return;
    }
    const roleVal = rawRole as StaffRole;
    const admin = getSupabaseAdmin();
    if (!admin) {
      memoryStaffRoles.set(targetId, roleVal);
      res.json({userId: targetId, role: roleVal});
      return;
    }
    const {data: targetRow} = await admin
      .from('profiles')
      .select('email')
      .eq('id', targetId)
      .maybeSingle();
    const targetIsOfficial = isOfficialOwnerEmail(
      (targetRow as {email?: string | null} | null)?.email
    );
    const {error} = await admin
      .from('profiles')
      .update({
        staff_role: roleVal,
        ...(roleVal === 'owner' && !targetIsOfficial ? {is_owner: true} : {}),
        ...(roleVal === 'admin' ? {is_admin: true} : {}),
      })
      .eq('id', targetId);
    if (error && !isMissingTableError(error)) {
      res.status(500).json({error: 'Failed to update staff role.'});
      return;
    }
    res.json({userId: targetId, role: roleVal});
  });

  return router;
}
