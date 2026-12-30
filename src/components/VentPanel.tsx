import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Check,
  EyeOff,
  Flag,
  MessageCircle,
  MoreVertical,
  Pencil,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {SupporterItem, VentMessage} from '../types';
import {getStatusCircleMeta} from '../utils/profileBadge';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {ConfirmDialog} from './ConfirmDialog';
import {ImageLightbox} from './ImageLightbox';
import {
  REACTION_BY_ID,
  ReactionIcon,
  ReactionPickerBar,
  normalizeReactionId,
} from './ReactionPicker';

const VENT_REPORT_REASONS = [
  'Spam or misleading content',
  'Harassment or abusive behavior',
  'Inappropriate or unsafe material',
  'Scam or impersonation',
  'Other',
];

function getHiddenVentKey(userId: string): string {
  return `kevord_vent_hidden_msgs_v1:${userId || 'anon'}`;
}

function readHiddenVentIds(userId: string): Set<string> {
  try {
    const raw = localStorage.getItem(getHiddenVentKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveHiddenVentIds(userId: string, ids: Set<string>): void {
  try {
    localStorage.setItem(getHiddenVentKey(userId), JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage quota errors
  }
}

type MessageReactionMap = Record<string, Record<string, string[]>>;

function getVentReactionsKey(userId: string, peerId: string): string {
  return `kevord_vent_reactions_v1:${userId || 'anon'}:${peerId || 'none'}`;
}

function readVentReactions(userId: string, peerId: string): MessageReactionMap {
  if (!peerId) return {};
  try {
    const raw = localStorage.getItem(getVentReactionsKey(userId, peerId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as MessageReactionMap) : {};
  } catch {
    return {};
  }
}

function saveVentReactions(
  userId: string,
  peerId: string,
  map: MessageReactionMap
): void {
  if (!peerId) return;
  try {
    localStorage.setItem(getVentReactionsKey(userId, peerId), JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

interface VentPanelProps {
  currentUserId: string;
  supporters?: SupporterItem[];
  openPeers: SupporterItem[];
  activePeerId: string | null;
  messagesByPeer: Record<string, VentMessage[]>;
  unreadByPeer: Record<string, number>;
  loadingPeerId: string | null;
  sending: boolean;
  onSelectPeer: (peerId: string | null) => void;
  onClosePeerChat: (peerId: string) => void;
  onSendMessage: (peerId: string, text: string) => Promise<void> | void;
  onEditMessage?: (peerId: string, messageId: string, text: string) => Promise<void> | void;
  onDeleteMessage: (peerId: string, messageId: string) => Promise<void> | void;
  onReportMessage?: (
    peerId: string,
    messageId: string,
    reason: string,
    details: string
  ) => Promise<void> | void;
  onOpenUserProfile?: (name: string) => void;
  onNotify?: (message: string, tone?: 'default' | 'success') => void;
  pendingSharePost?: {
    postId: string;
    authorName: string;
    preview: string;
    url: string;
  } | null;
  onCancelPendingShare?: () => void;
  onSharePostToPeer?: (
    peerId: string,
    share: {
      postId: string;
      authorName: string;
      preview: string;
      url: string;
    }
  ) => void;
  onOpenPost?: (postId: string) => void;
}

export const VentPanel: React.FC<VentPanelProps> = ({
  currentUserId,
  supporters = [],
  openPeers,
  activePeerId,
  messagesByPeer,
  unreadByPeer,
  onSelectPeer,
  onClosePeerChat,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onReportMessage,
  onOpenUserProfile,
  onNotify,
  pendingSharePost = null,
  onCancelPendingShare,
  onSharePostToPeer,
  onOpenPost,
}) => {
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [openMsgMenu, setOpenMsgMenu] = useState<{
    messageId: string;
    x: number;
    y: number;
  } | null>(null);
  const [hiddenMessageIds, setHiddenMessageIds] = useState<Set<string>>(() =>
    readHiddenVentIds(currentUserId)
  );
  const [confirmDelete, setConfirmDelete] = useState<{
    peerId: string;
    messageId: string;
    mode: 'everyone' | 'me';
  } | null>(null);
  const [reportingMsg, setReportingMsg] = useState<VentMessage | null>(null);
  const [reportReason, setReportReason] = useState(VENT_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
    caption: string;
  } | null>(null);
  const [reactionsByMsg, setReactionsByMsg] = useState<MessageReactionMap>({});
  const [reactionPicker, setReactionPicker] = useState<{
    messageId: string;
    x: number;
    y: number;
  } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const msgMenuRef = useRef<HTMLDivElement | null>(null);
  const reactionPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHiddenMessageIds(readHiddenVentIds(currentUserId));
  }, [currentUserId]);

  useEffect(() => {
    if (!activePeerId) {
      setReactionsByMsg({});
      return;
    }
    setReactionsByMsg(readVentReactions(currentUserId, activePeerId));
    setReactionPicker(null);
  }, [currentUserId, activePeerId]);

  useEffect(() => {
    if (!reactionPicker) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        reactionPickerRef.current &&
        !reactionPickerRef.current.contains(e.target as Node)
      ) {
        setReactionPicker(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReactionPicker(null);
    };
    const handleResize = () => setReactionPicker(null);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [reactionPicker]);

  const toggleReaction = (messageId: string, emoji: string) => {
    if (!activePeerId) return;
    const actor = currentUserId || 'me';
    setReactionsByMsg((prev) => {
      const msgMap = {...(prev[messageId] ?? {})};
      const users = Array.isArray(msgMap[emoji]) ? [...msgMap[emoji]] : [];
      const existingIdx = users.indexOf(actor);
      if (existingIdx >= 0) {
        users.splice(existingIdx, 1);
      } else {
        users.push(actor);
      }
      if (users.length === 0) {
        delete msgMap[emoji];
      } else {
        msgMap[emoji] = users;
      }
      const next: MessageReactionMap = {...prev};
      if (Object.keys(msgMap).length === 0) {
        delete next[messageId];
      } else {
        next[messageId] = msgMap;
      }
      saveVentReactions(currentUserId, activePeerId, next);
      return next;
    });
    setReactionPicker(null);
  };

  useEffect(() => {
    if (!openMsgMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (msgMenuRef.current && !msgMenuRef.current.contains(e.target as Node)) {
        setOpenMsgMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMsgMenu(null);
    };
    const handleResize = () => setOpenMsgMenu(null);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [openMsgMenu]);

  const openPeerIdSet = useMemo(
    () => new Set(openPeers.map((p) => p.id)),
    [openPeers]
  );

  const searchablePeers = useMemo(() => {
    const byId = new Map<string, SupporterItem>();
    for (const s of supporters) {
      if (s.isSupporter && !byId.has(s.id)) {
        byId.set(s.id, s);
      }
    }
    for (const p of openPeers) {
      if (p.isSupporter && !byId.has(p.id)) {
        byId.set(p.id, p);
      }
    }
    return Array.from(byId.values());
  }, [openPeers, supporters]);

  const normalizedQuery = searchQuery.trim().toLowerCase().replace(/^@+/, '');
  const visiblePeers = useMemo(() => {
    if (!normalizedQuery) {
      if (pendingSharePost) {
        const merged: SupporterItem[] = [];
        const seen = new Set<string>();
        for (const p of openPeers) {
          if (!seen.has(p.id)) {
            seen.add(p.id);
            merged.push(p);
          }
        }
        for (const s of searchablePeers) {
          if (!seen.has(s.id)) {
            seen.add(s.id);
            merged.push(s);
          }
        }
        return merged;
      }
      return openPeers;
    }
    return searchablePeers.filter((peer) => {
      const name = peer.name.toLowerCase();
      const passport = (peer.passportId ?? '').toLowerCase();
      const role = (peer.role ?? '').toLowerCase();
      return (
        name.includes(normalizedQuery) ||
        passport.includes(normalizedQuery) ||
        role.includes(normalizedQuery)
      );
    });
  }, [normalizedQuery, openPeers, pendingSharePost, searchablePeers]);

  const activePeer = activePeerId
    ? openPeers.find((p) => p.id === activePeerId) ??
      searchablePeers.find((p) => p.id === activePeerId) ??
      null
    : null;
  const activeMessages = useMemo(() => {
    if (!activePeer) return [];
    const list = messagesByPeer[activePeer.id] ?? [];
    return list.filter((m) => !hiddenMessageIds.has(m.id));
  }, [activePeer, messagesByPeer, hiddenMessageIds]);
  const activeStatusMeta = activePeer
    ? getStatusCircleMeta(activePeer.badge, activePeer.isOnline)
    : null;

  const isActivePeerSupporter = Boolean(activePeer?.isSupporter);
  const safeActiveAvatarUrl = getSafeImageUrl(activePeer?.avatarUrl);

  useEffect(() => {
    endRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [activePeer?.id, activeMessages.length]);

  useEffect(() => {
    if (activePeer) {
      setDraft('');
      setEditingMessageId(null);
      setEditingDraft('');
      setOpenMsgMenu(null);
      if (activePeer.isSupporter) {
        inputRef.current?.focus();
      }
    }
  }, [activePeer?.id, activePeer?.isSupporter]);

  const handleSubmit = () => {
    if (!activePeer) return;
    if (!activePeer.isSupporter) {
      onNotify?.('You can only message people who are added in your supporters.');
      return;
    }
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    void onSendMessage(activePeer.id, text);
    inputRef.current?.focus();
  };

  const handleSaveEdit = (messageId: string) => {
    if (!activePeer || !onEditMessage) return;
    const clean = editingDraft.trim();
    if (!clean) return;
    setEditingMessageId(null);
    setEditingDraft('');
    void onEditMessage(activePeer.id, messageId, clean);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    const {peerId, messageId, mode} = confirmDelete;
    setConfirmDelete(null);
    if (mode === 'me') {
      setHiddenMessageIds((prev) => {
        const next = new Set(prev);
        next.add(messageId);
        saveHiddenVentIds(currentUserId, next);
        return next;
      });
      onNotify?.('Message deleted for you');
      return;
    }
    await onDeleteMessage(peerId, messageId);
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingMsg || !activePeer) return;
    void onReportMessage?.(
      activePeer.id,
      reportingMsg.id,
      reportReason,
      reportDetails.trim()
    );
    setReportSubmitted(true);
    onNotify?.('Message reported for review', 'success');
    setTimeout(() => {
      setReportingMsg(null);
      setReportSubmitted(false);
      setReportReason(VENT_REPORT_REASONS[0]);
      setReportDetails('');
    }, 600);
  };

  return (
    <section
      aria-label="Vent direct messages"
      className="flex h-[calc(100vh-100px)] min-h-[480px] w-full overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white min-[701px]:h-[calc(100vh-64px)]"
      style={{boxShadow: 'var(--shadow-card)'}}
    >
      {/* Left Pane: Search + Open Supporter Chats */}
      <div
        className={`flex w-full shrink-0 flex-col border-r border-[#E2E8F0] bg-[#F8FAFC] md:w-[300px] lg:w-[324px] ${
          activePeer ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="shrink-0 space-y-2.5 border-b border-[#E2E8F0] bg-white px-3.5 py-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2">
              <MessageCircle size={18} className="text-[#0F172A]" />
              <h1 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Vent
              </h1>
              {openPeers.length > 0 && (
                <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-semibold text-[#0F172A] tabular-nums">
                  {openPeers.length}
                </span>
              )}
            </div>
          </div>

          {pendingSharePost && (
            <div className="rounded-[12px] border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1D4ED8]">
                    Select a chat to share
                  </p>
                  <p className="mt-0.5 truncate text-[12px] font-semibold text-[#0F172A]">
                    Post by {pendingSharePost.authorName}
                  </p>
                  {pendingSharePost.preview && (
                    <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[#475569]">
                      {pendingSharePost.preview}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onCancelPendingShare?.()}
                  aria-label="Cancel sharing post"
                  title="Cancel"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#475569] hover:bg-[#DBEAFE] hover:text-[#0F172A] cursor-pointer"
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          )}

          <div className="relative flex items-center">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 text-[#9CA3AF]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name or @passport-no..."
              aria-label="Search supporters by name or passport number"
              className="h-[36px] w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] pl-8 pr-8 text-[12.5px] text-[#1F2937] placeholder-[#9CA3AF] outline-none transition-colors focus:border-[#0F172A] focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 flex h-5 w-5 items-center justify-center rounded-full text-[#9CA3AF] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5">
          {visiblePeers.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-4 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#F1F5F9] text-[#0F172A]">
                {normalizedQuery ? <Search size={20} /> : <MessageCircle size={22} />}
              </div>
              <p className="text-[13.5px] font-semibold text-[#1F2937]">
                {normalizedQuery ? 'No supporters found' : 'No open chats yet'}
              </p>
              <p className="mt-1 max-w-[220px] text-[12px] leading-relaxed text-[#6B7280]">
                {normalizedQuery
                  ? 'Try another name or passport number.'
                  : "Search by name or @passport-no above, or click the message icon on a supporter's profile."}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {visiblePeers.map((peer) => {
                const isSelected = activePeer?.id === peer.id;
                const isOpenChat = openPeerIdSet.has(peer.id);
                const unread = unreadByPeer[peer.id] ?? 0;
                const statusMeta = getStatusCircleMeta(peer.badge, peer.isOnline);
                return (
                  <div
                    key={peer.id}
                    className={`group flex items-center gap-2 rounded-[12px] px-2.5 py-2.5 transition-colors ${
                      isSelected ? 'bg-[#F1F5F9]' : 'hover:bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (pendingSharePost && onSharePostToPeer) {
                          onSharePostToPeer(peer.id, pendingSharePost);
                          if (normalizedQuery) setSearchQuery('');
                          return;
                        }
                        onSelectPeer(peer.id);
                        if (normalizedQuery) setSearchQuery('');
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                    >
                      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#CBD5E1] text-[12.5px] font-semibold text-[#0F172A]">
                        <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full">
                          {peer.avatarUrl ? (
                            <img
                              src={peer.avatarUrl}
                              alt={peer.name}
                              decoding="sync"
                              className="h-full w-full object-cover object-center"
                            />
                          ) : (
                            peer.initials
                          )}
                        </div>
                        <span
                          title={statusMeta.meaning}
                          aria-label={statusMeta.meaning}
                          className={`absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-2 ${
                            isSelected ? 'border-[#F1F5F9]' : 'border-[#F8FAFC]'
                          } ${statusMeta.dotClass}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`truncate text-[13.5px] font-semibold leading-tight ${
                              isSelected ? 'text-[#0F172A]' : 'text-[#1F2937]'
                            }`}
                          >
                            {peer.name}
                          </span>
                          {unread > 0 && (
                            <span className="shrink-0 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums">
                              {unread}
                            </span>
                          )}
                        </div>
                        {peer.role && (
                          <p className="mt-0.5 truncate text-[11.5px] font-medium leading-tight text-[#4B5563]">
                            {peer.role}
                          </p>
                        )}
                        {normalizedQuery && peer.passportId && (
                          <p className="mt-0.5 truncate text-[11px] leading-tight text-[#6B7280]">
                            @{peer.passportId}
                          </p>
                        )}
                      </div>
                    </button>
                    {pendingSharePost && onSharePostToPeer ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSharePostToPeer(peer.id, pendingSharePost);
                          if (normalizedQuery) setSearchQuery('');
                        }}
                        aria-label={`Share post with ${peer.name}`}
                        title={`Send to ${peer.name}`}
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[#2563EB] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#1D4ED8] cursor-pointer"
                      >
                        <Send size={11} />
                        <span>Send</span>
                      </button>
                    ) : (
                      isOpenChat && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onClosePeerChat(peer.id);
                          }}
                          aria-label={`Close chat with ${peer.name}`}
                          title="Close chat from Vent"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#9CA3AF] opacity-0 transition-opacity hover:bg-[#FEE2E2] hover:text-[#DC2626] group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Pane: Active DM Conversation */}
      <div
        className={`flex min-w-0 flex-1 flex-col bg-white ${
          activePeer ? 'flex' : 'hidden md:flex'
        }`}
      >
        {activePeer ? (
          <>
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectPeer(null)}
                  aria-label="Back to Vent chats"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#4B5563] hover:bg-[#F1F5F9] hover:text-[#0F172A] md:hidden cursor-pointer"
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (safeActiveAvatarUrl) {
                      setLightboxImage({
                        src: safeActiveAvatarUrl,
                        alt: activePeer.name,
                        caption: activePeer.name,
                      });
                    } else {
                      onOpenUserProfile?.(activePeer.name);
                    }
                  }}
                  aria-label={
                    safeActiveAvatarUrl
                      ? `View ${activePeer.name}'s profile picture`
                      : `View ${activePeer.name}'s profile`
                  }
                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#CBD5E1] text-[12px] font-semibold text-[#0F172A] ${
                    safeActiveAvatarUrl ? 'cursor-zoom-in' : 'cursor-pointer'
                  }`}
                  title={
                    safeActiveAvatarUrl
                      ? `View ${activePeer.name}'s profile picture`
                      : `View ${activePeer.name}'s profile`
                  }
                >
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full">
                    {safeActiveAvatarUrl ? (
                      <img
                        src={safeActiveAvatarUrl}
                        alt={activePeer.name}
                        decoding="sync"
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      activePeer.initials
                    )}
                  </div>
                  <span
                    title={activeStatusMeta?.meaning}
                    aria-label={activeStatusMeta?.meaning}
                    className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white ${
                      activeStatusMeta?.dotClass ?? 'bg-[#9CA3AF]'
                    }`}
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onOpenUserProfile?.(activePeer.name)}
                    className="block max-w-full truncate text-left text-[14px] font-semibold leading-tight text-[#1F2937] hover:text-[#0F172A] cursor-pointer"
                  >
                    {activePeer.name}
                  </button>
                  <p className="truncate text-[11.5px] text-[#6B7280]">
                    {activePeer.role
                      ? `${activePeer.role} · ${activeStatusMeta?.meaning ?? (activePeer.isOnline ? 'Online' : 'Offline')}`
                      : activeStatusMeta?.meaning ?? (activePeer.isOnline ? 'Online' : 'Offline')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onClosePeerChat(activePeer.id)}
                aria-label={`Close chat with ${activePeer.name}`}
                title="Close chat from Vent"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6B7280] transition-colors hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div
              onScroll={() => {
                if (openMsgMenu) setOpenMsgMenu(null);
                if (reactionPicker) setReactionPicker(null);
              }}
              className="flex-1 space-y-3 overflow-y-auto bg-[#FAFAFC] px-4 py-4 sm:px-6"
            >
              {activeMessages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                  <div className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-full bg-[#F1F5F9] text-[#0F172A]">
                    <MessageCircle size={22} />
                  </div>
                  <p className="text-[14px] font-semibold text-[#1F2937]">
                    Say hi to {activePeer.name.split(' ')[0]}
                  </p>
                  <p className="mt-1 text-[12px] text-[#6B7280]">
                    Messages stay private between you two.
                  </p>
                </div>
              ) : (
                activeMessages.map((msg) => {
                  const isMine = msg.senderId === currentUserId;
                  const isEditing = editingMessageId === msg.id;
                  const isMenuOpen = openMsgMenu?.messageId === msg.id;
                  return (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      {isEditing ? (
                        <div className="flex w-full max-w-[82%] flex-col gap-1.5 rounded-[14px] border border-[#CBD5E1] bg-white p-2.5 shadow-xs sm:max-w-[70%]">
                          <textarea
                            rows={2}
                            autoFocus
                            value={editingDraft}
                            onChange={(e) => setEditingDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSaveEdit(msg.id);
                              } else if (e.key === 'Escape') {
                                setEditingMessageId(null);
                                setEditingDraft('');
                              }
                            }}
                            className="w-full resize-none rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[13px] text-[#1F2937] outline-none focus:border-[#0F172A] focus:bg-white"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessageId(null);
                                setEditingDraft('');
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 text-[11.5px] font-medium text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
                            >
                              <X size={12} />
                              <span>Cancel</span>
                            </button>
                            <button
                              type="button"
                              disabled={!editingDraft.trim()}
                              onClick={() => handleSaveEdit(msg.id)}
                              className="inline-flex h-7 items-center gap-1 rounded-[8px] bg-[#0F172A] px-2.5 text-[11.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-45 cursor-pointer"
                            >
                              <Check size={12} />
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`flex max-w-[82%] items-center gap-1 sm:max-w-[70%] ${
                            isMine ? 'flex-row' : 'flex-row-reverse'
                          }`}
                        >
                          <div
                            onDoubleClick={(e) => {
                              if (msg.deletedForEveryone) return;
                              e.stopPropagation();
                              setOpenMsgMenu(null);
                              const rect = e.currentTarget.getBoundingClientRect();
                              const pickerWidth = 264;
                              const pickerHeight = 46;
                              const desiredX = isMine
                                ? rect.right - pickerWidth
                                : rect.left;
                              const x = Math.max(
                                8,
                                Math.min(desiredX, window.innerWidth - pickerWidth - 8)
                              );
                              const y = Math.max(
                                8,
                                rect.top - pickerHeight - 6 > 8
                                  ? rect.top - pickerHeight - 6
                                  : rect.bottom + 6
                              );
                              setReactionPicker({messageId: msg.id, x, y});
                            }}
                            title={msg.deletedForEveryone ? undefined : 'Double-click to react'}
                            className={`rounded-[15px] px-3.5 py-2.5 text-[13.5px] leading-snug break-words whitespace-pre-wrap ${
                              msg.deletedForEveryone
                                ? 'border border-[#E2E8F0] bg-white italic text-[#6B7280]'
                                : isMine
                                  ? 'rounded-br-[4px] bg-[#0F172A] text-white cursor-pointer'
                                  : 'rounded-bl-[4px] border border-[#E2E8F0] bg-white text-[#1F2937] cursor-pointer'
                            }`}
                          >
                            {msg.deletedForEveryone
                              ? 'The message got deleted'
                              : msg.text.split(/(https?:\/\/[^\s]+)/g).map((part, i) => {
                                  if (/^https?:\/\/[^\s]+$/.test(part)) {
                                    let linkedPostId: string | null = null;
                                    try {
                                      const parsed = new URL(part);
                                      if (
                                        typeof window !== 'undefined' &&
                                        parsed.origin === window.location.origin
                                      ) {
                                        linkedPostId = parsed.searchParams.get('post');
                                      }
                                    } catch {
                                      // Ignore malformed URL
                                    }
                                    if (linkedPostId && onOpenPost) {
                                      return (
                                        <button
                                          key={`url-${i}`}
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onOpenPost(linkedPostId!);
                                          }}
                                          className={`underline underline-offset-2 font-medium break-all text-left cursor-pointer ${
                                            isMine
                                              ? 'text-[#93C5FD] hover:text-white'
                                              : 'text-[#2563EB] hover:text-[#1D4ED8]'
                                          }`}
                                        >
                                          {part}
                                        </button>
                                      );
                                    }
                                    return (
                                      <a
                                        key={`url-${i}`}
                                        href={part}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className={`underline underline-offset-2 break-all ${
                                          isMine
                                            ? 'text-[#93C5FD] hover:text-white'
                                            : 'text-[#2563EB] hover:text-[#1D4ED8]'
                                        }`}
                                      >
                                        {part}
                                      </a>
                                    );
                                  }
                                  return <React.Fragment key={`txt-${i}`}>{part}</React.Fragment>;
                                })}
                          </div>

                          <div className="relative shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (isMenuOpen) {
                                  setOpenMsgMenu(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const menuWidth = 176;
                                const menuHeight = 168;
                                const desiredX = isMine ? rect.right - menuWidth : rect.left;
                                const x = Math.max(
                                  8,
                                  Math.min(desiredX, window.innerWidth - menuWidth - 8)
                                );
                                const y = Math.max(
                                  8,
                                  Math.min(rect.bottom + 4, window.innerHeight - menuHeight - 8)
                                );
                                setOpenMsgMenu({messageId: msg.id, x, y});
                              }}
                              aria-label="Message options"
                              aria-expanded={isMenuOpen}
                              title="Message options"
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                                isMenuOpen
                                  ? 'bg-[#E2E8F0] text-[#0F172A] opacity-100'
                                  : 'text-[#64748B] opacity-65 hover:bg-[#F1F5F9] hover:text-[#0F172A] hover:opacity-100'
                              }`}
                            >
                              <MoreVertical size={15} />
                            </button>

                            {isMenuOpen && openMsgMenu && (
                              <div
                                ref={msgMenuRef}
                                role="menu"
                                aria-label="Message actions"
                                style={{top: openMsgMenu.y, left: openMsgMenu.x}}
                                onClick={(e) => e.stopPropagation()}
                                className="fixed z-[110] w-[176px] overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white py-1 shadow-xl"
                              >
                                {isMine && !msg.deletedForEveryone && onEditMessage && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMsgMenu(null);
                                      setEditingMessageId(msg.id);
                                      setEditingDraft(msg.text);
                                    }}
                                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                                  >
                                    <Pencil size={13.5} className="text-[#475569]" />
                                    <span>Edit</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMsgMenu(null);
                                    setConfirmDelete({
                                      peerId: activePeer.id,
                                      messageId: msg.id,
                                      mode: 'me',
                                    });
                                  }}
                                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                                >
                                  <EyeOff size={13.5} className="text-[#475569]" />
                                  <span>Delete for me</span>
                                </button>

                                {isMine && !msg.deletedForEveryone && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMsgMenu(null);
                                      setConfirmDelete({
                                        peerId: activePeer.id,
                                        messageId: msg.id,
                                        mode: 'everyone',
                                      });
                                    }}
                                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                                  >
                                    <Trash2 size={13.5} />
                                    <span>Delete</span>
                                  </button>
                                )}

                                {!msg.deletedForEveryone && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMsgMenu(null);
                                      setReportingMsg(msg);
                                      setReportReason(VENT_REPORT_REASONS[0]);
                                      setReportDetails('');
                                      setReportSubmitted(false);
                                    }}
                                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] font-medium text-[#B45309] hover:bg-[#FFFBEB] cursor-pointer"
                                  >
                                    <Flag size={13.5} />
                                    <span>Report</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      {!msg.deletedForEveryone &&
                        reactionsByMsg[msg.id] &&
                        Object.keys(reactionsByMsg[msg.id]).length > 0 && (
                          <div
                            className={`mt-1 flex flex-wrap gap-1 px-1 ${
                              isMine ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            {Object.entries(reactionsByMsg[msg.id]).map(
                              ([rawKey, users]) => {
                                const rxId = normalizeReactionId(rawKey);
                                const reactedByMe = users.includes(
                                  currentUserId || 'me'
                                );
                                return (
                                  <button
                                    key={rawKey}
                                    type="button"
                                    onClick={() => toggleReaction(msg.id, rawKey)}
                                    title={rxId ? REACTION_BY_ID[rxId].label : rawKey}
                                    className={`inline-flex items-center gap-1 rounded-full border py-0.5 pl-1 pr-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                                      reactedByMe
                                        ? 'border-[#0F172A]/25 bg-[#F1F5F9] text-[#0F172A]'
                                        : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                                    }`}
                                  >
                                    {rxId ? (
                                      <ReactionIcon id={rxId} size={16} />
                                    ) : (
                                      <span>{rawKey}</span>
                                    )}
                                    <span className="tabular-nums text-[10.5px]">
                                      {users.length}
                                    </span>
                                  </button>
                                );
                              }
                            )}
                          </div>
                        )}
                      <span className="mt-1 inline-flex items-center gap-1 px-1 text-[10.5px] text-[#9CA3AF]">
                        <span>{msg.timeLabel}</span>
                        {msg.editedAt && !msg.deletedForEveryone && (
                          <span className="italic text-[#6B7280]">· edited</span>
                        )}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            <div className="shrink-0 border-t border-[#E2E8F0] bg-white p-3 sm:px-4">
              {isActivePeerSupporter ? (
                <div className="flex items-end gap-2.5">
                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSubmit();
                      }
                    }}
                    placeholder={`Message @${
                      activePeer.passportId?.trim() ||
                      activePeer.name.trim().replace(/\s+/g, '').toLowerCase()
                    }`}
                    className="max-h-28 min-h-[42px] flex-1 resize-none rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[13.5px] text-[#1F2937] placeholder-[#9CA3AF] outline-none transition-colors focus:border-[#0F172A] focus:bg-white"
                  />
                  <button
                    type="button"
                    disabled={!draft.trim()}
                    onClick={handleSubmit}
                    aria-label="Send message"
                    title="Send message"
                    className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-white transition-colors hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                  >
                    <Send size={16} />
                  </button>
                </div>
              ) : (
                <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-center text-[12.5px] font-medium text-[#64748B]">
                  You can only send messages to people who are added in your supporters.
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#F1F5F9] text-[#0F172A]">
              <MessageCircle size={26} />
            </div>
            <h2 className="font-display text-[17px] font-semibold text-[#1F2937]">
              Select a chat in Vent
            </h2>
            <p className="mt-1.5 max-w-[300px] text-[13px] leading-relaxed text-[#6B7280]">
              {openPeers.length > 0
                ? 'Choose a supporter from the list on the left to continue chatting.'
                : "Click the message icon on any supporter's profile to start talking privately."}
            </p>
          </div>
        )}
      </div>

      {/* Double-Click Reaction Picker */}
      {reactionPicker && (
        <div
          ref={reactionPickerRef}
          style={{top: reactionPicker.y, left: reactionPicker.x}}
          className="fixed z-[120]"
        >
          <ReactionPickerBar
            size={32}
            selectedIds={
              new Set(
                Object.entries(reactionsByMsg[reactionPicker.messageId] ?? {})
                  .filter(([, users]) => users.includes(currentUserId || 'me'))
                  .map(([k]) => normalizeReactionId(k) ?? k)
              )
            }
            onSelect={(rxId) => toggleReaction(reactionPicker.messageId, rxId)}
          />
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={
          confirmDelete?.mode === 'me'
            ? 'Delete message for you?'
            : 'Delete message?'
        }
        message={
          confirmDelete?.mode === 'me'
            ? 'This message will be hidden from your chat view only. The other person will still see it.'
            : 'This message will be permanently deleted for everyone in this conversation.'
        }
        confirmLabel="Confirm delete"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      {/* Report Message Modal */}
      {reportingMsg && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setReportingMsg(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Report message"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[16px] border border-[#E2E8F0] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Report message
              </h2>
              <button
                type="button"
                onClick={() => setReportingMsg(null)}
                aria-label="Close report dialog"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#475569] line-clamp-2">
              “{reportingMsg.text}”
            </p>
            {reportSubmitted ? (
              <p className="mt-4 rounded-[10px] bg-[#DCFCE7] px-3.5 py-2.5 text-[13px] font-semibold text-[#166534]">
                Report submitted. Thank you for helping keep Kevord safe.
              </p>
            ) : (
              <form onSubmit={handleSubmitReport} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-[12px] font-semibold text-[#475569]">
                    Reason
                  </label>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="mt-1 h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  >
                    {VENT_REPORT_REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#475569]">
                    Additional details (optional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Share context to help our moderation team review this message..."
                    className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] p-3 text-[13px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setReportingMsg(null)}
                    className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-4 text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-[36px] rounded-[10px] bg-[#B91C1C] px-4 text-[13px] font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
                  >
                    Submit report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ImageLightbox
        src={lightboxImage?.src}
        alt={lightboxImage?.alt ?? ''}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />
    </section>
  );
};
