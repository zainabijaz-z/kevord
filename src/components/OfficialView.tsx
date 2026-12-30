import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Crown,
  GraduationCap,
  Heart,
  IdCard,
  Inbox,
  Loader2,
  MapPin,
  MessageSquare,
  Paperclip,
  Pin,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  addOfficialComment,
  createOfficialPost,
  createSupportTicket,
  deleteOfficialPost,
  fetchOfficialFeed,
  fetchSupportStaff,
  fetchSupportTicketDetail,
  fetchSupportTickets,
  replySupportTicket,
  toggleOfficialFollow,
  toggleOfficialReaction,
  updateSupportTicket,
  type SupportStaffMember,
} from '../services/officialService';
import type {
  NavTab,
  OfficialPostRecord,
  OfficialSection,
  OfficialTab,
  StaffRole,
  SupportAttachment,
  SupportMessageRecord,
  SupportStatus,
  SupportTicketRecord,
  UserProfile,
} from '../types';
import {ConfirmDialog} from './ConfirmDialog';
import {BrandMark} from './BrandLogo';
import {AccountBadges} from './AccountBadge';
import {hasGoldenPassport, hasSilverPassport} from '../utils/profileBadge';

interface OfficialViewProps {
  profile: UserProfile;
  initialTab?: OfficialTab | null;
  directoryProfiles?: UserProfile[];
  pendingPassportRequestsCount?: number;
  updatingBadges?: boolean;
  onAdminUpdateBadges?: (
    userId: string,
    badges: {
      isOwner?: boolean;
      isManager?: boolean;
      isAdmin?: boolean;
      isInstructor?: boolean;
      isVerified?: boolean;
      passportType?: 'talent' | 'employer' | 'both' | null;
      hasSilverPassport?: boolean;
      hasGoldenPassport?: boolean;
    }
  ) => Promise<void> | void;
  onOpenUserProfile?: (name: string) => void;
  onNavigate?: (tab: NavTab) => void;
  onNotify?: (message: string) => void;
}

const TABS: {id: OfficialTab; label: string}[] = [
  {id: 'updates', label: 'Updates'},
  {id: 'guidelines', label: 'Community Guidelines'},
  {id: 'rules', label: 'Rules & Regulations'},
  {id: 'support', label: 'Contact & Support'},
];

function isSameCalendarDay(aIso: string, bIso: string): boolean {
  const a = new Date(aIso);
  const b = new Date(bIso);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

const SUPPORT_CATEGORIES = [
  'Account & Access',
  'E-Passport Verification',
  'Marketplace & Orders',
  'Collaboration & Teams',
  'Trust & Safety',
  'Technical Issue',
  'General Inquiry',
];

const INBOX_FILTERS: {id: 'all' | SupportStatus | 'assigned'; label: string}[] = [
  {id: 'all', label: 'All Messages'},
  {id: 'new', label: 'New'},
  {id: 'in_progress', label: 'In Progress'},
  {id: 'resolved', label: 'Resolved'},
  {id: 'archived', label: 'Archived'},
  {id: 'assigned', label: 'Assigned'},
];

const STATUS_META: Record<SupportStatus, {label: string; cls: string}> = {
  new: {label: 'New', cls: 'bg-[#EFF6FF] text-[#1E3A8A] border-[#BFDBFE]'},
  in_progress: {
    label: 'In Progress',
    cls: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  },
  resolved: {
    label: 'Resolved',
    cls: 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]',
  },
  archived: {
    label: 'Archived',
    cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
  },
};

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function formatRoleLabel(role: StaffRole | string | undefined): string {
  if (!role) return 'Member';
  if (role === 'owner') return 'Owner';
  if (role === 'admin') return 'Admin';
  if (role === 'support_admin') return 'Support Admin';
  if (role === 'editor') return 'Editor';
  return 'Member';
}

