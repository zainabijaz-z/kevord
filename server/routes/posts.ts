import {Router, type Request, type Response} from 'express';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {isOfficialOwnerEmail} from '../lib/ownerAccess.ts';
import {removeStorageFilesByUrls} from '../lib/storageCleanup.ts';
import {
  addScheduledPost,
  ensureScheduledPostPublisher,
  getScheduledPostById,
  listScheduledPostsForUser,
  publishDueScheduledPosts,
  removeScheduledPost,
} from '../lib/scheduledPosts.ts';
import {formatRelativeTimePk} from '../lib/pakistanLocale.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

const VALID_TAGS = new Set(['News', 'Tip', 'Question', 'Achievement', 'Guide']);
const VALID_REPORT_REASONS = new Set([
  'Spam',
  'Harassment or abuse',
  'Misinformation',
  'Inappropriate content',
  'Other',
]);
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Track per-user reposts and submitted moderation reports in memory alongside DB counters
const repostersByPost = new Map<string, Set<string>>();
const postReports: Array<{
  id: string;
  postId: string;
  reporterId: string;
  reason: string;
  details: string;
  createdAt: string;
}> = [];

function cleanRoleLabel(raw?: string | null): string {
  const value = (raw ?? '').split('|')[0].trim();
  const lower = value.toLowerCase();
  if (!value || lower === 'kevord member' || lower === 'axion member') return '';
  return value;
}

function formatRelativeTime(isoDate: string): string {
  return formatRelativeTimePk(isoDate);
}

function getProfileHandle(
  profile?: {
    id: string;
    passport_id?: string | null;
    has_passport?: boolean;
    is_verified?: boolean;
  } | null
): string | undefined {
  if (!profile) return undefined;
  if (profile.has_passport && profile.is_verified && profile.passport_id) {
    return profile.passport_id;
  }
  return `AX-${profile.id.replace(/-/g, '').slice(0, 5).toUpperCase()}`;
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

function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return true;
  }
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('data:video/')) {
    return true;
  }
  return false;
}

