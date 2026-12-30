import {Router, type Request, type Response} from 'express';
import {generateTreasuryReference, recordTreasuryEntry} from '../lib/jazzcash.ts';
import {resolveDualPassportFlags} from '../lib/passportFlags.ts';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {removeStorageFilesByUrls} from '../lib/storageCleanup.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_CATEGORIES = new Set(['Frontend', 'Cloud', 'Security', 'Systems']);
const VALID_LEVELS = new Set(['Beginner', 'Intermediate', 'Advanced']);
const ALLOWED_DATA_IMAGE_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
  'data:image/gif;base64,',
];
const MAX_BANNER_URL_LENGTH = 3_500_000;

interface CourseRow {
  id: string;
  creator_id: string;
  title: string;
  instructor: string;
  category: string;
  level: string;
  total_seats: number | null;
  seats_left: number | null;
  price: number | string;
  meeting_link?: string | null;
  banner_url?: string | null;
  shade_variant: number;
}

interface EnrolledUserSummary {
  id: string;
  name: string;
  initials: string;
}

function normalizeBannerUrl(raw: unknown): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  if (raw === undefined || raw === null) {
    return {valid: true, value: null};
  }
  const trimmed = String(raw).trim();
  if (!trimmed) {
    return {valid: true, value: null};
  }
  if (trimmed.length > MAX_BANNER_URL_LENGTH) {
    return {
      valid: false,
      value: null,
      error: 'Course banner image is too large. Please upload a smaller image.',
    };
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return {valid: true, value: parsed.toString()};
      }
    } catch {
      return {
        valid: false,
        value: null,
        error: 'Enter a valid HTTP/HTTPS image URL or upload an image file.',
      };
    }
  }
  const lower = trimmed.toLowerCase();
  if (ALLOWED_DATA_IMAGE_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return {valid: true, value: trimmed};
  }
  return {
    valid: false,
    value: null,
    error: 'Only PNG, JPEG, WebP, or GIF banner images are allowed.',
  };
}

const MAX_MEETING_LINK_LENGTH = 300;

function normalizeMeetingLink(raw: unknown): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  if (raw === undefined || raw === null) {
    return {valid: true, value: null};
  }
  const trimmed = String(raw).trim();
  if (!trimmed) {
    return {valid: true, value: null};
  }
  if (trimmed.length > MAX_MEETING_LINK_LENGTH) {
    return {
      valid: false,
      value: null,
      error: `Google Meet link must be ${MAX_MEETING_LINK_LENGTH} characters or fewer.`,
    };
  }

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      value: null,
      error: 'Enter a valid Google Meet link (e.g. https://meet.google.com/abc-defg-hij).',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    parsed.protocol !== 'https:' ||
    (hostname !== 'meet.google.com' && !hostname.endsWith('.meet.google.com'))
  ) {
    return {
      valid: false,
      value: null,
      error: 'Only HTTPS Google Meet links (https://meet.google.com/...) are allowed.',
    };
  }

  return {valid: true, value: parsed.toString()};
}

function mapCourseRow(
  row: CourseRow,
  enrolled: boolean,
  canViewMeeting: boolean,
  ownerName?: string,
  enrolledUsers?: EnrolledUserSummary[],
  creatorAvatarUrl?: string,
  creatorInitials?: string
) {
  return {
    id: row.id,
    creatorId: row.creator_id,
    ...(creatorAvatarUrl ? {creatorAvatarUrl} : {}),
    ...(creatorInitials ? {creatorInitials} : {}),
    ownerName: ownerName || row.instructor,
    title: row.title,
    instructor: row.instructor,
    category: row.category as 'Frontend' | 'Cloud' | 'Security' | 'Systems',
    level: row.level as 'Beginner' | 'Intermediate' | 'Advanced',
    seatsLeft:
      row.seats_left === null || row.seats_left === undefined
        ? null
        : Number(row.seats_left),
    price: Number(row.price ?? 0),
    ...(canViewMeeting && row.meeting_link ? {meetingLink: row.meeting_link} : {}),
    ...(row.banner_url ? {bannerUrl: row.banner_url} : {}),
    shadeVariant: ((row.shade_variant ?? 0) % 3) as 0 | 1 | 2,
    enrolled,
    ...(enrolledUsers ? {enrolledUsers} : {}),
  };
}