export const OfficialView: React.FC<OfficialViewProps> = ({
  profile,
  initialTab = null,
  directoryProfiles = [],
  pendingPassportRequestsCount = 0,
  updatingBadges = false,
  onAdminUpdateBadges,
  onOpenUserProfile,
  onNavigate,
  onNotify,
}) => {
  const canManageRoles = Boolean(
    profile.isOwner || profile.isOfficialOwner || profile.isManager || profile.isAdmin
  );
  const isActualOwner = Boolean(profile.isOwner || profile.isOfficialOwner);
  const [activeTab, setActiveTab] = useState<OfficialTab | null>(
    initialTab ?? (canManageRoles ? 'roles' : null)
  );
  const [roleSearch, setRoleSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<
    'all' | 'owners' | 'managers' | 'admins' | 'instructors' | 'golden' | 'silver'
  >('all');
  const [posts, setPosts] = useState<OfficialPostRecord[]>([]);
  const [followersCount, setFollowersCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [, setCallerRole] = useState<StaffRole>(profile.staffRole ?? null);
  const [canPublish, setCanPublish] = useState(false);
  const [canManageSupport, setCanManageSupport] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState('');
  const [followBusy, setFollowBusy] = useState(false);

  // Composer state for authorized publishers
  const [showComposer, setShowComposer] = useState(false);
  const [composerSection, setComposerSection] = useState<OfficialSection>('updates');
  const [composerTitle, setComposerTitle] = useState('');
  const [composerBody, setComposerBody] = useState('');
  const [composerComments, setComposerComments] = useState(true);
  const [composerPinned, setComposerPinned] = useState(false);
  const [composerEventDate, setComposerEventDate] = useState('');
  const [composerEventLocation, setComposerEventLocation] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [pendingDeletePostId, setPendingDeletePostId] = useState<string | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);

  // Comment draft map
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  // Support state
  const [supportMode, setSupportMode] = useState<'mine' | 'inbox'>('mine');
  const [inboxFilter, setInboxFilter] = useState<'all' | SupportStatus | 'assigned'>('all');
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [ticketError, setTicketError] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicketRecord | null>(null);
  const [selectedMessages, setSelectedMessages] = useState<SupportMessageRecord[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [staffList, setStaffList] = useState<SupportStaffMember[]>([]);

  // New support ticket form
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [newCategory, setNewCategory] = useState(SUPPORT_CATEGORIES[0]);
  const [newSubject, setNewSubject] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [newAttachments, setNewAttachments] = useState<SupportAttachment[]>([]);
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // Reply box
  const [replyBody, setReplyBody] = useState('');
  const [replyAttachments, setReplyAttachments] = useState<SupportAttachment[]>([]);
  const [sendingReply, setSendingReply] = useState(false);
  const newFileRef = useRef<HTMLInputElement>(null);
  const replyFileRef = useRef<HTMLInputElement>(null);

  const currentUserId = profile.id || 'demo-self';

  useEffect(() => {
    setActiveTab(initialTab ?? (canManageRoles ? 'roles' : null));
  }, [initialTab, canManageRoles]);

  const managedMembers = useMemo(() => {
    const map = new Map<string, UserProfile>();
    if (profile.id) map.set(profile.id, profile);
    for (const p of directoryProfiles) {
      if (p.id && !map.has(p.id)) {
        map.set(p.id, p);
      }
    }
    const list = Array.from(map.values());
    const q = roleSearch.trim().toLowerCase();
    return list
      .filter((member) => {
        const silver = hasSilverPassport(member);
        const golden = hasGoldenPassport(member);
        if (roleFilter === 'owners' && !member.isOwner) return false;
        if (roleFilter === 'managers' && !member.isManager) return false;
        if (roleFilter === 'admins' && !member.isAdmin) return false;
        if (roleFilter === 'instructors' && !member.isInstructor) return false;
        if (roleFilter === 'golden' && !golden) return false;
        if (roleFilter === 'silver' && !silver) return false;
        if (!q) return true;
        return [
          member.fullName,
          member.headline,
          member.passportRole,
          member.passportId,
          member.location,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        const rank = (u: UserProfile) =>
          u.isOwner ? 0 : u.isManager ? 1 : u.isAdmin ? 2 : u.isInstructor ? 3 : 4;
        const diff = rank(a) - rank(b);
        if (diff !== 0) return diff;
        return a.fullName.localeCompare(b.fullName);
      });
  }, [directoryProfiles, profile, roleFilter, roleSearch]);

  const loadFeed = useCallback(async () => {
    setLoadingFeed(true);
    setFeedError('');
    try {
      const data = await fetchOfficialFeed();
      setPosts(data.posts);
      setFollowersCount(data.followersCount);
      setIsFollowing(data.isFollowing);
      setCallerRole(data.callerRole);
      setCanPublish(data.canPublish);
      setCanManageSupport(data.canManageSupport);
    } catch (err) {
      setFeedError(
        err instanceof Error ? err.message : 'Could not load KEVORD Official updates.'
      );
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    setTicketError('');
    try {
      const res = await fetchSupportTickets({
        scope: canManageSupport ? supportMode : 'mine',
        status: inboxFilter,
      });
      setTickets(res.tickets);
      setCanManageSupport(res.isSupportStaff);
      setCallerRole(res.callerRole);
    } catch (err) {
      setTicketError(
        err instanceof Error ? err.message : 'Failed to load support conversations.'
      );
    } finally {
      setLoadingTickets(false);
    }
  }, [canManageSupport, supportMode, inboxFilter]);

  useEffect(() => {
    if (activeTab === 'support') {
      void loadTickets();
      if (canManageSupport) {
        fetchSupportStaff()
          .then((r) => setStaffList(r.staff))
          .catch(() => setStaffList([]));
      }
    }
  }, [activeTab, canManageSupport, loadTickets]);

  const loadTicketDetail = useCallback(async (id: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetchSupportTicketDetail(id);
      setSelectedTicket(res.ticket);
      setSelectedMessages(res.messages);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to open conversation.');
    } finally {
      setLoadingDetail(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (selectedTicketId) {
      void loadTicketDetail(selectedTicketId);
    } else {
      setSelectedTicket(null);
      setSelectedMessages([]);
    }
  }, [selectedTicketId, loadTicketDetail]);

  const visiblePosts = useMemo(() => {
    if (!activeTab || activeTab === 'support' || activeTab === 'roles') return [];
    const filtered =
      activeTab === 'updates'
        ? posts.filter(
            (p) =>
              p.section === 'updates' ||
              p.section === 'feed' ||
              p.section === 'news' ||
              p.section === 'events'
          )
        : posts.filter((p) => p.section === activeTab);
    return [...filtered].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [posts, activeTab]);

  const handleFollowToggle = async () => {
    if (followBusy) return;
    setFollowBusy(true);
    try {
      const res = await toggleOfficialFollow();
      setIsFollowing(res.isFollowing);
      setFollowersCount(res.followersCount);
      onNotify?.(
        res.isFollowing
          ? 'Following KEVORD Official.'
          : 'Unfollowed KEVORD Official.'
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setFollowBusy(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerTitle.trim() || !composerBody.trim()) return;
    setPublishing(true);
    try {
      const res = await createOfficialPost({
        section: composerSection,
        title: composerTitle.trim(),
        body: composerBody.trim(),
        commentsEnabled: composerComments,
        pinned: composerPinned,
        eventDate: composerSection === 'events' ? composerEventDate.trim() : undefined,
        eventLocation:
          composerSection === 'events' ? composerEventLocation.trim() : undefined,
      });
      setPosts((prev) => [res.post, ...prev]);
      setComposerTitle('');
      setComposerBody('');
      setComposerEventDate('');
      setComposerEventLocation('');
      setComposerPinned(false);
      setShowComposer(false);
      setActiveTab(composerSection);
      onNotify?.('Official announcement published.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    setDeletingPost(true);
    try {
      await deleteOfficialPost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      onNotify?.('Official post removed.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeletingPost(false);
      setPendingDeletePostId(null);
    }
  };

  const handleReact = async (postId: string) => {
    try {
      const res = await toggleOfficialReaction(postId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update reaction.');
    }
  };

  const handleComment = async (postId: string) => {
    const text = (commentDrafts[postId] ?? '').trim();
    if (!text) return;
    try {
      const res = await addOfficialComment(postId, text);
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
      setCommentDrafts((prev) => ({...prev, [postId]: ''}));
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not post comment.');
    }
  };

  const readAttachmentFiles = async (
    files: FileList | null,
    existing: SupportAttachment[]
  ): Promise<SupportAttachment[]> => {
    if (!files) return existing;
    const allowed = [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'application/pdf',
      'text/plain',
    ];
    const next = [...existing];
    for (const file of Array.from(files)) {
      if (next.length >= 3) {
        onNotify?.('Maximum 3 attachments per message.');
        break;
      }
      if (!allowed.includes(file.type)) {
        onNotify?.(`Unsupported file type: ${file.name}`);
        continue;
      }
      if (file.size > 1_500_000) {
        onNotify?.(`${file.name} exceeds the 1.5 MB limit.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('File read error'));
        reader.readAsDataURL(file);
      });
      next.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        type: file.type,
        sizeBytes: file.size,
        url: dataUrl,
      });
    }
    return next;
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newMessage.trim()) return;
    setSubmittingTicket(true);
    try {
      const res = await createSupportTicket({
        category: newCategory,
        subject: newSubject.trim(),
        message: newMessage.trim(),
        attachments: newAttachments,
      });
      setTickets((prev) => [res.ticket, ...prev]);
      setSelectedTicketId(res.ticket.id);
      setSelectedTicket(res.ticket);
      setSelectedMessages(res.messages);
      setNewSubject('');
      setNewMessage('');
      setNewAttachments([]);
      setShowNewTicket(false);
      onNotify?.('Support conversation created.');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Could not create support request.'
      );
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyBody.trim()) return;
    setSendingReply(true);
    try {
      const res = await replySupportTicket(selectedTicket.id, {
        body: replyBody.trim(),
        attachments: replyAttachments,
      });
      setSelectedMessages((prev) => [...prev, res.message]);
      if (res.ticket) {
        setSelectedTicket(res.ticket);
        setTickets((prev) =>
          prev.map((t) => (t.id === res.ticket!.id ? res.ticket! : t))
        );
      }
      setReplyBody('');
      setReplyAttachments([]);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleUpdateTicketMeta = async (patch: {
    status?: SupportStatus;
    assignedToId?: string | null;
    assignedToName?: string | null;
  }) => {
    if (!selectedTicket) return;
    try {
      const res = await updateSupportTicket(selectedTicket.id, patch);
      setSelectedTicket(res.ticket);
      setTickets((prev) =>
        prev.map((t) => (t.id === res.ticket.id ? res.ticket : t))
      );
      onNotify?.('Ticket updated.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update ticket.');
    }
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      {/* Official Branded Header */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-[#0F172A] shadow-xs">
              <BrandMark variant="passport" size={34} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-[22px] font-bold tracking-tight text-[#0F172A]">
                  KEVORD Official
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1E3A8A]">
                  <BadgeCheck size={13} />
                  Verified Official
                </span>
              </div>
              <p className="mt-1 max-w-[560px] text-[13.5px] text-[#475569]">
                Official platform announcements, product releases, live events, community guidelines, and direct administrative support.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-4 text-[12.5px] text-[#64748B]">
                <span>
                  <strong className="font-semibold text-[#0F172A] tabular-nums">
                    {followersCount.toLocaleString()}
                  </strong>{' '}
                  followers
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleFollowToggle}
              disabled={followBusy}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isFollowing
                  ? 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F1F5F9]'
                  : 'border-[#0F172A] bg-[#0F172A] text-white hover:bg-[#1E293B]'
              }`}
            >
              {isFollowing ? <CheckCircle2 size={15} /> : <Plus size={15} />}
              <span>{isFollowing ? 'Following' : 'Follow'}</span>
            </button>

            {canManageRoles && onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('owner_requests')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-[13px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                <ClipboardCheck size={15} />
                <span>Requests</span>
                {pendingPassportRequestsCount > 0 && (
                  <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums">
                    {pendingPassportRequestsCount}
                  </span>
                )}
              </button>
            )}

            {canPublish && (
              <button
                type="button"
                onClick={() => {
                  setComposerSection(
                    activeTab === 'guidelines' || activeTab === 'rules'
                      ? activeTab
                      : 'updates'
                  );
                  setShowComposer((v) => !v);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1E3A8A] bg-[#1E3A8A] px-3.5 text-[13px] font-medium text-white hover:bg-[#1E40AF] cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck size={15} />
                <span>Publish</span>
              </button>
            )}
          </div>
        </div>

        {/* Section Buttons */}
        <div className="mt-5 flex flex-wrap gap-1.5 overflow-x-auto border-t border-[#F1F5F9] pt-3">
          {canManageRoles && (
            <button
              type="button"
              onClick={() => setActiveTab('roles')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'roles'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              <Users size={14} />
              <span>Team & Roles</span>
            </button>
          )}
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Authorized Publisher Composer */}
      {canPublish && showComposer && (
        <form
          onSubmit={handlePublish}
          className="rounded-2xl border border-[#CBD5E1] bg-white p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Publish Official Announcement
            </h2>
            <button
              type="button"
              onClick={() => setShowComposer(false)}
              className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={composerSection}
              onChange={(e) =>
                setComposerSection(e.target.value as OfficialSection)
              }
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A]"
            >
              <option value="updates">Updates</option>
              <option value="guidelines">Community Guidelines</option>
              <option value="rules">Rules & Regulations</option>
              <option value="news">News & Announcements</option>
              <option value="events">Official Events</option>
            </select>
            <input
              type="text"
              required
              value={composerTitle}
              onChange={(e) => setComposerTitle(e.target.value)}
              placeholder="Announcement title"
              className="sm:col-span-2 h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A]"
            />
          </div>
          <textarea
            required
            rows={4}
            value={composerBody}
            onChange={(e) => setComposerBody(e.target.value)}
            placeholder="Write the official update clearly for all KEVORD members..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px] text-[#0F172A]"
          />
          {composerSection === 'events' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={composerEventDate}
                onChange={(e) => setComposerEventDate(e.target.value)}
                placeholder="Event date (e.g. Jan 22, 2027 · 6:00 PM UTC)"
                className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
              />
              <input
                type="text"
                value={composerEventLocation}
                onChange={(e) => setComposerEventLocation(e.target.value)}
                placeholder="Location or livestream link"
                className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
              />
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-4 text-[12.5px] text-[#334155]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={composerComments}
                  onChange={(e) => setComposerComments(e.target.checked)}
                />
                <span>Allow comments</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={composerPinned}
                  onChange={(e) => setComposerPinned(e.target.checked)}
                />
                <span>Pin to top</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={publishing}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
            >
              {publishing && <Loader2 size={14} className="animate-spin" />}
              <span>Publish</span>
            </button>
          </div>
        </form>
      )}

      {/* Official Team & Roles Management (Owner / Manager / Admin) */}
      {activeTab === 'roles' && canManageRoles && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-[16px] font-semibold text-[#0F172A]">
                  Assign Member Roles & Badges
                </h2>
                <p className="text-[12.5px] text-[#64748B]">
                  KEVORD Official acts as Owner. Grant or remove Admin, Manager, Instructor, and E-Passport badges directly.
                </p>
              </div>
              <div className="relative w-full sm:w-[260px]">
                <Search
                  size={15}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#64748B]"
                />
                <input
                  type="text"
                  value={roleSearch}
                  onChange={(e) => setRoleSearch(e.target.value)}
                  placeholder="Search members..."
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pr-3 pl-9 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 border-t border-[#F1F5F9] pt-3">
              {(
                [
                  {id: 'all', label: 'All'},
                  {id: 'owners', label: 'Owners'},
                  {id: 'managers', label: 'Managers'},
                  {id: 'admins', label: 'Admins'},
                  {id: 'instructors', label: 'Instructors'},
                  {id: 'golden', label: 'Golden E-Passport'},
                  {id: 'silver', label: 'Silver E-Passport'},
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setRoleFilter(pill.id)}
                  className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                    roleFilter === pill.id
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {managedMembers.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white py-12 text-center">
              <p className="font-display text-[15px] font-semibold text-[#0F172A]">
                No matching members found
              </p>
              <p className="mt-1 text-[13px] text-[#64748B]">
                Members appear here automatically as soon as they sign up.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {managedMembers.map((member) => {
                const memberId = member.id;
                const silver = hasSilverPassport(member);
                const golden = hasGoldenPassport(member);
                const targetLockedOwner = Boolean(member.isOwner && !isActualOwner);
                const disableButtons = updatingBadges || !memberId || !onAdminUpdateBadges;

                const toggleRole = (
                  patch: Parameters<NonNullable<typeof onAdminUpdateBadges>>[1]
                ) => {
                  if (!memberId || !onAdminUpdateBadges) return;
                  void onAdminUpdateBadges(memberId, patch);
                };

                return (
                  <div
                    key={memberId ?? member.fullName}
                    className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile?.(member.fullName)}
                      className="flex min-w-0 items-center gap-3 text-left cursor-pointer"
                    >
                      {member.avatarUrl ? (
                        <img
                          src={member.avatarUrl}
                          alt={member.fullName}
                          className="h-10 w-10 shrink-0 rounded-full border border-[#E2E8F0] object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F1F5F9] text-[13px] font-semibold text-[#0F172A]">
                          {member.initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[14px] font-semibold text-[#0F172A] hover:underline">
                            {member.fullName}
                          </span>
                          <AccountBadges
                            isOwner={Boolean(member.isOwner)}
                            isManager={Boolean(member.isManager)}
                            isAdmin={Boolean(member.isAdmin)}
                            isInstructor={Boolean(member.isInstructor)}
                            isVerified={silver || golden}
                            hasSilverPassport={silver}
                            hasGoldenPassport={golden}
                            size="xs"
                          />
                        </div>
                        {(() => {
                          const rawSubtitle = (
                            member.headline ||
                            member.passportRole ||
                            member.location ||
                            ''
                          ).trim();
                          const lower = rawSubtitle.toLowerCase();
                          const subtitle =
                            !rawSubtitle ||
                            lower === 'axion member' ||
                            lower === 'kevord member'
                              ? ''
                              : rawSubtitle;
                          return subtitle ? (
                            <p className="truncate text-[12px] text-[#64748B]">
                              {subtitle}
                            </p>
                          ) : null;
                        })()}
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={
                          disableButtons ||
                          !isActualOwner ||
                          Boolean(member.id === profile.id && member.isOwner)
                        }
                        title={
                          member.id === profile.id && member.isOwner
                            ? 'Cannot remove your own Owner badge'
                            : isActualOwner
                              ? member.isOwner
                                ? 'Remove Owner badge'
                                : 'Grant Owner badge'
                              : 'Only an Owner can change Owner badge'
                        }
                        onClick={() => toggleRole({isOwner: !member.isOwner})}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold transition-colors ${
                          member.isOwner
                            ? 'border-[#22D3EE] bg-[#ECFEFF] text-[#0E7490]'
                            : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                        } disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer`}
                      >
                        <Crown size={12} />
                        <span>Owner</span>
                      </button>

                      <button
                        type="button"
                        disabled={disableButtons || targetLockedOwner}
                        onClick={() => toggleRole({isManager: !member.isManager})}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold transition-colors ${
                          member.isManager
                            ? 'border-[#34D399] bg-[#ECFDF5] text-[#047857]'
                            : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                        } disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer`}
                      >
                        <UserCog size={12} />
                        <span>Manager</span>
                      </button>

                      <button
                        type="button"
                        disabled={disableButtons || targetLockedOwner}
                        onClick={() => toggleRole({isAdmin: !member.isAdmin})}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold transition-colors ${
                          member.isAdmin
                            ? 'border-[#A78BFA] bg-[#F5F3FF] text-[#5B21B6]'
                            : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                        } disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer`}
                      >
                        <ShieldCheck size={12} />
                        <span>Admin</span>
                      </button>

                      <button
                        type="button"
                        disabled={disableButtons || targetLockedOwner}
                        onClick={() => toggleRole({isInstructor: !member.isInstructor})}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold transition-colors ${
                          member.isInstructor
                            ? 'border-[#A78BFA] bg-[#F1F5F9] text-[#0F172A]'
                            : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                        } disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer`}
                      >
                        <GraduationCap size={12} />
                        <span>Instructor</span>
                      </button>

                      <button
                        type="button"
                        disabled={disableButtons || targetLockedOwner}
                        onClick={() => toggleRole({hasGoldenPassport: !golden})}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold transition-colors ${
                          golden
                            ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]'
                            : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                        } disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer`}
                      >
                        <IdCard size={12} />
                        <span>Golden</span>
                      </button>

                      <button
                        type="button"
                        disabled={disableButtons || targetLockedOwner}
                        onClick={() => toggleRole({hasSilverPassport: !silver})}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold transition-colors ${
                          silver
                            ? 'border-[#94A3B8] bg-[#F1F5F9] text-[#334155]'
                            : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                        } disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer`}
                      >
                        <IdCard size={12} />
                        <span>Silver</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Official Section Content (hidden until user selects one of the section buttons) */}
      {activeTab && activeTab !== 'support' && activeTab !== 'roles' && (
        <div className="space-y-4">
          {loadingFeed ? (
            <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-14 text-[13px] text-[#64748B]">
              <Loader2 size={18} className="mr-2 animate-spin text-[#0F172A]" />
              Loading official updates...
            </div>
          ) : feedError ? (
            <div className="flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-[13px] text-[#B91C1C]">
              <AlertCircle size={16} />
              <span>{feedError}</span>
            </div>
          ) : visiblePosts.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center">
              <p className="font-display text-[15px] font-semibold text-[#0F172A]">
                No entries in this section yet
              </p>
              <p className="mt-1 text-[13px] text-[#64748B]">
                Official KEVORD updates published to this tab will appear here.
              </p>
            </div>
          ) : (
            visiblePosts.map((post) => {
              const liked = post.reactions.includes(currentUserId);
              const commentsOpen = openCommentsPostId === post.id;
              return (
                <article
                  key={post.id}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-medium text-[#64748B]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] uppercase tracking-wide">
                          {post.section === 'updates'
                            ? 'Update'
                            : post.section === 'news'
                            ? 'Announcement'
                            : post.section === 'events'
                            ? 'Official Event'
                            : post.section === 'guidelines'
                            ? 'Community Guidelines'
                            : post.section === 'rules'
                            ? 'Rules & Regulations'
                            : 'Update'}
                        </span>
                        <span>·</span>
                        <span>{formatDate(post.createdAt)}</span>
                        {post.pinned && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#0F172A]">
                            <Pin size={10} /> Pinned
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1.5 font-display text-[17px] font-semibold text-[#0F172A]">
                        {post.title}
                      </h2>
                    </div>
                    {canPublish && (
                      <button
                        type="button"
                        onClick={() => setPendingDeletePostId(post.id)}
                        title="Delete official post"
                        className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>

                  <p className="mt-2.5 whitespace-pre-line text-[14px] leading-relaxed text-[#334155]">
                    {post.body}
                  </p>

                  {(post.eventDate || post.eventLocation) && (
                    <div className="mt-3 flex flex-wrap gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[12.5px] text-[#334155]">
                      {post.eventDate && (
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={14} className="text-[#1E3A8A]" />
                          {post.eventDate}
                        </span>
                      )}
                      {post.eventLocation && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin size={14} className="text-[#1E3A8A]" />
                          {post.eventLocation}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3">
                    <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
                      <span className="font-medium text-[#0F172A]">
                        {post.authorName}
                      </span>
                      <BadgeCheck size={13} className="text-[#1E3A8A]" />
                      <span>· {formatRoleLabel(post.authorRole)}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleReact(post.id)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors cursor-pointer ${
                          liked
                            ? 'border-[#0F172A] bg-[#0F172A] text-white'
                            : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <Heart size={13} className={liked ? 'fill-current' : ''} />
                        <span className="tabular-nums">{post.reactions.length}</span>
                      </button>

                      {post.commentsEnabled && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenCommentsPostId(commentsOpen ? null : post.id)
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[12.5px] font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <MessageSquare size={13} />
                          <span className="tabular-nums">{post.comments.length}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {post.commentsEnabled && commentsOpen && (
                    <div className="mt-3 space-y-3 rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-3.5">
                      {post.comments.length === 0 ? (
                        <p className="text-[12.5px] text-[#64748B]">
                          No comments yet. Start the discussion below.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {post.comments.map((c) => (
                            <div
                              key={c.id}
                              className="rounded-lg border border-[#E2E8F0] bg-white p-2.5"
                            >
                              <div className="flex items-center gap-2 text-[12px]">
                                <span className="font-semibold text-[#0F172A]">
                                  {c.authorName}
                                </span>
                                <span className="text-[#94A3B8]">
                                  {formatDate(c.createdAt)}
                                </span>
                              </div>
                              <p className="mt-1 text-[13px] text-[#334155]">{c.text}</p>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={commentDrafts[post.id] ?? ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [post.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleComment(post.id);
                            }
                          }}
                          placeholder="Write a comment..."
                          className="h-9 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#0F172A]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleComment(post.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
                        >
                          <Send size={13} />
                          <span>Post</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Contact & Support + RBAC Staff Support Inbox */}
      {activeTab === 'support' && (
        <div className="space-y-4">
          {/* Contact & Support Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4">
            <button
              type="button"
              onClick={() => setShowNewTicket((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
            >
              <Plus size={15} />
              <span>New Support Request</span>
            </button>

            {canManageSupport && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSupportMode('mine');
                    setSelectedTicketId(null);
                  }}
                  className={`h-9 rounded-lg px-3.5 text-[13px] font-medium cursor-pointer ${
                    supportMode === 'mine'
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
                  }`}
                >
                  My Requests
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSupportMode('inbox');
                    setSelectedTicketId(null);
                  }}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium cursor-pointer ${
                    supportMode === 'inbox'
                      ? 'bg-[#1E3A8A] text-white'
                      : 'bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#DBEAFE]'
                  }`}
                >
                  <Inbox size={14} />
                  <span>Admin Support Inbox</span>
                </button>
              </div>
            )}
          </div>

          {/* New Support Ticket Composer */}
          {showNewTicket && (
            <form
              onSubmit={handleCreateTicket}
              className="rounded-2xl border border-[#CBD5E1] bg-white p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                  Start a Support Conversation
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewTicket(false)}
                  className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
                >
                  {SUPPORT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Subject summary"
                  className="sm:col-span-2 h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
                />
              </div>
              <textarea
                required
                rows={4}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Describe your request or issue with any helpful context..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={newFileRef}
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain"
                    className="hidden"
                    onChange={async (e) => {
                      const next = await readAttachmentFiles(
                        e.target.files,
                        newAttachments
                      );
                      setNewAttachments(next);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => newFileRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[12px] font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <Paperclip size={13} />
                    <span>Attach file (max 1.5 MB)</span>
                  </button>
                  {newAttachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1 rounded-md bg-[#F1F5F9] px-2 py-1 text-[11.5px] text-[#334155]"
                    >
                      {att.name}
                      <button
                        type="button"
                        onClick={() =>
                          setNewAttachments((prev) =>
                            prev.filter((a) => a.id !== att.id)
                          )
                        }
                        className="text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={submittingTicket}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
                >
                  {submittingTicket && <Loader2 size={14} className="animate-spin" />}
                  <span>Submit Request</span>
                </button>
              </div>
            </form>
          )}

          {/* Staff Inbox Status Filters */}
          {canManageSupport && supportMode === 'inbox' && (
            <div className="flex flex-wrap gap-1.5">
              {INBOX_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setInboxFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium cursor-pointer ${
                    inboxFilter === f.id
                      ? 'bg-[#0F172A] text-white'
                      : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {/* Master-Detail Support Conversations */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Ticket List */}
            <div className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
              <div className="border-b border-[#F1F5F9] px-4 py-3 text-[12.5px] font-semibold text-[#0F172A]">
                {supportMode === 'inbox' && canManageSupport
                  ? 'Support Inbox'
                  : 'Conversation History'}
              </div>
              {loadingTickets ? (
                <div className="flex items-center justify-center py-10 text-[13px] text-[#64748B]">
                  <Loader2 size={16} className="mr-2 animate-spin" />
                  Loading...
                </div>
              ) : ticketError ? (
                <div className="p-4 text-[13px] text-[#B91C1C]">{ticketError}</div>
              ) : tickets.length === 0 ? (
                <div className="px-4 py-10 text-center text-[13px] text-[#64748B]">
                  No support conversations found.
                </div>
              ) : (
                <div className="max-h-[540px] divide-y divide-[#F1F5F9] overflow-y-auto">
                  {tickets.map((t) => {
                    const meta = STATUS_META[t.status] ?? STATUS_META.new;
                    const active = selectedTicketId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTicketId(t.id)}
                        className={`block w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                          active ? 'bg-[#F1F5F9]' : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[13px] font-semibold text-[#0F172A]">
                            {t.subject}
                          </span>
                          <span
                            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11.5px] text-[#64748B]">
                          <span className="truncate">
                            {t.category}
                            {supportMode === 'inbox' ? ` · ${t.userName}` : ''}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {t.messageCount} msg
                          </span>
                        </div>
                        {t.lastMessagePreview && (
                          <p className="mt-1 line-clamp-1 text-[12px] text-[#475569]">
                            {t.lastMessagePreview}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Thread Detail */}
            <div className="lg:col-span-7 flex min-h-[420px] flex-col rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
              {!selectedTicketId ? (
                <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                  <MessageSquare size={28} className="text-[#CBD5E1]" />
                  <p className="mt-2 font-display text-[14px] font-semibold text-[#0F172A]">
                    Select a conversation
                  </p>
                  <p className="mt-1 text-[12.5px] text-[#64748B]">
                    Choose a ticket from the list or start a new support request.
                  </p>
                </div>
              ) : loadingDetail || !selectedTicket ? (
                <div className="flex flex-1 items-center justify-center text-[13px] text-[#64748B]">
                  <Loader2 size={16} className="mr-2 animate-spin" />
                  Loading conversation...
                </div>
              ) : (
                <>
                  {/* Ticket Header */}
                  <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                          {selectedTicket.subject}
                        </h3>
                        <p className="mt-0.5 text-[12px] text-[#64748B]">
                          {selectedTicket.category} · Opened by{' '}
                          <span className="font-medium text-[#0F172A]">
                            {selectedTicket.userName}
                          </span>
                        </p>
                      </div>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          (STATUS_META[selectedTicket.status] ?? STATUS_META.new).cls
                        }`}
                      >
                        {(STATUS_META[selectedTicket.status] ?? STATUS_META.new).label}
                      </span>
                    </div>

                    {canManageSupport && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Ticket status"
                          value={selectedTicket.status}
                          onChange={(e) =>
                            void handleUpdateTicketMeta({
                              status: e.target.value as SupportStatus,
                            })
                          }
                          className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[12px] text-[#0F172A]"
                        >
                          <option value="new">New</option>
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Resolved</option>
                          <option value="archived">Archived</option>
                        </select>
                        <select
                          aria-label="Assign staff"
                          value={selectedTicket.assignedToId ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const member = staffList.find((s) => s.id === val);
                            void handleUpdateTicketMeta({
                              assignedToId: val || null,
                              assignedToName: member?.name ?? null,
                            });
                          }}
                          className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[12px] text-[#0F172A]"
                        >
                          <option value="">Unassigned</option>
                          {staffList.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({formatRoleLabel(s.role)})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Messages */}
                  <div className="flex-1 space-y-3 overflow-y-auto p-4 max-h-[360px]">
                    {selectedMessages.map((msg) => {
                      const isStaff = msg.senderRole !== 'user';
                      return (
                        <div
                          key={msg.id}
                          className={`rounded-xl border p-3 ${
                            isStaff
                              ? 'border-[#BFDBFE] bg-[#EFF6FF]'
                              : 'border-[#E2E8F0] bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11.5px]">
                            <span className="font-semibold text-[#0F172A]">
                              {msg.senderName}{' '}
                              {isStaff && (
                                <span className="ml-1 text-[10.5px] font-medium text-[#1E3A8A]">
                                  ({formatRoleLabel(msg.senderRole)})
                                </span>
                              )}
                            </span>
                            <span className="text-[#64748B]">
                              {formatDate(msg.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1.5 whitespace-pre-line text-[13px] text-[#1E293B]">
                            {msg.body}
                          </p>
                          {msg.attachments.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {msg.attachments.map((att) => (
                                <a
                                  key={att.id}
                                  href={att.url}
                                  download={att.name}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[11.5px] font-medium text-[#1E3A8A] hover:underline"
                                >
                                  <Paperclip size={11} />
                                  {att.name}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Reply Composer (same-day chat for users; new request required on another day) */}
                  {!canManageSupport &&
                  !isSameCalendarDay(
                    selectedTicket.createdAt,
                    new Date().toISOString()
                  ) ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] p-4">
                      <p className="text-[12.5px] text-[#475569]">
                        This conversation is from an earlier day. Start a new support request to chat with Admin today.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewTicket(true);
                          setSelectedTicketId(null);
                        }}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 text-[12px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
                      >
                        <Plus size={13} />
                        <span>New Support Request</span>
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={handleSendReply}
                      className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2"
                    >
                      <textarea
                        rows={2}
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder="Write a reply..."
                        className="w-full rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-[13px] text-[#0F172A]"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            ref={replyFileRef}
                            type="file"
                            multiple
                            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain"
                            className="hidden"
                            onChange={async (e) => {
                              const next = await readAttachmentFiles(
                                e.target.files,
                                replyAttachments
                              );
                              setReplyAttachments(next);
                              e.target.value = '';
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => replyFileRef.current?.click()}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[12px] font-medium text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
                          >
                            <Paperclip size={12} />
                            <span>Attach</span>
                          </button>
                          {replyAttachments.map((att) => (
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] border border-[#E2E8F0]"
                            >
                              {att.name}
                              <button
                                type="button"
                                onClick={() =>
                                  setReplyAttachments((prev) =>
                                    prev.filter((a) => a.id !== att.id)
                                  )
                                }
                                className="cursor-pointer"
                              >
                                <X size={10} />
                              </button>
                            </span>
                          ))}
                        </div>
                        <button
                          type="submit"
                          disabled={sendingReply || !replyBody.trim()}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
                        >
                          {sendingReply ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <Send size={13} />
                          )}
                          <span>Send Reply</span>
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeletePostId)}
        title="Delete official post?"
        message="This official post will be permanently deleted for all members."
        confirmLabel="Confirm delete"
        busy={deletingPost}
        onCancel={() => {
          if (!deletingPost) setPendingDeletePostId(null);
        }}
        onConfirm={() => {
          if (pendingDeletePostId) {
            void handleDeletePost(pendingDeletePostId);
          }
        }}
      />
    </div>
  );
};
