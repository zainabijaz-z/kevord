import {Router, type Request, type Response} from 'express';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {isOfficialOwnerEmail} from '../lib/ownerAccess.ts';
import {resolveDualPassportFlags} from '../lib/passportFlags.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RelationshipStatus =
  | 'none'
  | 'pending_received'
  | 'pending_sent'
  | 'accepted';

interface ProfileSummaryRow {
  id: string;
  full_name: string;
  initials: string;
  headline: string;
  passport_role: string;
  location: string;
  avatar_url: string | null;
  banner_url?: string | null;
  has_passport: boolean;
  is_verified?: boolean;
  passport_type?: string | null;
  has_silver_passport?: boolean | null;
  has_golden_passport?: boolean | null;
  is_admin?: boolean;
  is_instructor?: boolean;
  is_manager?: boolean;
  is_owner?: boolean;
  badge: 'none' | 'available' | 'hiring';
  last_seen_at: string | null;
  skills: unknown;
}

interface SupporterRequestRow {
  id: string;
  sender_id: string;
  recipient_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
}

async function getActorName(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  userId: string
): Promise<string> {
  const {data} = await admin
    .from('profiles')
    .select('full_name')
    .eq('id', userId)
    .maybeSingle();
  return String(data?.full_name ?? 'A Kevord member');
}

