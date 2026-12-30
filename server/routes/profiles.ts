import {Router, type Request, type Response} from 'express';
import {cascadeDeleteUserAndData} from '../lib/accountCleanup.ts';
import {isOfficialOwnerEmail, isPrimaryOwnerEmail} from '../lib/ownerAccess.ts';
import {rememberUserPassports, resolveDualPassportFlags} from '../lib/passportFlags.ts';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {removeStorageFilesByUrls} from '../lib/storageCleanup.ts';
import {
  getSupabaseAdmin,
  invalidateVerifiedTokenCacheForUser,
  verifyBearerUser,
} from '../lib/supabaseAdmin.ts';

interface ProfileRow {
  id: string;
  email: string;
  first_name: string;
  full_name: string;
  initials: string;
  headline: string;
  passport_role: string;
  location: string;
  about: string;
  avatar_url: string | null;
  banner_url: string | null;
  has_passport: boolean;
  is_verified: boolean;
  passport_type?: 'talent' | 'employer' | 'both' | null;
  has_silver_passport?: boolean | null;
  has_golden_passport?: boolean | null;
  is_admin?: boolean;
  is_instructor?: boolean;
  is_manager?: boolean;
  is_owner?: boolean;
  passport_id: string | null;
  badge: 'none' | 'available' | 'hiring';
  last_seen_at: string | null;
  learning_streak_days: number;
  scores: unknown;
  experience: unknown;
  skills: unknown;
  certificates: unknown;
  projects: unknown;
  education?: unknown;
  portfolio_links?: unknown;
  staff_role?: string | null;
}

function formatCompactSupporterCount(count: number): string {
  const safe = Math.max(0, Math.floor(count));
  const formatUnit = (divisor: number, suffix: string): string => {
    const rounded = Math.round((safe / divisor) * 10) / 10;
    const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
    return `${text}${suffix}`;
  };

  if (safe >= 999_950_000) return formatUnit(1_000_000_000, 'B');
  if (safe >= 999_950) return formatUnit(1_000_000, 'M');
  if (safe >= 1_000) return formatUnit(1_000, 'K');
  return String(safe);
}

export function mapProfileRow(row: ProfileRow, supportersCount = 0) {
  const isOnline = Boolean(row.last_seen_at);

  const isOfficialOwner = isOfficialOwnerEmail(row.email);
  const isOwner = isOfficialOwner ? false : Boolean(row.is_owner);
  const isManager = Boolean(row.is_manager);
  const isAdmin = Boolean(row.is_admin);
  const isInstructor = Boolean(row.is_instructor);
  const flags = resolveDualPassportFlags(row);
  const hasPassport = flags.hasPassport;
  const isVerified = hasPassport;
  const passportType = flags.passportType;
  const effectiveBadge = row.badge ?? 'none';
  const cleanCount = Math.max(0, Math.floor(supportersCount));
  const rawHeadline = String(row.headline ?? '').trim();
  const cleanHeadline =
    rawHeadline.toLowerCase() === 'axion member' ? '' : rawHeadline;
  const rawPassportRole = String(row.passport_role ?? '').trim();
  const cleanPassportRole =
    rawPassportRole.toLowerCase() === 'axion member' ? cleanHeadline : rawPassportRole || cleanHeadline;

  return {
    id: row.id,
    firstName: row.first_name,
    fullName: row.full_name,
    initials: row.initials,
    headline: cleanHeadline,
    passportRole: cleanPassportRole,
    location: row.location || '',
    supportersCount: cleanCount,
    connectionsLabel: `${formatCompactSupporterCount(cleanCount)} ${
      cleanCount === 1 ? 'supporter' : 'supporters'
    }`,
    badge: effectiveBadge,
    isOnline,
    lastSeenAt: row.last_seen_at ?? undefined,
    openToWork: effectiveBadge === 'available',
    avatarUrl: row.avatar_url ?? undefined,
    bannerUrl: row.banner_url ?? undefined,
    about: row.about ?? '',
    hasPassport,
    isVerified,
    passportType,
    hasSilverPassport: flags.hasSilverPassport,
    hasGoldenPassport: flags.hasGoldenPassport,
    isAdmin,
    isInstructor,
    isManager,
    isOwner,
    isOfficialOwner,
    passportId: isVerified ? row.passport_id ?? '' : '',
    scores: Array.isArray(row.scores)
      ? row.scores
      : [
          {label: 'Frontend', value: 0},
          {label: 'Systems', value: 0},
          {label: 'Cloud', value: 0},
        ],
    profileStrength: hasPassport ? 100 : 40,
    learningStreakDays: row.learning_streak_days ?? 0,
    experience: Array.isArray(row.experience) ? row.experience : [],
    skills: Array.isArray(row.skills) ? row.skills : [],
    certificates: Array.isArray(row.certificates) ? row.certificates : [],
    projects: Array.isArray(row.projects) ? row.projects : [],
    education: Array.isArray(row.education) ? row.education : [],
    portfolioLinks: Array.isArray(row.portfolio_links) ? row.portfolio_links : [],
    staffRole:
      row.staff_role === 'owner' ||
      row.staff_role === 'admin' ||
      row.staff_role === 'support_admin' ||
      row.staff_role === 'editor'
        ? row.staff_role
        : isOwner
        ? 'owner'
        : isAdmin
        ? 'admin'
        : null,
    activeJobsSummary: [],
  };
}

