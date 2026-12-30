import type {SupabaseClient} from '@supabase/supabase-js';
import {
  removeStorageFilesByUrls,
  removeUserStorageFolder,
} from './storageCleanup.ts';

/**
 * Deletes all user-owned and user-authored records across every Axion table
 * explicitly before removing the Supabase Auth user so Realtime DELETE events
 * fire immediately for comments, replies, likes, posts, communities, courses,
 * opportunities, supporters, notifications, and profile entries.
 *
 * Financial treasury ledger entries are preserved anonymously (user_id -> null)
 * so the platform JazzCash treasury balance stays accurate.
 */
export async function cascadeDeleteUserAndData(
  admin: SupabaseClient,
  targetUserId: string
): Promise<{error: string | null}> {
  // 1. Best-effort cleanup of uploaded user media & any referenced URLs
  const mediaUrlsToDelete: Array<string | null | undefined> = [];
  try {
    const [{data: profRow}, {data: postMediaRows}, {data: commMediaRows}, {data: courseMediaRows}, {data: myAppCvRows}] =
      await Promise.all([
        admin
          .from('profiles')
          .select('avatar_url, banner_url')
          .eq('id', targetUserId)
          .maybeSingle(),
        admin.from('posts').select('media_url').eq('author_id', targetUserId),
        admin
          .from('communities')
          .select('avatar_url, banner_url')
          .eq('owner_id', targetUserId),
        admin
          .from('courses')
          .select('banner_url')
          .eq('creator_id', targetUserId),
        admin
          .from('opportunity_applications')
          .select('cv_url')
          .eq('applicant_id', targetUserId),
      ]);
    if (profRow) {
      mediaUrlsToDelete.push(profRow.avatar_url, profRow.banner_url);
    }
    for (const row of postMediaRows ?? []) mediaUrlsToDelete.push(row.media_url);
    for (const row of commMediaRows ?? []) {
      mediaUrlsToDelete.push(row.avatar_url, row.banner_url);
    }
    for (const row of courseMediaRows ?? []) {
      mediaUrlsToDelete.push(row.banner_url);
    }
    for (const row of myAppCvRows ?? []) {
      mediaUrlsToDelete.push((row as {cv_url?: string | null}).cv_url);
    }
  } catch {
    // Columns like cv_url may not exist yet on older schemas
  }

  // 2. Restore seats_left on courses the user was enrolled in (if deleting enrollments)
  try {
    const {data: enrollments} = await admin
      .from('course_enrollments')
      .select('course_id')
      .eq('user_id', targetUserId);
    if (enrollments && enrollments.length > 0) {
      const courseIds = Array.from(
        new Set(enrollments.map((row) => String(row.course_id)))
      );
      for (const courseId of courseIds) {
        const {data: course} = await admin
          .from('courses')
          .select('id, creator_id, total_seats, seats_left')
          .eq('id', courseId)
          .maybeSingle();
        if (
          course &&
          course.creator_id !== targetUserId &&
          course.total_seats !== null &&
          course.seats_left !== null
        ) {
          const nextSeats = Math.min(
            Number(course.total_seats),
            Number(course.seats_left) + 1
          );
          await admin
            .from('courses')
            .update({seats_left: nextSeats})
            .eq('id', courseId);
        }
      }
    }
  } catch {
    // Continue with deletion even if seat recalculation fails
  }

  // 3. Delete likes, comments, replies, and posts (emitting Realtime DELETE events)
  const {data: userPosts} = await admin
    .from('posts')
    .select('id')
    .eq('author_id', targetUserId);
  const userPostIds = (userPosts ?? []).map((p) => String(p.id));

  const {data: userComments} = await admin
    .from('post_comments')
    .select('id')
    .eq('author_id', targetUserId);
  const userCommentIds = (userComments ?? []).map((c) => String(c.id));

  const {data: userReplies} = await admin
    .from('comment_replies')
    .select('id')
    .eq('author_id', targetUserId);
  const userReplyIds = (userReplies ?? []).map((r) => String(r.id));

  await Promise.all([
    admin.from('reply_likes').delete().eq('user_id', targetUserId),
    admin.from('comment_likes').delete().eq('user_id', targetUserId),
    admin.from('post_likes').delete().eq('user_id', targetUserId),
  ]);

  if (userReplyIds.length > 0) {
    await admin.from('reply_likes').delete().in('reply_id', userReplyIds);
  }
  await admin.from('comment_replies').delete().eq('author_id', targetUserId);

  if (userCommentIds.length > 0) {
    await admin.from('comment_likes').delete().in('comment_id', userCommentIds);
    await admin.from('comment_replies').delete().in('comment_id', userCommentIds);
  }
  await admin.from('post_comments').delete().eq('author_id', targetUserId);

  if (userPostIds.length > 0) {
    await admin.from('post_likes').delete().in('post_id', userPostIds);
    await admin.from('post_comments').delete().in('post_id', userPostIds);
  }
  await admin.from('posts').delete().eq('author_id', targetUserId);

  // 4. Delete community messages, memberships, and owned communities
  await admin.from('community_messages').delete().eq('sender_id', targetUserId);
  await admin.from('community_members').delete().eq('user_id', targetUserId);

  const {data: ownedCommunities} = await admin
    .from('communities')
    .select('id')
    .eq('owner_id', targetUserId);
  const ownedCommunityIds = (ownedCommunities ?? []).map((c) => String(c.id));
  if (ownedCommunityIds.length > 0) {
    await admin
      .from('community_messages')
      .delete()
      .in('community_id', ownedCommunityIds);
    await admin
      .from('community_members')
      .delete()
      .in('community_id', ownedCommunityIds);
  }
  await admin.from('communities').delete().eq('owner_id', targetUserId);

  // 5. Delete course enrollments and courses created by user
  await admin.from('course_enrollments').delete().eq('user_id', targetUserId);
  const {data: ownedCourses} = await admin
    .from('courses')
    .select('id')
    .eq('creator_id', targetUserId);
  const ownedCourseIds = (ownedCourses ?? []).map((c) => String(c.id));
  if (ownedCourseIds.length > 0) {
    await admin
      .from('course_enrollments')
      .delete()
      .in('course_id', ownedCourseIds);
  }
  await admin.from('courses').delete().eq('creator_id', targetUserId);

  // 6. Delete opportunity applications and opportunities posted by user
  await admin
    .from('opportunity_applications')
    .delete()
    .eq('applicant_id', targetUserId);
  const {data: ownedOpps} = await admin
    .from('opportunities')
    .select('id')
    .eq('posted_by_id', targetUserId);
  const ownedOppIds = (ownedOpps ?? []).map((o) => String(o.id));
  if (ownedOppIds.length > 0) {
    try {
      const {data: oppApps} = await admin
        .from('opportunity_applications')
        .select('cv_url')
        .in('opportunity_id', ownedOppIds);
      for (const row of oppApps ?? []) {
        mediaUrlsToDelete.push((row as {cv_url?: string | null}).cv_url);
      }
    } catch {
      // cv_url column may not exist on older schemas
    }
    await admin
      .from('opportunity_applications')
      .delete()
      .in('opportunity_id', ownedOppIds);
  }
  await admin.from('opportunities').delete().eq('posted_by_id', targetUserId);

  // 7. Delete supporter relationships and notifications (sent or received)
  await admin
    .from('supporter_requests')
    .delete()
    .or(`sender_id.eq.${targetUserId},recipient_id.eq.${targetUserId}`);
  await admin
    .from('notifications')
    .delete()
    .or(`user_id.eq.${targetUserId},actor_id.eq.${targetUserId}`);

  // 8. Preserve treasury ledger anonymously if table exists, then delete user wallet/settings/totp/profile
  try {
    await admin
      .from('treasury_ledger')
      .update({user_id: null})
      .eq('user_id', targetUserId);
  } catch {
    // Table may not be migrated yet in older databases
  }

  await Promise.all([
    admin.from('transactions').delete().eq('user_id', targetUserId),
    admin.from('wallet_accounts').delete().eq('user_id', targetUserId),
    admin.from('user_settings').delete().eq('user_id', targetUserId),
    admin.from('user_totp_secrets').delete().eq('user_id', targetUserId),
  ]);

  await admin.from('profiles').delete().eq('id', targetUserId);

  // 8b. Remove all collected media files and user storage folders
  await removeStorageFilesByUrls(admin, mediaUrlsToDelete);
  await removeUserStorageFolder(admin, targetUserId);

  // 9. Remove the Supabase Auth user record
  const {error: deleteError} = await admin.auth.admin.deleteUser(targetUserId);
  if (deleteError) {
    return {error: deleteError.message || 'Unable to delete account.'};
  }
  return {error: null};
}