async function buildSupportersList(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  userId: string
) {
  const [{data: profileRows, error: profilesErr}, {data: acceptedRows}, {data: myRelRows}] =
    await Promise.all([
      admin
        .from('profiles')
        .select('*')
        .neq('id', userId)
        .order('created_at', {ascending: false}),
      admin
        .from('supporter_requests')
        .select('sender_id, recipient_id')
        .eq('status', 'accepted'),
      admin
        .from('supporter_requests')
        .select('id, sender_id, recipient_id, status, created_at')
        .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`),
    ]);

  if (profilesErr) {
    throw new Error('Failed to load member directory.');
  }

  // Compute accepted adjacency map for mutual supporter counts
  const friendsByUser = new Map<string, Set<string>>();
  for (const row of acceptedRows ?? []) {
    const a = String(row.sender_id);
    const b = String(row.recipient_id);
    if (!friendsByUser.has(a)) friendsByUser.set(a, new Set());
    if (!friendsByUser.has(b)) friendsByUser.set(b, new Set());
    friendsByUser.get(a)!.add(b);
    friendsByUser.get(b)!.add(a);
  }
  const myFriends = friendsByUser.get(userId) ?? new Set<string>();

  const relationshipByUser = new Map<string, RelationshipStatus>();
  for (const rel of (myRelRows ?? []) as SupporterRequestRow[]) {
    const otherId = rel.sender_id === userId ? rel.recipient_id : rel.sender_id;
    if (rel.status === 'accepted') {
      relationshipByUser.set(otherId, 'accepted');
    } else if (rel.status === 'pending') {
      relationshipByUser.set(
        otherId,
        rel.recipient_id === userId ? 'pending_received' : 'pending_sent'
      );
    } else {
      relationshipByUser.set(otherId, 'none');
    }
  }

  return ((profileRows ?? []) as ProfileSummaryRow[]).map((row) => {
    const otherFriends = friendsByUser.get(row.id) ?? new Set<string>();
    let mutualCount = 0;
    for (const fid of myFriends) {
      if (fid !== row.id && otherFriends.has(fid)) {
        mutualCount += 1;
      }
    }

    const isOnline = Boolean(row.last_seen_at);

    const skills = Array.isArray(row.skills)
      ? row.skills
          .map((s) =>
            typeof s === 'string'
              ? s
              : s && typeof s === 'object' && 'name' in s
                ? String((s as {name: unknown}).name ?? '')
                : ''
          )
          .filter(Boolean)
          .slice(0, 6)
      : [];

    const relationshipStatus = relationshipByUser.get(row.id) ?? 'none';

    const isOwner = false;
    const isManager = Boolean(row.is_manager);
    const isAdmin = Boolean(row.is_admin);
    const isInstructor = Boolean(row.is_instructor);
    const flags = resolveDualPassportFlags(row);
    const hasPassport = flags.hasPassport;
    const isVerified = hasPassport;
    const passportType = flags.passportType;
    const canUseStatus = hasPassport || isOwner || isAdmin;

    const rawRole = row.headline ? row.headline.split('|')[0].trim() : '';
    const cleanedRole =
      rawRole.toLowerCase() === 'kevord member' ||
      rawRole.toLowerCase() === 'axion member'
        ? ''
        : rawRole;
    const rawGuild = (row.passport_role ?? '').trim();
    const cleanedGuild =
      rawGuild.toLowerCase() === 'kevord member' ||
      rawGuild.toLowerCase() === 'axion member'
        ? ''
        : rawGuild;

    return {
      id: row.id,
      name: row.full_name,
      initials: row.initials,
      role: cleanedRole,
      location: row.location || 'Remote',
      guild: cleanedGuild,
      badge: canUseStatus ? row.badge ?? 'none' : 'none',
      isOnline,
      isVerified,
      passportType,
      hasSilverPassport: flags.hasSilverPassport,
      hasGoldenPassport: flags.hasGoldenPassport,
      isAdmin,
      isInstructor,
      isManager,
      isOwner,
      avatarUrl: row.avatar_url ?? undefined,
      bannerUrl: row.banner_url ?? undefined,
      skills,
      mutualCount,
      isSupporter: relationshipStatus === 'accepted',
      relationshipStatus,
    };
  });
}

export function createSupportersRouter(): Router {
  const router = Router();

  const requireAuth = async (req: Request, res: Response) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return null;
    }
    return user;
  };

  // List all members with current user's bidirectional relationship status
  router.get('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    try {
      const supporters = await buildSupportersList(admin, user.id);
      res.json({supporters});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load supporters.',
      });
    }
  });

  // Send a supporter request (or auto-accept if the target already sent one)
  router.post('/request', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const targetUserId = String(req.body?.targetUserId ?? '').trim();
    if (!UUID_RE.test(targetUserId) || targetUserId === user.id) {
      res.status(400).json({error: 'Invalid target member.'});
      return;
    }

    const [{data: callerProfile}, {data: targetProfile}] = await Promise.all([
      admin.from('profiles').select('id, is_owner, full_name').eq('id', user.id).maybeSingle(),
      admin.from('profiles').select('id, full_name').eq('id', targetUserId).maybeSingle(),
    ]);

    if (!targetProfile) {
      res.status(404).json({error: 'Member profile not found.'});
      return;
    }

    const callerIsOwner = Boolean(
      (callerProfile as {is_owner?: boolean; is_manager?: boolean} | null)?.is_owner ||
        (callerProfile as {is_manager?: boolean} | null)?.is_manager ||
        isOfficialOwnerEmail(user.email)
    );

    const {data: existing} = await admin
      .from('supporter_requests')
      .select('*')
      .or(
        `and(sender_id.eq.${user.id},recipient_id.eq.${targetUserId}),and(sender_id.eq.${targetUserId},recipient_id.eq.${user.id})`
      )
      .maybeSingle();

    const actorName = String(
      (callerProfile as {full_name?: string} | null)?.full_name ??
        (await getActorName(admin, user.id))
    );

    if (existing) {
      if (existing.status === 'accepted') {
        res.json({ok: true, relationshipStatus: 'accepted'});
        return;
      }
      if (existing.status === 'pending') {
        if (existing.sender_id === user.id && !callerIsOwner) {
          res.json({ok: true, relationshipStatus: 'pending_sent'});
          return;
        }
        // Mutual request OR Owner adding a member/Manager directly -> accept immediately
        const {error: acceptErr} = await admin
          .from('supporter_requests')
          .update({status: 'accepted', updated_at: new Date().toISOString()})
          .eq('id', existing.id);
        if (acceptErr) {
          res.status(500).json({error: 'Failed to accept supporter request.'});
          return;
        }
        await admin.from('notifications').insert({
          user_id: targetUserId,
          actor_id: user.id,
          title:
            existing.sender_id === user.id
              ? `${actorName} added you as a supporter`
              : `${actorName} accepted your supporter request`,
          target_tab: 'supporters',
        });
        broadcastLiveEvent('supporters', {userId: targetUserId});
        broadcastLiveEvent('notifications', {userId: targetUserId});
        broadcastLiveEvent('profile', {userId: targetUserId});
        res.json({ok: true, relationshipStatus: 'accepted'});
        return;
      }

      // Previously declined -> reset direction (accept immediately if caller is Owner)
      const nextStatus = callerIsOwner ? 'accepted' : 'pending';
      const {error: resetErr} = await admin
        .from('supporter_requests')
        .update({
          sender_id: user.id,
          recipient_id: targetUserId,
          status: nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);
      if (resetErr) {
        res.status(500).json({error: 'Failed to send supporter request.'});
        return;
      }
      await admin.from('notifications').insert({
        user_id: targetUserId,
        actor_id: user.id,
        title: callerIsOwner
          ? `${actorName} added you as a supporter`
          : `${actorName} sent you a supporter request`,
        target_tab: 'supporters',
      });
      broadcastLiveEvent('supporters', {userId: targetUserId});
      broadcastLiveEvent('notifications', {userId: targetUserId});
      if (callerIsOwner) {
        broadcastLiveEvent('profile', {userId: targetUserId});
        res.status(201).json({ok: true, relationshipStatus: 'accepted'});
        return;
      }
      res.status(201).json({ok: true, relationshipStatus: 'pending_sent'});
      return;
    } else {
      const nextStatus = callerIsOwner ? 'accepted' : 'pending';
      const {error: insertErr} = await admin.from('supporter_requests').insert({
        sender_id: user.id,
        recipient_id: targetUserId,
        status: nextStatus,
      });
      if (insertErr) {
        res.status(500).json({error: 'Failed to send supporter request.'});
        return;
      }
      await admin.from('notifications').insert({
        user_id: targetUserId,
        actor_id: user.id,
        title: callerIsOwner
          ? `${actorName} added you as a supporter`
          : `${actorName} sent you a supporter request`,
        target_tab: 'supporters',
      });
      broadcastLiveEvent('supporters', {userId: targetUserId});
      broadcastLiveEvent('notifications', {userId: targetUserId});
      if (callerIsOwner) {
        broadcastLiveEvent('profile', {userId: targetUserId});
        res.status(201).json({ok: true, relationshipStatus: 'accepted'});
        return;
      }
    }

    res.status(201).json({ok: true, relationshipStatus: 'pending_sent'});
  });

  // Accept or decline an incoming pending supporter request
  router.post('/respond', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const senderId = String(req.body?.senderId ?? '').trim();
    const action = req.body?.action === 'accept' ? 'accept' : req.body?.action === 'decline' ? 'decline' : '';
    if (!UUID_RE.test(senderId) || !action) {
      res.status(400).json({error: 'Valid senderId and action are required.'});
      return;
    }

    const {data: pendingRow, error: findErr} = await admin
      .from('supporter_requests')
      .select('*')
      .eq('sender_id', senderId)
      .eq('recipient_id', user.id)
      .eq('status', 'pending')
      .maybeSingle();

    if (findErr || !pendingRow) {
      res.status(404).json({error: 'Pending supporter request not found.'});
      return;
    }

    if (action === 'accept') {
      const {error: updateErr} = await admin
        .from('supporter_requests')
        .update({status: 'accepted', updated_at: new Date().toISOString()})
        .eq('id', pendingRow.id);
      if (updateErr) {
        res.status(500).json({error: 'Failed to accept supporter request.'});
        return;
      }

      const actorName = await getActorName(admin, user.id);
      await admin.from('notifications').insert({
        user_id: senderId,
        actor_id: user.id,
        title: `${actorName} accepted your supporter request`,
        target_tab: 'supporters',
      });

      broadcastLiveEvent('supporters', {userId: senderId});
      broadcastLiveEvent('notifications', {userId: senderId});
      broadcastLiveEvent('profile', {userId: senderId});
      res.json({ok: true, relationshipStatus: 'accepted'});
      return;
    }

    const {error: declineErr} = await admin
      .from('supporter_requests')
      .delete()
      .eq('id', pendingRow.id);
    if (declineErr) {
      res.status(500).json({error: 'Failed to decline supporter request.'});
      return;
    }

    broadcastLiveEvent('supporters', {userId: senderId});
    res.json({ok: true, relationshipStatus: 'none'});
  });

  // Admin: fetch accepted supporter IDs for any member
  router.get('/user/:userId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const targetUserId = String(req.params.userId ?? '').trim();
    if (!UUID_RE.test(targetUserId)) {
      res.status(400).json({error: 'Invalid user ID.'});
      return;
    }

    const {data: callerProfile} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const callerFlags = callerProfile as {is_admin?: boolean; is_owner?: boolean; is_manager?: boolean} | null;
    if (
      !callerFlags?.is_owner &&
      !callerFlags?.is_manager &&
      !callerFlags?.is_admin &&
      !isOfficialOwnerEmail(user.email)
    ) {
      res.status(403).json({error: 'Only owners or admins can manage other users supporters.'});
      return;
    }

    const {data: rows, error} = await admin
      .from('supporter_requests')
      .select('sender_id, recipient_id')
      .eq('status', 'accepted')
      .or(`sender_id.eq.${targetUserId},recipient_id.eq.${targetUserId}`);

    if (error) {
      res.status(500).json({error: 'Failed to load user supporters.'});
      return;
    }

    const supporterIds = Array.from(
      new Set(
        (rows ?? []).map((r) =>
          String(r.sender_id) === targetUserId
            ? String(r.recipient_id)
            : String(r.sender_id)
        )
      )
    );

    res.json({supporterIds});
  });

  // Admin: instantly connect two users as accepted supporters (no pending delay)
  router.post('/admin/add', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const userId = String(req.body?.userId ?? '').trim();
    const targetUserId = String(req.body?.targetUserId ?? '').trim();
    if (!UUID_RE.test(userId) || !UUID_RE.test(targetUserId) || userId === targetUserId) {
      res.status(400).json({error: 'Valid userId and different targetUserId are required.'});
      return;
    }

    const {data: callerProfile} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const callerFlags = callerProfile as {is_admin?: boolean; is_owner?: boolean; is_manager?: boolean} | null;
    if (
      !callerFlags?.is_owner &&
      !callerFlags?.is_manager &&
      !callerFlags?.is_admin &&
      !isOfficialOwnerEmail(user.email)
    ) {
      res.status(403).json({error: 'Only owners or admins can add supporters instantly.'});
      return;
    }

    const [{data: userProfile}, {data: targetProfile}] = await Promise.all([
      admin.from('profiles').select('id').eq('id', userId).maybeSingle(),
      admin.from('profiles').select('id').eq('id', targetUserId).maybeSingle(),
    ]);

    if (!userProfile || !targetProfile) {
      res.status(404).json({error: 'Member profile not found.'});
      return;
    }

    await admin
      .from('supporter_requests')
      .delete()
      .or(
        `and(sender_id.eq.${userId},recipient_id.eq.${targetUserId}),and(sender_id.eq.${targetUserId},recipient_id.eq.${userId})`
      );

    const {error: insertErr} = await admin.from('supporter_requests').insert({
      sender_id: userId,
      recipient_id: targetUserId,
      status: 'accepted',
    });

    if (insertErr) {
      res.status(500).json({error: 'Failed to add supporter.'});
      return;
    }

    const {data: rows} = await admin
      .from('supporter_requests')
      .select('sender_id, recipient_id')
      .eq('status', 'accepted')
      .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`);

    const supporterIds = Array.from(
      new Set(
        (rows ?? []).map((r) =>
          String(r.sender_id) === userId ? String(r.recipient_id) : String(r.sender_id)
        )
      )
    );

    broadcastLiveEvent('supporters', {userId});
    broadcastLiveEvent('profile', {userId});
    res.json({supporterIds});
  });

  // Admin: instantly remove a supporter connection between two users
  router.delete('/admin/:userId/:targetUserId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const userId = String(req.params.userId ?? '').trim();
    const targetUserId = String(req.params.targetUserId ?? '').trim();
    if (!UUID_RE.test(userId) || !UUID_RE.test(targetUserId)) {
      res.status(400).json({error: 'Invalid member ID.'});
      return;
    }

    const {data: callerProfile} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const callerFlags = callerProfile as {is_admin?: boolean; is_owner?: boolean; is_manager?: boolean} | null;
    if (
      !callerFlags?.is_owner &&
      !callerFlags?.is_manager &&
      !callerFlags?.is_admin &&
      !isOfficialOwnerEmail(user.email)
    ) {
      res.status(403).json({error: 'Only owners or admins can remove supporters from other users.'});
      return;
    }

    const {error: delErr} = await admin
      .from('supporter_requests')
      .delete()
      .or(
        `and(sender_id.eq.${userId},recipient_id.eq.${targetUserId}),and(sender_id.eq.${targetUserId},recipient_id.eq.${userId})`
      );

    if (delErr) {
      res.status(500).json({error: 'Failed to remove supporter.'});
      return;
    }

    const {data: rows} = await admin
      .from('supporter_requests')
      .select('sender_id, recipient_id')
      .eq('status', 'accepted')
      .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`);

    const supporterIds = Array.from(
      new Set(
        (rows ?? []).map((r) =>
          String(r.sender_id) === userId ? String(r.recipient_id) : String(r.sender_id)
        )
      )
    );

    broadcastLiveEvent('supporters', {userId});
    broadcastLiveEvent('profile', {userId});
    res.json({supporterIds});
  });

  // Cancel an outgoing sent request or remove an existing supporter connection
  router.delete('/:targetUserId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const targetUserId = String(req.params.targetUserId ?? '').trim();
    if (!UUID_RE.test(targetUserId)) {
      res.status(400).json({error: 'Invalid member ID.'});
      return;
    }

    const {error} = await admin
      .from('supporter_requests')
      .delete()
      .or(
        `and(sender_id.eq.${user.id},recipient_id.eq.${targetUserId}),and(sender_id.eq.${targetUserId},recipient_id.eq.${user.id})`
      );

    if (error) {
      res.status(500).json({error: 'Failed to update supporter connection.'});
      return;
    }

    broadcastLiveEvent('supporters', {userId: targetUserId});
    broadcastLiveEvent('profile', {userId: targetUserId});
    res.json({ok: true, relationshipStatus: 'none'});
  });

  return router;
}
