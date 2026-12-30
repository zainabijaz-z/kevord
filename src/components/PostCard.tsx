import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {
  Bookmark,
  CornerDownRight,
  Flag,
  Heart,
  Link2,
  Maximize2,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Play,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import type {FeedPost} from '../types';
import {formatCompactCount} from '../utils/formatCount';
import {handleDesktopEnterToSend} from '../utils/keyboardSubmit';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {AccountBadges} from './AccountBadge';
import {ImageLightbox} from './ImageLightbox';

const POST_TAGS: FeedPost['tag'][] = [
  'News',
  'Tip',
  'Question',
  'Achievement',
  'Guide',
];

const REPORT_REASONS = [
  'Spam',
  'Harassment or abuse',
  'Misinformation',
  'Inappropriate content',
  'Other',
] as const;

interface PostCardProps {
  post: FeedPost;
  authorAvatarUrl?: string;
  currentUserId?: string;
  currentUserName?: string;
  currentUserIsOwner?: boolean;
  currentUserIsAdmin?: boolean;
  saved?: boolean;
  onToggleLike: (postId: string) => void;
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
  onOpenPost?: (postId: string) => void;
  onShareToVent?: (post: FeedPost) => void;
  isFullPage?: boolean;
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
  authorAvatarUrl,
  currentUserId = 'AX-40912',
  currentUserName,
  currentUserIsOwner = false,
  currentUserIsAdmin = false,
  saved = false,
  onToggleLike,
  onToggleRepost,
  onEditPost,
  onToggleSavePost,
  onReportPost,
  onNotify,
  onAddComment,
  onDeleteComment,
  onToggleCommentLike,
  onAddCommentReply,
  onDeleteCommentReply,
  onAuthorClick,
  onDeletePost,
  onOpenPost,
  onShareToVent,
  isFullPage = false,
}) => {
  const [commentsOpen, setCommentsOpen] = useState(isFullPage);
  const [visibleCommentsCount, setVisibleCommentsCount] = useState(
    isFullPage ? 50 : 6
  );
  const [commentDraft, setCommentDraft] = useState('');
  const [mediaLoadFailed, setMediaLoadFailed] = useState(false);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [modalVideoStarted, setModalVideoStarted] = useState(false);
  const [isBodyTruncated, setIsBodyTruncated] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTag, setEditTag] = useState<FeedPost['tag']>(post.tag);
  const [editBody, setEditBody] = useState(post.body);
  const [editError, setEditError] = useState<string | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
    caption: string;
  } | null>(null);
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
  const menuRef = useRef<HTMLDivElement>(null);

  const isPostOwner = Boolean(
    post.authorId
      ? post.authorId === currentUserId
      : (currentUserName &&
          post.authorName.trim().toLowerCase() ===
            currentUserName.trim().toLowerCase()) ||
        resolveAuthorId(post.authorName, post.authorId) === currentUserId
  );

  const canEdit = Boolean(onEditPost && isPostOwner);

  const canDelete = Boolean(
    onDeletePost &&
      (isPostOwner ||
        currentUserIsOwner ||
        (currentUserIsAdmin && !post.authorIsOwner))
  );

  const postShareUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/?post=${encodeURIComponent(post.id)}`;

  const copyTextToClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below when Clipboard API is restricted inside iframe
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  };

  const handleCopyLink = async () => {
    setMenuOpen(false);
    const ok = await copyTextToClipboard(postShareUrl);
    onNotify?.(ok ? 'Post link copied' : 'Could not copy post link');
  };

  const handleSharePost = async () => {
    setMenuOpen(false);
    const preview = post.body
      ? post.body.length > 140
        ? `${post.body.slice(0, 140)}…`
        : post.body
      : `${post.tag} shared by ${post.authorName}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `KEVORD · ${post.authorName}`,
          text: preview,
          url: postShareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    const ok = await copyTextToClipboard(`${preview}\n${postShareUrl}`);
    onNotify?.(ok ? 'Share link copied to clipboard' : 'Could not share post');
  };

  const handleOpenEditModal = () => {
    setMenuOpen(false);
    setEditTag(post.tag);
    setEditBody(post.body);
    setEditError(null);
    setEditModalOpen(true);
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onEditPost) return;
    const trimmed = editBody.trim();
    if (!trimmed && !post.media) {
      setEditError('Write some text for your post before saving.');
      return;
    }
    if (trimmed.length > 5000) {
      setEditError('Post text must be 5,000 characters or fewer.');
      return;
    }
    setEditBusy(true);
    setEditError(null);
    try {
      await onEditPost(post.id, {tag: editTag, body: trimmed});
      setEditModalOpen(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save changes.');
    } finally {
      setEditBusy(false);
    }
  };

  const handleOpenReportModal = () => {
    setMenuOpen(false);
    setReportReason(REPORT_REASONS[0]);
    setReportDetails('');
    setReportError(null);
    setReportModalOpen(true);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportBusy(true);
    setReportError(null);
    try {
      if (onReportPost) {
        await onReportPost(post.id, {
          reason: reportReason,
          details: reportDetails.trim(),
        });
      } else {
        onNotify?.('Report submitted. Thank you for keeping KEVORD safe.');
      }
      setReportModalOpen(false);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setReportBusy(false);
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!editModalOpen && !reportModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!editBusy) setEditModalOpen(false);
        if (!reportBusy) setReportModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editModalOpen, reportModalOpen, editBusy, reportBusy]);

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

  const handleCardSurfaceClick = (e: React.MouseEvent<HTMLElement>) => {
    if (isFullPage || !onOpenPost) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      target.closest(
        'button, a, input, textarea, select, label, video, [role="menu"], [role="dialog"]'
      )
    ) {
      return;
    }
    const selection = window.getSelection?.();
    if (selection && selection.toString().length > 0) return;
    onOpenPost(post.id);
  };

  return (
    <article
      onClick={handleCardSurfaceClick}
      className={`relative min-w-0 rounded-[16px] border border-[#E2E8F0] bg-white ${
        isFullPage ? 'p-5 sm:p-6' : 'p-[18px]'
      } ${!isFullPage && onOpenPost ? 'cursor-pointer transition-colors hover:border-[#CBD5E1]' : ''}`}
      style={{boxShadow: 'var(--shadow-card)'}}
    >
      {/* Header: avatar + name + time · role + ... menu */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {(() => {
            const safeAvatar = getSafeImageUrl(authorAvatarUrl);
            if (safeAvatar) {
              return (
                <button
                  type="button"
                  onClick={() => onAuthorClick?.(post.authorName)}
                  className="flex h-[44px] w-[44px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#CBD5E1] cursor-pointer"
                  aria-label={`Open ${post.authorName}'s profile`}
                >
                  <img
                    src={safeAvatar}
                    alt={post.authorName}
                    className="h-full w-full object-cover"
                  />
                </button>
              );
            }
            return (
              <div className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#CBD5E1] text-[14px] font-semibold text-[#0F172A]">
                {post.authorInitials}
              </div>
            );
          })()}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {onAuthorClick ? (
                <button
                  type="button"
                  onClick={() => onAuthorClick(post.authorName)}
                  className="block max-w-full truncate text-left text-[15px] font-bold leading-tight text-[#0F172A] hover:underline cursor-pointer"
                >
                  {post.authorName}
                </button>
              ) : (
                <div className="truncate text-[15px] font-bold leading-tight text-[#0F172A]">
                  {post.authorName}
                </div>
              )}
              <AccountBadges
                isOwner={Boolean(post.authorIsOwner)}
                isManager={Boolean(post.authorIsManager)}
                isAdmin={Boolean(post.authorIsAdmin)}
                isInstructor={Boolean(post.authorIsInstructor)}
                isVerified={Boolean(post.authorIsVerified)}
                showUnverified={isFullPage}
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
              const meta = [post.dateLabel, role].filter(Boolean).join(' · ');
              if (!meta) return null;
              return (
                <div className="mt-0.5 truncate text-[12.5px] text-[#64748B]">
                  {meta}
                </div>
              );
            })()}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {isFullPage && (
            <span className="rounded-full bg-[#F1F5F9] px-3 py-1 text-[12px] font-semibold text-[#0F172A] whitespace-nowrap shrink-0">
              {post.tag}
            </span>
          )}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="More post options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              title="More options"
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                menuOpen
                  ? 'bg-[#F1F5F9] text-[#0F172A]'
                  : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              <MoreHorizontal size={17} />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Post options"
                className="absolute right-0 top-9 z-30 w-[205px] overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white py-1.5 shadow-lg"
              >
                {onToggleSavePost && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onToggleSavePost(post);
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <Bookmark
                      size={15}
                      className="shrink-0 text-[#0F172A]"
                      fill={saved ? '#0F172A' : 'none'}
                    />
                    <span>{saved ? 'Unsave post' : 'Save post'}</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleCopyLink()}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <Link2 size={15} className="shrink-0 text-[#0F172A]" />
                  <span>Copy post link</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleSharePost()}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <Share2 size={15} className="shrink-0 text-[#0F172A]" />
                  <span>Share post</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleOpenReportModal}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] cursor-pointer"
                >
                  <Flag size={15} className="shrink-0 text-[#B91C1C]" />
                  <span>Report post</span>
                </button>

                {(canEdit || canDelete) && (
                  <>
                    <div className="my-1 border-t border-[#E2E8F0]" />
                    {canEdit && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleOpenEditModal}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                      >
                        <Pencil size={15} className="shrink-0 text-[#0F172A]" />
                        <span>Edit post</span>
                      </button>
                    )}
                    {canDelete && onDeletePost && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onDeletePost(post.id);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 size={15} className="shrink-0 text-[#DC2626]" />
                        <span>Delete post</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Post Body (full text on dedicated post page; clean 2-line preview with "... more" in feed) */}
      {post.body && (
        <div className="relative mt-3">
          <p
            ref={isFullPage ? undefined : bodyTextRef}
            className={`whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[#0F172A] ${
              isFullPage
                ? 'text-[15px] leading-[1.65]'
                : 'line-clamp-2 text-[14.5px] font-semibold leading-[1.45]'
            }`}
          >
            {post.body}
          </p>
          {!isFullPage && isBodyTruncated && (
            <button
              type="button"
              onClick={() => (onOpenPost ? onOpenPost(post.id) : setPostModalOpen(true))}
              className="absolute right-0 bottom-0 bg-gradient-to-l from-white via-white from-70% to-transparent pl-8 text-[14px] font-normal leading-[1.45] text-[#64748B] transition-colors hover:text-[#0F172A] cursor-pointer"
            >
              … more
            </button>
          )}
        </div>
      )}

      {/* Optional Uploaded Image or Video (edge-to-edge in feed, click opens full post) */}
      {post.media && !mediaLoadFailed && (
        isFullPage ? (
          <div className="mt-4 overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC]">
            {post.media.type === 'image' ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxImage({
                    src: post.media!.url,
                    alt: post.media!.name || 'Post attachment',
                    caption: post.authorName,
                  });
                }}
                title="View full image"
                aria-label="View full post image"
                className="block w-full cursor-zoom-in bg-[#F8FAFC]"
              >
                <img
                  src={post.media.url}
                  alt={post.media.name || 'Post attachment'}
                  onError={() => setMediaLoadFailed(true)}
                  className="block max-h-[75vh] w-full object-contain bg-[#F8FAFC]"
                />
              </button>
            ) : (
              <video
                src={post.media.url}
                controls
                playsInline
                preload="metadata"
                onError={() => setMediaLoadFailed(true)}
                className="block max-h-[75vh] w-full bg-black"
              />
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => (onOpenPost ? onOpenPost(post.id) : setPostModalOpen(true))}
            aria-label={`Open full post with ${post.media.type}`}
            className="group relative -mx-[18px] mt-3 block w-[calc(100%+36px)] overflow-hidden bg-[#0F172A] text-left cursor-pointer"
          >
            {post.media.type === 'image' ? (
              <div className="relative w-full overflow-hidden bg-[#F8FAFC]">
                <img
                  src={post.media.url}
                  alt={post.media.name || 'Post attachment'}
                  onError={() => setMediaLoadFailed(true)}
                  className="mx-auto block max-h-[680px] w-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.01]"
                />
              </div>
            ) : (
              <div className="relative h-[320px] w-full overflow-hidden bg-black">
                <video
                  src={post.media.url}
                  muted
                  playsInline
                  preload="metadata"
                  onError={() => setMediaLoadFailed(true)}
                  className="pointer-events-none block h-full w-full object-cover"
                />
                <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">
                  <Play size={11} fill="currentColor" />
                  <span>Video</span>
                </span>
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#0F172A] shadow-md">
                    <Maximize2 size={18} strokeWidth={2.2} />
                  </span>
                </span>
              </div>
            )}
          </button>
        )
      )}

      {/* Divider only on full page */}
      {isFullPage && <div className="-mx-5 my-4 border-t border-[#E2E8F0] sm:-mx-6" />}

      {/* Clean Action Row: Like (ThumbsUp + count), Comment, Repost, Share */}
      <div className={`flex items-center justify-between gap-2 ${isFullPage ? '' : 'mt-3.5'}`}>
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => onToggleLike(post.id)}
            aria-label={post.likedByMe ? 'Unlike post' : 'Like post'}
            title={post.likedByMe ? 'Liked' : 'Like'}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 text-[13px] font-medium transition-colors cursor-pointer tabular-nums ${
              post.likedByMe
                ? 'bg-[#EFF6FF] text-[#2563EB]'
                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            <ThumbsUp
              size={18}
              strokeWidth={1.85}
              fill={post.likedByMe ? 'currentColor' : 'none'}
            />
            {post.likes > 0 && <span>{formatCompactCount(post.likes)}</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              if (isFullPage) {
                setCommentsOpen(true);
                setTimeout(() => commentInputRef.current?.focus(), 0);
                return;
              }
              setCommentsOpen((prev) => {
                if (prev) setVisibleCommentsCount(6);
                return !prev;
              });
            }}
            aria-label="Comment on post"
            title="Comment"
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 text-[13px] font-medium transition-colors cursor-pointer tabular-nums ${
              commentsOpen
                ? 'text-[#0F172A] bg-[#F1F5F9]'
                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            <MessageCircle size={18} strokeWidth={1.85} />
            {isFullPage && post.commentsCount > 0 && (
              <span>{formatCompactCount(post.commentsCount)}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleRepost?.(post.id)}
            aria-label={post.sharedByMe ? 'Undo repost' : 'Repost post'}
            title={post.sharedByMe ? 'Reposted' : 'Repost'}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 text-[13px] font-medium transition-colors cursor-pointer tabular-nums ${
              post.sharedByMe
                ? 'text-[#2563EB]'
                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            <Repeat2 size={19} strokeWidth={1.85} />
            {isFullPage && (post.shares ?? 0) > 0 && (
              <span>{formatCompactCount(post.shares ?? 0)}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (onShareToVent) {
                onShareToVent(post);
              } else {
                void handleSharePost();
              }
            }}
            aria-label="Share post to Vent chat"
            title="Share to chat"
            className="inline-flex h-8 items-center justify-center rounded-md px-1.5 text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
          >
            <Send size={17} strokeWidth={1.85} />
          </button>
        </div>
      </div>

      {/* Inline Comments Drawer (expanded full list on dedicated post page; 6 at a time in feed) */}
      {commentsOpen && (
        <div
          className={`mt-3.5 border-t border-[#E2E8F0] pt-3.5 ${
            isFullPage ? '-mx-5 px-5 sm:-mx-6 sm:px-6' : '-mx-[18px] px-[18px]'
          }`}
        >
          {isFullPage && (
            <div className="mb-3 text-[13px] font-semibold text-[#0F172A]">
              Comments ({formatCompactCount(post.commentsCount)})
            </div>
          )}
          {post.comments.length > 0 && (
            <div className="mb-3 space-y-2.5">
              <div
                className={`space-y-2.5 ${
                  isFullPage ? '' : 'max-h-[300px] overflow-y-auto pr-2'
                }`}
              >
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
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E2E8F0] text-[11px] font-semibold text-[#0F172A]">
                      {comment.authorInitials}
                    </div>

                    <div className="min-w-0 flex-1 rounded-[12px] bg-[#F8FAFC] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {onAuthorClick ? (
                            <button
                              type="button"
                              onClick={() => onAuthorClick(comment.authorName)}
                              className="truncate text-left text-[12px] font-semibold text-[#1F2937] hover:text-[#0F172A] cursor-pointer"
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
                                ? 'bg-[#F1F5F9] text-[#0F172A]'
                                : 'bg-transparent text-[#4B5563] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                            }`}
                          >
                            <Heart
                              size={16}
                              strokeWidth={1.9}
                              stroke={comment.likedByMe ? '#EF4444' : '#0F172A'}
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
                                ? 'bg-[#F1F5F9] text-[#0F172A]'
                                : 'bg-transparent text-[#4B5563] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                            }`}
                          >
                            <CornerDownRight
                              size={16}
                              strokeWidth={1.9}
                              className="text-[#0F172A]"
                            />
                            <span>{formatCompactCount(replies.length)}</span>
                          </button>
                        </div>

                        {canViewReplies && (
                          <button
                            type="button"
                            onClick={() => handleOpenRepliesPopup(comment.id)}
                            className="text-[11px] font-semibold text-[#0F172A] transition-colors hover:text-[#0F172A] cursor-pointer whitespace-nowrap tabular-nums"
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
                    className="h-[34px] rounded-[10px] border border-[#0F172A] bg-white px-4 text-[12px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    Show more
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Active reply target indicator */}
          {replyTarget && (
            <div className="mb-2 flex items-center justify-between rounded-[8px] bg-[#F1F5F9] px-3 py-1.5 text-[11px] font-medium text-[#0F172A]">
              <span>
                Replying to {replyTarget.targetName} (@{replyTarget.targetHandle})
              </span>
              <button
                type="button"
                onClick={handleCancelReply}
                aria-label="Cancel reply"
                className="flex h-4 w-4 items-center justify-center rounded-full text-[#0F172A] hover:bg-[#E2E8F0] cursor-pointer"
              >
                <X size={12} />
              </button>
            </div>
          )}

          {/* Unified comment / ID-reply composer (Enter creates a new line; button submits) */}
          <form onSubmit={handleComposerSubmit}>
            <div className="flex items-end gap-2 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 pl-3.5 transition-colors focus-within:border-[#0F172A] focus-within:bg-white">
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
                className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:bg-[#CBD5E1] cursor-pointer whitespace-nowrap"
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
            className="flex max-h-[82vh] w-full max-w-[520px] flex-col overflow-hidden rounded-[16px] border border-[#E2E8F0] bg-white"
            style={{boxShadow: 'var(--shadow-passport)'}}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="truncate font-display text-[15px] font-semibold text-[#0F172A]">
                  Replies to {activeModalComment.authorName}
                </h3>
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                  {formatCompactCount((activeModalComment.replies ?? []).length)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRepliesModalCommentId(null)}
                aria-label="Close replies window"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#4B5563] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body: Original Comment Context + Flat Replies List */}
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {/* Original comment context card */}
              <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F1F5F9]/55 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#CBD5E1] text-[10.5px] font-semibold text-[#0F172A]">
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
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E2E8F0] text-[11px] font-semibold text-[#0F172A]">
                        {reply.authorInitials}
                      </div>

                      <div className="min-w-0 flex-1 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {onAuthorClick ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setRepliesModalCommentId(null);
                                  onAuthorClick(reply.authorName);
                                }}
                                className="truncate text-left text-[12px] font-semibold text-[#1F2937] hover:text-[#0F172A] cursor-pointer"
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
                          <span className="mr-1.5 inline-block rounded-[6px] bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] font-semibold text-[#0F172A] tabular-nums">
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
                                ? 'bg-[#F1F5F9] text-[#0F172A]'
                                : 'bg-transparent text-[#4B5563] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                            }`}
                          >
                            <Heart
                              size={16}
                              strokeWidth={1.9}
                              stroke={reply.likedByMe ? '#EF4444' : '#0F172A'}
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
                                ? 'bg-[#F1F5F9] text-[#0F172A]'
                                : 'bg-transparent text-[#0F172A] hover:bg-[#F1F5F9]'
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
              className="border-t border-[#E2E8F0] bg-white px-5 py-3.5"
            >
              <div className="flex items-end gap-2 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 pl-3.5 transition-colors focus-within:border-[#0F172A] focus-within:bg-white">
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
                  className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:bg-[#CBD5E1] cursor-pointer whitespace-nowrap"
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
            className="flex max-h-[86vh] w-full max-w-[640px] flex-col overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white"
            style={{boxShadow: 'var(--shadow-passport)'}}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                {(() => {
                  const safeModalAvatar = getSafeImageUrl(authorAvatarUrl);
                  if (safeModalAvatar) {
                    return (
                      <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#CBD5E1]">
                        <img
                          src={safeModalAvatar}
                          alt={post.authorName}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    );
                  }
                  return (
                    <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#CBD5E1] text-[13px] font-semibold text-[#0F172A]">
                      {post.authorInitials}
                    </div>
                  );
                })()}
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
                <span className="rounded-full bg-[#F1F5F9] px-3 py-1 text-[12px] font-semibold text-[#0F172A] whitespace-nowrap">
                  {post.tag}
                </span>
                <button
                  type="button"
                  onClick={() => setPostModalOpen(false)}
                  aria-label="Close post view"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#4B5563] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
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
                <div className="overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC]">
                  {post.media.type === 'image' ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLightboxImage({
                          src: post.media!.url,
                          alt: post.media!.name || 'Post attachment',
                          caption: post.authorName,
                        });
                      }}
                      title="View full image"
                      aria-label="View full post image"
                      className="block w-full cursor-zoom-in bg-[#F8FAFC]"
                    >
                      <img
                        src={post.media.url}
                        alt={post.media.name || 'Post attachment'}
                        className="block max-h-[60vh] w-full object-contain bg-[#F8FAFC]"
                      />
                    </button>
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
                          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-[#0F172A] shadow-lg">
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
      {/* Edit Post Modal (Author Only) */}
      {editModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !editBusy) setEditModalOpen(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Edit post"
            onSubmit={(e) => void handleSubmitEdit(e)}
            className="w-full max-w-[540px] overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <h3 className="font-display text-[16px] font-bold text-[#0F172A]">
                Edit post
              </h3>
              <button
                type="button"
                disabled={editBusy}
                onClick={() => setEditModalOpen(false)}
                aria-label="Close edit post dialog"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer disabled:opacity-50"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-[12px] font-semibold text-[#334155]">
                  Category
                </label>
                <div className="flex flex-wrap gap-2">
                  {POST_TAGS.map((tagOption) => {
                    const active = editTag === tagOption;
                    return (
                      <button
                        key={tagOption}
                        type="button"
                        onClick={() => setEditTag(tagOption)}
                        className={`rounded-full px-3.5 py-1 text-[12px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0F172A] text-white'
                            : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
                        }`}
                      >
                        {tagOption}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor={`edit-post-body-${post.id}`}
                    className="text-[12px] font-semibold text-[#334155]"
                  >
                    Post text
                  </label>
                  <span className="text-[11px] text-[#64748B] tabular-nums">
                    {editBody.length} / 5000
                  </span>
                </div>
                <textarea
                  id={`edit-post-body-${post.id}`}
                  value={editBody}
                  maxLength={5000}
                  onChange={(e) => setEditBody(e.target.value)}
                  rows={5}
                  placeholder="Update your post..."
                  className="w-full resize-y rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14px] leading-[1.5] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>
              {editError && (
                <p className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] text-[#B91C1C]">
                  {editError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
              <button
                type="button"
                disabled={editBusy}
                onClick={() => setEditModalOpen(false)}
                className="h-[36px] rounded-[10px] border border-[#CBD5E1] bg-white px-4 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="h-[36px] rounded-[10px] bg-[#0F172A] px-4 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer disabled:opacity-60"
              >
                {editBusy ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report Post Modal */}
      {reportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !reportBusy) setReportModalOpen(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Report post"
            onSubmit={(e) => void handleSubmitReport(e)}
            className="w-full max-w-[460px] overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div className="flex items-center gap-2">
                <Flag size={16} className="text-[#B91C1C]" />
                <h3 className="font-display text-[16px] font-bold text-[#0F172A]">
                  Report post
                </h3>
              </div>
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => setReportModalOpen(false)}
                aria-label="Close report dialog"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer disabled:opacity-50"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-[13px] text-[#475569]">
                Help keep KEVORD safe. Choose why you are reporting this post by{' '}
                <span className="font-semibold text-[#0F172A]">
                  {post.authorName}
                </span>
                .
              </p>
              <div className="space-y-2">
                {REPORT_REASONS.map((reason) => {
                  const selected = reportReason === reason;
                  return (
                    <label
                      key={reason}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-[10px] border px-3.5 py-2.5 text-[13px] font-medium transition-colors ${
                        selected
                          ? 'border-[#0F172A] bg-[#F8FAFC] text-[#0F172A]'
                          : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`report-reason-${post.id}`}
                        value={reason}
                        checked={selected}
                        onChange={() => setReportReason(reason)}
                        className="accent-[#0F172A]"
                      />
                      <span>{reason}</span>
                    </label>
                  );
                })}
              </div>
              <div>
                <label
                  htmlFor={`report-details-${post.id}`}
                  className="mb-1.5 block text-[12px] font-semibold text-[#334155]"
                >
                  Additional details (optional)
                </label>
                <textarea
                  id={`report-details-${post.id}`}
                  value={reportDetails}
                  maxLength={1000}
                  onChange={(e) => setReportDetails(e.target.value)}
                  rows={3}
                  placeholder="Share any context for our moderation team..."
                  className="w-full resize-none rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 py-2 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>
              {reportError && (
                <p className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] text-[#B91C1C]">
                  {reportError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => setReportModalOpen(false)}
                className="h-[36px] rounded-[10px] border border-[#CBD5E1] bg-white px-4 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="h-[36px] rounded-[10px] bg-[#B91C1C] px-4 text-[13px] font-semibold text-white hover:bg-[#991B1B] cursor-pointer disabled:opacity-60"
              >
                {reportBusy ? 'Submitting…' : 'Submit report'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ImageLightbox
        src={lightboxImage?.src}
        alt={lightboxImage?.alt ?? ''}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />
    </article>
  );
};
