import crypto from 'crypto';
import {Router, type Request, type Response} from 'express';
import {isOfficialOwnerEmail} from '../lib/ownerAccess.ts';
import {resolveDualPassportFlags} from '../lib/passportFlags.ts';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {
  DEFAULT_JOB_RATE_LABEL,
  formatRelativeTimePk,
  PAKISTAN_COUNTRY,
} from '../lib/pakistanLocale.ts';
import {removeStorageFilesByUrls} from '../lib/storageCleanup.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_PRICING = new Set(['Fixed price', 'Hourly']);
const ALLOWED_CV_DATA_PREFIXES = [
  'data:application/pdf;',
  'data:application/msword;',
  'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;',
  'data:image/png;',
  'data:image/jpeg;',
  'data:image/jpg;',
  'data:image/webp;',
];
const MAX_CV_URL_LENGTH = 7_500_000;
const ALLOWED_IMAGE_DATA_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
  'data:image/gif;base64,',
];
const MAX_LOGO_URL_LENGTH = 3_500_000;

const companyLogoFallback = new Map<string, string | null>();
const positionsFallback = new Map<string, number>();
const MAX_OPP_REPORTS_LOG = 1000;
const opportunityReportsLog: Array<{
  reportId: string;
  opportunityId: string;
  reporterId: string;
  reason: string;
  details: string | null;
  createdAt: string;
}> = [];
const cvMetaFallback = new Map<
  string,
  {
    cvUrl?: string | null;
    cvName?: string | null;
    portfolioUrl?: string | null;
    status?: string;
  }
>();

function parseSafePortfolioUrl(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    return parsed.toString().slice(0, 500);
  } catch {
    return undefined;
  }
}

function isSafeImageUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_LOGO_URL_LENGTH) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }
  const lower = trimmed.toLowerCase();
  return ALLOWED_IMAGE_DATA_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function isSafeCvUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_CV_URL_LENGTH) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return true;
  }
  const lower = trimmed.toLowerCase();
  return ALLOWED_CV_DATA_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function isMissingColumnError(
  err: {code?: string; message?: string} | null | undefined,
  column: string
): boolean {
  if (!err) return false;
  if (err.code === '42703' || err.code === 'PGRST204') return true;
  return String(err.message ?? '').toLowerCase().includes(column.toLowerCase());
}

function formatApplicantCode(profile: {
  id: string;
  passport_id?: string | null;
  has_passport?: boolean | null;
  is_verified?: boolean | null;
}): string {
  if (profile.passport_id && profile.passport_id.trim()) {
    return profile.passport_id.trim();
  }
  return `AX-${profile.id.replace(/-/g, '').slice(0, 5).toUpperCase()}`;
}

function normalizeAppStatus(
  raw?: string | null
): 'submitted' | 'in_progress' | 'completed' | 'hired' | 'rejected' {
  if (
    raw === 'hired' ||
    raw === 'rejected' ||
    raw === 'in_progress' ||
    raw === 'completed'
  ) {
    return raw;
  }
  return 'submitted';
}

function formatRelativeTime(isoDate: string): string {
  return formatRelativeTimePk(isoDate);
}

function deriveOpportunityTags(row: {
  is_remote: boolean;
  pricing_type: string;
  experience_level?: string | null;
}): string[] {
  const tags: string[] = [];
  if (row.is_remote) tags.push('Remote');
  if (row.pricing_type) tags.push(row.pricing_type);
  if (row.experience_level && row.experience_level.trim()) {
    tags.push(row.experience_level.trim());
  }
  return tags;
}

