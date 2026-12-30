import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import type {CommentReply, FeedPost, PostComment, ScheduledPostItem} from '../types';

export async function fetchPosts(): Promise<FeedPost[]> {
  if (!isSupabaseConfigured) return [];
  const res = await apiRequest<{posts: FeedPost[]}>('/api/posts');
  return res.posts;
}

export async function fetchScheduledPosts(): Promise<ScheduledPostItem[]> {
  if (!isSupabaseConfigured) return [];
  const res = await apiRequest<{scheduledPosts: ScheduledPostItem[]}>(
    '/api/posts/scheduled'
  );
  return res.scheduledPosts ?? [];
}

export async function createPost(
  tag: FeedPost['tag'],
  body: string,
  media?: FeedPost['media'],
  scheduledFor?: string
): Promise<{post?: FeedPost; scheduledPost?: ScheduledPostItem}> {
  return apiRequest<{post?: FeedPost; scheduledPost?: ScheduledPostItem}>(
    '/api/posts',
    {
      method: 'POST',
      body: JSON.stringify({tag, body, media, scheduledFor}),
    }
  );
}

export async function cancelScheduledPostById(id: string): Promise<void> {
  await apiRequest(`/api/posts/scheduled/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function deletePostById(postId: string): Promise<void> {
  await apiRequest(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
  });
}

export async function togglePostLike(
  postId: string
): Promise<{likedByMe: boolean; likes: number}> {
  return apiRequest<{likedByMe: boolean; likes: number}>(
    `/api/posts/${encodeURIComponent(postId)}/like`,
    {method: 'POST'}
  );
}

export async function updateFeedPost(
  postId: string,
  updates: {tag: FeedPost['tag']; body: string}
): Promise<{id: string; tag: FeedPost['tag']; body: string; isAnswerCount: boolean}> {
  const res = await apiRequest<{
    post: {id: string; tag: FeedPost['tag']; body: string; isAnswerCount: boolean};
  }>(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return res.post;
}

export async function togglePostRepost(
  postId: string
): Promise<{sharedByMe: boolean; shares: number}> {
  return apiRequest<{sharedByMe: boolean; shares: number}>(
    `/api/posts/${encodeURIComponent(postId)}/repost`,
    {method: 'POST'}
  );
}

export async function reportFeedPost(
  postId: string,
  payload: {reason: string; details: string}
): Promise<void> {
  await apiRequest(`/api/posts/${encodeURIComponent(postId)}/report`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function addPostComment(
  postId: string,
  text: string
): Promise<PostComment> {
  const res = await apiRequest<{comment: PostComment}>(
    `/api/posts/${encodeURIComponent(postId)}/comments`,
    {
      method: 'POST',
      body: JSON.stringify({text}),
    }
  );
  return res.comment;
}

export async function deletePostComment(
  postId: string,
  commentId: string
): Promise<void> {
  await apiRequest(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    {method: 'DELETE'}
  );
}

export async function toggleCommentOrReplyLike(
  postId: string,
  commentId: string,
  replyId?: string
): Promise<{likedByMe: boolean; likes: number}> {
  if (replyId) {
    return apiRequest<{likedByMe: boolean; likes: number}>(
      `/api/posts/${encodeURIComponent(postId)}/replies/${encodeURIComponent(replyId)}/like`,
      {method: 'POST'}
    );
  }
  return apiRequest<{likedByMe: boolean; likes: number}>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`,
    {method: 'POST'}
  );
}

export async function addCommentReply(
  postId: string,
  commentId: string,
  text: string,
  replyToAuthorId?: string
): Promise<CommentReply> {
  const res = await apiRequest<{reply: CommentReply}>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies`,
    {
      method: 'POST',
      body: JSON.stringify({text, replyToAuthorId}),
    }
  );
  return res.reply;
}

export async function deleteCommentReply(
  postId: string,
  commentId: string,
  replyId: string
): Promise<void> {
  await apiRequest(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}`,
    {method: 'DELETE'}
  );
}

export function subscribeToFeedUpdates(onUpdate: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!supabase || !isSupabaseConfigured) {
    return () => {};
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      onUpdate();
    }, 120);
  };

  const channel = supabase
    .channel('axion-feed-realtime')
    .on('postgres_changes', {event: '*', schema: 'public', table: 'posts'}, trigger)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'post_likes'}, trigger)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'post_comments'}, trigger)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'comment_likes'}, trigger)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'comment_replies'}, trigger)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'reply_likes'}, trigger)
    .subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    void supabase.removeChannel(channel);
  };
}
