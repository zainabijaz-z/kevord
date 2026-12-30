import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Check,
  MessageCircle,
  Pencil,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {SupporterItem, VentMessage} from '../types';
import {getStatusCircleMeta} from '../utils/profileBadge';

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
  onOpenUserProfile?: (name: string) => void;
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
  onOpenUserProfile,
}) => {
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const openPeerIdSet = useMemo(
    () => new Set(openPeers.map((p) => p.id)),
    [openPeers]
  );

  const searchablePeers = useMemo(() => {
    const byId = new Map<string, SupporterItem>();
    for (const p of openPeers) byId.set(p.id, p);
    for (const s of supporters) {
      if (s.isSupporter && !byId.has(s.id)) {
        byId.set(s.id, s);
      }
    }
    return Array.from(byId.values());
  }, [openPeers, supporters]);

  const normalizedQuery = searchQuery.trim().toLowerCase().replace(/^@+/, '');
  const visiblePeers = useMemo(() => {
    if (!normalizedQuery) return openPeers;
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
  }, [normalizedQuery, openPeers, searchablePeers]);

  const activePeer = activePeerId
    ? openPeers.find((p) => p.id === activePeerId) ??
      searchablePeers.find((p) => p.id === activePeerId) ??
      null
    : null;
  const activeMessages = activePeer ? messagesByPeer[activePeer.id] ?? [] : [];
  const activeStatusMeta = activePeer
    ? getStatusCircleMeta(activePeer.badge, activePeer.isOnline)
    : null;

  useEffect(() => {
    endRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [activePeer?.id, activeMessages.length]);

  useEffect(() => {
    if (activePeer) {
      setDraft('');
      setEditingMessageId(null);
      setEditingDraft('');
      inputRef.current?.focus();
    }
  }, [activePeer?.id]);

  const handleSubmit = () => {
    if (!activePeer) return;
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

  return (
    <section
      aria-label="Vent direct messages"
      className="flex h-[calc(100vh-100px)] min-h-[480px] w-full overflow-hidden rounded-[18px] border border-[#E7E6EB] bg-white min-[701px]:h-[calc(100vh-64px)]"
      style={{boxShadow: 'var(--shadow-card)'}}
    >
      {/* Left Pane: Search + Open Supporter Chats */}
      <div
        className={`flex w-full shrink-0 flex-col border-r border-[#E7E6EB] bg-[#F8F7FC] md:w-[300px] lg:w-[324px] ${
          activePeer ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="shrink-0 space-y-2.5 border-b border-[#E7E6EB] bg-white px-3.5 py-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2">
              <MessageCircle size={18} className="text-[#6D28D9]" />
              <h1 className="font-display text-[15px] font-semibold text-[#4C1D95]">
                Vent
              </h1>
              {openPeers.length > 0 && (
                <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10.5px] font-semibold text-[#6D28D9] tabular-nums">
                  {openPeers.length}
                </span>
              )}
            </div>
          </div>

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
              className="h-[36px] w-full rounded-[10px] border border-[#E7E6EB] bg-[#F8F7FC] pl-8 pr-8 text-[12.5px] text-[#1F2937] placeholder-[#9CA3AF] outline-none transition-colors focus:border-[#6D28D9] focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 flex h-5 w-5 items-center justify-center rounded-full text-[#9CA3AF] hover:bg-[#EDE9FE] hover:text-[#4C1D95] cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5">
          {visiblePeers.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-4 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EDE9FE] text-[#6D28D9]">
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
                      isSelected ? 'bg-[#EDE9FE]' : 'hover:bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPeer(peer.id);
                        if (normalizedQuery) setSearchQuery('');
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                    >
                      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#C4B5FD] text-[12.5px] font-semibold text-[#4C1D95]">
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
                            isSelected ? 'border-[#EDE9FE]' : 'border-[#F8F7FC]'
                          } ${statusMeta.dotClass}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`truncate text-[13.5px] font-semibold leading-tight ${
                              isSelected ? 'text-[#4C1D95]' : 'text-[#1F2937]'
                            }`}
                          >
                            {peer.name}
                          </span>
                          {unread > 0 && (
                            <span className="shrink-0 rounded-full bg-[#6D28D9] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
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
                    {isOpenChat && (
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
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E7E6EB] bg-white px-4 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectPeer(null)}
                  aria-label="Back to Vent chats"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#4B5563] hover:bg-[#EDE9FE] hover:text-[#4C1D95] md:hidden cursor-pointer"
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenUserProfile?.(activePeer.name)}
                  className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#C4B5FD] text-[12px] font-semibold text-[#4C1D95] cursor-pointer"
                  title={`View ${activePeer.name}'s profile`}
                >
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full">
                    {activePeer.avatarUrl ? (
                      <img
                        src={activePeer.avatarUrl}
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
                    className="block max-w-full truncate text-left text-[14px] font-semibold leading-tight text-[#1F2937] hover:text-[#6D28D9] cursor-pointer"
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

            <div className="flex-1 space-y-3 overflow-y-auto bg-[#FAFAFC] px-4 py-4 sm:px-6">
              {activeMessages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                  <div className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-full bg-[#EDE9FE] text-[#6D28D9]">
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
                  return (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      {isEditing ? (
                        <div className="flex w-full max-w-[82%] flex-col gap-1.5 rounded-[14px] border border-[#C4B5FD] bg-white p-2.5 shadow-xs sm:max-w-[70%]">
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
                            className="w-full resize-none rounded-[8px] border border-[#E7E6EB] bg-[#F8F7FC] px-2.5 py-1.5 text-[13px] text-[#1F2937] outline-none focus:border-[#6D28D9] focus:bg-white"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessageId(null);
                                setEditingDraft('');
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-[8px] border border-[#E7E6EB] bg-white px-2.5 text-[11.5px] font-medium text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
                            >
                              <X size={12} />
                              <span>Cancel</span>
                            </button>
                            <button
                              type="button"
                              disabled={!editingDraft.trim()}
                              onClick={() => handleSaveEdit(msg.id)}
                              className="inline-flex h-7 items-center gap-1 rounded-[8px] bg-[#6D28D9] px-2.5 text-[11.5px] font-semibold text-white hover:bg-[#5B21B6] disabled:opacity-45 cursor-pointer"
                            >
                              <Check size={12} />
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`flex max-w-[82%] items-end gap-1.5 sm:max-w-[70%] ${
                            isMine ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          <div
                            className={`rounded-[15px] px-3.5 py-2.5 text-[13.5px] leading-snug break-words whitespace-pre-wrap ${
                              msg.deletedForEveryone
                                ? 'border border-[#E7E6EB] bg-white italic text-[#6B7280]'
                                : isMine
                                  ? 'rounded-br-[4px] bg-[#6D28D9] text-white'
                                  : 'rounded-bl-[4px] border border-[#E7E6EB] bg-white text-[#1F2937]'
                            }`}
                          >
                            {msg.deletedForEveryone ? 'The message got deleted' : msg.text}
                          </div>
                          {isMine && !msg.deletedForEveryone && (
                            <div className="mb-0.5 flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                              {onEditMessage && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMessageId(msg.id);
                                    setEditingDraft(msg.text);
                                  }}
                                  aria-label="Edit message"
                                  title="Edit message"
                                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#9CA3AF] hover:bg-[#EDE9FE] hover:text-[#4C1D95] cursor-pointer"
                                >
                                  <Pencil size={12.5} />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void onDeleteMessage(activePeer.id, msg.id)}
                                aria-label="Delete message"
                                title="Delete for everyone"
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#9CA3AF] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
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

            <div className="shrink-0 border-t border-[#E7E6EB] bg-white p-3 sm:px-4">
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
                  className="max-h-28 min-h-[42px] flex-1 resize-none rounded-[12px] border border-[#E7E6EB] bg-[#F8F7FC] px-3.5 py-2.5 text-[13.5px] text-[#1F2937] placeholder-[#9CA3AF] outline-none transition-colors focus:border-[#6D28D9] focus:bg-white"
                />
                <button
                  type="button"
                  disabled={!draft.trim()}
                  onClick={handleSubmit}
                  aria-label="Send message"
                  title="Send message"
                  className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#6D28D9] text-white transition-colors hover:bg-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <Send size={16} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#EDE9FE] text-[#6D28D9]">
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
    </section>
  );
};
