import React, {useState} from 'react';
import {Clock, Plus, Trash2} from 'lucide-react';
import {PostCard} from './PostCard';
import type {FeedPost, PostFilter, ScheduledPostItem, UserProfile} from '../types';
import {formatPkDateTime} from '../utils/pakistanLocale';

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
  onOpenNewPost: () => void;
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
}

const POST_FILTERS: PostFilter[] = ['Latest', 'Top this week', 'Following'];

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
}) => {
  const [visibleCount, setVisibleCount] = useState(10);

  const filteredPosts = posts
    .filter((post) => {
      if (activeFilter === 'Top this week') return post.isTopThisWeek || post.likes >= 50;
      if (activeFilter === 'Following') return post.isFollowing;
      return true;
    })
    .sort((a, b) => {
      if (activeFilter === 'Top this week') return b.likes - a.likes;
      return b.createdAtOrder - a.createdAtOrder;
    });

  const visiblePosts = filteredPosts.slice(0, visibleCount);
  const remainingCount = filteredPosts.length - visiblePosts.length;

  return (
    <div className="relative min-w-0 space-y-6">
      {/* Main feed column */}
      <div className="min-w-0 space-y-4">
        {/* Filter Pills (desktop > 700px; mobile <= 700px uses TopBar Filter) */}
        <div className="hidden min-[701px]:flex flex-wrap items-center gap-2">
          {POST_FILTERS.map((filter) => {
            const active = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => {
                  onFilterChange(filter);
                  setVisibleCount(10);
                }}
                className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>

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
                    onClick={onOpenNewPost}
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

      {/* Floating Action Button: bottom right of main content area, clear of fixed right sidebar */}
      <button
        type="button"
        onClick={onOpenNewPost}
        aria-label="New post"
        title="New post"
        className="fixed right-7 bottom-7 z-30 flex h-[48px] w-[48px] items-center justify-center rounded-full bg-[#0F172A] text-white transition-transform duration-150 hover:scale-[1.04] hover:bg-[#1E293B] cursor-pointer lg:right-[314px] xl:right-[324px]"
        style={{boxShadow: 'var(--shadow-fab)'}}
      >
        <Plus size={22} strokeWidth={2.5} />
      </button>
    </div>
  );
};
