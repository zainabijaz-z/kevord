import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gem,
  IdCard,
  Link2,
  MapPin,
  MessageCircle,
  Pencil,
  Play,
  Plus,
  Repeat2,
  Send,
  ThumbsUp,
  Trash2,
  User,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {FeedPost, SupporterRelationshipStatus, UserProfile} from '../types';
import {formatCompactCount} from '../utils/formatCount';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {
  formatExperiencePeriod,
  getExperienceDurationLabel,
  isExperienceCurrent,
} from '../utils/experience';
import {
  getPassportType,
  getStatusCircleMeta,
  hasActivePassport,
  hasGoldenPassport,
  hasSilverPassport,
  resolveProfileBadge,
} from '../utils/profileBadge';
import {
  AccountBadges,
  type AccountBadgeEditorConfig,
} from './AccountBadge';
import {ImageLightbox} from './ImageLightbox';

interface ProfileViewProps {
  profile: UserProfile;
  isOwnProfile?: boolean;
  currentUserIsOwner?: boolean;
  currentUserIsActualOwner?: boolean;
  currentUserIsAdmin?: boolean;
  onBack?: () => void;
  isSupporter?: boolean;
  supporterStatus?: SupporterRelationshipStatus;
  onToggleSupporter?: () => void;
  onRespondSupporter?: (action: 'accept' | 'decline') => void;
  onOpenVentChat?: () => void;
  onEditProfile: () => void;
  onVerifyPassport: () => void;
  onDeleteUser?: (userId: string) => Promise<void> | void;
  deletingUser?: boolean;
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
  updatingBadges?: boolean;
  onAdminManageSupporters?: (user: {
    id: string;
    name: string;
    initials: string;
    role?: string;
  }) => void;
  initialSection?: 'overview' | 'portfolio' | 'activity';
  recentPosts?: FeedPost[];
  allPosts?: FeedPost[];
  onAddExperience?: () => void;
  onEditExperience?: () => void;
  onCreatePost?: () => void;
  onOpenPost?: (postId: string) => void;
  onToggleLike?: (postId: string) => void;
  onToggleRepost?: (postId: string) => void;
  onShareToVent?: (post: FeedPost) => void;
}

function getOrgInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'AX';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  isOwnProfile = true,
  currentUserIsOwner = false,
  currentUserIsActualOwner,
  currentUserIsAdmin = false,
  onBack,
  isSupporter = false,
  supporterStatus,
  onToggleSupporter,
  onRespondSupporter,
  onOpenVentChat,
  onEditProfile,
  onVerifyPassport,
  onDeleteUser,
  deletingUser = false,
  onAdminUpdateBadges,
  updatingBadges = false,
  onAdminManageSupporters,
  initialSection,
  recentPosts = [],
  allPosts = [],
  onAddExperience,
  onEditExperience,
  onCreatePost,
  onOpenPost,
  onToggleLike,
  onToggleRepost,
  onShareToVent,
}) => {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
    caption: string;
  } | null>(null);
  const [expandedExpIds, setExpandedExpIds] = useState<Set<string>>(new Set());
  const [expandedExpSkillIds, setExpandedExpSkillIds] = useState<Set<string>>(
    new Set()
  );
  const [activityTab, setActivityTab] = useState<'posts' | 'comments' | 'images'>(
    'posts'
  );
  const [activityShowAll, setActivityShowAll] = useState(false);
  const activityScrollRef = useRef<HTMLDivElement>(null);
  const portfolioSectionRef = useRef<HTMLElement>(null);
  const activitySectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (initialSection === 'portfolio') {
      portfolioSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    } else if (initialSection === 'activity') {
      activitySectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  }, [initialSection]);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const deletePopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setConfirmDeleteOpen(false);
  }, [profile.id]);

  useEffect(() => {
    if (!confirmDeleteOpen) return;
    const handleOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        deleteTriggerRef.current?.contains(target) ||
        deletePopoverRef.current?.contains(target)
      ) {
        return;
      }
      setConfirmDeleteOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirmDeleteOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [confirmDeleteOpen]);

  const effectiveSupporterStatus: SupporterRelationshipStatus =
    supporterStatus ?? (isSupporter ? 'accepted' : 'none');
  const isVerified = hasActivePassport(profile);
  const hasSilver = hasSilverPassport(profile);
  const hasGolden = hasGoldenPassport(profile);
  const passportType = getPassportType(profile);
  const gatedBadge = resolveProfileBadge(profile.badge, isVerified);
  const badgeMeta = getStatusCircleMeta(gatedBadge, profile.isOnline);
  const supporterLabel = (() => {
    if (
      typeof profile.supportersCount === 'number' &&
      Number.isFinite(profile.supportersCount)
    ) {
      const count = Math.max(0, Math.floor(profile.supportersCount));
      return `${formatCompactCount(count)} ${
        count === 1 ? 'supporter' : 'supporters'
      }`;
    }
    const raw = profile.connectionsLabel
      .replace(/connections|peers/i, 'supporters')
      .trim();
    const match = raw.match(/^([\d,]+)(\+?)\s*(.*)$/);
    if (match) {
      const parsed = Number(match[1].replace(/,/g, ''));
      if (Number.isFinite(parsed)) {
        const suffix = match[3] || (parsed === 1 ? 'supporter' : 'supporters');
        return `${formatCompactCount(parsed)}${match[2]} ${suffix}`.trim();
      }
    }
    return raw;
  })();
  const projects = profile.projects ?? [];

  const hasActualOwnerBadge = Boolean(currentUserIsActualOwner);
  const badgeEditorConfig: AccountBadgeEditorConfig | undefined =
    onAdminUpdateBadges &&
    profile.id &&
    ((isOwnProfile && (currentUserIsOwner || hasActualOwnerBadge)) ||
      (!isOwnProfile &&
        (hasActualOwnerBadge ||
          ((currentUserIsOwner || currentUserIsAdmin) && !profile.isOwner))))
      ? {
          canEditOwner: hasActualOwnerBadge,
          canEditManager: currentUserIsOwner,
          canEditInstructor: currentUserIsOwner,
          canEditVerified:
            hasActualOwnerBadge ||
            ((currentUserIsOwner || currentUserIsAdmin) && !profile.isOwner),
          disableOwnerRemoval: false,
          disableManagerRemoval: Boolean(
            isOwnProfile && !hasActualOwnerBadge && profile.isManager
          ),
          loading: updatingBadges,
          onToggleBadge: (badge) => {
            if (badge === 'owner') {
              return onAdminUpdateBadges(profile.id!, {
                isOwner: !profile.isOwner,
              });
            }
            if (badge === 'manager') {
              return onAdminUpdateBadges(profile.id!, {
                isManager: !profile.isManager,
              });
            }
            if (badge === 'instructor') {
              return onAdminUpdateBadges(profile.id!, {
                isInstructor: !profile.isInstructor,
              });
            }
            if (badge === 'employer') {
              return onAdminUpdateBadges(profile.id!, {
                hasGoldenPassport: !hasGolden,
              });
            }
            if (badge === 'talent') {
              return onAdminUpdateBadges(profile.id!, {
                hasSilverPassport: !hasSilver,
              });
            }
            return onAdminUpdateBadges(profile.id!, {
              hasSilverPassport: !hasSilver,
            });
          },
        }
      : undefined;

  return (
    <div className="w-full space-y-4">
      {!isOwnProfile && onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-[36px] items-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 text-[13px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>Back</span>
        </button>
      )}

      {/* Full E-Passport Styled Profile Document */}
      <article
        aria-label="Profile E-Passport"
        className="overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC]"
        style={{boxShadow: 'var(--shadow-card)'}}
      >
        {/* Top Banner (Custom Image or Guilloché Security Wave) */}
        <div
          className={`relative w-full overflow-hidden border-b border-[#E2E8F0] bg-[#F1F5F9] px-6 pt-4 ${
            profile.bannerUrl ? 'h-[144px] sm:h-[172px]' : 'h-[108px]'
          }`}
        >
          {profile.bannerUrl ? (
            <button
              type="button"
              onClick={() =>
                setLightboxImage({
                  src: profile.bannerUrl!,
                  alt: `${profile.fullName} banner`,
                  caption: `${profile.fullName} — Banner`,
                })
              }
              title="View full banner"
              aria-label={`View ${profile.fullName} banner`}
              className="absolute inset-0 h-full w-full cursor-zoom-in"
            >
              <img
                src={profile.bannerUrl}
                alt={`${profile.fullName} banner`}
                decoding="sync"
                className="h-full w-full object-cover object-center"
              />
            </button>
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 800 120"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-65"
              fill="none"
              preserveAspectRatio="none"
            >
              <path
                d="M0 38 Q160 12 320 38 T640 38 T800 38"
                stroke="#CBD5E1"
                strokeWidth="1.3"
              />
              <path
                d="M0 60 Q160 34 320 60 T640 60 T800 60"
                stroke="#CBD5E1"
                strokeWidth="1.15"
              />
              <path
                d="M0 82 Q160 56 320 82 T640 82 T800 82"
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <circle
                cx="700"
                cy="56"
                r="42"
                stroke="#CBD5E1"
                strokeWidth="1.1"
                strokeDasharray="4 3"
              />
              <circle cx="700" cy="56" r="27" stroke="#CBD5E1" strokeWidth="1" />
            </svg>
          )}

          {/* Top-right banner controls */}
          <div className="relative z-10 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onVerifyPassport}
              title="Verification link"
              aria-label="Verification link"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:bg-[#F8FAFC] cursor-pointer"
            >
              <Link2 size={16} />
            </button>

            {!isOwnProfile &&
              effectiveSupporterStatus === 'accepted' &&
              onOpenVentChat && (
                <button
                  type="button"
                  onClick={onOpenVentChat}
                  title={`Message ${profile.fullName} in Vent`}
                  aria-label={`Message ${profile.fullName} in Vent`}
                  className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <MessageCircle size={16} />
                </button>
              )}

            {isOwnProfile ? (
              <button
                type="button"
                onClick={onEditProfile}
                title="Edit profile"
                aria-label="Edit profile"
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] bg-[#0F172A] text-white transition-colors hover:bg-[#1E293B] cursor-pointer"
              >
                <Pencil size={15} />
              </button>
            ) : effectiveSupporterStatus === 'pending_received' &&
              onRespondSupporter ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onRespondSupporter('accept')}
                  className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                >
                  <Check size={14} />
                  <span>Accept request</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRespondSupporter('decline')}
                  className="inline-flex h-[36px] items-center gap-1 rounded-[10px] border border-[#FECACA] bg-white px-3 text-[12px] font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2] cursor-pointer whitespace-nowrap"
                >
                  <X size={14} />
                  <span>Decline</span>
                </button>
              </div>
            ) : (
              onToggleSupporter && (
                <button
                  type="button"
                  onClick={onToggleSupporter}
                  className={`inline-flex h-[36px] items-center gap-1.5 rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    effectiveSupporterStatus === 'accepted'
                      ? 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#FEE2E2] hover:text-[#DC2626]'
                      : effectiveSupporterStatus === 'pending_sent'
                        ? 'border border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#FEE2E2] hover:text-[#DC2626]'
                        : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                  }`}
                >
                  {effectiveSupporterStatus === 'accepted' ? (
                    <>
                      <UserMinus size={14} />
                      <span>Remove</span>
                    </>
                  ) : effectiveSupporterStatus === 'pending_sent' ? (
                    <>
                      <Clock size={14} />
                      <span>Cancel request</span>
                    </>
                  ) : (
                    <>
                      <UserPlus size={14} />
                      <span>Add</span>
                    </>
                  )}
                </button>
              )
            )}
            {!isOwnProfile &&
              (currentUserIsOwner || currentUserIsAdmin) &&
              onAdminManageSupporters &&
              profile.id && (
                <button
                  type="button"
                  onClick={() =>
                    onAdminManageSupporters({
                      id: profile.id!,
                      name: profile.fullName,
                      initials: profile.initials,
                      role: profile.passportRole || profile.headline,
                    })
                  }
                  title={`Manage supporters for ${profile.fullName}`}
                  aria-label={`Manage supporters for ${profile.fullName}`}
                  className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <UserCog size={15} />
                </button>
              )}
            {!isOwnProfile &&
              currentUserIsOwner &&
              !profile.isOwner &&
              onDeleteUser &&
              profile.id && (
              <button
                ref={deleteTriggerRef}
                type="button"
                disabled={deletingUser}
                onClick={() => setConfirmDeleteOpen((prev) => !prev)}
                title="Delete user account"
                aria-label="Delete user account"
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#FECACA] bg-white text-[#DC2626] transition-colors hover:bg-[#FEE2E2] disabled:opacity-60 cursor-pointer"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Seam Row: Half-Overlapping Avatar with Carved Status Circle (left) + Icon Badges (right) */}
        <div className="relative z-10 -mt-10 flex flex-wrap items-center justify-between gap-3 px-6">
          <div className="relative inline-flex shrink-0">
            {profile.avatarUrl ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({
                    src: profile.avatarUrl!,
                    alt: profile.fullName,
                    caption: profile.fullName,
                  })
                }
                title="View profile picture"
                aria-label={`View ${profile.fullName} profile picture`}
                className="flex h-[80px] w-[80px] items-center justify-center overflow-hidden rounded-full border-4 border-[#F8FAFC] bg-[#CBD5E1] cursor-zoom-in"
              >
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <div className="flex h-[80px] w-[80px] items-center justify-center overflow-hidden rounded-full border-4 border-[#F8FAFC] bg-[#CBD5E1] font-display text-[26px] font-semibold text-[#0F172A]">
                {profile.initials}
              </div>
            )}
            <span
              title={badgeMeta.meaning}
              aria-label={badgeMeta.meaning}
              className={`absolute right-0 bottom-0 h-[24px] w-[24px] rounded-full border-[4px] border-[#F8FAFC] ${badgeMeta.dotClass}`}
            />
          </div>

          <div className="flex items-center pt-2 sm:pt-0">
            <AccountBadges
              isOwner={Boolean(profile.isOwner)}
              isManager={Boolean(profile.isManager)}
              isAdmin={Boolean(profile.isAdmin)}
              isInstructor={Boolean(profile.isInstructor)}
              isVerified={isVerified}
              passportType={passportType}
              hasSilverPassport={hasSilver}
              hasGoldenPassport={hasGolden}
              size="md"
              editable={badgeEditorConfig}
            />
          </div>
        </div>

        {confirmDeleteOpen &&
          !isOwnProfile &&
          currentUserIsOwner &&
          !profile.isOwner &&
          onDeleteUser &&
          profile.id && (
          <div
            ref={deletePopoverRef}
            className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 sm:mx-6"
          >
            <p className="text-[12.5px] font-medium text-[#991B1B]">
              Permanently delete <span className="font-semibold">{profile.fullName}</span> and all of their posts, communities, and data?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setConfirmDeleteOpen(false)}
                className="h-[32px] rounded-[8px] border border-[#E2E8F0] bg-white px-3 text-[12px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => void onDeleteUser(profile.id!)}
                className="h-[32px] rounded-[8px] bg-[#DC2626] px-3 text-[12px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
              >
                {deletingUser ? 'Deleting...' : 'Confirm delete'}
              </button>
            </div>
          </div>
        )}

        {/* Passport Biodata & Vertical Dossier Stack */}
        <div className="space-y-4 p-5 sm:p-6 pt-4">
          {/* Passport Identity Fields Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <User size={12} className="text-[#0F172A]" />
                <span>PASSPORT HOLDER</span>
              </div>
              <p className="mt-1 font-display text-[16px] font-semibold text-[#1F2937]">
                {profile.fullName}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <IdCard size={12} className="text-[#0F172A]" />
                <span>PASSPORT NO.</span>
              </div>
              <p className="mt-1 font-display text-[15px] font-semibold tracking-[0.08em] text-[#1F2937] tabular-nums">
                {isVerified && profile.passportId
                  ? profile.passportId
                  : 'Not activated'}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <MapPin size={12} className="text-[#0F172A]" />
                <span>ISSUED IN</span>
              </div>
              <p className="mt-1 font-display text-[14px] font-medium text-[#1F2937]">
                {profile.location || 'Not specified'}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <Users size={12} className="text-[#0F172A]" />
                <span>SUPPORTERS</span>
              </div>
              <p className="mt-1 font-display text-[14px] font-medium text-[#1F2937]">
                {supporterLabel}
              </p>
            </div>
          </div>

          {/* Role Line inside Passport */}
          <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-4 py-3">
            <p className="text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              SPECIALTY
            </p>
            <p className="mt-0.5 text-[14px] font-medium text-[#1F2937]">
              {profile.headline &&
              profile.headline.trim().toLowerCase() !== 'axion member' &&
              profile.headline.trim().toLowerCase() !== 'kevord member'
                ? profile.headline
                : 'Not specified'}
            </p>
          </div>

          {/* 1. Introduction */}
          <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-5">
            <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Introduction
            </h3>
            <p className="mt-2.5 text-[14px] leading-[1.55] text-[#1F2937]">
              {profile.about || 'No introduction added yet.'}
            </p>
          </section>

          {/* 2. Experience */}
          <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Experience
              </h3>
              {isOwnProfile && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => (onAddExperience ? onAddExperience() : onEditProfile())}
                    aria-label="Add experience"
                    title="Add experience"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                  >
                    <Plus size={19} strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => (onEditExperience ? onEditExperience() : onEditProfile())}
                    aria-label="Edit experience"
                    title="Edit experience"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                  >
                    <Pencil size={15} strokeWidth={2} />
                  </button>
                </div>
              )}
            </div>
            {profile.experience.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#6B7280]">
                No experience added yet.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-[#E2E8F0]">
                {profile.experience.map((exp) => {
                  const isCurrent = isExperienceCurrent(exp);
                  const periodText = formatExperiencePeriod(exp);
                  const durationLabel = getExperienceDurationLabel(exp);
                  const logoUrl = getSafeImageUrl(exp.companyLogoUrl);
                  const desc = exp.description?.trim() ?? '';
                  const isDescExpanded = expandedExpIds.has(exp.id);
                  const shouldClampDesc = desc.length > 165;
                  const skillsList = (exp.skills ?? []).filter(Boolean);
                  const isSkillsExpanded = expandedExpSkillIds.has(exp.id);
                  const visibleSkills = isSkillsExpanded
                    ? skillsList
                    : skillsList.slice(0, 2);
                  const hiddenSkillsCount = skillsList.length - visibleSkills.length;

                  return (
                    <div
                      key={exp.id}
                      className="flex items-start gap-3.5 py-4 first:pt-2.5 last:pb-1"
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] font-display text-[13px] font-bold text-[#0F172A]">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt={`${exp.company} logo`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          getOrgInitials(exp.company)
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0">
                            <h4 className="text-[15px] font-semibold leading-snug text-[#0F172A]">
                              {exp.role}
                            </h4>
                            <p className="mt-0.5 text-[13.5px] font-normal text-[#1E293B]">
                              {exp.company}
                              {exp.employmentType ? ` · ${exp.employmentType}` : ''}
                            </p>
                          </div>
                          {isCurrent && (
                            <span className="shrink-0 rounded-md bg-[#E2E8F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]">
                              Present
                            </span>
                          )}
                        </div>

                        {(periodText || durationLabel) && (
                          <p className="mt-0.5 text-[12.5px] text-[#64748B] tabular-nums">
                            {periodText}
                            {periodText && durationLabel ? ` · ${durationLabel}` : durationLabel || ''}
                          </p>
                        )}

                        {exp.location && (
                          <p className="mt-0.5 text-[12.5px] text-[#64748B]">
                            {exp.location}
                          </p>
                        )}

                        {desc && (
                          <p className="mt-2.5 text-[13.5px] leading-[1.5] text-[#334155]">
                            {shouldClampDesc && !isDescExpanded ? (
                              <>
                                {desc.slice(0, 165).trimEnd()}…{' '}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedExpIds((prev) => {
                                      const next = new Set(prev);
                                      next.add(exp.id);
                                      return next;
                                    })
                                  }
                                  className="font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                                >
                                  more
                                </button>
                              </>
                            ) : (
                              <>
                                {desc}
                                {shouldClampDesc && (
                                  <>
                                    {' '}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedExpIds((prev) => {
                                          const next = new Set(prev);
                                          next.delete(exp.id);
                                          return next;
                                        })
                                      }
                                      className="font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                                    >
                                      less
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </p>
                        )}

                        {skillsList.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (skillsList.length <= 2) return;
                              setExpandedExpSkillIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(exp.id)) next.delete(exp.id);
                                else next.add(exp.id);
                                return next;
                              });
                            }}
                            className={`mt-2.5 flex items-center gap-1.5 text-left text-[12.5px] font-semibold text-[#0F172A] ${
                              skillsList.length > 2
                                ? 'hover:text-[#2563EB] cursor-pointer'
                                : 'cursor-default'
                            }`}
                          >
                            <Gem size={13} className="shrink-0 text-[#475569]" />
                            <span>
                              {visibleSkills.join(', ')}
                              {hiddenSkillsCount > 0
                                ? ` and +${hiddenSkillsCount} skill${hiddenSkillsCount === 1 ? '' : 's'}`
                                : ''}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Certificates (under Experience, issuer logo left, count top right, no Verified text) */}
          <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Certificates
              </h3>
              <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[12px] font-semibold text-[#0F172A] tabular-nums">
                {profile.certificates.length}
              </span>
            </div>
            {profile.certificates.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#6B7280]">
                No certificates added yet.
              </p>
            ) : (
              <div
                className={`mt-3 space-y-2.5 ${
                  profile.certificates.length > 3
                    ? 'max-h-[246px] overflow-y-auto pr-1.5'
                    : ''
                }`}
              >
                {profile.certificates.map((cert) => (
                  <div
                    key={cert.id}
                    className="flex items-center justify-between gap-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#CBD5E1] bg-[#F1F5F9] font-display text-[12px] font-semibold text-[#0F172A]">
                        {getOrgInitials(cert.issuer)}
                      </div>
                      <div className="min-w-0 truncate text-[14px] font-semibold text-[#1F2937]">
                        {cert.title}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="inline-flex items-center rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4B5563] tabular-nums whitespace-nowrap">
                        {cert.issuer} {cert.date}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Projects (under Certificates, count top right) */}
          <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Projects
              </h3>
              <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[12px] font-semibold text-[#0F172A] tabular-nums">
                {projects.length}
              </span>
            </div>
            {projects.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#6B7280]">
                No projects added yet.
              </p>
            ) : (
              <div
                className={`mt-3 grid grid-cols-1 gap-3 md:grid-cols-3 ${
                  projects.length > 6
                    ? 'max-h-[380px] overflow-y-auto pr-1.5'
                    : ''
                }`}
              >
                {projects.map((project) => (
                  <div
                    key={project.id}
                    className="flex flex-col justify-between rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-display text-[13px] font-semibold leading-snug text-[#1F2937]">
                          {project.title}
                        </h4>
                        <span className="shrink-0 text-[11px] font-medium text-[#6B7280] tabular-nums">
                          {project.period}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[12px] leading-[1.45] text-[#4B5563]">
                        {project.summary}
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {project.stack.map((tech) => (
                        <span
                          key={tech}
                          className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A]"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5. Skills (under Projects, total count on top right, names only on chips) */}
          <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Skills
              </h3>
              <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[12px] font-semibold text-[#0F172A] tabular-nums">
                {profile.skills.length}
              </span>
            </div>
            {profile.skills.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#64748B]">
                No skills added yet.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {profile.skills.map((skill) => (
                  <span
                    key={skill.name}
                    title={
                      skill.learnedVerified
                        ? `Learned Verified${skill.verifiedBy ? ` by ${skill.verifiedBy}` : ''}`
                        : undefined
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium whitespace-nowrap ${
                      skill.learnedVerified
                        ? 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                        : 'bg-[#F1F5F9] text-[#0F172A]'
                    }`}
                  >
                    <span>{skill.name}</span>
                    {skill.learnedVerified && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#15803D]">
                        <BadgeCheck size={11} />
                        <span>Learned Verified</span>
                      </span>
                    )}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* 6. Education */}
          <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Education
              </h3>
              <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[12px] font-semibold text-[#0F172A] tabular-nums">
                {(profile.education ?? []).length}
              </span>
            </div>
            {(profile.education ?? []).length === 0 ? (
              <p className="mt-3 text-[13px] text-[#64748B]">
                No education details added yet.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {(profile.education ?? []).map((edu) => (
                  <div
                    key={edu.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div>
                      <div className="text-[14px] font-semibold text-[#0F172A]">
                        {edu.degree}
                      </div>
                      <div className="text-[12.5px] text-[#475569]">
                        {edu.institution}
                      </div>
                    </div>
                    <span className="text-[12px] font-medium text-[#64748B] tabular-nums">
                      {edu.period}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 7. Portfolio Links */}
          <section
            ref={portfolioSectionRef}
            className="rounded-[14px] border border-[#E2E8F0] bg-white p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Portfolio & Links
              </h3>
              <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[12px] font-semibold text-[#0F172A] tabular-nums">
                {(profile.portfolioLinks ?? []).length}
              </span>
            </div>
            {(profile.portfolioLinks ?? []).length === 0 ? (
              <p className="mt-3 text-[13px] text-[#64748B]">
                No portfolio links added yet. Use Edit Profile to share your website, GitHub, or case studies.
              </p>
            ) : (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {(profile.portfolioLinks ?? [])
                  .filter((lnk) => /^https?:\/\//i.test(lnk.url))
                  .map((lnk) => (
                    <a
                      key={lnk.id}
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[13px] font-medium text-[#1E3A8A] hover:border-[#94A3B8] hover:bg-white"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Link2 size={14} className="shrink-0" />
                        <span className="truncate">{lnk.label}</span>
                      </span>
                      <span className="text-[11px] text-[#64748B] shrink-0">
                        Open
                      </span>
                    </a>
                  ))}
              </div>
            )}
          </section>

          {/* 8. Activity */}
          {(() => {
            const commentSourcePosts = allPosts.length > 0 ? allPosts : recentPosts;
            const userComments = commentSourcePosts.flatMap((p) =>
              p.comments
                .filter(
                  (c) =>
                    (c.authorId && c.authorId === profile.id) ||
                    c.authorName.trim().toLowerCase() ===
                      profile.fullName.trim().toLowerCase()
                )
                .map((c) => ({
                  id: `${p.id}-${c.id}`,
                  postId: p.id,
                  postBody: p.body,
                  postAuthor: p.authorName,
                  text: c.text,
                  dateLabel: c.timeAgo || 'Recent',
                }))
            );
            const imagePosts = recentPosts.filter(
              (p) => p.media?.type === 'image' && Boolean(p.media.url)
            );
            const shownPosts = activityTab === 'images' ? imagePosts : recentPosts;
            const safeProfileAvatar = getSafeImageUrl(profile.avatarUrl);
            const profileRoleLine = (profile.headline || '').trim();

            const scrollActivity = (direction: 'left' | 'right') => {
              const el = activityScrollRef.current;
              if (!el) return;
              el.scrollBy({
                left: direction === 'right' ? 330 : -330,
                behavior: 'smooth',
              });
            };

            const activityTabs: {id: 'posts' | 'comments' | 'images'; label: string}[] = [
              {id: 'posts', label: 'Posts'},
              {id: 'comments', label: 'Comments'},
              {id: 'images', label: 'Images'},
            ];

            const activeItemCount =
              activityTab === 'comments' ? userComments.length : shownPosts.length;

            return (
              <section
                ref={activitySectionRef}
                className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
              >
                <div className="p-5 pb-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                        Activity
                      </h3>
                      <p className="mt-0.5 text-[13px] font-semibold text-[#2563EB] tabular-nums">
                        {formatCompactCount(profile.supportersCount ?? 0)} supporter
                        {(profile.supportersCount ?? 0) === 1 ? '' : 's'}
                      </p>
                    </div>
                    {isOwnProfile && (
                      <div className="flex items-center gap-2">
                        {onCreatePost && (
                          <button
                            type="button"
                            onClick={onCreatePost}
                            className="inline-flex h-8 items-center rounded-full border border-[#2563EB] bg-white px-3.5 text-[12.5px] font-semibold text-[#2563EB] transition-colors hover:bg-[#EFF6FF] cursor-pointer"
                          >
                            Create a post
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onEditProfile}
                          aria-label="Edit profile activity"
                          title="Edit profile"
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Filter pills */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {activityTabs.map((tab) => {
                      const active = activityTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActivityTab(tab.id)}
                          className={`inline-flex h-8 items-center rounded-full border px-3.5 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'border-[#059669] bg-[#059669] text-white'
                              : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Content Area */}
                  {activityTab === 'comments' ? (
                    userComments.length === 0 ? (
                      <p className="mt-4 text-[13px] text-[#64748B]">
                        Comments posted by {profile.firstName || 'this member'} will appear here.
                      </p>
                    ) : (
                      <div
                        className={`mt-4 ${
                          activityShowAll
                            ? 'grid grid-cols-1 gap-3.5 sm:grid-cols-2'
                            : 'flex gap-3.5 overflow-x-auto pb-1 scroll-smooth'
                        }`}
                      >
                        {userComments.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onOpenPost?.(item.postId)}
                            className={`flex flex-col rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-left transition-colors hover:border-[#CBD5E1] hover:bg-white cursor-pointer ${
                              activityShowAll
                                ? 'w-full'
                                : 'w-[280px] shrink-0 sm:w-[300px]'
                            }`}
                          >
                            <span className="text-[11px] font-medium text-[#64748B]">
                              Commented on {item.postAuthor}&rsquo;s post · {item.dateLabel}
                            </span>
                            <p className="mt-1.5 line-clamp-3 text-[13px] font-medium text-[#0F172A]">
                              &ldquo;{item.text}&rdquo;
                            </p>
                            {item.postBody && (
                              <p className="mt-2 line-clamp-1 border-t border-[#E2E8F0] pt-2 text-[11.5px] text-[#64748B]">
                                {item.postBody}
                              </p>
                            )}
                          </button>
                        ))}
                      </div>
                    )
                  ) : shownPosts.length === 0 ? (
                    <p className="mt-4 text-[13px] text-[#64748B]">
                      {activityTab === 'images'
                        ? `Posts with images by ${profile.firstName || 'this member'} will appear here.`
                        : `Recent posts shared by ${profile.firstName || 'this member'} will appear here.`}
                    </p>
                  ) : (
                    <div className="relative mt-4">
                      {!activityShowAll && shownPosts.length > 2 && (
                        <>
                          <button
                            type="button"
                            onClick={() => scrollActivity('left')}
                            aria-label="Scroll activity left"
                            className="hidden sm:flex absolute left-1.5 top-1/2 z-10 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/95 text-[#0F172A] shadow-md transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <ChevronLeft size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={() => scrollActivity('right')}
                            aria-label="Scroll activity right"
                            className="hidden sm:flex absolute right-1.5 top-1/2 z-10 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/95 text-[#0F172A] shadow-md transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <ChevronRight size={18} />
                          </button>
                        </>
                      )}

                      <div
                        ref={activityScrollRef}
                        className={
                          activityShowAll
                            ? 'grid grid-cols-1 gap-3.5 sm:grid-cols-2'
                            : 'flex gap-3.5 overflow-x-auto pb-1 scroll-smooth'
                        }
                      >
                        {shownPosts.map((post) => {
                          const postMediaUrl = getSafeImageUrl(post.media?.url);
                          const truncated = post.body.length > 96;
                          return (
                            <article
                              key={post.id}
                              className={`flex flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white ${
                                activityShowAll
                                  ? 'w-full'
                                  : 'w-[285px] shrink-0 sm:w-[316px]'
                              }`}
                            >
                              {/* Card header */}
                              <div className="flex items-start justify-between gap-2 px-3.5 pt-3.5">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#CBD5E1] text-[12px] font-semibold text-[#0F172A]">
                                    {safeProfileAvatar ? (
                                      <img
                                        src={safeProfileAvatar}
                                        alt={profile.fullName}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      profile.initials
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate text-[13.5px] font-bold leading-tight text-[#0F172A]">
                                      {post.authorName}
                                    </p>
                                    <p className="mt-0.5 truncate text-[11.5px] text-[#64748B]">
                                      {post.dateLabel || 'Recent'}
                                      {profileRoleLine ? ` · ${profileRoleLine}` : ` · ${post.tag}`}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {/* Post body snippet */}
                              {post.body && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPost?.(post.id)}
                                  className="px-3.5 pt-2.5 pb-2.5 text-left text-[13px] leading-[1.45] text-[#1E293B] cursor-pointer"
                                >
                                  <span className="line-clamp-2 font-medium">
                                    {truncated ? `${post.body.slice(0, 96).trimEnd()}… ` : post.body}
                                    {truncated && (
                                      <span className="font-normal text-[#64748B] hover:text-[#0F172A]">
                                        more
                                      </span>
                                    )}
                                  </span>
                                </button>
                              )}

                              {/* Post media */}
                              {postMediaUrl && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPost?.(post.id)}
                                  className="relative mt-auto block w-full overflow-hidden bg-[#0F172A] cursor-pointer"
                                >
                                  {post.media?.type === 'image' ? (
                                    <img
                                      src={postMediaUrl}
                                      alt={post.media.name || 'Post attachment'}
                                      className="block h-[185px] w-full object-cover transition-transform duration-200 hover:scale-[1.02]"
                                    />
                                  ) : (
                                    <div className="relative h-[185px] w-full bg-black">
                                      <video
                                        src={postMediaUrl}
                                        muted
                                        playsInline
                                        preload="metadata"
                                        className="pointer-events-none block h-full w-full object-cover"
                                      />
                                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                                        <Play size={10} fill="currentColor" />
                                        <span>Video</span>
                                      </span>
                                    </div>
                                  )}
                                </button>
                              )}

                              {/* Action row (plain Like, Comment, Repost, Share to Vent) */}
                              <div className="mt-auto flex items-center gap-3 px-3 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => onToggleLike?.(post.id)}
                                  aria-label={post.likedByMe ? 'Unlike post' : 'Like post'}
                                  className={`inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium tabular-nums transition-colors cursor-pointer ${
                                    post.likedByMe
                                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                                      : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                                  }`}
                                >
                                  <ThumbsUp
                                    size={15}
                                    strokeWidth={1.85}
                                    fill={post.likedByMe ? 'currentColor' : 'none'}
                                  />
                                  {post.likes > 0 && (
                                    <span>{formatCompactCount(post.likes)}</span>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onOpenPost?.(post.id)}
                                  aria-label="Comment on post"
                                  className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium text-[#475569] tabular-nums transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                                >
                                  <MessageCircle size={15} strokeWidth={1.85} />
                                  {post.commentsCount > 0 && (
                                    <span>{formatCompactCount(post.commentsCount)}</span>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onToggleRepost?.(post.id)}
                                  aria-label={post.sharedByMe ? 'Undo repost' : 'Repost'}
                                  className={`inline-flex h-7 items-center rounded-md px-1.5 transition-colors cursor-pointer ${
                                    post.sharedByMe
                                      ? 'text-[#2563EB]'
                                      : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                                  }`}
                                >
                                  <Repeat2 size={16} strokeWidth={1.85} />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onShareToVent?.(post)}
                                  aria-label="Share post to Vent chat"
                                  className="inline-flex h-7 items-center rounded-md px-1.5 text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                                >
                                  <Send size={14} strokeWidth={1.85} />
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {activeItemCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setActivityShowAll((prev) => !prev)}
                    className="flex w-full items-center justify-center gap-1.5 border-t border-[#E2E8F0] py-3 text-[13px] font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
                  >
                    <span>{activityShowAll ? 'Show carousel' : 'Show all'}</span>
                    <ArrowRight size={14} />
                  </button>
                )}
              </section>
            );
          })()}
        </div>
      </article>

      <ImageLightbox
        src={lightboxImage?.src}
        alt={lightboxImage?.alt ?? ''}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