function mapOpportunityRow(
  row: {
    id: string;
    posted_by_id: string;
    title: string;
    company: string;
    company_logo_url?: string | null;
    country: string;
    rate_label: string;
    is_remote: boolean;
    pricing_type: string;
    duration?: string | null;
    experience_level?: string | null;
    positions?: number | null;
    description?: string | null;
    responsibilities?: unknown;
    requirements?: unknown;
    created_at: string;
  },
  postedByName: string,
  applied: boolean,
  userSkillNames: string[],
  applicantsCount?: number,
  myApplicationStatus?:
    | 'submitted'
    | 'in_progress'
    | 'completed'
    | 'hired'
    | 'rejected'
) {
  const tags = deriveOpportunityTags(row);
  const haystack = `${row.title} ${row.description ?? ''}`.toLowerCase();
  const matchesSkills =
    userSkillNames.length === 0 ||
    userSkillNames.some((s) => haystack.includes(s.toLowerCase()));
  const rawLogo = row.company_logo_url ?? companyLogoFallback.get(row.id) ?? undefined;
  const companyLogoUrl = rawLogo && isSafeImageUrl(rawLogo) ? rawLogo : undefined;
  const rawPositions = row.positions ?? positionsFallback.get(row.id);
  const positions =
    typeof rawPositions === 'number' && Number.isInteger(rawPositions) && rawPositions > 0
      ? rawPositions
      : undefined;

  return {
    id: row.id,
    postedById: row.posted_by_id,
    postedByName,
    title: row.title,
    company: row.company,
    ...(companyLogoUrl ? {companyLogoUrl} : {}),
    country: row.country,
    postedAgo: formatRelativeTime(row.created_at),
    rateLabel: row.rate_label,
    tags,
    isRemote: Boolean(row.is_remote),
    pricingType: (row.pricing_type === 'Hourly' ? 'Hourly' : 'Fixed price') as
      | 'Fixed price'
      | 'Hourly',
    matchesSkills,
    applied,
    ...(typeof applicantsCount === 'number' ? {applicantsCount} : {}),
    ...(myApplicationStatus ? {myApplicationStatus} : {}),
    duration: row.duration ?? undefined,
    experienceLevel: row.experience_level ?? undefined,
    ...(positions ? {positions} : {}),
    description: row.description ?? undefined,
    responsibilities: Array.isArray(row.responsibilities)
      ? row.responsibilities.map(String)
      : undefined,
    requirements: Array.isArray(row.requirements)
      ? row.requirements.map(String)
      : undefined,
  };
}