async function getCallerRoles(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  userId: string
): Promise<{
  isOwner: boolean;
  isInstructor: boolean;
  isAdmin: boolean;
  isVerified: boolean;
  passportType?: 'talent' | 'employer' | 'both';
}> {
  const {data} = await admin
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  const row = data as {
    id?: string;
    is_admin?: boolean;
    is_owner?: boolean;
    is_manager?: boolean;
    is_instructor?: boolean;
    has_passport?: boolean;
    is_verified?: boolean;
    passport_type?: string | null;
    has_silver_passport?: boolean | null;
    has_golden_passport?: boolean | null;
  } | null;
  const flags = row ? resolveDualPassportFlags(row) : null;
  return {
    isOwner: Boolean(row?.is_owner || row?.is_manager),
    isInstructor: Boolean(row?.is_instructor),
    isAdmin: Boolean(row?.is_admin),
    isVerified: Boolean(flags?.hasPassport),
    passportType: flags?.passportType,
  };
}

async function isCallerAdmin(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  userId: string
): Promise<boolean> {
  const roles = await getCallerRoles(admin, userId);
  return roles.isOwner || roles.isAdmin;
}

async function buildCoursesResponse(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  userId: string,
  callerIsAdmin: boolean,
  courseId?: string,
  callerIsOwner = false,
  callerIsInstructor = false
) {
  let courseQuery = admin
    .from('courses')
    .select('*')
    .order('created_at', {ascending: false});

  if (courseId) {
    courseQuery = courseQuery.eq('id', courseId);
  }

  const [{data: courseRows, error}, {data: myEnrollments}] = await Promise.all([
    courseQuery,
    admin.from('course_enrollments').select('course_id').eq('user_id', userId),
  ]);

  if (error) {
    throw new Error('Failed to load courses.');
  }

  const rows = (courseRows ?? []) as CourseRow[];
  const enrolledIds = new Set((myEnrollments ?? []).map((item) => item.course_id));
  const courseIds = rows.map((r) => r.id);

  const creatorIds = Array.from(new Set(rows.map((r) => r.creator_id).filter(Boolean)));
  const manageableCourseIds = rows
    .filter(
      (r) =>
        callerIsOwner ||
        callerIsAdmin ||
        (callerIsInstructor && r.creator_id === userId)
    )
    .map((r) => r.id);
  let allEnrollments: {course_id: string; user_id: string}[] = [];
  if (manageableCourseIds.length > 0) {
    const {data: enrollmentRows} = await admin
      .from('course_enrollments')
      .select('course_id, user_id')
      .in('course_id', manageableCourseIds);
    allEnrollments = (enrollmentRows ?? []) as {course_id: string; user_id: string}[];
  }

  const profileIds = new Set<string>(creatorIds);
  for (const enr of allEnrollments) {
    profileIds.add(enr.user_id);
  }

  const profileMap = new Map<
    string,
    {id: string; full_name: string; initials: string; avatar_url?: string | null}
  >();
  if (profileIds.size > 0) {
    const {data: profileRows} = await admin
      .from('profiles')
      .select('id, full_name, initials, avatar_url')
      .in('id', Array.from(profileIds));
    for (const p of profileRows ?? []) {
      profileMap.set(p.id, p);
    }
  }

  return rows.map((row) => {
    const ownerProfile = profileMap.get(row.creator_id);
    const canSeeEnrolledUsers =
      callerIsOwner ||
      callerIsAdmin ||
      (callerIsInstructor && row.creator_id === userId);
    const enrolledUsers = canSeeEnrolledUsers
      ? allEnrollments
          .filter((enr) => enr.course_id === row.id)
          .map((enr) => {
            const learner = profileMap.get(enr.user_id);
            return {
              id: enr.user_id,
              name: learner?.full_name ?? 'Member',
              initials: learner?.initials ?? 'AM',
            };
          })
      : undefined;

    const isEnrolled = enrolledIds.has(row.id);
    const canViewMeeting = isEnrolled || row.creator_id === userId || callerIsOwner;
    return mapCourseRow(
      row,
      isEnrolled,
      canViewMeeting,
      ownerProfile?.full_name,
      enrolledUsers,
      ownerProfile?.avatar_url ?? undefined,
      ownerProfile?.initials
    );
  });
}

