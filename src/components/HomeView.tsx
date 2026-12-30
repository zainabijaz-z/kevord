import React, {useState} from 'react';
import {Clock, Image as ImageIcon, Trash2, Video} from 'lucide-react';
import {PostCard} from './PostCard';
import type {FeedPost, PostFilter, ScheduledPostItem, UserProfile} from '../types';
import {formatPkDateTime} from '../utils/pakistanLocale';
import {getSafeImageUrl} from '../utils/safeImageUrl';

interface HomeViewProps {
  profile: UserProfile;
  posts: FeedPost[];
  activeFilter: PostFilter;
  onFilterChange: (filter: PostFilter) => void;
  onToggleLike: (postId: string) => void;
  onAddComment: (postId: string, text: string) => void;
  onDeleteComment?: (postId: string, commentId: string) => void;
  onToggleCommentLike: (postId: string, commentId: string, replyId?: string) => void;
  onAddCommentReply: (
    postId: string,
    commentId: string,
    text: string,
    replyToAuthorId?: string
  ) => void;
  onDeleteCommentReply?: (
    postId: string,
    commentId: string,
    replyId: string
  ) => void;
  onAuthorClick: (authorName: string) => void;
  onDeletePost: (postId: string) => void;
  onOpenNewPost: (mode?: 'post' | 'photo' | 'video' | 'article') => void;
  scheduledPosts?: ScheduledPostItem[];
  onCancelScheduledPost?: (id: string) => void;
  savedPostIds?: Set<string>;
  onToggleRepost?: (postId: string) => void;
  onEditPost?: (
    postId: string,
    updates: {tag: FeedPost['tag']; body: string}
  ) => Promise<void> | void;
  onToggleSavePost?: (post: FeedPost) => void;
  onReportPost?: (
    postId: string,
    payload: {reason: string; details: string}
  ) => Promise<void> | void;
  onNotify?: (message: string) => void;
  onOpenPost?: (postId: string) => void;
  onShareToVent?: (post: FeedPost) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  posts,
  activeFilter,
  onFilterChange,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onToggleCommentLike,
  onAddCommentReply,
  onDeleteCommentReply,
  onAuthorClick,
  onDeletePost,
  onOpenNewPost,
  scheduledPosts = [],
  onCancelScheduledPost,
  savedPostIds,
  onToggleRepost,
  onEditPost,
  onToggleSavePost,
  onReportPost,
  onNotify,
  onOpenPost,
  onShareToVent,
}) => {
  const [visibleCount, setVisibleCount] = useState(10);

  const filteredPosts = [...posts].sort(
    (a, b) => b.createdAtOrder - a.createdAtOrder
  );

  const visiblePosts = filteredPosts.slice(0, visibleCount);
  const remainingCount = filteredPosts.length - visiblePosts.length;

  const safeAvatarUrl = getSafeImageUrl(profile.avatarUrl);
  const avatarInitials =
    profile.initials ||
    profile.fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('') ||
    'K';

  return (
    <div className="relative min-w-0 space-y-6">
      {/* Main feed column */}
      <div className="min-w-0 space-y-4">
        {/* Top "Start a post" Composer Card */}
        <section
          aria-label="Start a post"
          className="rounded-[16px] border border-[#E2E8F0] bg-white px-4 pt-3.5 pb-2.5 sm:px-5"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-[46px] w-[46px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E2E8F0] bg-[#CBD5E1] font-display text-[15px] font-semibold text-[#0F172A]">
              {safeAvatarUrl ? (
                <img
                  src={safeAvatarUrl}
                  alt={profile.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                avatarInitials
              )}
            </div>
            <button
              type="button"
              onClick={() => onOpenNewPost('post')}
              className="flex h-[46px] min-w-0 flex-1 items-center rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-4 text-left text-[14px] font-semibold text-[#475569] transition-colors hover:border-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              Start a post
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1 border-t border-[#F1F5F9] pt-2">
            <button
              type="button"
              onClick={() => onOpenNewPost('video')}
              className="flex h-[38px] items-center justify-center gap-2 rounded-[10px] px-2 text-[13px] font-semibold text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
            >
              <Video size={18} className="shrink-0 text-[#16A34A]" />
              <span>Video</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenNewPost('photo')}
              className="flex h-[38px] items-center justify-center gap-2 rounded-[10px] px-2 text-[13px] font-semibold text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
            >
              <ImageIcon size={18} className="shrink-0 text-[#2563EB]" />
              <span>Photo</span>
            </button>
          </div>
        </section>

        {/* Author's own Scheduled Posts */}
        {scheduledPosts.length > 0 && (
          <section
            className="space-y-2.5 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A]">
                <Clock size={14} className="text-[#0F172A]" />
                <span>Scheduled posts ({scheduledPosts.length})</span>
              </div>
              <span className="text-[11px] text-[#6B7280]">
                Only visible to you until published
              </span>
            </div>
            <div className="space-y-2">
              {scheduledPosts.map((item) => {
                const dateObj = new Date(item.scheduledFor);
                const formatted = Number.isNaN(dateObj.getTime())
                  ? item.scheduledFor
                  : formatPkDateTime(dateObj, {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true,
                    });
                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-semibold text-[#0F172A]">
                          {item.tag}
                        </span>
                        <span className="text-[11.5px] font-semibold text-[#0F172A]">
                          {formatted}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[13px] text-[#1F2937]">
                        {item.body || (item.media ? `Media attachment (${item.media.type})` : '')}
                      </p>
                    </div>
                    {onCancelScheduledPost && (
                      <button
                        type="button"
                        onClick={() => onCancelScheduledPost(item.id)}
                        className="inline-flex h-[28px] shrink-0 items-center gap-1 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                      >
                        <Trash2 size={11} />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Feed Posts */}
        <div className="space-y-4">
          {visiblePosts.length === 0 ? (
            <div
              className="rounded-[16px] border border-[#E2E8F0] bg-white p-8 text-center"
              style={{boxShadow: 'var(--shadow-card)'}}
            >
              {posts.length === 0 ? (
                <>
                  <p className="font-display text-[15px] font-semibold text-[#1F2937]">
                    No posts in the feed yet
                  </p>
                  <p className="mt-1 text-[13px] text-[#6B7280]">
                    Be the first member to share a tip, guide, question, or milestone.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenNewPost('post')}
                    className="mt-4 rounded-[10px] bg-[#0F172A] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                  >
                    Create first post
                  </button>
                </>
              ) : (
                <>
                  <p className="text-[14px] text-[#6B7280]">
                    No posts match this filter yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => onFilterChange('Latest')}
                    className="mt-3 rounded-[10px] bg-[#0F172A] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                  >
                    Show all posts
                  </button>
                </>
              )}
            </div>
          ) : (
            visiblePosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                authorAvatarUrl={
                  (post.authorId &&
                    (post.authorId === profile.id ||
                      post.authorId === profile.passportId)) ||
                  post.authorName.trim().toLowerCase() ===
                    profile.fullName.trim().toLowerCase()
                    ? profile.avatarUrl
                    : undefined
                }
                currentUserId={profile.id || profile.passportId}
                currentUserName={profile.fullName}
                currentUserIsOwner={Boolean(profile.isOwner)}
                currentUserIsAdmin={Boolean(profile.isAdmin)}
                saved={savedPostIds?.has(post.id) ?? false}
                onToggleLike={onToggleLike}
                onToggleRepost={onToggleRepost}
                onEditPost={onEditPost}
                onToggleSavePost={onToggleSavePost}
                onReportPost={onReportPost}
                onNotify={onNotify}
                onOpenPost={onOpenPost}
                onShareToVent={onShareToVent}
                onAddComment={onAddComment}
                onDeleteComment={onDeleteComment}
                onToggleCommentLike={onToggleCommentLike}
                onAddCommentReply={onAddCommentReply}
                onDeleteCommentReply={onDeleteCommentReply}
                onAuthorClick={onAuthorClick}
                onDeletePost={onDeletePost}
              />
            ))
          )}

          {remainingCount > 0 && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 10)}
                className="h-[38px] rounded-[10px] border border-[#0F172A] bg-white px-5 text-[13px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
              >
                Show more
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