export function createOpportunitiesRouter(): Router {
  const router = Router();

  const requireAuth = async (req: Request, res: Response) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return null;
    }
    return user;
  };

  // GET /api/opportunities
  router.get('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const [{data: rows, error}, {data: myApps}, {data: myProfile}] =
      await Promise.all([
        admin
          .from('opportunities')
          .select('*')
          .order('created_at', {ascending: false}),
        admin
          .from('opportunity_applications')
          .select('id, opportunity_id, status')
          .eq('applicant_id', user.id),
        admin
          .from('profiles')
          .select('skills, is_owner, is_admin')
          .eq('id', user.id)
          .maybeSingle(),
      ]);

    if (error) {
      res.status(500).json({error: 'Failed to load opportunities.'});
      return;
    }

    const posterIds = Array.from(
      new Set((rows ?? []).map((r) => r.posted_by_id))
    );
    const posterNameMap = new Map<string, string>();
    if (posterIds.length > 0) {
      const {data: posters} = await admin
        .from('profiles')
        .select('id, full_name')
        .in('id', posterIds);
      for (const p of posters ?? []) {
        posterNameMap.set(p.id, p.full_name);
      }
    }

    // Strictly only the person who posted a job can see its applicant count
    const ownOppIds = (rows ?? [])
      .filter((r) => r.posted_by_id === user.id)
      .map((r) => r.id);

    const applicantCountMap = new Map<string, number>();
    if (ownOppIds.length > 0) {
      const {data: appRows} = await admin
        .from('opportunity_applications')
        .select('opportunity_id')
        .in('opportunity_id', ownOppIds);
      for (const app of appRows ?? []) {
        applicantCountMap.set(
          app.opportunity_id,
          (applicantCountMap.get(app.opportunity_id) ?? 0) + 1
        );
      }
    }

    const appliedIds = new Set<string>();
    const myStatusMap = new Map<
      string,
      'submitted' | 'in_progress' | 'completed' | 'hired' | 'rejected'
    >();
    for (const a of myApps ?? []) {
      appliedIds.add(a.opportunity_id);
      const fallbackStatus = cvMetaFallback.get(
        `${a.opportunity_id}:${user.id}`
      )?.status;
      myStatusMap.set(
        a.opportunity_id,
        normalizeAppStatus(fallbackStatus ?? a.status)
      );
    }

    const userSkills = Array.isArray(myProfile?.skills)
      ? myProfile.skills
          .map((s: {name?: string}) => String(s?.name ?? '').trim())
          .filter(Boolean)
      : [];

    res.json({
      opportunities: (rows ?? []).map((row) =>
        mapOpportunityRow(
          row,
          posterNameMap.get(row.posted_by_id) ?? 'Kevord Partner',
          appliedIds.has(row.id),
          userSkills,
          ownOppIds.includes(row.id)
            ? applicantCountMap.get(row.id) ?? 0
            : undefined,
          myStatusMap.get(row.id)
        )
      ),
    });
  });

  // POST /api/opportunities (open to any authenticated user)
  router.post('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const {data: myProfile} = await admin
      .from('profiles')
      .select('id, full_name')
      .eq('id', user.id)
      .maybeSingle();

    const title = String(req.body?.title ?? '').trim();
    const company = String(req.body?.company ?? '').trim() || 'Kevord Partner';
    const country = String(req.body?.country ?? '').trim() || PAKISTAN_COUNTRY;
    const rateLabel = String(req.body?.rateLabel ?? '').trim() || DEFAULT_JOB_RATE_LABEL;
    const pricingType = String(req.body?.pricingType ?? 'Fixed price').trim();
    const isRemote = Boolean(req.body?.isRemote);
    const rawLogoUrl = req.body?.companyLogoUrl;
    const companyLogoUrl =
      rawLogoUrl === undefined || rawLogoUrl === null || String(rawLogoUrl).trim() === ''
        ? null
        : isSafeImageUrl(rawLogoUrl)
          ? rawLogoUrl.trim()
          : undefined;
    if (companyLogoUrl === undefined) {
      res.status(400).json({
        error: 'Invalid company logo. Please upload a PNG, JPEG, WebP, or GIF image (max 3 MB).',
      });
      return;
    }
    const duration =
      typeof req.body?.duration === 'string' && req.body.duration.trim()
        ? req.body.duration.trim().slice(0, 80)
        : null;
    const experienceLevel =
      typeof req.body?.experienceLevel === 'string' &&
      req.body.experienceLevel.trim()
        ? req.body.experienceLevel.trim().slice(0, 80)
        : null;
    const rawPositions = req.body?.positions;
    const parsedPositions =
      rawPositions === undefined || rawPositions === null || String(rawPositions).trim() === ''
        ? 1
        : Number(rawPositions);
    if (!Number.isInteger(parsedPositions) || parsedPositions < 1 || parsedPositions > 500) {
      res.status(400).json({error: 'Positions must be a whole number between 1 and 500.'});
      return;
    }
    const description =
      typeof req.body?.description === 'string' && req.body.description.trim()
        ? req.body.description.trim().slice(0, 3000)
        : null;
    const responsibilities = Array.isArray(req.body?.responsibilities)
      ? req.body.responsibilities
          .map((item: unknown) => String(item ?? '').trim())
          .filter(Boolean)
          .slice(0, 20)
      : [];
    const requirements = Array.isArray(req.body?.requirements)
      ? req.body.requirements
          .map((item: unknown) => String(item ?? '').trim())
          .filter(Boolean)
          .slice(0, 20)
      : [];

    if (title.length < 3 || title.length > 140) {
      res
        .status(400)
        .json({error: 'Opportunity title must be 3 to 140 characters.'});
      return;
    }
    if (!VALID_PRICING.has(pricingType)) {
      res.status(400).json({error: 'Invalid pricing type.'});
      return;
    }

    const basePayload = {
      posted_by_id: user.id,
      title,
      company: company.slice(0, 100),
      country: country.slice(0, 80),
      rate_label: rateLabel.slice(0, 60),
      is_remote: isRemote,
      pricing_type: pricingType,
      duration,
      experience_level: experienceLevel,
      description,
      responsibilities,
      requirements,
    };

    let {data: inserted, error: insertError} = await admin
      .from('opportunities')
      .insert({
        ...basePayload,
        company_logo_url: companyLogoUrl,
        positions: parsedPositions,
      })
      .select('*')
      .single();

    let usedExtraFallback = false;
    if (
      insertError &&
      (isMissingColumnError(insertError, 'company_logo_url') ||
        isMissingColumnError(insertError, 'positions'))
    ) {
      usedExtraFallback = true;
      const retry = await admin
        .from('opportunities')
        .insert(basePayload)
        .select('*')
        .single();
      inserted = retry.data;
      insertError = retry.error;
    }

    if (insertError || !inserted) {
      res.status(500).json({error: 'Failed to create opportunity.'});
      return;
    }

    if (usedExtraFallback) {
      if (companyLogoUrl) {
        companyLogoFallback.set(inserted.id, companyLogoUrl);
      }
      positionsFallback.set(inserted.id, parsedPositions);
    }

    broadcastLiveEvent('opportunities');
    res.status(201).json({
      opportunity: mapOpportunityRow(
        inserted,
        myProfile?.full_name ?? 'Kevord Member',
        false,
        []
      ),
    });
  });

  // PATCH /api/opportunities/:id (poster, owner, or admin)
  router.patch('/:id', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const opportunityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(opportunityId)) {
      res.status(400).json({error: 'Invalid opportunity ID.'});
      return;
    }

    const [{data: existing}, {data: callerProfile}] = await Promise.all([
      admin.from('opportunities').select('*').eq('id', opportunityId).maybeSingle(),
      admin.from('profiles').select('id, full_name, is_admin, is_owner, is_manager').eq('id', user.id).maybeSingle(),
    ]);

    if (!existing) {
      res.status(404).json({error: 'Opportunity not found.'});
      return;
    }

    const callerFlags = callerProfile as {is_admin?: boolean; is_owner?: boolean; is_manager?: boolean; full_name?: string} | null;
    const isAdminOrOwner = Boolean(
      callerFlags?.is_owner ||
        callerFlags?.is_manager ||
        callerFlags?.is_admin ||
        isOfficialOwnerEmail(user.email)
    );
    if (existing.posted_by_id !== user.id && !isAdminOrOwner) {
      res.status(403).json({error: 'Only the poster or an admin can edit this opportunity.'});
      return;
    }

    const baseUpdates: Record<string, unknown> = {};
    const extraUpdates: Record<string, unknown> = {};
    let nextLogo: string | null | undefined;
    let nextPositions: number | undefined;

    if (typeof req.body?.title === 'string') {
      const nextTitle = req.body.title.trim();
      if (nextTitle.length < 3 || nextTitle.length > 140) {
        res.status(400).json({error: 'Opportunity title must be 3 to 140 characters.'});
        return;
      }
      baseUpdates.title = nextTitle;
    }
    if (typeof req.body?.company === 'string' && req.body.company.trim()) {
      baseUpdates.company = req.body.company.trim().slice(0, 100);
    }
    if (typeof req.body?.country === 'string' && req.body.country.trim()) {
      baseUpdates.country = req.body.country.trim().slice(0, 80);
    }
    if (typeof req.body?.rateLabel === 'string' && req.body.rateLabel.trim()) {
      baseUpdates.rate_label = req.body.rateLabel.trim().slice(0, 60);
    }
    if (typeof req.body?.isRemote === 'boolean') {
      baseUpdates.is_remote = req.body.isRemote;
    }
    if (typeof req.body?.pricingType === 'string') {
      const nextPricing = req.body.pricingType.trim();
      if (!VALID_PRICING.has(nextPricing)) {
        res.status(400).json({error: 'Invalid pricing type.'});
        return;
      }
      baseUpdates.pricing_type = nextPricing;
    }
    if (req.body?.duration !== undefined) {
      baseUpdates.duration =
        typeof req.body.duration === 'string' && req.body.duration.trim()
          ? req.body.duration.trim().slice(0, 80)
          : null;
    }
    if (req.body?.experienceLevel !== undefined) {
      baseUpdates.experience_level =
        typeof req.body.experienceLevel === 'string' && req.body.experienceLevel.trim()
          ? req.body.experienceLevel.trim().slice(0, 80)
          : null;
    }
    if (req.body?.description !== undefined) {
      baseUpdates.description =
        typeof req.body.description === 'string' && req.body.description.trim()
          ? req.body.description.trim().slice(0, 3000)
          : null;
    }
    if (Array.isArray(req.body?.responsibilities)) {
      baseUpdates.responsibilities = req.body.responsibilities
        .map((item: unknown) => String(item ?? '').trim())
        .filter(Boolean)
        .slice(0, 20);
    }
    if (Array.isArray(req.body?.requirements)) {
      baseUpdates.requirements = req.body.requirements
        .map((item: unknown) => String(item ?? '').trim())
        .filter(Boolean)
        .slice(0, 20);
    }
    if (req.body?.companyLogoUrl !== undefined) {
      const rawLogo = req.body.companyLogoUrl;
      if (rawLogo === null || String(rawLogo).trim() === '') {
        nextLogo = null;
      } else if (isSafeImageUrl(rawLogo)) {
        nextLogo = rawLogo.trim();
      } else {
        res.status(400).json({
          error: 'Invalid company logo. Please upload a PNG, JPEG, WebP, or GIF image (max 3 MB).',
        });
        return;
      }
      extraUpdates.company_logo_url = nextLogo;
    }
    if (req.body?.positions !== undefined) {
      const parsedPos = Number(req.body.positions);
      if (!Number.isInteger(parsedPos) || parsedPos < 1 || parsedPos > 500) {
        res.status(400).json({error: 'Positions must be a whole number between 1 and 500.'});
        return;
      }
      nextPositions = parsedPos;
      extraUpdates.positions = parsedPos;
    }

    let updatedRow = existing;
    const combined = {...baseUpdates, ...extraUpdates};
    if (Object.keys(combined).length > 0) {
      let {data: resRow, error: updateErr} = await admin
        .from('opportunities')
        .update(combined)
        .eq('id', opportunityId)
        .select('*')
        .single();

      if (
        updateErr &&
        (isMissingColumnError(updateErr, 'company_logo_url') ||
          isMissingColumnError(updateErr, 'positions'))
      ) {
        if (Object.keys(baseUpdates).length > 0) {
          const retry = await admin
            .from('opportunities')
            .update(baseUpdates)
            .eq('id', opportunityId)
            .select('*')
            .single();
          resRow = retry.data;
          updateErr = retry.error;
        } else {
          resRow = existing;
          updateErr = null;
        }
      }

      if (updateErr || !resRow) {
        res.status(500).json({error: 'Failed to update opportunity.'});
        return;
      }
      updatedRow = resRow;
      if (nextLogo !== undefined) {
        if (nextLogo) companyLogoFallback.set(opportunityId, nextLogo);
        else companyLogoFallback.delete(opportunityId);
      }
      if (nextPositions !== undefined) {
        positionsFallback.set(opportunityId, nextPositions);
      }
    }

    broadcastLiveEvent('opportunities');
    res.json({
      opportunity: mapOpportunityRow(
        updatedRow,
        callerFlags?.full_name ?? 'Kevord Member',
        false,
        []
      ),
    });
  });

  // DELETE /api/opportunities/:id
  router.delete('/:id', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const opportunityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(opportunityId)) {
      res.status(400).json({error: 'Invalid opportunity ID.'});
      return;
    }

    const [{data: existing}, {data: callerProfile}] = await Promise.all([
      admin
        .from('opportunities')
        .select('id, posted_by_id')
        .eq('id', opportunityId)
        .maybeSingle(),
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    ]);

    const callerFlags = callerProfile as {is_admin?: boolean; is_owner?: boolean; is_manager?: boolean} | null;
    const callerIsOwner = Boolean(
      callerFlags?.is_owner ||
        callerFlags?.is_manager ||
        isOfficialOwnerEmail(user.email)
    );
    const isAdminUser = Boolean(callerIsOwner || callerFlags?.is_admin);

    if (!existing) {
      res.status(404).json({error: 'Opportunity not found.'});
      return;
    }
    if (existing.posted_by_id !== user.id && !isAdminUser) {
      res
        .status(403)
        .json({error: 'You can only delete opportunities you posted.'});
      return;
    }
    if (existing.posted_by_id !== user.id && !callerIsOwner) {
      const {data: posterProfile} = await admin
        .from('profiles')
        .select('*')
        .eq('id', existing.posted_by_id)
        .maybeSingle();
      if ((posterProfile as {is_owner?: boolean} | null)?.is_owner) {
        res
          .status(403)
          .json({error: 'Only an Owner can delete an Owner opportunity.'});
        return;
      }
    }

    const cvUrlsToRemove: Array<string | null | undefined> = [];
    try {
      const {data: apps} = await admin
        .from('opportunity_applications')
        .select('applicant_id, cv_url')
        .eq('opportunity_id', opportunityId);
      for (const app of apps ?? []) {
        const typed = app as {applicant_id?: string; cv_url?: string | null};
        cvUrlsToRemove.push(typed.cv_url);
        if (typed.applicant_id) {
          const cached = cvMetaFallback.get(
            `${opportunityId}:${typed.applicant_id}`
          );
          if (cached?.cvUrl) cvUrlsToRemove.push(cached.cvUrl);
          cvMetaFallback.delete(`${opportunityId}:${typed.applicant_id}`);
        }
      }
    } catch {
      // cv_url column may not exist on older schemas
    }

    const {error} = await admin
      .from('opportunities')
      .delete()
      .eq('id', opportunityId);

    if (error) {
      res.status(500).json({error: 'Failed to delete opportunity.'});
      return;
    }

    const cachedLogo = companyLogoFallback.get(opportunityId);
    companyLogoFallback.delete(opportunityId);
    positionsFallback.delete(opportunityId);
    if (cachedLogo) {
      cvUrlsToRemove.push(cachedLogo);
    }

    if (cvUrlsToRemove.length > 0) {
      await removeStorageFilesByUrls(admin, cvUrlsToRemove);
    }

    broadcastLiveEvent('opportunities');
    res.json({deletedId: opportunityId});
  });

  // POST /api/opportunities/:id/apply (verified E-Passport required; Available or Default badge)
  router.post('/:id/apply', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const opportunityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(opportunityId)) {
      res.status(400).json({error: 'Invalid opportunity ID.'});
      return;
    }

    const [{data: myProfile}, {data: opportunity}] = await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin
        .from('opportunities')
        .select('id, title, posted_by_id')
        .eq('id', opportunityId)
        .maybeSingle(),
    ]);

    const myFlags = myProfile as {
      id?: string;
      is_admin?: boolean;
      is_owner?: boolean;
      is_manager?: boolean;
      has_passport?: boolean;
      is_verified?: boolean;
      passport_type?: string | null;
      has_silver_passport?: boolean | null;
      has_golden_passport?: boolean | null;
    } | null;
    const isOwnerUser = Boolean(
      myFlags?.is_owner ||
        myFlags?.is_manager ||
        isOfficialOwnerEmail(user.email)
    );
    const passportFlags = myFlags ? resolveDualPassportFlags(myFlags) : null;

    if (!opportunity) {
      res.status(404).json({error: 'Opportunity not found.'});
      return;
    }
    if (opportunity.posted_by_id === user.id) {
      res
        .status(400)
        .json({error: 'You cannot apply to your own opportunity.'});
      return;
    }
    if (!myProfile || (!isOwnerUser && !passportFlags?.hasSilverPassport)) {
      res.status(403).json({
        error: passportFlags?.hasGoldenPassport
          ? 'Golden E-Passport holders cannot apply to jobs. Add a Silver E-Passport to apply and get hired.'
          : 'Activate a Silver E-Passport to apply for opportunities.',
      });
      return;
    }

    const coverNote =
      typeof req.body?.note === 'string'
        ? req.body.note.trim().slice(0, 2000)
        : '';
    if (!coverNote) {
      res.status(400).json({error: 'A proposal is required to apply.'});
      return;
    }

    const rawCvUrl = req.body?.cvUrl;
    const cvUrl =
      rawCvUrl === undefined || rawCvUrl === null || rawCvUrl === ''
        ? null
        : isSafeCvUrl(rawCvUrl)
          ? rawCvUrl.trim()
          : undefined;
    if (cvUrl === undefined) {
      res.status(400).json({
        error: 'Invalid CV file. Please upload a PDF, DOC, DOCX, or image file.',
      });
      return;
    }
    if (!cvUrl) {
      res.status(400).json({error: 'Please upload your CV to apply.'});
      return;
    }

    const cvName =
      typeof req.body?.cvName === 'string' && req.body.cvName.trim()
        ? req.body.cvName.trim().slice(0, 160)
        : null;

    const portfolioUrl = parseSafePortfolioUrl(req.body?.portfolioUrl);
    if (portfolioUrl === undefined) {
      res.status(400).json({
        error: 'Please enter a valid portfolio URL starting with https:// or http://.',
      });
      return;
    }

    const fullPayload: Record<string, unknown> = {
      opportunity_id: opportunityId,
      applicant_id: user.id,
      cover_note: coverNote,
      status: 'submitted',
      cv_url: cvUrl,
      cv_name: cvName,
      portfolio_url: portfolioUrl,
    };

    let {error: insertError} = await admin
      .from('opportunity_applications')
      .insert(fullPayload);

    if (
      insertError &&
      (isMissingColumnError(insertError, 'cv_url') ||
        isMissingColumnError(insertError, 'cv_name') ||
        isMissingColumnError(insertError, 'portfolio_url'))
    ) {
      cvMetaFallback.set(`${opportunityId}:${user.id}`, {
        cvUrl,
        cvName,
        portfolioUrl,
        status: 'submitted',
      });
      const fallbackPayload: Record<string, unknown> = {
        opportunity_id: opportunityId,
        applicant_id: user.id,
        cover_note: coverNote,
        status: 'submitted',
      };
      if (!isMissingColumnError(insertError, 'cv_url')) {
        fallbackPayload.cv_url = cvUrl;
      }
      if (!isMissingColumnError(insertError, 'cv_name')) {
        fallbackPayload.cv_name = cvName;
      }
      const fallbackRes = await admin
        .from('opportunity_applications')
        .insert(fallbackPayload);
      insertError = fallbackRes.error;
      if (
        insertError &&
        (isMissingColumnError(insertError, 'cv_url') ||
          isMissingColumnError(insertError, 'cv_name'))
      ) {
        const minRes = await admin.from('opportunity_applications').insert({
          opportunity_id: opportunityId,
          applicant_id: user.id,
          cover_note: coverNote,
          status: 'submitted',
        });
        insertError = minRes.error;
      }
    }

    if (insertError) {
      if (insertError.code === '23505') {
        res.status(409).json({error: 'Already applied to this opportunity.'});
        return;
      }
      res.status(500).json({error: 'Failed to submit application.'});
      return;
    }

    await admin.from('notifications').insert({
      user_id: opportunity.posted_by_id,
      actor_id: user.id,
      title: `${myProfile.full_name} applied to "${opportunity.title}"`,
      target_tab: 'jobs',
    });

    broadcastLiveEvent('opportunities');
    res.status(201).json({applied: true, opportunityId, status: 'submitted'});
  });

  // GET /api/opportunities/:id/applications (strictly ONLY the person who posted the job)
  router.get('/:id/applications', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const opportunityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(opportunityId)) {
      res.status(400).json({error: 'Invalid opportunity ID.'});
      return;
    }

    const {data: opportunity} = await admin
      .from('opportunities')
      .select('id, posted_by_id, title')
      .eq('id', opportunityId)
      .maybeSingle();

    if (!opportunity) {
      res.status(404).json({error: 'Opportunity not found.'});
      return;
    }
    if (opportunity.posted_by_id !== user.id) {
      res.status(403).json({
        error: 'Only the person who posted this job can view its applicants.',
      });
      return;
    }

    const {data: appRows, error: appsError} = await admin
      .from('opportunity_applications')
      .select('*')
      .eq('opportunity_id', opportunityId)
      .order('created_at', {ascending: false});

    if (appsError) {
      res.status(500).json({error: 'Failed to load applicants.'});
      return;
    }

    const applicantIds = Array.from(
      new Set((appRows ?? []).map((a) => String(a.applicant_id)))
    );
    const profileMap = new Map<
      string,
      {
        id: string;
        full_name: string;
        initials: string;
        avatar_url?: string | null;
        headline?: string | null;
        passport_id?: string | null;
        has_passport?: boolean | null;
        is_verified?: boolean | null;
      }
    >();

    if (applicantIds.length > 0) {
      const {data: profiles} = await admin
        .from('profiles')
        .select(
          'id, full_name, initials, avatar_url, headline, passport_id, has_passport, is_verified'
        )
        .in('id', applicantIds);
      for (const p of profiles ?? []) {
        profileMap.set(p.id, p);
      }
    }

    const applications = (appRows ?? []).map((row) => {
      const typed = row as {
        id: string;
        opportunity_id: string;
        applicant_id: string;
        cover_note?: string | null;
        cv_url?: string | null;
        cv_name?: string | null;
        portfolio_url?: string | null;
        status?: string | null;
        created_at: string;
      };
      const profile = profileMap.get(typed.applicant_id);
      const fallback = cvMetaFallback.get(
        `${opportunityId}:${typed.applicant_id}`
      );
      const resolvedCvUrl = typed.cv_url ?? fallback?.cvUrl ?? undefined;
      const resolvedCvName = typed.cv_name ?? fallback?.cvName ?? undefined;
      const resolvedPortfolioUrl = parseSafePortfolioUrl(
        typed.portfolio_url ?? fallback?.portfolioUrl
      );
      return {
        id: typed.id,
        opportunityId: typed.opportunity_id,
        applicantId: typed.applicant_id,
        applicantName: profile?.full_name ?? 'Member',
        applicantInitials: profile?.initials ?? 'M',
        applicantAvatarUrl: profile?.avatar_url ?? undefined,
        applicantHeadline: profile?.headline ?? undefined,
        applicantCode: profile
          ? formatApplicantCode(profile)
          : `AX-${typed.applicant_id.replace(/-/g, '').slice(0, 5).toUpperCase()}`,
        coverNote: typed.cover_note ?? undefined,
        cvUrl:
          resolvedCvUrl && isSafeCvUrl(resolvedCvUrl)
            ? resolvedCvUrl
            : undefined,
        cvName: resolvedCvName,
        portfolioUrl:
          typeof resolvedPortfolioUrl === 'string'
            ? resolvedPortfolioUrl
            : undefined,
        status: normalizeAppStatus(fallback?.status ?? typed.status),
        appliedAgo: formatRelativeTime(typed.created_at),
        createdAt: typed.created_at,
      };
    });

    res.json({applications});
  });

  // PATCH /api/opportunities/:id/applications/:applicationId (hire/reject)
  router.patch('/:id/applications/:applicationId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const opportunityId = String(req.params.id ?? '').trim();
    const applicationId = String(req.params.applicationId ?? '').trim();
    if (!UUID_REGEX.test(opportunityId) || !UUID_REGEX.test(applicationId)) {
      res.status(400).json({error: 'Invalid opportunity or application ID.'});
      return;
    }

    const requestedStatus = String(req.body?.status ?? '').trim().toLowerCase();
    if (requestedStatus !== 'hired' && requestedStatus !== 'rejected') {
      res
        .status(400)
        .json({error: 'Status must be either "hired" or "rejected".'});
      return;
    }

    const [{data: opportunity}, {data: appRow}] = await Promise.all([
      admin
        .from('opportunities')
        .select('id, posted_by_id, title')
        .eq('id', opportunityId)
        .maybeSingle(),
      admin
        .from('opportunity_applications')
        .select('id, applicant_id, opportunity_id')
        .eq('id', applicationId)
        .eq('opportunity_id', opportunityId)
        .maybeSingle(),
    ]);

    if (!opportunity) {
      res.status(404).json({error: 'Opportunity not found.'});
      return;
    }
    if (!appRow) {
      res.status(404).json({error: 'Application not found.'});
      return;
    }

    if (opportunity.posted_by_id !== user.id) {
      res.status(403).json({
        error: 'Only the person who posted this job can update application status.',
      });
      return;
    }

    const dbStatus = requestedStatus;
    const {error: updateError} = await admin
      .from('opportunity_applications')
      .update({status: dbStatus})
      .eq('id', applicationId)
      .eq('opportunity_id', opportunityId);

    const cacheKey = `${opportunityId}:${appRow.applicant_id}`;
    const existingCache = cvMetaFallback.get(cacheKey) ?? {};

    if (updateError) {
      if (
        String(updateError.code) === '23514' ||
        String(updateError.message ?? '').toLowerCase().includes('status')
      ) {
        // Older DB constraint before migration 009; cache in memory and mirror to legacy status
        cvMetaFallback.set(cacheKey, {
          ...existingCache,
          status: requestedStatus,
        });
        await admin
          .from('opportunity_applications')
          .update({
            status: requestedStatus === 'hired' ? 'completed' : 'submitted',
          })
          .eq('id', applicationId);
      } else {
        res.status(500).json({error: 'Failed to update application status.'});
        return;
      }
    } else {
      cvMetaFallback.set(cacheKey, {
        ...existingCache,
        status: requestedStatus,
      });
    }

    await admin.from('notifications').insert({
      user_id: appRow.applicant_id,
      actor_id: user.id,
      title:
        requestedStatus === 'hired'
          ? `You were hired for "${opportunity.title}"`
          : `Your application for "${opportunity.title}" was rejected`,
      target_tab: 'jobs',
    });

    broadcastLiveEvent('opportunities');
    broadcastLiveEvent('notifications');
    res.json({
      ok: true,
      applicationId,
      opportunityId,
      status: requestedStatus,
    });
  });

  // POST /api/opportunities/:id/report
  router.post('/:id/report', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const opportunityId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(opportunityId)) {
      res.status(400).json({error: 'Invalid opportunity ID.'});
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

    const {data: opp} = await admin
      .from('opportunities')
      .select('id')
      .eq('id', opportunityId)
      .maybeSingle();

    if (!opp) {
      res.status(404).json({error: 'Opportunity not found.'});
      return;
    }

    const reportId = crypto.randomUUID();
    opportunityReportsLog.push({
      reportId,
      opportunityId,
      reporterId: user.id,
      reason,
      details,
      createdAt: new Date().toISOString(),
    });
    if (opportunityReportsLog.length > MAX_OPP_REPORTS_LOG) {
      opportunityReportsLog.splice(0, opportunityReportsLog.length - MAX_OPP_REPORTS_LOG);
    }

    res.status(201).json({ok: true, reportId});
  });

  return router;
}
