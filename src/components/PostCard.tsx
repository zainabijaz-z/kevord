import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {CornerDownRight, Heart, Maximize2, MessageCircle, Play, Send, Trash2, X} from 'lucide-react';
import type {FeedPost} from '../types';
import {formatCompactCount} from '../utils/formatCount';
import {handleDesktopEnterToSend} from '../utils/keyboardSubmit';
import {AccountBadges} from './AccountBadge';

interface PostCardProps {
  post: FeedPost;
  currentUserId?: string;
  currentUserName?: string;
  currentUserIsOwner?: boolean;
  currentUserIsAdmin?: boolean;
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
  onAuthorClick?: (authorName: string) => void;
  onDeletePost?: (postId: string) => void;
}

const KNOWN_AUTHOR_IDS: Record<string, string> = {
  'Maya Lin': 'AX-40912',
  'Nadia Brooks': 'AX-28419',
  'Daniel Park': 'AX-31048',
  'Chloe Bennett': 'AX-50274',
};

function resolveAuthorId(name: string, explicitId?: string): string {
  if (explicitId) return explicitId;
  if (KNOWN_AUTHOR_IDS[name]) return KNOWN_AUTHOR_IDS[name];
  const hash =
    (Math.abs(
      name.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
    ) %
      90000) +
    10000;
  return `AX-${hash}`;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  currentUserId = 'AX-40912',
  currentUserName,
  currentUserIsOwner = false,
  currentUserIsAdmin = false,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onToggleCommentLike,
  onAddCommentReply,
  onDeleteCommentReply,
  onAuthorClick,
  onDeletePost,
}) => {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [visibleCommentsCount, setVisibleCommentsCount] = useState(6);
  const [commentDraft, setCommentDraft] = useState('');
  const [mediaLoadFailed, setMediaLoadFailed] = useState(false);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [modalVideoStarted, setModalVideoStarted] = useState(false);
  const [isBodyTruncated, setIsBodyTruncated] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{
    commentId: string;
    targetId: string;
    targetHandle: string;
    targetName: string;
  } | null>(null);
  const [repliesModalCommentId, setRepliesModalCommentId] = useState<string | null>(
    null
  );
  const [modalReplyDraft, setModalReplyDraft] = useState('');
  const [modalReplyTarget, setModalReplyTarget] = useState<{
    targetId: string;
    targetHandle: string;
    targetName: string;
  } | null>(null);

  const commentInputRef = useRef<HTMLTextAreaElement>(null);
  const modalInputRef = useRef<HTMLTextAreaElement>(null);
  const bodyTextRef = useRef<HTMLParagraphElement>(null);
  const modalVideoRef = useRef<HTMLVideoElement>(null);

  const isPostOwner = Boolean(
    post.authorId
      ? post.authorId === currentUserId
      : (currentUserName &&
          post.authorName.trim().toLowerCase() ===
            currentUserName.trim().toLowerCase()) ||
        resolveAuthorId(post.authorName, post.authorId) === currentUserId
  );

  const canDelete = Boolean(
    onDeletePost &&
      (isPostOwner ||
        currentUserIsOwner ||
        (currentUserIsAdmin && !post.authorIsOwner))
  );

  useEffect(() => {
    setMediaLoadFailed(false);
  }, [post.media?.url]);

  useLayoutEffect(() => {
    const el = bodyTextRef.current;
    if (!el) {
      setIsBodyTruncated(false);
      return;
    }
    const measure = () => {
      setIsBodyTruncated(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [post.body]);

  useEffect(() => {
    if (!postModalOpen) {
      setModalVideoStarted(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPostModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [postModalOpen]);

  const activeModalComment = repliesModalCommentId
    ? post.comments.find((c) => c.id === repliesModalCommentId) ?? null
    : null;

  useEffect(() => {
    if (!repliesModalCommentId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRepliesModalCommentId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [repliesModalCommentId]);

  const handleStartReply = (
    commentId: string,
    targetId: string,
    targetHandle: string,
    targetName: string
  ) => {
    setReplyTarget({commentId, targetId, targetHandle, targetName});
    setCommentDraft((prev) => {
      const withoutOldMention = prev.replace(/^@[A-Za-z0-9_-]+\s*/i, '').trimStart();
      return `@${targetHandle} ${withoutOldMention}`;
    });
    setTimeout(() => {
      commentInputRef.current?.focus();
    }, 0);
  };

  const handleCancelReply = () => {
    setReplyTarget(null);
    setCommentDraft((prev) => prev.replace(/^@[A-Za-z0-9_-]+\s*/i, ''));
  };

  const handleComposerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentDraft.trim();
    if (!trimmed) return;

    if (replyTarget) {
      const mentionPrefix = `@${replyTarget.targetHandle}`;
      const cleanedBody = trimmed.startsWith(mentionPrefix)
        ? trimmed.slice(mentionPrefix.length).trim()
        : trimmed;
      if (!cleanedBody) return;

      onAddCommentReply(
        post.id,
        replyTarget.commentId,
        cleanedBody,
        replyTarget.targetId
      );
      // Do not automatically open the replies popup after replying
      setReplyTarget(null);
      setCommentDraft('');
      return;
    }

    onAddComment(post.id, trimmed);
    setCommentDraft('');
  };

  const handleOpenRepliesPopup = (commentId: string) => {
    const comment = post.comments.find((c) => c.id === commentId);
    if (!comment) return;
    const defaultTargetId = resolveAuthorId(comment.authorName, comment.authorId);
    const defaultTargetHandle = comment.authorHandle ?? defaultTargetId;
    setModalReplyTarget({
      targetId: defaultTargetId,
      targetHandle: defaultTargetHandle,
      targetName: comment.authorName,
    });
    setModalReplyDraft(`@${defaultTargetHandle} `);
    setRepliesModalCommentId(commentId);
  };

  const handleModalStartReply = (
    targetId: string,
    targetHandle: string,
    targetName: string
  ) => {
    setModalReplyTarget({targetId, targetHandle, targetName});
    setModalReplyDraft((prev) => {
      const withoutOldMention = prev.replace(/^@[A-Za-z0-9_-]+\s*/i, '').trimStart();
      return `@${targetHandle} ${withoutOldMention}`;
    });
    setTimeout(() => {
      modalInputRef.current?.focus();
    }, 0);
  };

  const handleModalReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModalComment) return;
    const trimmed = modalReplyDraft.trim();
    if (!trimmed) return;

    const fallbackId = resolveAuthorId(
      activeModalComment.authorName,
      activeModalComment.authorId
    );
    const targetId = modalReplyTarget?.targetId ?? fallbackId;
    const targetHandle =
      modalReplyTarget?.targetHandle ??
      activeModalComment.authorHandle ??
      fallbackId;
    const mentionPrefix = `@${targetHandle}`;
    const cleanedBody = trimmed.startsWith(mentionPrefix)
      ? trimmed.slice(mentionPrefix.length).trim()
      : trimmed;
    if (!cleanedBody) return;

    onAddCommentReply(post.id, activeModalComment.id, cleanedBody, targetId);
    setModalReplyDraft(`@${targetHandle} `);
  };

  return (
    <article
      className="min-w-0 overflow-hidden rounded-[16px] border border-[#E7E6EB] bg-white p-[18px]"
      style={{boxShadow: 'var(--shadow-card)'}}
    >
      {/* Header: avatar + name/role + delete (if owner) + tag pill */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#C4B5FD] text-[13px] font-semibold text-[#4C1D95]">
            {post.authorInitials}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {onAuthorClick ? (
                <button
                  type="button"
                  onClick={() => onAuthorClick(post.authorName)}
                  className="block max-w-full truncate text-left text-[14px] font-semibold leading-tight text-[#1F2937] hover:text-[#6D28D9] cursor-pointer"
                >
                  {post.authorName}
                </button>
              ) : (
                <div className="truncate text-[14px] font-semibold leading-tight text-[#1F2937]">
                  {post.authorName}
                </div>
              )}
              <AccountBadges
                isOwner={Boolean(post.authorIsOwner)}
                isManager={Boolean(post.authorIsManager)}
                isAdmin={Boolean(post.authorIsAdmin)}
                isInstructor={Boolean(post.authorIsInstructor)}
                isVerified={Boolean(post.authorIsVerified)}
                showUnverified
                size="xs"
              />
            </div>
            {(() => {
              const role =
                post.authorRole &&
                post.authorRole.trim().toLowerCase() !== 'kevord member' &&
                post.authorRole.trim().toLowerCase() !== 'axion member'
                  ? post.authorRole.trim()
                  : '';
              const meta = [role, post.dateLabel].filter(Boolean).join(' · ');
              if (!meta) return null;
              return (
                <div className="mt-0.5 truncate text-[12px] text-[#6B7280]">
                  {meta}
                </div>
              );
            })()}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {canDelete && onDeletePost && (
            <button
              type="button"
              onClick={() => onDeletePost(post.id)}
              aria-label="Delete post"
              title="Delete post"
              className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[#6B7280] transition-colors hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
            >
              <Trash2 size={14} />
            </button>
          )}
          <span className="rounded-full bg-[#EDE9FE] px-3 py-1 text-[12px] font-semibold text-[#4C1D95] whitespace-nowrap shrink-0">
            {post.tag}
          </span>
        </div>
      </div>

      {/* Post Body (clamped to 5 lines with Read more at the right end of text) */}
      {post.body && (
        <div className="relative mt-3.5">
          <p
            ref={bodyTextRef}
            className="line-clamp-5 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[14px] leading-[1.45] text-[#1F2937]"
          >
            {post.body}
          </p>
          {isBodyTruncated && (
            <button
              type="button"
              onClick={() => setPostModalOpen(true)}
              className="absolute right-0 bottom-0 bg-gradient-to-l from-white via-white from-75% to-transparent pl-7 text-[13px] font-semibold leading-[1.45] text-[#6D28D9] transition-colors hover:text-[#4C1D95] hover:underline cursor-pointer"
            >
              ... Read more
            </button>
          )}
        </div>
      )}

      {/* Optional Uploaded Image or Video (full-width, 250px height, hover zoom + centered expand button) */}
      {post.media && !mediaLoadFailed && (
        <button
          type="button"
          onClick={() => setPostModalOpen(true)}
          aria-label={`View ${post.media.type} in full`}
          className="group relative mt-3.5 block w-full overflow-hidden rounded-[12px] border border-[#E7E6EB] bg-[#F6F5FA] text-left cursor-pointer"
        >
          {post.media.type === 'image' ? (
            <div className="relative h-[250px] w-full overflow-hidden bg-[#F6F5FA]">
              <img
                src={post.media.url}
                alt={post.media.name || 'Post attachment'}
                onError={() => setMediaLoadFailed(true)}
                className="block h-[250px] w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
              />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-200 group-hover:bg-black/20 group-hover:opacity-100">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#4C1D95] shadow-md">
                  <Maximize2 size={18} strokeWidth={2.2} />
                </span>
              </span>
            </div>
          ) : (
            <div className="relative h-[250px] w-full overflow-hidden bg-black">
              <video
                src={post.media.url}
                muted
                playsInline
                preload="metadata"
                onError={() => setMediaLoadFailed(true)}
                className="pointer-events-none block h-[250px] w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
              />
              {/* Subtle play indicator when not hovering */}
              <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity duration-200 group-hover:opacity-0">
                <Play size={11} fill="currentColor" />
                <span>Video</span>
              </span>
              {/* Centered expand button on hover */}
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15 opacity-0 transition-all duration-200 group-hover:bg-black/30 group-hover:opacity-100">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#4C1D95] shadow-md">
                  <Maximize2 size={18} strokeWidth={2.2} />
                </span>
              </span>
            </div>
          )}
        </button>
      )}

      {/* Full-width Divider */}
      <div className="-mx-[18px] my-3.5 border-t border-[#E7E6EB]" />

      {/* Action icons (Like & Comment only) with compact K/M/B counts beside each symbol */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onToggleLike(post.id)}
          aria-label={post.likedByMe ? 'Unlike post' : 'Like post'}
          title={post.likedByMe ? 'Unlike' : 'Like'}
          className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-semibold transition-colors cursor-pointer tabular-nums ${
            post.likedByMe
              ? 'bg-[#EDE9FE] text-[#4C1D95]'
              : 'bg-transparent text-[#4B5563] hover:bg-[#EDE9FE] hover:text-[#4C1D95]'
          }`}
        >
          <Heart
            size={17}
            strokeWidth={1.9}
            stroke={post.likedByMe ? '#EF4444' : '#6D28D9'}
            fill={post.likedByMe ? '#EF4444' : 'transparent'}
          />
          <span>{formatCompactCount(post.likes)}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setCommentsOpen((prev) => {
              if (prev) setVisibleCommentsCount(6);
              return !prev;
            });
          }}
          aria-label="Comment on post"
          title="Comment"
          className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-semibold transition-colors cursor-pointer tabular-nums ${
            commentsOpen
              ? 'bg-[#EDE9FE] text-[#4C1D95]'
              : 'bg-transparent text-[#4B5563] hover:bg-[#EDE9FE] hover:text-[#4C1D95]'
          }`}
        >
          <MessageCircle size={17} strokeWidth={1.9} className="text-[#6D28D9]" />
          <span>{formatCompactCount(post.commentsCount)}</span>
        </button>
      </div>

      {/* Inline Comments Drawer (6 comments at a time + Show more) */}
      {commentsOpen && (
        <div className="-mx-[18px] mt-3.5 border-t border-[#E7E6EB] px-[18px] pt-3">
          {post.comments.length > 0 && (
            <div className="mb-3 space-y-2.5">
              <div className="max-h-[300px] space-y-2.5 overflow-y-auto pr-2">
                {post.comments.slice(0, visibleCommentsCount).map((comment) => {
                const commentAuthorId = resolveAuthorId(
                  comment.authorName,
                  comment.authorId
                );
                const commentAuthorHandle = comment.authorHandle ?? commentAuthorId;
                const replies = comment.replies ?? [];
                const isReplyingToComment =
                  replyTarget?.commentId === comment.id &&
                  replyTarget.targetId === commentAuthorId;

                // Show replies to comment owner, post owner, owner/admin, or anyone replied to inside this comment
                const canViewReplies =
                  replies.length > 0 &&
                  (commentAuthorId === currentUserId ||
                    isPostOwner ||
                    currentUserIsOwner ||
                    currentUserIsAdmin ||
                    replies.some(
                      (r) =>
                        (r.replyToAuthorId ?? commentAuthorId) === currentUserId
                    ));
                const isCommentOwner =
                  commentAuthorId === currentUserId ||
                  (Boolean(currentUserName) &&
                    comment.authorName.trim().toLowerCase() ===
                      currentUserName!.trim().toLowerCase() &&
                    !comment.authorId);
                const canDeleteComment = Boolean(
                  onDeleteComment &&
                    (isPostOwner ||
                      isCommentOwner ||
                      currentUserIsOwner ||
                      (currentUserIsAdmin && !comment.authorIsOwner))
                );

                return (
                  <div key={comment.id} className="flex items-start gap-2.5">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#DDD6FE] text-[11px] font-semibold text-[#4C1D95]">
                      {comment.authorInitials}
                    </div>

                    <div className="min-w-0 flex-1 rounded-[12px] bg-[#F6F5FA] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {onAuthorClick ? (
                            <button
                              type="button"
                              onClick={() => onAuthorClick(comment.authorName)}
                              className="truncate text-left text-[12px] font-semibold text-[#1F2937] hover:text-[#6D28D9] cursor-pointer"
                            >
                              {comment.authorName}
                            </button>
                          ) : (
                            <span className="truncate text-[12px] font-semibold text-[#1F2937]">
                              {comment.authorName}
                            </span>
                          )}
                          <AccountBadges
                            isOwner={Boolean(comment.authorIsOwner)}
                            isManager={Boolean(comment.authorIsManager)}
                            isAdmin={Boolean(comment.authorIsAdmin)}
                            isInstructor={Boolean(comment.authorIsInstructor)}
                            isVerified={Boolean(comment.authorIsVerified)}
                            showUnverified
                            size="xs"
                          />
                          <span className="text-[11px] text-[#6B7280] tabular-nums">
                            · {commentAuthorHandle}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="text-[11px] text-[#6B7280]">
                            {comment.timeAgo}
                          </span>
                          {canDeleteComment && onDeleteComment && (
                            <button
                              type="button"
                              onClick={() => onDeleteComment(post.id, comment.id)}
                              aria-label="Delete comment"
                              title="Delete comment"
                              className="flex h-6 w-6 items-center justify-center rounded-[6px] text-[#6B7280] transition-colors hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[13px] leading-snug text-[#1F2937]">
                        {comment.text}
                      </p>

                      {/* Comment footer: count directly beside each symbol, plus Show replies only for owner/target */}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleCommentLike(post.id, comment.id)}
                            aria-label={
                              comment.likedByMe ? 'Unlike comment' : 'Like comment'
                            }
                            title={comment.likedByMe ? 'Unlike' : 'Like'}
                            className={`inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2 text-[11px] font-semibold transition-colors cursor-pointer tabular-nums ${
                              comment.likedByMe
                                ? 'bg-[#EDE9FE] text-[#4C1D95]'
                                : 'bg-transparent text-[#4B5563] hover:bg-[#EDE9FE] hover:text-[#4C1D95]'
                            }`}
                          >
                            <Heart
                              size={16}
                              strokeWidth={1.9}
                              stroke={comment.likedByMe ? '#EF4444' : '#6D28D9'}
                              fill={comment.likedByMe ? '#EF4444' : 'transparent'}
                            />
                            <span>{formatCompactCount(comment.likes)}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleStartReply(
                                comment.id,
                                commentAuthorId,
                                commentAuthorHandle,
                                comment.authorName
                              )
                            }
                            aria-label={`Reply to ${comment.authorName}`}
                            title={`Reply to ${commentAuthorHandle}`}
                            className={`inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2 text-[11px] font-semibold transition-colors cursor-pointer tabular-nums ${
                              isReplyingToComment
                                ? 'bg-[#EDE9FE] text-[#4C1D95]'
                                : 'bg-transparent text-[#4B5563] hover:bg-[#EDE9FE] hover:text-[#4C1D95]'
                            }`}
                          >
                            <CornerDownRight
                              size={16}
                              strokeWidth={1.9}
                              className="text-[#6D28D9]"
                            />
                            <span>{formatCompactCount(replies.length)}</span>
                          </button>
                        </div>

                        {canViewReplies && (
                          <button
                            type="button"
                            onClick={() => handleOpenRepliesPopup(comment.id)}
                            className="text-[11px] font-semibold text-[#6D28D9] transition-colors hover:text-[#4C1D95] cursor-pointer whitespace-nowrap tabular-nums"
                          >
                            Show replies ({formatCompactCount(replies.length)})
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              </div>

              {post.comments.length > visibleCommentsCount && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleCommentsCount((prev) => prev + 6)}
                    className="h-[34px] rounded-[10px] border border-[#6D28D9] bg-white px-4 text-[12px] font-semibold text-[#6D28D9] transition-colors hover:bg-[#EDE9FE] cursor-pointer"
                  >
                    Show more
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Active reply target indicator */}
          {replyTarget && (
            <div className="mb-2 flex items-center justify-between rounded-[8px] bg-[#EDE9FE] px-3 py-1.5 text-[11px] font-medium text-[#4C1D95]">
              <span>
                Replying to {replyTarget.targetName} (@{replyTarget.targetHandle})
              </span>
              <button
                type="button"
                onClick={handleCancelReply}
                aria-label="Cancel reply"
                className="flex h-4 w-4 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#DDD6FE] cursor-pointer"
              >
                <X size={12} />
              </button>
            </div>
          )}

          {/* Unified comment / ID-reply composer (Enter creates a new line; button submits) */}
          <form onSubmit={handleComposerSubmit}>
            <div className="flex items-end gap-2 rounded-[14px] border border-[#E7E6EB] bg-[#F8F7FC] p-1.5 pl-3.5 transition-colors focus-within:border-[#6D28D9] focus-within:bg-white">
              <textarea
                ref={commentInputRef}
                rows={1}
                value={commentDraft}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setCommentDraft(nextVal);
                  if (
                    replyTarget &&
                    !nextVal.trim().startsWith(`@${replyTarget.targetHandle}`)
                  ) {
                    setReplyTarget(null);
                  }
                }}
                onKeyDown={(e) => handleDesktopEnterToSend(e, setCommentDraft)}
                placeholder="Write a comment..."
                className="min-h-[34px] max-h-[110px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-1.5 text-[13px] leading-snug text-[#1F2937] placeholder:text-[#757575] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!commentDraft.trim()}
                className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] bg-[#6D28D9] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#5B21B6] disabled:cursor-not-allowed disabled:bg-[#C4B5FD] cursor-pointer whitespace-nowrap"
              >
                <Send size={13} />
                <span>{replyTarget ? 'Reply' : 'Post'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Replies Pop-up Modal Window */}
      {activeModalComment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/35 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setRepliesModalCommentId(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Replies to ${activeModalComment.authorName}`}
            className="flex max-h-[82vh] w-full max-w-[520px] flex-col overflow-hidden rounded-[16px] border border-[#E7E6EB] bg-white"
            style={{boxShadow: 'var(--shadow-passport)'}}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#E7E6EB] px-5 py-4">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="truncate font-display text-[15px] font-semibold text-[#4C1D95]">
                  Replies to {activeModalComment.authorName}
                </h3>
                <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#4C1D95] tabular-nums whitespace-nowrap">
                  {formatCompactCount((activeModalComment.replies ?? []).length)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRepliesModalCommentId(null)}
                aria-label="Close replies window"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#4B5563] transition-colors hover:bg-[#EDE9FE] hover:text-[#4C1D95] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body: Original Comment Context + Flat Replies List */}
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {/* Original comment context card */}
              <div className="rounded-[12px] border border-[#DDD6FE] bg-[#EDE9FE]/55 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C4B5FD] text-[10px] font-semibold text-[#4C1D95]">
                      {activeModalComment.authorInitials}
                    </div>
                    <span className="truncate text-[12px] font-semibold text-[#1F2937]">
                      {activeModalComment.authorName}
                    </span>
                    <span className="text-[11px] text-[#6B7280] tabular-nums">
                      ·{' '}
                      {activeModalComment.authorHandle ??
                        resolveAuthorId(
                          activeModalComment.authorName,
                          activeModalComment.authorId
                        )}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#6B7280]">
                    {activeModalComment.timeAgo}
                  </span>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[13px] leading-snug text-[#1F2937]">
                  {activeModalComment.text}
                </p>
              </div>

              {/* Every reply as a normal comment card with @ID */}
              <div className="space-y-2.5">
                {(activeModalComment.replies ?? []).map((reply) => {
                  const replyAuthorId = resolveAuthorId(
                    reply.authorName,
                    reply.authorId
                  );
                  const replyAuthorHandle = reply.authorHandle ?? replyAuthorId;
                  const parentAuthorId = resolveAuthorId(
                    activeModalComment.authorName,
                    activeModalComment.authorId
                  );
                  const targetMentionHandle =
                    reply.replyToHandle ??
                    reply.replyToAuthorId ??
                    activeModalComment.authorHandle ??
                    parentAuthorId;
                  const isTargeted = modalReplyTarget?.targetId === replyAuthorId;
                  const isReplyOwner =
                    replyAuthorId === currentUserId ||
                    (Boolean(currentUserName) &&
                      reply.authorName.trim().toLowerCase() ===
                        currentUserName!.trim().toLowerCase() &&
                      !reply.authorId);
                  const canDeleteReply = Boolean(
                    onDeleteCommentReply &&
                      (isPostOwner ||
                        isReplyOwner ||
                        currentUserIsOwner ||
                        (currentUserIsAdmin && !reply.authorIsOwner))
                  );

                  return (
                    <div key={reply.id} className="flex items-start gap-2.5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#DDD6FE] text-[11px] font-semibold text-[#4C1D95]">
                        {reply.authorInitials}
                      </div>

                      <div className="min-w-0 flex-1 rounded-[12px] border border-[#E7E6EB] bg-[#F6F5FA] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {onAuthorClick ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setRepliesModalCommentId(null);
                                  onAuthorClick(reply.authorName);
                                }}
                                className="truncate text-left text-[12px] font-semibold text-[#1F2937] hover:text-[#6D28D9] cursor-pointer"
                              >
                                {reply.authorName}
                              </button>
                            ) : (
                              <span className="truncate text-[12px] font-semibold text-[#1F2937]">
                                {reply.authorName}
                              </span>
                            )}
                            <AccountBadges
                              isOwner={Boolean(reply.authorIsOwner)}
                              isManager={Boolean(reply.authorIsManager)}
                              isAdmin={Boolean(reply.authorIsAdmin)}
                              isInstructor={Boolean(reply.authorIsInstructor)}
                              isVerified={Boolean(reply.authorIsVerified)}
                              showUnverified
                              size="xs"
                            />
                            <span className="text-[11px] text-[#6B7280] tabular-nums">
                              · {replyAuthorHandle}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <span className="text-[11px] text-[#6B7280]">
                              {reply.timeAgo}
                            </span>
                            {canDeleteReply && onDeleteCommentReply && (
                              <button
                                type="button"
                                onClick={() =>
                                  onDeleteCommentReply(
                                    post.id,
                                    activeModalComment.id,
                                    reply.id
                                  )
                                }
                                aria-label="Delete reply"
                                title="Delete reply"
                                className="flex h-6 w-6 items-center justify-center rounded-[6px] text-[#6B7280] transition-colors hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[13px] leading-snug text-[#1F2937]">
                          <span className="mr-1.5 inline-block rounded-[6px] bg-[#EDE9FE] px-1.5 py-0.5 text-[11px] font-semibold text-[#4C1D95] tabular-nums">
                            @{targetMentionHandle}
                          </span>
                          {reply.text}
                        </p>

                        <div className="mt-2 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onToggleCommentLike(
                                post.id,
                                activeModalComment.id,
                                reply.id
                              )
                            }
                            aria-label={
                              reply.likedByMe ? 'Unlike reply' : 'Like reply'
                            }
                            title={reply.likedByMe ? 'Unlike' : 'Like'}
                            className={`inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2 text-[11px] font-semibold transition-colors cursor-pointer tabular-nums ${
                              reply.likedByMe
                                ? 'bg-[#EDE9FE] text-[#4C1D95]'
                                : 'bg-transparent text-[#4B5563] hover:bg-[#EDE9FE] hover:text-[#4C1D95]'
                            }`}
                          >
                            <Heart
                              size={16}
                              strokeWidth={1.9}
                              stroke={reply.likedByMe ? '#EF4444' : '#6D28D9'}
                              fill={reply.likedByMe ? '#EF4444' : 'transparent'}
                            />
                            <span>{formatCompactCount(reply.likes)}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleModalStartReply(
                                replyAuthorId,
                                replyAuthorHandle,
                                reply.authorName
                              )
                            }
                            aria-label={`Reply to ${reply.authorName}`}
                            title={`Reply to ${replyAuthorHandle}`}
                            className={`flex h-7 w-7 items-center justify-center rounded-[7px] transition-colors cursor-pointer ${
                              isTargeted
                                ? 'bg-[#EDE9FE] text-[#4C1D95]'
                                : 'bg-transparent text-[#6D28D9] hover:bg-[#EDE9FE]'
                            }`}
                          >
                            <CornerDownRight size={16} strokeWidth={1.9} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Footer: Write a reply with user ID (Enter creates a new line; button submits) */}
            <form
              onSubmit={handleModalReplySubmit}
              className="border-t border-[#E7E6EB] bg-white px-5 py-3.5"
            >
              <div className="flex items-end gap-2 rounded-[14px] border border-[#E7E6EB] bg-[#F8F7FC] p-1.5 pl-3.5 transition-colors focus-within:border-[#6D28D9] focus-within:bg-white">
                <textarea
                  ref={modalInputRef}
                  rows={1}
                  value={modalReplyDraft}
                  onChange={(e) => setModalReplyDraft(e.target.value)}
                  onKeyDown={(e) =>
                    handleDesktopEnterToSend(e, setModalReplyDraft)
                  }
                  placeholder="Write a reply..."
                  className="min-h-[34px] max-h-[110px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-1.5 text-[13px] leading-snug text-[#1F2937] placeholder:text-[#757575] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!modalReplyDraft.trim()}
                  className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] bg-[#6D28D9] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#5B21B6] disabled:cursor-not-allowed disabled:bg-[#C4B5FD] cursor-pointer whitespace-nowrap"
                >
                  <Send size={13} />
                  <span>Reply</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Full Post Pop-up Modal (full scrollable text + full image/video) */}
      {postModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/45 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setPostModalOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Post by ${post.authorName}`}
            className="flex max-h-[86vh] w-full max-w-[640px] flex-col overflow-hidden rounded-[18px] border border-[#E7E6EB] bg-white"
            style={{boxShadow: 'var(--shadow-passport)'}}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#E7E6EB] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#C4B5FD] text-[13px] font-semibold text-[#4C1D95]">
                  {post.authorInitials}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[14px] font-semibold leading-tight text-[#1F2937]">
                      {post.authorName}
                    </span>
                    <AccountBadges
                      isOwner={Boolean(post.authorIsOwner)}
                      isManager={Boolean(post.authorIsManager)}
                      isAdmin={Boolean(post.authorIsAdmin)}
                      isInstructor={Boolean(post.authorIsInstructor)}
                      isVerified={Boolean(post.authorIsVerified)}
                      showUnverified
                      size="xs"
                    />
                  </div>
                  {(() => {
                    const role =
                      post.authorRole &&
                      post.authorRole.trim().toLowerCase() !== 'kevord member' &&
                      post.authorRole.trim().toLowerCase() !== 'axion member'
                        ? post.authorRole.trim()
                        : '';
                    const meta = [role, post.dateLabel].filter(Boolean).join(' · ');
                    if (!meta) return null;
                    return (
                      <div className="mt-0.5 truncate text-[12px] text-[#6B7280]">
                        {meta}
                      </div>
                    );
                  })()}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="rounded-full bg-[#EDE9FE] px-3 py-1 text-[12px] font-semibold text-[#4C1D95] whitespace-nowrap">
                  {post.tag}
                </span>
                <button
                  type="button"
                  onClick={() => setPostModalOpen(false)}
                  aria-label="Close post view"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#4B5563] transition-colors hover:bg-[#EDE9FE] hover:text-[#4C1D95] cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Scrollable Body: Full Text + Full Image/Video */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              {post.body && (
                <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[14px] leading-[1.55] text-[#1F2937]">
                  {post.body}
                </p>
              )}

              {post.media && !mediaLoadFailed && (
                <div className="overflow-hidden rounded-[12px] border border-[#E7E6EB] bg-[#F6F5FA]">
                  {post.media.type === 'image' ? (
                    <img
                      src={post.media.url}
                      alt={post.media.name || 'Post attachment'}
                      className="block max-h-[60vh] w-full object-contain bg-[#F6F5FA]"
                    />
                  ) : (
                    <div className="relative bg-black">
                      <video
                        ref={modalVideoRef}
                        src={post.media.url}
                        controls={modalVideoStarted}
                        playsInline
                        onPlay={() => setModalVideoStarted(true)}
                        className="block max-h-[60vh] w-full bg-black"
                      />
                      {!modalVideoStarted && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalVideoStarted(true);
                            void modalVideoRef.current?.play();
                          }}
                          aria-label="Play video"
                          className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors hover:bg-black/35 cursor-pointer"
                        >
                          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-[#4C1D95] shadow-lg">
                            <Play size={24} fill="currentColor" className="ml-0.5" />
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