export function createProfilesRouter(): Router {
  const router = Router();

  const requireAuth = async (req: Request, res: Response) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return null;
    }
    return user;
  };

  // Get signed-in user's full profile (bootstrapping row if missing)
  router.get('/me', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    let {data: row, error} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      res.status(500).json({error: 'Failed to load profile.'});
      return;
    }

    if (!row) {
      const metaName = String(
        user.user_metadata?.full_name ?? user.email?.split('@')[0] ?? 'Member'
      ).trim();
      const parts = metaName.split(/\s+/).filter(Boolean);
      const firstName = parts[0] ?? metaName;
      const initials =
        parts.length >= 2
          ? `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
          : metaName.slice(0, 2).toUpperCase();

      const {data: inserted, error: insertError} = await admin
        .from('profiles')
        .insert({
          id: user.id,
          email: user.email ?? '',
          first_name: firstName,
          full_name: metaName,
          initials,
          location: String(user.user_metadata?.location ?? ''),
          has_passport: false,
          is_verified: false,
          passport_id: null,
          badge: 'none',
        })
        .select('*')
        .single();

      if (insertError || !inserted) {
        res.status(500).json({error: 'Could not initialize user profile.'});
        return;
      }
      row = inserted;
    }

    const {count} = await admin
      .from('supporter_requests')
      .select('id', {count: 'exact', head: true})
      .eq('status', 'accepted')
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`);

    const mappedProfile = mapProfileRow(row as ProfileRow, count ?? 0);
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const hasPortfolioCol = Object.prototype.hasOwnProperty.call(
      row,
      'portfolio_links'
    );
    const hasEducationCol = Object.prototype.hasOwnProperty.call(row, 'education');
    if (
      (!hasPortfolioCol || mappedProfile.portfolioLinks.length === 0) &&
      Array.isArray(meta.portfolio_links) &&
      meta.portfolio_links.length > 0
    ) {
      mappedProfile.portfolioLinks = meta.portfolio_links;
    }
    if (
      (!hasEducationCol || mappedProfile.education.length === 0) &&
      Array.isArray(meta.education) &&
      meta.education.length > 0
    ) {
      mappedProfile.education = meta.education;
    }

    res.json({profile: mappedProfile});
  });

  // Update signed-in user's profile with server-enforced E-Passport badge gating
  router.put('/me', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const {data: current, error: fetchError} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (fetchError || !current) {
      res.status(404).json({error: 'Profile not found.'});
      return;
    }

    const body = req.body ?? {};
    const requestedBadge = body.badge as string | undefined;

    const fullName =
      typeof body.fullName === 'string' && body.fullName.trim()
        ? body.fullName.trim()
        : current.full_name;
    const parts = fullName.split(/\s+/).filter(Boolean);
    const firstName = parts[0] ?? current.first_name;
    const initials =
      parts.length >= 2
        ? `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
        : fullName.slice(0, 2).toUpperCase();

    const safeBadge =
      requestedBadge === 'available' ||
      requestedBadge === 'hiring' ||
      requestedBadge === 'none'
        ? requestedBadge
        : current.badge;

    const baseUpdatePayload = {
      first_name: firstName,
      full_name: fullName,
      initials,
      headline:
        typeof body.headline === 'string'
          ? body.headline.trim()
          : current.headline,
      passport_role:
        typeof body.headline === 'string'
          ? body.headline.trim()
          : current.passport_role,
      location:
        typeof body.location === 'string'
          ? body.location.trim()
          : current.location,
      about:
        typeof body.about === 'string' ? body.about.trim() : current.about,
      avatar_url:
        body.avatarUrl === undefined ? current.avatar_url : body.avatarUrl,
      banner_url:
        body.bannerUrl === undefined ? current.banner_url : body.bannerUrl,
      badge: safeBadge,
      experience: Array.isArray(body.experience)
        ? body.experience
        : current.experience,
      skills: Array.isArray(body.skills) ? body.skills : current.skills,
      certificates: Array.isArray(body.certificates)
        ? body.certificates
        : current.certificates,
      projects: Array.isArray(body.projects) ? body.projects : current.projects,
      updated_at: new Date().toISOString(),
    };

    const extendedUpdatePayload = {
      ...baseUpdatePayload,
      education: Array.isArray(body.education)
        ? body.education
        : Array.isArray(current.education)
        ? current.education
        : [],
      portfolio_links: Array.isArray(body.portfolioLinks)
        ? body.portfolioLinks
        : Array.isArray(current.portfolio_links)
        ? current.portfolio_links
        : [],
    };

    const updatePayload = baseUpdatePayload;
    let {data: updated, error: updateError} = await admin
      .from('profiles')
      .update(extendedUpdatePayload)
      .eq('id', user.id)
      .select('*')
      .single();

    let usedMetadataFallback = false;
    const missingExtendedCol = Boolean(
      updateError &&
        /education|portfolio_links|column.*does not exist|schema cache/i.test(
          updateError.message || ''
        )
    );
    if (missingExtendedCol) {
      const retry = await admin
        .from('profiles')
        .update(baseUpdatePayload)
        .eq('id', user.id)
        .select('*')
        .single();
      updated = retry.data;
      updateError = retry.error;
      usedMetadataFallback = !updateError && Boolean(updated);
    }

    if (updateError || !updated) {
      res
        .status(400)
        .json({error: updateError?.message || 'Failed to update profile.'});
      return;
    }

    let fallbackPortfolioLinks: unknown[] | null = null;
    let fallbackEducation: unknown[] | null = null;
    if (usedMetadataFallback) {
      const existingMeta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const nextMeta: Record<string, unknown> = {...existingMeta};
      let shouldWriteMeta = false;
      if (Array.isArray(body.portfolioLinks)) {
        nextMeta.portfolio_links = body.portfolioLinks;
        fallbackPortfolioLinks = body.portfolioLinks;
        shouldWriteMeta = true;
      } else if (Array.isArray(existingMeta.portfolio_links)) {
        fallbackPortfolioLinks = existingMeta.portfolio_links;
      }
      if (Array.isArray(body.education)) {
        nextMeta.education = body.education;
        fallbackEducation = body.education;
        shouldWriteMeta = true;
      } else if (Array.isArray(existingMeta.education)) {
        fallbackEducation = existingMeta.education;
      }
      if (shouldWriteMeta) {
        const metaUpdate = await admin.auth.admin.updateUserById(user.id, {
          user_metadata: nextMeta,
        });
        if (metaUpdate.error) {
          res.status(500).json({
            error:
              'Database is missing the portfolio_links column (run migration 013) and fallback save failed.',
          });
          return;
        }
        invalidateVerifiedTokenCacheForUser(user.id);
      }
    }

    const removedUrls: Array<string | null | undefined> = [];
    if (current.avatar_url && updatePayload.avatar_url !== current.avatar_url) {
      removedUrls.push(current.avatar_url);
    }
    if (current.banner_url && updatePayload.banner_url !== current.banner_url) {
      removedUrls.push(current.banner_url);
    }
    if (removedUrls.length > 0) {
      await removeStorageFilesByUrls(admin, removedUrls);
    }

    const {count} = await admin
      .from('supporter_requests')
      .select('id', {count: 'exact', head: true})
      .eq('status', 'accepted')
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`);

    const mappedUpdated = mapProfileRow(updated as ProfileRow, count ?? 0);
    if (fallbackPortfolioLinks !== null) {
      mappedUpdated.portfolioLinks = fallbackPortfolioLinks;
    }
    if (fallbackEducation !== null) {
      mappedUpdated.education = fallbackEducation;
    }

    broadcastLiveEvent('profile', {userId: user.id});
    res.json({profile: mappedUpdated});
  });

  // Mark user online when app/website is opened
  router.post('/heartbeat', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const now = new Date().toISOString();
    await admin
      .from('profiles')
      .update({last_seen_at: now})
      .eq('id', user.id);

    broadcastLiveEvent('presence', {userId: user.id});
    res.json({ok: true, lastSeenAt: now});
  });

  // Mark user offline immediately when app/website is closed or signed out
  router.post('/offline', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    await admin
      .from('profiles')
      .update({last_seen_at: null})
      .eq('id', user.id);

    broadcastLiveEvent('presence', {userId: user.id});
    res.json({ok: true});
  });

  // List member profiles for directory / supporter lookup
  router.get('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const [{data, error}, {data: acceptedConnections}] = await Promise.all([
      admin
        .from('profiles')
        .select('*')
        .order('created_at', {ascending: false}),
      admin
        .from('supporter_requests')
        .select('sender_id, recipient_id')
        .eq('status', 'accepted'),
    ]);

    if (error) {
      res.status(500).json({error: 'Failed to load profiles.'});
      return;
    }

    const supporterCounts = new Map<string, Set<string>>();
    for (const rel of acceptedConnections ?? []) {
      const a = String(rel.sender_id ?? '');
      const b = String(rel.recipient_id ?? '');
      if (!a || !b || a === b) continue;
      if (!supporterCounts.has(a)) supporterCounts.set(a, new Set());
      if (!supporterCounts.has(b)) supporterCounts.set(b, new Set());
      supporterCounts.get(a)!.add(b);
      supporterCounts.get(b)!.add(a);
    }

    const profiles = (data ?? []).map((row) => {
      const count = supporterCounts.get(String((row as ProfileRow).id))?.size ?? 0;
      return mapProfileRow(row as ProfileRow, count);
    });
    res.json({profiles});
  });

  // Read signed-in user's preferences & privacy flags
  router.get('/settings', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    await admin
      .from('user_settings')
      .upsert(
        {user_id: user.id},
        {onConflict: 'user_id', ignoreDuplicates: true}
      );

    const {data, error} = await admin
      .from('user_settings')
      .select('*')
      .eq('user_id', user.id)
      .single();

    if (error || !data) {
      res.status(500).json({error: 'Failed to load settings.'});
      return;
    }

    res.json({
      settings: {
        emailDigest: Boolean(data.email_digest),
        liveSessionReminders: Boolean(data.live_session_reminders),
        jobMatchAlerts: Boolean(data.job_match_alerts),
        publicPassport: Boolean(data.public_passport),
        openToRecruiters: Boolean(data.open_to_recruiters),
        twoFactorEnabled: Boolean(data.two_factor_enabled),
      },
    });
  });

  // Persist user preference toggles in user_settings
  router.patch('/settings', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const body = req.body ?? {};
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.emailDigest === 'boolean') {
      updates.email_digest = body.emailDigest;
    }
    if (typeof body.liveSessionReminders === 'boolean') {
      updates.live_session_reminders = body.liveSessionReminders;
    }
    if (typeof body.jobMatchAlerts === 'boolean') {
      updates.job_match_alerts = body.jobMatchAlerts;
    }
    if (typeof body.publicPassport === 'boolean') {
      updates.public_passport = body.publicPassport;
    }
    if (typeof body.openToRecruiters === 'boolean') {
      updates.open_to_recruiters = body.openToRecruiters;
    }

    const {data, error} = await admin
      .from('user_settings')
      .upsert(
        {user_id: user.id, ...updates},
        {onConflict: 'user_id'}
      )
      .select('*')
      .single();

    if (error || !data) {
      res.status(500).json({error: 'Failed to save settings.'});
      return;
    }

    res.json({
      settings: {
        emailDigest: Boolean(data.email_digest),
        liveSessionReminders: Boolean(data.live_session_reminders),
        jobMatchAlerts: Boolean(data.job_match_alerts),
        publicPassport: Boolean(data.public_passport),
        openToRecruiters: Boolean(data.open_to_recruiters),
        twoFactorEnabled: Boolean(data.two_factor_enabled),
      },
    });
  });

  // Owner only: delete any other user account and cascade all their content
  router.delete('/:userId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const targetUserId = String(req.params.userId ?? '').trim();
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        targetUserId
      )
    ) {
      res.status(400).json({error: 'Invalid user ID.'});
      return;
    }

    if (targetUserId === user.id) {
      res.status(400).json({
        error: 'Use Settings -> Delete account to delete your own account.',
      });
      return;
    }

    const {data: callerProfile} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const callerFlags = callerProfile as {
      is_owner?: boolean;
      is_manager?: boolean;
      is_admin?: boolean;
    } | null;
    if (
      !callerFlags?.is_owner &&
      !callerFlags?.is_manager &&
      !callerFlags?.is_admin &&
      !isOfficialOwnerEmail(user.email)
    ) {
      res.status(403).json({error: 'Only owners, managers, or admins can delete user accounts.'});
      return;
    }

    const {data: targetProfile} = await admin
      .from('profiles')
      .select('id, email, is_owner')
      .eq('id', targetUserId)
      .maybeSingle();

    if (!targetProfile) {
      res.status(404).json({error: 'User not found.'});
      return;
    }

    if (isPrimaryOwnerEmail((targetProfile as {email?: string}).email)) {
      res.status(403).json({
        error: 'Primary Owner Ali Ahmad cannot be deleted.',
      });
      return;
    }

    const {error: deleteError} = await cascadeDeleteUserAndData(
      admin,
      targetUserId
    );
    if (deleteError) {
      res.status(500).json({
        error: deleteError,
      });
      return;
    }

    broadcastLiveEvent('profile', {userId: targetUserId});
    broadcastLiveEvent('supporters');
    broadcastLiveEvent('posts');
    broadcastLiveEvent('communities');
    res.json({deletedUserId: targetUserId});
  });

  // Owner / Admin: manage Owner, Instructor, and Verified badges (Passport No. assigned ONLY if Verified)
  router.patch('/:userId/badges', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const targetUserId = String(req.params.userId ?? '').trim();
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        targetUserId
      )
    ) {
      res.status(400).json({error: 'Invalid user ID.'});
      return;
    }

    const {data: callerProfile} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const callerFlags = callerProfile as {
      is_owner?: boolean;
      is_manager?: boolean;
      is_admin?: boolean;
    } | null;
    const callerIsActualOwner =
      Boolean(callerFlags?.is_owner) || isOfficialOwnerEmail(user.email);
    const callerIsManager = Boolean(callerFlags?.is_manager);
    const callerIsAdmin = Boolean(callerFlags?.is_admin);
    const callerIsOwnerOrManager = callerIsActualOwner || callerIsManager || callerIsAdmin;

    if (!callerIsOwnerOrManager) {
      res.status(403).json({error: 'Only owners, managers, or admins can manage user badges.'});
      return;
    }

    const {data: targetProfile, error: targetErr} = await admin
      .from('profiles')
      .select('*')
      .eq('id', targetUserId)
      .maybeSingle();

    if (targetErr || !targetProfile) {
      res.status(404).json({error: 'User not found.'});
      return;
    }

    const targetRow = targetProfile as ProfileRow;
    const targetIsOwner = Boolean(targetRow.is_owner);

    if (targetIsOwner && !callerIsActualOwner) {
      res.status(403).json({error: 'Only an Owner can modify an Owner account.'});
      return;
    }

    const body = req.body ?? {};
    const requestedIsOwner =
      typeof body.isOwner === 'boolean' ? body.isOwner : undefined;
    const requestedIsManager =
      typeof body.isManager === 'boolean' ? body.isManager : undefined;
    const requestedIsAdmin =
      typeof body.isAdmin === 'boolean' ? body.isAdmin : undefined;
    const requestedIsInstructor =
      typeof body.isInstructor === 'boolean' ? body.isInstructor : undefined;
    const requestedIsVerified =
      typeof body.isVerified === 'boolean' ? body.isVerified : undefined;

    const requestedHasSilver =
      typeof body.hasSilverPassport === 'boolean' ? body.hasSilverPassport : undefined;
    const requestedHasGolden =
      typeof body.hasGoldenPassport === 'boolean' ? body.hasGoldenPassport : undefined;

    const requestedPassportType =
      body.passportType === 'talent' ||
      body.passportType === 'employer' ||
      body.passportType === 'both'
        ? (body.passportType as 'talent' | 'employer' | 'both')
        : body.passportType === null
          ? null
          : undefined;

    if (requestedIsOwner !== undefined && !callerIsActualOwner) {
      res.status(403).json({error: 'Only Owners can grant or remove the Owner badge.'});
      return;
    }

    if (
      targetUserId === user.id &&
      Boolean(targetRow.is_owner) &&
      requestedIsOwner === false
    ) {
      res.status(403).json({error: 'Owners cannot remove their own Owner badge.'});
      return;
    }

    if (requestedIsManager !== undefined && !callerIsOwnerOrManager) {
      res.status(403).json({error: 'Only Owners or Managers can grant or remove the Manager badge.'});
      return;
    }

    if (
      targetUserId === user.id &&
      callerIsManager &&
      requestedIsManager === false &&
      !callerIsActualOwner
    ) {
      res.status(403).json({error: 'Managers cannot remove their own Manager badge.'});
      return;
    }

    if (requestedIsAdmin !== undefined && !callerIsOwnerOrManager) {
      res.status(403).json({error: 'Only Owners or Managers can grant or remove the Admin badge.'});
      return;
    }

    if (requestedIsInstructor !== undefined && !callerIsOwnerOrManager) {
      res.status(403).json({error: 'Only Owners or Managers can grant or remove the Instructor badge.'});
      return;
    }

    const nextIsOwner =
      requestedIsOwner !== undefined ? requestedIsOwner : Boolean(targetRow.is_owner);
    const nextIsManager =
      requestedIsManager !== undefined ? requestedIsManager : Boolean(targetRow.is_manager);
    const nextIsInstructor =
      requestedIsInstructor !== undefined
        ? requestedIsInstructor
        : Boolean(targetRow.is_instructor);
    const nextIsAdmin =
      requestedIsAdmin !== undefined ? requestedIsAdmin : Boolean(targetRow.is_admin);

    const existingFlags = resolveDualPassportFlags(targetRow);
    let nextHasSilver = existingFlags.hasSilverPassport;
    let nextHasGolden = existingFlags.hasGoldenPassport;

    if (requestedHasSilver !== undefined || requestedHasGolden !== undefined) {
      if (requestedHasSilver !== undefined) nextHasSilver = requestedHasSilver;
      if (requestedHasGolden !== undefined) nextHasGolden = requestedHasGolden;
    } else if (requestedPassportType !== undefined) {
      if (requestedPassportType === 'both') {
        nextHasSilver = true;
        nextHasGolden = true;
      } else if (requestedPassportType === 'employer') {
        nextHasSilver = false;
        nextHasGolden = true;
      } else if (requestedPassportType === 'talent') {
        nextHasSilver = true;
        nextHasGolden = false;
      } else {
        nextHasSilver = false;
        nextHasGolden = false;
      }
    } else if (requestedIsVerified !== undefined) {
      if (requestedIsVerified) {
        if (!nextHasSilver && !nextHasGolden) nextHasSilver = true;
      } else {
        nextHasSilver = false;
        nextHasGolden = false;
      }
    }

    const nextPassportType: 'talent' | 'employer' | 'both' | null =
      nextHasSilver && nextHasGolden
        ? 'both'
        : nextHasGolden
          ? 'employer'
          : nextHasSilver
            ? 'talent'
            : null;
    const nextIsVerified = nextHasSilver || nextHasGolden;
    const nextHasPassport = nextIsVerified;

    let nextPassportId: string | null = targetRow.passport_id;
    if (nextIsVerified) {
      if (!nextPassportId || !/^[A-Z]{4}-\d{6}$/.test(nextPassportId)) {
        const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        let generated = '';
        for (let attempt = 0; attempt < 20; attempt += 1) {
          const prefix =
            alphabet[Math.floor(Math.random() * alphabet.length)] +
            alphabet[Math.floor(Math.random() * alphabet.length)] +
            alphabet[Math.floor(Math.random() * alphabet.length)] +
            alphabet[Math.floor(Math.random() * alphabet.length)];
          const digits = String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
          const candidate = `${prefix}-${digits}`;
          const {data: collision} = await admin
            .from('profiles')
            .select('id')
            .eq('passport_id', candidate)
            .maybeSingle();
          if (!collision) {
            generated = candidate;
            break;
          }
        }
        nextPassportId = generated || `AXON-${String(Date.now()).slice(-6)}`;
      }
    } else {
      nextPassportId = null;
    }

    const nextBadge: 'none' | 'available' | 'hiring' =
      nextHasPassport || nextIsOwner || nextIsAdmin
        ? targetRow.badge ?? 'none'
        : 'none';

    rememberUserPassports(targetUserId, {
      hasSilverPassport: nextHasSilver,
      hasGoldenPassport: nextHasGolden,
    });

    const baseUpdatePayload = {
      is_owner: nextIsOwner,
      is_admin: nextIsAdmin,
      is_instructor: nextIsInstructor,
      has_passport: nextHasPassport,
      is_verified: nextIsVerified,
      passport_id: nextPassportId,
      badge: nextBadge,
      updated_at: new Date().toISOString(),
    };
    const updatePayloadWithManager = {
      ...baseUpdatePayload,
      is_manager: nextIsManager,
    };

    let updated: Record<string, unknown> | null = null;
    let updateErr: {message?: string} | null = null;

    const attempts: Record<string, unknown>[] = [
      {
        ...updatePayloadWithManager,
        has_silver_passport: nextHasSilver,
        has_golden_passport: nextHasGolden,
        passport_type: nextPassportType,
      },
      {
        ...baseUpdatePayload,
        has_silver_passport: nextHasSilver,
        has_golden_passport: nextHasGolden,
        passport_type: nextPassportType,
      },
      {
        ...updatePayloadWithManager,
        passport_type: nextPassportType === 'both' ? 'employer' : nextPassportType,
      },
      {
        ...baseUpdatePayload,
        passport_type: nextPassportType === 'both' ? 'employer' : nextPassportType,
      },
      updatePayloadWithManager,
      baseUpdatePayload,
    ];

    let managerColumnMissing = false;
    for (const payload of attempts) {
      const attemptRes = await admin
        .from('profiles')
        .update(payload)
        .eq('id', targetUserId)
        .select('*')
        .single();
      if (!attemptRes.error && attemptRes.data) {
        updated = attemptRes.data as Record<string, unknown>;
        updateErr = null;
        if (!('is_manager' in payload)) {
          managerColumnMissing = true;
        }
        break;
      }
      updateErr = attemptRes.error;
    }

    if (managerColumnMissing && requestedIsManager !== undefined) {
      res.status(409).json({
        error:
          'Database migration 007_manager_badge.sql must be run in Supabase SQL Editor before assigning Manager badges.',
      });
      return;
    }

    if (updateErr || !updated) {
      res.status(500).json({
        error: updateErr?.message || 'Failed to update user badges.',
      });
      return;
    }

    if (targetUserId !== user.id) {
      const parts: string[] = [];
      if (nextIsOwner) parts.push('Owner');
      if (nextIsManager) parts.push('Manager');
      if (nextIsAdmin) parts.push('Admin');
      if (nextIsInstructor) parts.push('Instructor');
      if (nextHasGolden) parts.push('Golden E-Passport');
      if (nextHasSilver) parts.push('Silver E-Passport');
      await admin.from('notifications').insert({
        user_id: targetUserId,
        actor_id: user.id,
        title: `Your account badges were updated (${parts.join(' · ') || 'None'})`,
        target_tab: 'profile',
      });
    }

    const {count} = await admin
      .from('supporter_requests')
      .select('id', {count: 'exact', head: true})
      .eq('status', 'accepted')
      .or(`sender_id.eq.${targetUserId},recipient_id.eq.${targetUserId}`);

    broadcastLiveEvent('profile', {userId: targetUserId});
    broadcastLiveEvent('supporters');
    broadcastLiveEvent('posts');
    res.json({
      profile: mapProfileRow(
        {
          ...updated,
          is_manager: managerColumnMissing ? Boolean(targetRow.is_manager) : nextIsManager,
          has_silver_passport: nextHasSilver,
          has_golden_passport: nextHasGolden,
          passport_type: nextPassportType,
        } as unknown as ProfileRow,
        count ?? 0
      ),
    });
  });

  return router;
}