export async function fetchPublicPostsForAuthor(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  authorId: string
) {
  const {data: postRows, error: postsError} = await admin
    .from('posts')
    .select('*')
    .eq('author_id', authorId)
    .order('created_at', {ascending: false})
    .limit(40);

  if (postsError || !postRows || postRows.length === 0) {
    return [];
  }

  const postIds = postRows.map((p) => p.id);
  const [{data: postLikes}, {data: commentRows}] = await Promise.all([
    admin.from('post_likes').select('post_id').in('post_id', postIds),
    admin
      .from('post_comments')
      .select('*')
      .in('post_id', postIds)
      .order('created_at', {ascending: true}),
  ]);

  const commentsList = commentRows ?? [];
  const commentIds = commentsList.map((c) => c.id);
  let commentLikes: Array<{comment_id: string}> = [];
  let repliesList: Array<{
    id: string;
    comment_id: string;
    author_id: string;
    reply_to_author_id: string | null;
    body: string;
    created_at: string;
  }> = [];
  let replyLikes: Array<{reply_id: string}> = [];

  if (commentIds.length > 0) {
    const [{data: cl}, {data: rp}] = await Promise.all([
      admin.from('comment_likes').select('comment_id').in('comment_id', commentIds),
      admin
        .from('comment_replies')
        .select('*')
        .in('comment_id', commentIds)
        .order('created_at', {ascending: true}),
    ]);
    commentLikes = cl ?? [];
    repliesList = rp ?? [];
    const replyIds = repliesList.map((r) => r.id);
    if (replyIds.length > 0) {
      const {data: rl} = await admin
        .from('reply_likes')
        .select('reply_id')
        .in('reply_id', replyIds);
      replyLikes = rl ?? [];
    }
  }

  const authorIdSet = new Set<string>([authorId]);
  for (const c of commentsList) authorIdSet.add(c.author_id);
  for (const r of repliesList) {
    authorIdSet.add(r.author_id);
    if (r.reply_to_author_id) authorIdSet.add(r.reply_to_author_id);
  }

  const {data: profileRows} = await admin
    .from('profiles')
    .select(
      'id, full_name, initials, headline, has_passport, is_verified, passport_id, is_manager, is_admin, is_instructor'
    )
    .in('id', Array.from(authorIdSet));

  const profileMap = new Map((profileRows ?? []).map((pr) => [pr.id, pr]));

  const postLikesCount = new Map<string, number>();
  for (const pl of postLikes ?? []) {
    postLikesCount.set(pl.post_id, (postLikesCount.get(pl.post_id) ?? 0) + 1);
  }
  const commentLikesCount = new Map<string, number>();
  for (const cl of commentLikes) {
    commentLikesCount.set(cl.comment_id, (commentLikesCount.get(cl.comment_id) ?? 0) + 1);
  }
  const replyLikesCount = new Map<string, number>();
  for (const rl of replyLikes) {
    replyLikesCount.set(rl.reply_id, (replyLikesCount.get(rl.reply_id) ?? 0) + 1);
  }

  const repliesByComment = new Map<string, typeof repliesList>();
  for (const reply of repliesList) {
    const bucket = repliesByComment.get(reply.comment_id) ?? [];
    bucket.push(reply);
    repliesByComment.set(reply.comment_id, bucket);
  }
  const commentsByPost = new Map<string, typeof commentsList>();
  for (const comment of commentsList) {
    const bucket = commentsByPost.get(comment.post_id) ?? [];
    bucket.push(comment);
    commentsByPost.set(comment.post_id, bucket);
  }

  const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

  return postRows.map((row) => {
    const author = profileMap.get(row.author_id);
    const rawComments = commentsByPost.get(row.id) ?? [];
    let totalRepliesCount = 0;

    const comments = rawComments.map((c) => {
      const cAuthor = profileMap.get(c.author_id);
      const rawReplies = repliesByComment.get(c.id) ?? [];
      totalRepliesCount += rawReplies.length;
      const replies = rawReplies.map((r) => {
        const rAuthor = profileMap.get(r.author_id);
        const targetAuthor = r.reply_to_author_id
          ? profileMap.get(r.reply_to_author_id)
          : cAuthor;
        return {
          id: r.id,
          authorId: r.author_id,
          authorHandle: getProfileHandle(rAuthor),
          authorName: rAuthor?.full_name ?? 'Member',
          authorInitials: rAuthor?.initials ?? 'M',
          authorIsOwner: false,
          authorIsManager: Boolean(rAuthor?.is_manager),
          authorIsAdmin: Boolean(rAuthor?.is_admin),
          authorIsInstructor: Boolean(rAuthor?.is_instructor),
          authorIsVerified: Boolean(rAuthor?.has_passport && rAuthor?.is_verified),
          replyToAuthorId: r.reply_to_author_id ?? c.author_id,
          replyToHandle: getProfileHandle(targetAuthor),
          text: r.body,
          timeAgo: formatRelativeTime(r.created_at),
          likes: replyLikesCount.get(r.id) ?? 0,
          likedByMe: false,
        };
      });
      return {
        id: c.id,
        authorId: c.author_id,
        authorHandle: getProfileHandle(cAuthor),
        authorName: cAuthor?.full_name ?? 'Member',
        authorInitials: cAuthor?.initials ?? 'M',
        authorIsOwner: false,
        authorIsManager: Boolean(cAuthor?.is_manager),
        authorIsAdmin: Boolean(cAuthor?.is_admin),
        authorIsInstructor: Boolean(cAuthor?.is_instructor),
        authorIsVerified: Boolean(cAuthor?.has_passport && cAuthor?.is_verified),
        text: c.body,
        timeAgo: formatRelativeTime(c.created_at),
        likes: commentLikesCount.get(c.id) ?? 0,
        likedByMe: false,
        replies,
      };
    });

    const likesCount = postLikesCount.get(row.id) ?? 0;
    const createdMs = Date.parse(row.created_at);

    return {
      id: row.id,
      authorId: row.author_id,
      authorHandle: getProfileHandle(author),
      authorName: author?.full_name ?? 'Member',
      authorInitials: author?.initials ?? 'M',
      authorRole: cleanRoleLabel(author?.headline),
      authorIsOwner: false,
      authorIsManager: Boolean(author?.is_manager),
      authorIsAdmin: Boolean(author?.is_admin),
      authorIsInstructor: Boolean(author?.is_instructor),
      authorIsVerified: Boolean(author?.has_passport && author?.is_verified),
      tag: row.tag,
      body: row.body,
      media:
        row.media_type && row.media_url
          ? {
              type: row.media_type as 'image' | 'video',
              url: row.media_url,
              name: row.media_name ?? undefined,
            }
          : undefined,
      likes: likesCount,
      likedByMe: false,
      commentsCount: comments.length + totalRepliesCount,
      shares: Math.max(
        Number(row.shares_count ?? 0),
        repostersByPost.get(row.id)?.size ?? 0
      ),
      sharedByMe: false,
      isAnswerCount: row.tag === 'Question',
      comments,
      isFollowing: false,
      isTopThisWeek:
        Number.isFinite(createdMs) && createdMs >= weekAgoMs && likesCount >= 1,
      createdAtOrder: Number.isFinite(createdMs) ? createdMs : Date.now(),
      dateLabel: formatRelativeTime(row.created_at),
    };
  });
}