export function createCoursesRouter(): Router {
  const router = Router();

  const requireAuth = async (req: Request, res: Response) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return null;
    }
    return user;
  };

  // GET /api/courses
  router.get('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    try {
      const roles = await getCallerRoles(admin, user.id);
      const courses = await buildCoursesResponse(
        admin,
        user.id,
        roles.isOwner || roles.isAdmin,
        undefined,
        roles.isOwner,
        roles.isInstructor
      );
      res.json({courses});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load courses.',
      });
    }
  });

  // POST /api/courses (Owners and Instructors only)
  router.post('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const title = String(req.body?.title ?? '').trim();
    const rawCategory = String(req.body?.category ?? 'Frontend').trim();
    const rawLevel = String(req.body?.level ?? 'Intermediate').trim();
    const rawTotalSeats = req.body?.totalSeats;
    const isUnlimitedSeats =
      rawTotalSeats === undefined ||
      rawTotalSeats === null ||
      String(rawTotalSeats).trim() === '';
    const totalSeats = isUnlimitedSeats ? null : Number(rawTotalSeats);
    const rawPrice = req.body?.price;
    const priceDigits =
      rawPrice === undefined || rawPrice === null
        ? ''
        : String(rawPrice).replace(/\D/g, '');
    const price = priceDigits ? Number.parseInt(priceDigits, 10) : 0;
    const meetingCheck = normalizeMeetingLink(req.body?.meetingLink);
    const bannerCheck = normalizeBannerUrl(req.body?.bannerUrl);

    if (title.length < 3 || title.length > 120) {
      res
        .status(400)
        .json({error: 'Course title must be between 3 and 120 characters.'});
      return;
    }
    if (!VALID_CATEGORIES.has(rawCategory)) {
      res.status(400).json({error: 'Invalid course category.'});
      return;
    }
    if (!VALID_LEVELS.has(rawLevel)) {
      res.status(400).json({error: 'Invalid course level.'});
      return;
    }
    if (
      totalSeats !== null &&
      (!Number.isInteger(totalSeats) || totalSeats < 1 || totalSeats > 500)
    ) {
      res
        .status(400)
        .json({error: 'Total seats must be a whole number between 1 and 500, or empty for unlimited.'});
      return;
    }
    if (!Number.isFinite(price) || price < 0 || price > 10000000) {
      res.status(400).json({error: 'Course price must be between PKR 0 and PKR 10,000,000.'});
      return;
    }
    if (!meetingCheck.valid) {
      res.status(400).json({error: meetingCheck.error || 'Invalid Google Meet link.'});
      return;
    }
    if (!bannerCheck.valid) {
      res.status(400).json({error: bannerCheck.error || 'Invalid course banner image.'});
      return;
    }

    const {data: callerProfile} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const callerRow = callerProfile as {
      is_instructor?: boolean;
      is_owner?: boolean;
      is_manager?: boolean;
      full_name?: string;
    } | null;
    const callerHasOwnerAccess = Boolean(callerRow?.is_owner || callerRow?.is_manager);
    if (!callerHasOwnerAccess && !callerRow?.is_instructor) {
      res.status(403).json({
        error: 'Only Instructors, Owners, or Managers can create courses.',
      });
      return;
    }

    const requestedCreatorId = String(req.body?.creatorId ?? '').trim();
    let creatorId = user.id;
    let ownerFullName = callerRow?.full_name ?? 'Kevord Instructor';
    if (requestedCreatorId && callerHasOwnerAccess) {
      if (!UUID_REGEX.test(requestedCreatorId)) {
        res.status(400).json({error: 'Invalid owner ID.'});
        return;
      }
      const {data: ownerRow} = await admin
        .from('profiles')
        .select('id, full_name')
        .eq('id', requestedCreatorId)
        .maybeSingle();
      if (!ownerRow) {
        res.status(404).json({error: 'Selected course owner not found.'});
        return;
      }
      creatorId = ownerRow.id;
      ownerFullName = ownerRow.full_name;
    }

    const instructor =
      String(req.body?.instructor ?? '').trim() ||
      ownerFullName ||
      'Kevord Instructor';

    const {count} = await admin
      .from('courses')
      .select('id', {count: 'exact', head: true});

    const {data: inserted, error: insertError} = await admin
      .from('courses')
      .insert({
        creator_id: creatorId,
        title,
        instructor: instructor.slice(0, 80),
        category: rawCategory,
        level: rawLevel,
        total_seats: totalSeats,
        seats_left: totalSeats,
        price: Math.round(price * 100) / 100,
        meeting_link: meetingCheck.value,
        banner_url: bannerCheck.value,
        shade_variant: (count ?? 0) % 3,
      })
      .select('*')
      .single();

    if (insertError || !inserted) {
      res.status(500).json({error: 'Failed to create course.'});
      return;
    }

    broadcastLiveEvent('courses');
    res.status(201).json({
      course: mapCourseRow(inserted as CourseRow, false, true, ownerFullName, []),
    });
  });

  // PATCH /api/courses/:id/banner (Course creator or Owner only)
  router.patch('/:id/banner', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const courseId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(courseId)) {
      res.status(400).json({error: 'Invalid course ID.'});
      return;
    }

    const bannerCheck = normalizeBannerUrl(req.body?.bannerUrl);
    if (!bannerCheck.valid) {
      res.status(400).json({error: bannerCheck.error || 'Invalid course banner image.'});
      return;
    }

    const [{data: existingCourse}, roles] = await Promise.all([
      admin.from('courses').select('*').eq('id', courseId).maybeSingle(),
      getCallerRoles(admin, user.id),
    ]);

    if (!existingCourse) {
      res.status(404).json({error: 'Course not found.'});
      return;
    }

    if (existingCourse.creator_id !== user.id && !roles.isOwner) {
      res.status(403).json({
        error: 'Only the course creator or an Owner can update the course banner.',
      });
      return;
    }

    const {error: updateErr} = await admin
      .from('courses')
      .update({banner_url: bannerCheck.value})
      .eq('id', courseId);

    if (updateErr) {
      res.status(500).json({error: 'Failed to update course banner.'});
      return;
    }

    try {
      const [updatedCourse] = await buildCoursesResponse(
        admin,
        user.id,
        roles.isOwner || roles.isAdmin,
        courseId,
        roles.isOwner,
        roles.isInstructor
      );
      broadcastLiveEvent('courses');
      res.json({course: updatedCourse});
    } catch {
      res.status(500).json({error: 'Banner updated, but failed to reload course.'});
    }
  });

  // PATCH /api/courses/:id/meeting-link (Course creator or Owner only)
  router.patch('/:id/meeting-link', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const courseId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(courseId)) {
      res.status(400).json({error: 'Invalid course ID.'});
      return;
    }

    const meetingCheck = normalizeMeetingLink(req.body?.meetingLink);
    if (!meetingCheck.valid) {
      res.status(400).json({error: meetingCheck.error || 'Invalid Google Meet link.'});
      return;
    }

    const [{data: existingCourse}, roles] = await Promise.all([
      admin.from('courses').select('*').eq('id', courseId).maybeSingle(),
      getCallerRoles(admin, user.id),
    ]);

    if (!existingCourse) {
      res.status(404).json({error: 'Course not found.'});
      return;
    }

    if (existingCourse.creator_id !== user.id && !roles.isOwner) {
      res.status(403).json({
        error: 'Only the course creator or an Owner can edit the Google Meet link.',
      });
      return;
    }

    const {error: updateErr} = await admin
      .from('courses')
      .update({meeting_link: meetingCheck.value})
      .eq('id', courseId);

    if (updateErr) {
      res.status(500).json({error: 'Failed to update Google Meet link.'});
      return;
    }

    try {
      const [updatedCourse] = await buildCoursesResponse(
        admin,
        user.id,
        roles.isOwner || roles.isAdmin,
        courseId,
        roles.isOwner,
        roles.isInstructor
      );
      broadcastLiveEvent('courses');
      res.json({course: updatedCourse});
    } catch {
      res.status(500).json({error: 'Link updated, but failed to reload course.'});
    }
  });

  // PATCH /api/courses/:id (Admin only — change course owner / instructor)
  router.patch('/:id', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const courseId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(courseId)) {
      res.status(400).json({error: 'Invalid course ID.'});
      return;
    }

    const callerIsAdmin = await isCallerAdmin(admin, user.id);
    if (!callerIsAdmin) {
      res.status(403).json({error: 'Only admins can update course ownership.'});
      return;
    }

    const {data: existingCourse} = await admin
      .from('courses')
      .select('*')
      .eq('id', courseId)
      .maybeSingle();

    if (!existingCourse) {
      res.status(404).json({error: 'Course not found.'});
      return;
    }

    const updates: Record<string, unknown> = {};
    const requestedCreatorId = String(req.body?.creatorId ?? '').trim();
    if (requestedCreatorId) {
      if (!UUID_REGEX.test(requestedCreatorId)) {
        res.status(400).json({error: 'Invalid owner user ID.'});
        return;
      }
      const {data: newOwner} = await admin
        .from('profiles')
        .select('id, full_name')
        .eq('id', requestedCreatorId)
        .maybeSingle();
      if (!newOwner) {
        res.status(404).json({error: 'Selected owner user not found.'});
        return;
      }
      updates.creator_id = newOwner.id;
      if (req.body?.syncInstructor !== false) {
        updates.instructor = String(newOwner.full_name).slice(0, 80);
      }
    }

    if (typeof req.body?.instructor === 'string' && req.body.instructor.trim()) {
      updates.instructor = req.body.instructor.trim().slice(0, 80);
    }

    if (Object.keys(updates).length > 0) {
      const {error: updateErr} = await admin
        .from('courses')
        .update(updates)
        .eq('id', courseId);
      if (updateErr) {
        res.status(500).json({error: 'Failed to update course owner.'});
        return;
      }
    }

    try {
      const [updatedCourse] = await buildCoursesResponse(
        admin,
        user.id,
        true,
        courseId
      );
      broadcastLiveEvent('courses');
      res.json({course: updatedCourse});
    } catch {
      res.status(500).json({error: 'Course updated, but failed to reload.'});
    }
  });

  // POST /api/courses/:id/enrollments (Owner/Admin any course, Instructor own course)
  router.post('/:id/enrollments', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const courseId = String(req.params.id ?? '').trim();
    const targetUserId = String(req.body?.userId ?? '').trim();
    if (!UUID_REGEX.test(courseId) || !UUID_REGEX.test(targetUserId)) {
      res.status(400).json({error: 'Invalid course or user ID.'});
      return;
    }

    const [
      {data: course},
      {data: targetProfile},
      {data: existingEnrollment},
      roles,
    ] = await Promise.all([
      admin.from('courses').select('*').eq('id', courseId).maybeSingle(),
      admin
        .from('profiles')
        .select('id, full_name')
        .eq('id', targetUserId)
        .maybeSingle(),
      admin
        .from('course_enrollments')
        .select('course_id')
        .eq('course_id', courseId)
        .eq('user_id', targetUserId)
        .maybeSingle(),
      getCallerRoles(admin, user.id),
    ]);

    if (!course) {
      res.status(404).json({error: 'Course not found.'});
      return;
    }

    const canManageEnrollments =
      roles.isOwner ||
      roles.isAdmin ||
      (roles.isInstructor && course.creator_id === user.id);
    if (!canManageEnrollments) {
      res
        .status(403)
        .json({error: 'Only the Owner or this course Instructor can add learners.'});
      return;
    }
    if (!targetProfile) {
      res.status(404).json({error: 'Target user not found.'});
      return;
    }
    if (course.creator_id === targetUserId) {
      res.status(400).json({error: 'Course creators cannot be enrolled in their own course.'});
      return;
    }

    if (!existingEnrollment) {
      if (course.seats_left !== null && course.total_seats !== null) {
        if (course.seats_left > 0) {
          await admin
            .from('courses')
            .update({seats_left: course.seats_left - 1})
            .eq('id', courseId);
        } else {
          await admin
            .from('courses')
            .update({total_seats: course.total_seats + 1, seats_left: 0})
            .eq('id', courseId);
        }
      }

      const {error: enrollErr} = await admin.from('course_enrollments').insert({
        course_id: courseId,
        user_id: targetUserId,
      });

      if (enrollErr) {
        res.status(500).json({error: 'Failed to add user to course.'});
        return;
      }

      if (targetUserId !== user.id) {
        await admin.from('notifications').insert({
          user_id: targetUserId,
          actor_id: user.id,
          title: `You were added to ${course.title}`,
          target_tab: 'courses',
        });
      }
    }

    try {
      const [updatedCourse] = await buildCoursesResponse(
        admin,
        user.id,
        roles.isOwner || roles.isAdmin,
        courseId,
        roles.isOwner,
        roles.isInstructor
      );
      broadcastLiveEvent('courses');
      res.json({course: updatedCourse});
    } catch {
      res.status(500).json({error: 'User added, but failed to reload course.'});
    }
  });

  // DELETE /api/courses/:id/enrollments/:userId (Owner/Admin any course, Instructor own course)
  router.delete('/:id/enrollments/:userId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const courseId = String(req.params.id ?? '').trim();
    const targetUserId = String(req.params.userId ?? '').trim();
    if (!UUID_REGEX.test(courseId) || !UUID_REGEX.test(targetUserId)) {
      res.status(400).json({error: 'Invalid course or user ID.'});
      return;
    }

    const [{data: course}, {data: existingEnrollment}, roles] = await Promise.all([
      admin.from('courses').select('*').eq('id', courseId).maybeSingle(),
      admin
        .from('course_enrollments')
        .select('course_id')
        .eq('course_id', courseId)
        .eq('user_id', targetUserId)
        .maybeSingle(),
      getCallerRoles(admin, user.id),
    ]);

    if (!course) {
      res.status(404).json({error: 'Course not found.'});
      return;
    }

    const canManageEnrollments =
      roles.isOwner ||
      roles.isAdmin ||
      (roles.isInstructor && course.creator_id === user.id);
    if (!canManageEnrollments) {
      res
        .status(403)
        .json({error: 'Only the Owner or this course Instructor can remove learners.'});
      return;
    }

    if (existingEnrollment) {
      const {error: delErr} = await admin
        .from('course_enrollments')
        .delete()
        .eq('course_id', courseId)
        .eq('user_id', targetUserId);
      if (delErr) {
        res.status(500).json({error: 'Failed to remove user from course.'});
        return;
      }
      if (course.seats_left !== null && course.total_seats !== null) {
        const nextSeats = Math.min(course.total_seats, course.seats_left + 1);
        await admin
          .from('courses')
          .update({seats_left: nextSeats})
          .eq('id', courseId);
      }
    }

    try {
      const [updatedCourse] = await buildCoursesResponse(
        admin,
        user.id,
        roles.isOwner || roles.isAdmin,
        courseId,
        roles.isOwner,
        roles.isInstructor
      );
      broadcastLiveEvent('courses');
      res.json({course: updatedCourse});
    } catch {
      res.status(500).json({error: 'User removed, but failed to reload course.'});
    }
  });

  // POST /api/courses/:id/enroll (One-time paid self-enrollment)
  router.post('/:id/enroll', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const courseId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(courseId)) {
      res.status(400).json({error: 'Invalid course ID.'});
      return;
    }

    const [{data: course}, {data: existingEnrollment}, roles] =
      await Promise.all([
        admin.from('courses').select('*').eq('id', courseId).maybeSingle(),
        admin
          .from('course_enrollments')
          .select('course_id')
          .eq('course_id', courseId)
          .eq('user_id', user.id)
          .maybeSingle(),
        getCallerRoles(admin, user.id),
      ]);
    const callerIsAdmin = roles.isOwner || roles.isAdmin;

    if (!course) {
      res.status(404).json({error: 'Course not found.'});
      return;
    }

    if (course.creator_id === user.id) {
      res.status(400).json({error: 'Course creators cannot enroll in their own course.'});
      return;
    }

    if (existingEnrollment) {
      res.status(409).json({
        error: 'You are already enrolled in this course. Enrollment is one-time.',
      });
      return;
    }

    const coursePrice = Math.max(
      0,
      Math.round((Number(course.price) || 0) * 100) / 100
    );

    let chargedWalletBalance: number | undefined;
    let previousWalletBalance: number | undefined;

    if (coursePrice > 0) {
      await admin
        .from('wallet_accounts')
        .upsert({user_id: user.id}, {onConflict: 'user_id', ignoreDuplicates: true});

      const {data: wallet, error: walletErr} = await admin
        .from('wallet_accounts')
        .select('user_id, available_balance')
        .eq('user_id', user.id)
        .maybeSingle();

      if (walletErr || !wallet) {
        res.status(500).json({error: 'Unable to load your wallet account.'});
        return;
      }

      const currentBalance = Number(wallet.available_balance) || 0;
      if (currentBalance < coursePrice) {
        const needed = Math.max(
          0,
          Math.ceil((coursePrice - currentBalance) * 100) / 100
        );
        res.status(400).json({
          error: `Insufficient available balance (PKR ${currentBalance.toLocaleString()}). Deposit PKR ${needed.toLocaleString()} more in Finance to enroll.`,
        });
        return;
      }

      previousWalletBalance = Number(wallet.available_balance);
      const nextBalance = Math.round((currentBalance - coursePrice) * 100) / 100;
      const {data: deductedWallet, error: deductErr} = await admin
        .from('wallet_accounts')
        .update({
          available_balance: nextBalance,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id)
        .eq('available_balance', wallet.available_balance)
        .gte('available_balance', coursePrice)
        .select('user_id, available_balance')
        .maybeSingle();

      if (deductErr || !deductedWallet) {
        res.status(409).json({
          error: 'Wallet balance changed or is insufficient. Please refresh and try again.',
        });
        return;
      }
      chargedWalletBalance = Number(deductedWallet.available_balance);
    }

    const refundWalletIfCharged = async () => {
      if (coursePrice > 0 && previousWalletBalance !== undefined) {
        await admin
          .from('wallet_accounts')
          .update({
            available_balance: previousWalletBalance,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', user.id);
      }
    };

    let decrementedSeat = false;
    if (course.seats_left !== null) {
      if (course.seats_left <= 0) {
        await refundWalletIfCharged();
        res.status(400).json({error: 'No seats remaining in this course.'});
        return;
      }

      const {data: updatedCourseRow, error: updateError} = await admin
        .from('courses')
        .update({seats_left: course.seats_left - 1})
        .eq('id', courseId)
        .gt('seats_left', 0)
        .select('*')
        .maybeSingle();

      if (updateError || !updatedCourseRow) {
        await refundWalletIfCharged();
        res.status(409).json({error: 'No seats remaining in this course.'});
        return;
      }
      decrementedSeat = true;
    }

    const {error: enrollError} = await admin.from('course_enrollments').insert({
      course_id: courseId,
      user_id: user.id,
    });

    if (enrollError) {
      if (decrementedSeat && course.seats_left !== null) {
        await admin
          .from('courses')
          .update({seats_left: course.seats_left})
          .eq('id', courseId);
      }
      await refundWalletIfCharged();
      if (enrollError.code === '23505') {
        res.status(409).json({
          error: 'You are already enrolled in this course. Enrollment is one-time.',
        });
        return;
      }
      res.status(500).json({error: 'Failed to enroll in course.'});
      return;
    }

    const sideEffects: Promise<unknown>[] = [];
    if (coursePrice > 0) {
      const ref = generateTreasuryReference('AXCRS');
      sideEffects.push(
        Promise.resolve(
          admin.from('transactions').insert({
            user_id: user.id,
            kind: 'course_purchase',
            description: `Course enrollment: ${course.title}`,
            amount: -coursePrice,
          })
        ),
        recordTreasuryEntry(admin, {
          userId: user.id,
          kind: 'course_purchase',
          direction: 'inflow',
          amountPkr: coursePrice,
          referenceId: ref,
          paymentMethod: 'Wallet -> JazzCash Treasury',
          description: `Course enrollment (${course.title}) routed to JazzCash treasury`,
        })
      );
    }

    if (course.creator_id !== user.id) {
      sideEffects.push(
        (async () => {
          const {data: student} = await admin
            .from('profiles')
            .select('full_name')
            .eq('id', user.id)
            .maybeSingle();
          await admin.from('notifications').insert({
            user_id: course.creator_id,
            actor_id: user.id,
            title: `${student?.full_name ?? 'A learner'} enrolled in ${course.title}${coursePrice > 0 ? ` (PKR ${coursePrice.toLocaleString()})` : ''}`,
            target_tab: 'courses',
          });
        })()
      );
    }

    await Promise.allSettled(sideEffects);

    const [updatedCourse] = await buildCoursesResponse(
      admin,
      user.id,
      callerIsAdmin,
      courseId,
      roles.isOwner,
      roles.isInstructor
    );
    broadcastLiveEvent('courses');
    res.json({
      course: updatedCourse,
      enrolled: true,
      paidAmount: coursePrice,
      ...(chargedWalletBalance !== undefined
        ? {availableBalance: chargedWalletBalance}
        : {}),
    });
  });

  // DELETE /api/courses/:id (Admin only)
  router.delete('/:id', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const courseId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(courseId)) {
      res.status(400).json({error: 'Invalid course ID.'});
      return;
    }

    if (!(await isCallerAdmin(admin, user.id))) {
      res.status(403).json({error: 'Only admins can delete courses.'});
      return;
    }

    const {data: existing} = await admin
      .from('courses')
      .select('banner_url')
      .eq('id', courseId)
      .maybeSingle();

    const {error: delError} = await admin
      .from('courses')
      .delete()
      .eq('id', courseId);

    if (delError) {
      res.status(500).json({error: 'Failed to delete course.'});
      return;
    }

    await removeStorageFilesByUrls(admin, [existing?.banner_url]);

    broadcastLiveEvent('courses');
    res.json({deletedId: courseId});
  });

  return router;
}