export function createPostsRouter(): Router {
  const router = Router();
  ensureScheduledPostPublisher();

  const requireAuth = async (req: Request, res: Response) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return null;
    }
    return user;
  };

  // GET /api/posts/scheduled - Caller's own pending scheduled posts
  router.get('/scheduled', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    await publishDueScheduledPosts().catch(() => {});
    res.json({scheduledPosts: listScheduledPostsForUser(user.id)});
  });

  // DELETE /api/posts/scheduled/:id - Cancel own scheduled post (or any if Owner)
  router.delete('/scheduled/:id', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const schedId = String(req.params.id ?? '').trim();
    const existing = getScheduledPostById(schedId);
    if (!existing) {
      res.status(404).json({error: 'Scheduled post not found.'});
      return;
    }
    if (existing.authorId !== user.id) {
      const admin = getSupabaseAdmin();
      const role = admin ? await getCallerRole(admin, user.id) : {isOwner: false};
      if (!role.isOwner) {
        res.status(403).json({error: 'You can only cancel your own scheduled posts.'});
        return;
      }
    }
    removeScheduledPost(schedId);
    broadcastLiveEvent('posts', {userId: existing.authorId});
    res.json({ok: true});
  });

  // GET /api/posts - Load shared feed across all users
  router.get('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    await publishDueScheduledPosts().catch(() => {});

    const {data: postRows, error: postsError} = await admin
      .from('posts')
      .select('*')
      .order('created_at', {ascending: false});

    if (postsError) {
      res.status(500).json({error: 'Failed to load feed posts.'});
      return;
    }

    const postsList = postRows ?? [];
    if (postsList.length === 0) {
      res.json({posts: []});
      return;
    }

    const postIds = postsList.map((p) => p.id);

    const [
      {data: postLikes},
      {data: commentRows},
      {data: acceptedSupporters},
    ] = await Promise.all([
      admin.from('post_likes').select('post_id, user_id').in('post_id', postIds),
      admin
        .from('post_comments')
        .select('*')
        .in('post_id', postIds)
        .order('created_at', {ascending: true}),
      admin
        .from('supporter_requests')
        .select('sender_id, recipient_id')
        .eq('status', 'accepted')
        .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`),
    ]);

    const commentsList = commentRows ?? [];
    const commentIds = commentsList.map((c) => c.id);

    let commentLikes: Array<{comment_id: string; user_id: string}> = [];
    let repliesList: Array<{
      id: string;
      comment_id: string;
      author_id: string;
      reply_to_author_id: string | null;
      body: string;
      created_at: string;
    }> = [];
    let replyLikes: Array<{reply_id: string; user_id: string}> = [];

    if (commentIds.length > 0) {
      const [{data: cl}, {data: rp}] = await Promise.all([
        admin
          .from('comment_likes')
          .select('comment_id, user_id')
          .in('comment_id', commentIds),
        admin
          .from('comment_replies')
          .select('*')
          .in('comment_id', commentIds)
          .order('created_at', {ascending: true}),
      ]);
      commentLikes = cl ?? [];
      repliesList = rp ?? [];

      const replyIds = repliesList.map((r) => r.id);
      if (replyIds.length > 0) {
        const {data: rl} = await admin
          .from('reply_likes')
          .select('reply_id, user_id')
          .in('reply_id', replyIds);
        replyLikes = rl ?? [];
      }
    }

    // Gather unique profile IDs across posts, comments, and replies
    const authorIdSet = new Set<string>();
    for (const p of postsList) authorIdSet.add(p.author_id);
    for (const c of commentsList) authorIdSet.add(c.author_id);
    for (const r of repliesList) {
      authorIdSet.add(r.author_id);
      if (r.reply_to_author_id) authorIdSet.add(r.reply_to_author_id);
    }

    const {data: profileRows} = await admin
      .from('profiles')
      .select('*')
      .in('id', Array.from(authorIdSet));

    const profileMap = new Map(
      (profileRows ?? []).map((pr) => [pr.id, pr])
    );

    const followingIds = new Set<string>([user.id]);
    for (const rel of acceptedSupporters ?? []) {
      followingIds.add(
        rel.sender_id === user.id ? rel.recipient_id : rel.sender_id
      );
    }

    // Aggregate likes
    const postLikesCount = new Map<string, number>();
    const postLikedByMe = new Set<string>();
    for (const pl of postLikes ?? []) {
      postLikesCount.set(pl.post_id, (postLikesCount.get(pl.post_id) ?? 0) + 1);
      if (pl.user_id === user.id) postLikedByMe.add(pl.post_id);
    }

    const commentLikesCount = new Map<string, number>();
    const commentLikedByMe = new Set<string>();
    for (const cl of commentLikes) {
      commentLikesCount.set(
        cl.comment_id,
        (commentLikesCount.get(cl.comment_id) ?? 0) + 1
      );
      if (cl.user_id === user.id) commentLikedByMe.add(cl.comment_id);
    }

    const replyLikesCount = new Map<string, number>();
    const replyLikedByMe = new Set<string>();
    for (const rl of replyLikes) {
      replyLikesCount.set(
        rl.reply_id,
        (replyLikesCount.get(rl.reply_id) ?? 0) + 1
      );
      if (rl.user_id === user.id) replyLikedByMe.add(rl.reply_id);
    }

    const repliesByComment = new Map<string, typeof repliesList>();
    for (const reply of repliesList) {
      const bucket = repliesByComment.get(reply.comment_id) ?? [];
      bucket.push(reply);
      repliesByComment.set(reply.comment_id, bucket);
    }

    const commentsByPost = new Map<string, typeof commentsList>();
    for (const comment of commentsList) {
      const bucket = commentsByPost.get(comment.post_id) ?? [];
      bucket.push(comment);
      commentsByPost.set(comment.post_id, bucket);
    }

    const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

    const mapped = postsList.map((row) => {
      const author = profileMap.get(row.author_id);
      const rawComments = commentsByPost.get(row.id) ?? [];
      let totalRepliesCount = 0;

      const comments = rawComments.map((c) => {
        const cAuthor = profileMap.get(c.author_id);
        const rawReplies = repliesByComment.get(c.id) ?? [];
        totalRepliesCount += rawReplies.length;

        const replies = rawReplies.map((r) => {
          const rAuthor = profileMap.get(r.author_id);
          const targetAuthor = r.reply_to_author_id
            ? profileMap.get(r.reply_to_author_id)
            : cAuthor;
          return {
            id: r.id,
            authorId: r.author_id,
            authorHandle: getProfileHandle(rAuthor),
            authorName: rAuthor?.full_name ?? 'Member',
            authorInitials: rAuthor?.initials ?? 'M',
            authorIsOwner: false,
            authorIsManager: Boolean((rAuthor as {is_manager?: boolean} | undefined)?.is_manager),
            authorIsAdmin: Boolean((rAuthor as {is_admin?: boolean} | undefined)?.is_admin),
            authorIsInstructor: Boolean((rAuthor as {is_instructor?: boolean} | undefined)?.is_instructor),
            authorIsVerified: Boolean(rAuthor?.has_passport && rAuthor?.is_verified),
            replyToAuthorId: r.reply_to_author_id ?? c.author_id,
            replyToHandle: getProfileHandle(targetAuthor),
            text: r.body,
            timeAgo: formatRelativeTime(r.created_at),
            likes: replyLikesCount.get(r.id) ?? 0,
            likedByMe: replyLikedByMe.has(r.id),
          };
        });

        return {
          id: c.id,
          authorId: c.author_id,
          authorHandle: getProfileHandle(cAuthor),
          authorName: cAuthor?.full_name ?? 'Member',
          authorInitials: cAuthor?.initials ?? 'M',
          authorIsOwner: false,
          authorIsManager: Boolean((cAuthor as {is_manager?: boolean} | undefined)?.is_manager),
          authorIsAdmin: Boolean((cAuthor as {is_admin?: boolean} | undefined)?.is_admin),
          authorIsInstructor: Boolean((cAuthor as {is_instructor?: boolean} | undefined)?.is_instructor),
          authorIsVerified: Boolean(cAuthor?.has_passport && cAuthor?.is_verified),
          text: c.body,
          timeAgo: formatRelativeTime(c.created_at),
          likes: commentLikesCount.get(c.id) ?? 0,
          likedByMe: commentLikedByMe.has(c.id),
          replies,
        };
      });

      const likesCount = postLikesCount.get(row.id) ?? 0;
      const createdMs = Date.parse(row.created_at);

      return {
        id: row.id,
        authorId: row.author_id,
        authorHandle: getProfileHandle(author),
        authorName: author?.full_name ?? 'Member',
        authorInitials: author?.initials ?? 'M',
        authorRole: cleanRoleLabel(author?.headline),
        authorIsOwner: false,
        authorIsManager: Boolean((author as {is_manager?: boolean} | undefined)?.is_manager),
        authorIsAdmin: Boolean((author as {is_admin?: boolean} | undefined)?.is_admin),
        authorIsInstructor: Boolean((author as {is_instructor?: boolean} | undefined)?.is_instructor),
        authorIsVerified: Boolean(author?.has_passport && author?.is_verified),
        tag: row.tag,
        body: row.body,
        media:
          row.media_type && row.media_url
            ? {
                type: row.media_type as 'image' | 'video',
                url: row.media_url,
                name: row.media_name ?? undefined,
              }
            : undefined,
        likes: likesCount,
        likedByMe: postLikedByMe.has(row.id),
        commentsCount: comments.length + totalRepliesCount,
        shares: Math.max(
          Number(row.shares_count ?? 0),
          repostersByPost.get(row.id)?.size ?? 0
        ),
        sharedByMe: repostersByPost.get(row.id)?.has(user.id) ?? false,
        isAnswerCount: row.tag === 'Question',
        comments,
        isFollowing: followingIds.has(row.author_id),
        isTopThisWeek:
          Number.isFinite(createdMs) && createdMs >= weekAgoMs && likesCount >= 1,
        createdAtOrder: Number.isFinite(createdMs) ? createdMs : Date.now(),
        dateLabel: formatRelativeTime(row.created_at),
      };
    });

    res.json({posts: mapped});
  });

  // POST /api/posts - Create a post saved to Postgres
  router.post('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const tag = String(req.body?.tag ?? 'Tip').trim();
    const body = String(req.body?.body ?? '').trim();
    const media = req.body?.media as
      | {type?: string; url?: string; name?: string}
      | undefined;

    if (!VALID_TAGS.has(tag)) {
      res.status(400).json({error: 'Invalid post category.'});
      return;
    }

    const hasValidMedia =
      media &&
      (media.type === 'image' || media.type === 'video') &&
      typeof media.url === 'string' &&
      isSafeMediaUrl(media.url);

    if (!body && !hasValidMedia) {
      res.status(400).json({error: 'Please write a message or attach media.'});
      return;
    }

    if (body.length > 5000) {
      res.status(400).json({error: 'Post body exceeds 5000 character limit.'});
      return;
    }

    const scheduledForRaw =
      typeof req.body?.scheduledFor === 'string'
        ? req.body.scheduledFor.trim()
        : '';

    if (scheduledForRaw) {
      const scheduledMs = Date.parse(scheduledForRaw);
      const nowMs = Date.now();
      if (!Number.isFinite(scheduledMs)) {
        res.status(400).json({error: 'Please choose a valid schedule date and time.'});
        return;
      }
      if (scheduledMs <= nowMs + 30_000) {
        res.status(400).json({error: 'Scheduled time must be in the future.'});
        return;
      }
      if (scheduledMs > nowMs + 365 * 24 * 60 * 60 * 1000) {
        res.status(400).json({error: 'Posts can be scheduled up to 1 year ahead.'});
        return;
      }

      const scheduledPost = addScheduledPost({
        authorId: user.id,
        tag: tag as 'News' | 'Tip' | 'Question' | 'Achievement' | 'Guide',
        body,
        media: hasValidMedia
          ? {
              type: media!.type as 'image' | 'video',
              url: media!.url!.trim(),
              name: media?.name ? String(media.name).slice(0, 180) : undefined,
            }
          : undefined,
        scheduledFor: new Date(scheduledMs).toISOString(),
      });

      broadcastLiveEvent('posts', {userId: user.id});
      res.status(201).json({scheduledPost});
      return;
    }

    const {data: inserted, error} = await admin
      .from('posts')
      .insert({
        author_id: user.id,
        tag,
        body,
        media_type: hasValidMedia ? media!.type : null,
        media_url: hasValidMedia ? media!.url!.trim() : null,
        media_name: hasValidMedia && media?.name ? String(media.name).slice(0, 180) : null,
      })
      .select('*')
      .single();

    if (error || !inserted) {
      res.status(500).json({error: error?.message || 'Failed to publish post.'});
      return;
    }

    const {data: author} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    broadcastLiveEvent('posts');
    res.status(201).json({
      post: {
        id: inserted.id,
        authorId: inserted.author_id,
        authorHandle: getProfileHandle(author),
        authorName: author?.full_name ?? 'Member',
        authorInitials: author?.initials ?? 'M',
        authorRole: cleanRoleLabel(author?.headline),
        authorIsOwner: false,
        authorIsManager: Boolean((author as {is_manager?: boolean} | null)?.is_manager),
        authorIsAdmin: Boolean((author as {is_admin?: boolean} | null)?.is_admin),
        authorIsInstructor: Boolean((author as {is_instructor?: boolean} | null)?.is_instructor),
        authorIsVerified: Boolean(author?.has_passport && author?.is_verified),
        tag: inserted.tag,
        body: inserted.body,
        media:
          inserted.media_type && inserted.media_url
            ? {
                type: inserted.media_type as 'image' | 'video',
                url: inserted.media_url,
                name: inserted.media_name ?? undefined,
              }
            : undefined,
        likes: 0,
        likedByMe: false,
        commentsCount: 0,
        shares: 0,
        isAnswerCount: inserted.tag === 'Question',
        comments: [],
        isFollowing: true,
        isTopThisWeek: false,
        createdAtOrder: Date.parse(inserted.created_at) || Date.now(),
        dateLabel: 'Just now',
      },
    });
  });

  // DELETE /api/posts/:postId - Delete own post or any post if Admin
  router.delete('/:postId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const postId = String(req.params.postId ?? '').trim();
    if (!UUID_REGEX.test(postId)) {
      res.status(400).json({error: 'Invalid post ID.'});
      return;
    }

    const [{data: existing, error: fetchError}, callerRole] =
      await Promise.all([
        admin
          .from('posts')
          .select('id, author_id, media_url')
          .eq('id', postId)
          .maybeSingle(),
        getCallerRole(admin, user.id),
      ]);

    if (fetchError || !existing) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }
    if (existing.author_id !== user.id && !callerRole.hasModAccess) {
      res.status(403).json({error: 'You can only delete your own posts.'});
      return;
    }
    if (existing.author_id !== user.id && !callerRole.isOwner) {
      const targetRole = await getCallerRole(admin, existing.author_id);
      if (targetRole.isOwner) {
        res.status(403).json({error: 'Only an Owner can delete an Owner post.'});
        return;
      }
    }

    const {error: delError} = await admin
      .from('posts')
      .delete()
      .eq('id', postId);

    if (delError) {
      res.status(500).json({error: 'Failed to delete post.'});
      return;
    }

    await removeStorageFilesByUrls(admin, [existing.media_url]);

    repostersByPost.delete(postId);
    broadcastLiveEvent('posts');
    res.json({ok: true});
  });

  // PATCH /api/posts/:postId - Strictly uploader-only post edit (tag & body)
  router.patch('/:postId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const postId = String(req.params.postId ?? '').trim();
    if (!UUID_REGEX.test(postId)) {
      res.status(400).json({error: 'Invalid post ID.'});
      return;
    }

    const {data: existing, error: fetchError} = await admin
      .from('posts')
      .select('id, author_id, tag, body, media_url')
      .eq('id', postId)
      .maybeSingle();

    if (fetchError || !existing) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }
    if (existing.author_id !== user.id) {
      res.status(403).json({error: 'Only the post author can edit this post.'});
      return;
    }

    const nextTag =
      req.body?.tag !== undefined
        ? String(req.body.tag).trim()
        : String(existing.tag);
    const nextBody =
      req.body?.body !== undefined
        ? String(req.body.body).trim()
        : String(existing.body ?? '');

    if (!VALID_TAGS.has(nextTag)) {
      res.status(400).json({error: 'Invalid post category.'});
      return;
    }
    if (nextBody.length > 5000) {
      res.status(400).json({error: 'Post body exceeds 5000 character limit.'});
      return;
    }
    if (!nextBody && !existing.media_url) {
      res.status(400).json({error: 'Post text cannot be empty without media.'});
      return;
    }

    const {data: updated, error: updateError} = await admin
      .from('posts')
      .update({tag: nextTag, body: nextBody})
      .eq('id', postId)
      .eq('author_id', user.id)
      .select('id, tag, body')
      .single();

    if (updateError || !updated) {
      res.status(500).json({error: 'Failed to update post.'});
      return;
    }

    broadcastLiveEvent('posts');
    res.json({
      post: {
        id: updated.id,
        tag: updated.tag,
        body: updated.body,
        isAnswerCount: updated.tag === 'Question',
      },
    });
  });

  // POST /api/posts/:postId/repost - Toggle repost and update counter
  router.post('/:postId/repost', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const postId = String(req.params.postId ?? '').trim();
    if (!UUID_REGEX.test(postId)) {
      res.status(400).json({error: 'Invalid post ID.'});
      return;
    }

    const {data: postRow} = await admin
      .from('posts')
      .select('id, author_id, shares_count')
      .eq('id', postId)
      .maybeSingle();

    if (!postRow) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }

    let bucket = repostersByPost.get(postId);
    if (!bucket) {
      bucket = new Set<string>();
      repostersByPost.set(postId, bucket);
    }

    const wasReposted = bucket.has(user.id);
    const sharedByMe = !wasReposted;
    if (sharedByMe) {
      bucket.add(user.id);
    } else {
      bucket.delete(user.id);
    }

    const baseShares = Number(postRow.shares_count ?? 0);
    const nextShares = Math.max(
      bucket.size,
      Math.max(0, baseShares + (sharedByMe ? 1 : -1))
    );

    // Best-effort DB persistence of shares_count if column exists
    await admin
      .from('posts')
      .update({shares_count: nextShares})
      .eq('id', postId)
      .then(
        () => {},
        () => {}
      );

    if (sharedByMe && postRow.author_id !== user.id) {
      const {data: actor} = await admin
        .from('profiles')
        .select('full_name')
        .eq('id', user.id)
        .maybeSingle();
      await admin
        .from('notifications')
        .insert({
          user_id: postRow.author_id,
          actor_id: user.id,
          title: `${actor?.full_name ?? 'A member'} reposted your post`,
          target_tab: 'home',
        })
        .then(
          () => {},
          () => {}
        );
      broadcastLiveEvent('notifications');
    }

    broadcastLiveEvent('posts');
    res.json({sharedByMe, shares: nextShares});
  });

  // POST /api/posts/:postId/report - Submit a validated post report for moderation
  router.post('/:postId/report', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const postId = String(req.params.postId ?? '').trim();
    if (!UUID_REGEX.test(postId)) {
      res.status(400).json({error: 'Invalid post ID.'});
      return;
    }

    const reason = String(req.body?.reason ?? '').trim();
    const details = String(req.body?.details ?? '').trim().slice(0, 1000);
    if (!VALID_REPORT_REASONS.has(reason)) {
      res.status(400).json({error: 'Please select a valid report reason.'});
      return;
    }

    const {data: postRow} = await admin
      .from('posts')
      .select('id, author_id')
      .eq('id', postId)
      .maybeSingle();

    if (!postRow) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }

    postReports.unshift({
      id: `rpt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      postId,
      reporterId: user.id,
      reason,
      details,
      createdAt: new Date().toISOString(),
    });
    if (postReports.length > 500) {
      postReports.length = 500;
    }

    // Notify owners/admins without exposing reporter identity on public feed
    const {data: moderators} = await admin
      .from('profiles')
      .select('id, is_owner, is_manager, is_admin')
      .or('is_owner.eq.true,is_manager.eq.true,is_admin.eq.true')
      .limit(20);

    const modIds = (moderators ?? [])
      .map((m) => String(m.id))
      .filter((id) => id && id !== user.id);

    if (modIds.length > 0) {
      const notifications = modIds.map((modId) => ({
        user_id: modId,
        actor_id: user.id,
        title: `Post reported for ${reason}`,
        target_tab: 'home',
      }));
      await admin
        .from('notifications')
        .insert(notifications)
        .then(
          () => {},
          () => {}
        );
      broadcastLiveEvent('notifications');
    }

    res.status(201).json({ok: true});
  });

  // POST /api/posts/:postId/like - Toggle like & notify post author
  router.post('/:postId/like', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const postId = String(req.params.postId ?? '').trim();
    if (!UUID_REGEX.test(postId)) {
      res.status(400).json({error: 'Invalid post ID.'});
      return;
    }

    const {data: postRow} = await admin
      .from('posts')
      .select('id, author_id')
      .eq('id', postId)
      .maybeSingle();

    if (!postRow) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }

    const {data: existingLike} = await admin
      .from('post_likes')
      .select('post_id')
      .eq('post_id', postId)
      .eq('user_id', user.id)
      .maybeSingle();

    let likedByMe = false;
    if (existingLike) {
      await admin
        .from('post_likes')
        .delete()
        .eq('post_id', postId)
        .eq('user_id', user.id);
    } else {
      await admin
        .from('post_likes')
        .insert({post_id: postId, user_id: user.id});
      likedByMe = true;

      if (postRow.author_id !== user.id) {
        const {data: actor} = await admin
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .maybeSingle();
        await admin.from('notifications').insert({
          user_id: postRow.author_id,
          actor_id: user.id,
          title: `${actor?.full_name ?? 'A member'} liked your post`,
          target_tab: 'home',
        });
      }
    }

    const {count} = await admin
      .from('post_likes')
      .select('post_id', {count: 'exact', head: true})
      .eq('post_id', postId);

    broadcastLiveEvent('posts');
    broadcastLiveEvent('notifications');
    res.json({likedByMe, likes: count ?? 0});
  });

  // POST /api/posts/:postId/comments - Add comment & notify post author
  router.post('/:postId/comments', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const postId = String(req.params.postId ?? '').trim();
    const text = String(req.body?.text ?? '').trim();
    if (!UUID_REGEX.test(postId)) {
      res.status(400).json({error: 'Invalid post ID.'});
      return;
    }
    if (!text || text.length > 2000) {
      res
        .status(400)
        .json({error: 'Comment must be between 1 and 2000 characters.'});
      return;
    }

    const {data: postRow} = await admin
      .from('posts')
      .select('id, author_id')
      .eq('id', postId)
      .maybeSingle();

    if (!postRow) {
      res.status(404).json({error: 'Post not found.'});
      return;
    }

    const {data: inserted, error} = await admin
      .from('post_comments')
      .insert({
        post_id: postId,
        author_id: user.id,
        body: text,
      })
      .select('*')
      .single();

    if (error || !inserted) {
      res.status(500).json({error: 'Failed to add comment.'});
      return;
    }

    const {data: actor} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (postRow.author_id !== user.id) {
      await admin.from('notifications').insert({
        user_id: postRow.author_id,
        actor_id: user.id,
        title: `${actor?.full_name ?? 'A member'} commented on your post`,
        target_tab: 'home',
      });
    }

    broadcastLiveEvent('posts');
    broadcastLiveEvent('notifications');
    res.status(201).json({
      comment: {
        id: inserted.id,
        authorId: inserted.author_id,
        authorHandle: getProfileHandle(actor),
        authorName: actor?.full_name ?? 'Member',
        authorInitials: actor?.initials ?? 'M',
        authorIsOwner: false,
        authorIsManager: Boolean((actor as {is_manager?: boolean} | null)?.is_manager),
        authorIsAdmin: Boolean((actor as {is_admin?: boolean} | null)?.is_admin),
        authorIsInstructor: Boolean((actor as {is_instructor?: boolean} | null)?.is_instructor),
        authorIsVerified: Boolean(actor?.has_passport && actor?.is_verified),
        text: inserted.body,
        timeAgo: 'Just now',
        likes: 0,
        likedByMe: false,
        replies: [],
      },
    });
  });

  // DELETE /api/posts/:postId/comments/:commentId - Delete by comment author, post owner, or Admin
  router.delete('/:postId/comments/:commentId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const postId = String(req.params.postId ?? '').trim();
    const commentId = String(req.params.commentId ?? '').trim();
    if (!UUID_REGEX.test(postId) || !UUID_REGEX.test(commentId)) {
      res.status(400).json({error: 'Invalid post or comment ID.'});
      return;
    }

    const [{data: postRow}, {data: commentRow}, callerRole] =
      await Promise.all([
        admin.from('posts').select('id, author_id').eq('id', postId).maybeSingle(),
        admin
          .from('post_comments')
          .select('id, post_id, author_id')
          .eq('id', commentId)
          .eq('post_id', postId)
          .maybeSingle(),
        getCallerRole(admin, user.id),
      ]);

    if (!postRow || !commentRow) {
      res.status(404).json({error: 'Comment not found.'});
      return;
    }

    const canDelete =
      commentRow.author_id === user.id ||
      postRow.author_id === user.id ||
      callerRole.hasModAccess;

    if (!canDelete) {
      res.status(403).json({
        error: 'Only the comment author, post owner, or an admin can delete this comment.',
      });
      return;
    }
    if (
      commentRow.author_id !== user.id &&
      postRow.author_id !== user.id &&
      !callerRole.isOwner
    ) {
      const targetRole = await getCallerRole(admin, commentRow.author_id);
      if (targetRole.isOwner) {
        res.status(403).json({error: 'Only an Owner can delete an Owner comment.'});
        return;
      }
    }

    const {error: delError} = await admin
      .from('post_comments')
      .delete()
      .eq('id', commentId)
      .eq('post_id', postId);

    if (delError) {
      res.status(500).json({error: 'Failed to delete comment.'});
      return;
    }

    broadcastLiveEvent('posts');
    res.json({ok: true, deletedCommentId: commentId});
  });

  // POST /api/posts/:postId/comments/:commentId/like
  router.post('/:postId/comments/:commentId/like', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const commentId = String(req.params.commentId ?? '').trim();
    if (!UUID_REGEX.test(commentId)) {
      res.status(400).json({error: 'Invalid comment ID.'});
      return;
    }

    const {data: existing} = await admin
      .from('comment_likes')
      .select('comment_id')
      .eq('comment_id', commentId)
      .eq('user_id', user.id)
      .maybeSingle();

    let likedByMe = false;
    if (existing) {
      await admin
        .from('comment_likes')
        .delete()
        .eq('comment_id', commentId)
        .eq('user_id', user.id);
    } else {
      await admin
        .from('comment_likes')
        .insert({comment_id: commentId, user_id: user.id});
      likedByMe = true;
    }

    const {count} = await admin
      .from('comment_likes')
      .select('comment_id', {count: 'exact', head: true})
      .eq('comment_id', commentId);

    broadcastLiveEvent('posts');
    res.json({likedByMe, likes: count ?? 0});
  });

  // POST /api/posts/:postId/comments/:commentId/replies
  router.post('/:postId/comments/:commentId/replies', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const commentId = String(req.params.commentId ?? '').trim();
    const text = String(req.body?.text ?? '').trim();
    const rawReplyToId = req.body?.replyToAuthorId
      ? String(req.body.replyToAuthorId).trim()
      : null;

    if (!UUID_REGEX.test(commentId)) {
      res.status(400).json({error: 'Invalid comment ID.'});
      return;
    }
    if (!text || text.length > 2000) {
      res
        .status(400)
        .json({error: 'Reply must be between 1 and 2000 characters.'});
      return;
    }

    const {data: parentComment} = await admin
      .from('post_comments')
      .select('id, author_id')
      .eq('id', commentId)
      .maybeSingle();

    if (!parentComment) {
      res.status(404).json({error: 'Comment not found.'});
      return;
    }

    const targetAuthorId =
      rawReplyToId && UUID_REGEX.test(rawReplyToId)
        ? rawReplyToId
        : parentComment.author_id;

    const {data: inserted, error} = await admin
      .from('comment_replies')
      .insert({
        comment_id: commentId,
        author_id: user.id,
        reply_to_author_id: targetAuthorId,
        body: text,
      })
      .select('*')
      .single();

    if (error || !inserted) {
      res.status(500).json({error: 'Failed to add reply.'});
      return;
    }

    const [{data: actor}, {data: targetProfile}] = await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin.from('profiles').select('*').eq('id', targetAuthorId).maybeSingle(),
    ]);

    if (targetAuthorId !== user.id) {
      await admin.from('notifications').insert({
        user_id: targetAuthorId,
        actor_id: user.id,
        title: `${actor?.full_name ?? 'A member'} replied to your comment`,
        target_tab: 'home',
      });
    }

    broadcastLiveEvent('posts');
    broadcastLiveEvent('notifications');
    res.status(201).json({
      reply: {
        id: inserted.id,
        authorId: inserted.author_id,
        authorHandle: getProfileHandle(actor),
        authorName: actor?.full_name ?? 'Member',
        authorInitials: actor?.initials ?? 'M',
        authorIsOwner: false,
        authorIsManager: Boolean((actor as {is_manager?: boolean} | null)?.is_manager),
        authorIsAdmin: Boolean((actor as {is_admin?: boolean} | null)?.is_admin),
        authorIsInstructor: Boolean((actor as {is_instructor?: boolean} | null)?.is_instructor),
        authorIsVerified: Boolean(actor?.has_passport && actor?.is_verified),
        replyToAuthorId: targetAuthorId,
        replyToHandle: getProfileHandle(targetProfile),
        text: inserted.body,
        timeAgo: 'Just now',
        likes: 0,
        likedByMe: false,
      },
    });
  });

  // DELETE /api/posts/:postId/comments/:commentId/replies/:replyId
  router.delete(
    '/:postId/comments/:commentId/replies/:replyId',
    async (req, res) => {
      const admin = getSupabaseAdmin();
      if (!admin) {
        res.status(503).json({error: 'Supabase is not configured.'});
        return;
      }
      const user = await requireAuth(req, res);
      if (!user) return;

      const postId = String(req.params.postId ?? '').trim();
      const commentId = String(req.params.commentId ?? '').trim();
      const replyId = String(req.params.replyId ?? '').trim();
      if (
        !UUID_REGEX.test(postId) ||
        !UUID_REGEX.test(commentId) ||
        !UUID_REGEX.test(replyId)
      ) {
        res.status(400).json({error: 'Invalid post, comment, or reply ID.'});
        return;
      }

      const [{data: postRow}, {data: commentRow}, {data: replyRow}, callerRole] =
        await Promise.all([
          admin.from('posts').select('id, author_id').eq('id', postId).maybeSingle(),
          admin
            .from('post_comments')
            .select('id, post_id')
            .eq('id', commentId)
            .eq('post_id', postId)
            .maybeSingle(),
          admin
            .from('comment_replies')
            .select('id, comment_id, author_id')
            .eq('id', replyId)
            .eq('comment_id', commentId)
            .maybeSingle(),
          getCallerRole(admin, user.id),
        ]);

      if (!postRow || !commentRow || !replyRow) {
        res.status(404).json({error: 'Reply not found.'});
        return;
      }

      const canDelete =
        replyRow.author_id === user.id ||
        postRow.author_id === user.id ||
        callerRole.hasModAccess;

      if (!canDelete) {
        res.status(403).json({
          error: 'Only the reply author, post owner, or an admin can delete this reply.',
        });
        return;
      }
      if (
        replyRow.author_id !== user.id &&
        postRow.author_id !== user.id &&
        !callerRole.isOwner
      ) {
        const targetRole = await getCallerRole(admin, replyRow.author_id);
        if (targetRole.isOwner) {
          res.status(403).json({error: 'Only an Owner can delete an Owner reply.'});
          return;
        }
      }

      const {error: delError} = await admin
        .from('comment_replies')
        .delete()
        .eq('id', replyId)
        .eq('comment_id', commentId);

      if (delError) {
        res.status(500).json({error: 'Failed to delete reply.'});
        return;
      }

      broadcastLiveEvent('posts');
      res.json({ok: true, deletedReplyId: replyId});
    }
  );

  // POST /api/posts/:postId/replies/:replyId/like
  router.post('/:postId/replies/:replyId/like', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const replyId = String(req.params.replyId ?? '').trim();
    if (!UUID_REGEX.test(replyId)) {
      res.status(400).json({error: 'Invalid reply ID.'});
      return;
    }

    const {data: existing} = await admin
      .from('reply_likes')
      .select('reply_id')
      .eq('reply_id', replyId)
      .eq('user_id', user.id)
      .maybeSingle();

    let likedByMe = false;
    if (existing) {
      await admin
        .from('reply_likes')
        .delete()
        .eq('reply_id', replyId)
        .eq('user_id', user.id);
    } else {
      await admin
        .from('reply_likes')
        .insert({reply_id: replyId, user_id: user.id});
      likedByMe = true;
    }

    const {count} = await admin
      .from('reply_likes')
      .select('reply_id', {count: 'exact', head: true})
      .eq('reply_id', replyId);

    broadcastLiveEvent('posts');
    res.json({likedByMe, likes: count ?? 0});
  });

  return router;
}
