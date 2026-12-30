import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  IdCard,
  Link2,
  MapPin,
  MessageCircle,
  Pencil,
  Trash2,
  User,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {SupporterRelationshipStatus, UserProfile} from '../types';
import {formatCompactCount} from '../utils/formatCount';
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
}) => {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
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
          className="inline-flex h-[36px] items-center gap-2 rounded-[10px] border border-[#E7E6EB] bg-white px-3.5 text-[13px] font-semibold text-[#4C1D95] transition-colors hover:bg-[#EDE9FE] cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>Back</span>
        </button>
      )}

      {/* Full E-Passport Styled Profile Document */}
      <article
        aria-label="Profile E-Passport"
        className="overflow-hidden rounded-[20px] border border-[#DDD6FE] bg-[#F8F7FC]"
        style={{boxShadow: 'var(--shadow-card)'}}
      >
        {/* Top Banner (Custom Image or Guilloché Security Wave) */}
        <div
          className={`relative w-full overflow-hidden border-b border-[#DDD6FE] bg-[#EDE9FE] px-6 pt-4 ${
            profile.bannerUrl ? 'h-[144px] sm:h-[172px]' : 'h-[108px]'
          }`}
        >
          {profile.bannerUrl ? (
            <img
              src={profile.bannerUrl}
              alt={`${profile.fullName} banner`}
              decoding="sync"
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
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
                stroke="#C4B5FD"
                strokeWidth="1.3"
              />
              <path
                d="M0 60 Q160 34 320 60 T640 60 T800 60"
                stroke="#C4B5FD"
                strokeWidth="1.15"
              />
              <path
                d="M0 82 Q160 56 320 82 T640 82 T800 82"
                stroke="#DDD6FE"
                strokeWidth="1"
              />
              <circle
                cx="700"
                cy="56"
                r="42"
                stroke="#C4B5FD"
                strokeWidth="1.1"
                strokeDasharray="4 3"
              />
              <circle cx="700" cy="56" r="27" stroke="#C4B5FD" strokeWidth="1" />
            </svg>
          )}

          {/* Top-right banner controls */}
          <div className="relative z-10 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onVerifyPassport}
              title="Verification link"
              aria-label="Verification link"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#DDD6FE] bg-white text-[#4C1D95] transition-colors hover:bg-[#F6F5FA] cursor-pointer"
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
                  className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#DDD6FE] bg-white text-[#4C1D95] transition-colors hover:bg-[#F6F5FA] cursor-pointer"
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
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] bg-[#6D28D9] text-white transition-colors hover:bg-[#5B21B6] cursor-pointer"
              >
                <Pencil size={15} />
              </button>
            ) : effectiveSupporterStatus === 'pending_received' &&
              onRespondSupporter ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onRespondSupporter('accept')}
                  className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] bg-[#6D28D9] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#5B21B6] cursor-pointer whitespace-nowrap"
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
                      ? 'border border-[#DDD6FE] bg-white text-[#4C1D95] hover:bg-[#FEE2E2] hover:text-[#DC2626]'
                      : effectiveSupporterStatus === 'pending_sent'
                        ? 'border border-[#E7E6EB] bg-white text-[#4B5563] hover:bg-[#FEE2E2] hover:text-[#DC2626]'
                        : 'bg-[#6D28D9] text-white hover:bg-[#5B21B6]'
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
                  className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#DDD6FE] bg-white text-[#4C1D95] transition-colors hover:bg-[#EDE9FE] cursor-pointer"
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
            <div className="flex h-[80px] w-[80px] items-center justify-center overflow-hidden rounded-full border-4 border-[#F8F7FC] bg-[#C4B5FD] font-display text-[26px] font-semibold text-[#4C1D95]">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                profile.initials
              )}
            </div>
            <span
              title={badgeMeta.meaning}
              aria-label={badgeMeta.meaning}
              className={`absolute right-0 bottom-0 h-[24px] w-[24px] rounded-full border-[4px] border-[#F8F7FC] ${badgeMeta.dotClass}`}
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
                className="h-[32px] rounded-[8px] border border-[#E7E6EB] bg-white px-3 text-[12px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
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
            <div className="rounded-[12px] border border-[#E7E6EB] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <User size={12} className="text-[#6D28D9]" />
                <span>PASSPORT HOLDER</span>
              </div>
              <p className="mt-1 font-display text-[16px] font-semibold text-[#1F2937]">
                {profile.fullName}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#E7E6EB] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <IdCard size={12} className="text-[#6D28D9]" />
                <span>PASSPORT NO.</span>
              </div>
              <p className="mt-1 font-display text-[15px] font-semibold tracking-[0.08em] text-[#1F2937] tabular-nums">
                {isVerified && profile.passportId
                  ? profile.passportId
                  : 'Not activated'}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#E7E6EB] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <MapPin size={12} className="text-[#6D28D9]" />
                <span>ISSUED IN</span>
              </div>
              <p className="mt-1 font-display text-[14px] font-medium text-[#1F2937]">
                {profile.location || 'Not specified'}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#E7E6EB] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <Users size={12} className="text-[#6D28D9]" />
                <span>SUPPORTERS</span>
              </div>
              <p className="mt-1 font-display text-[14px] font-medium text-[#1F2937]">
                {supporterLabel}
              </p>
            </div>
          </div>

          {/* Role Line inside Passport */}
          <div className="rounded-[12px] border border-[#E7E6EB] bg-white px-4 py-3">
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
          <section className="rounded-[14px] border border-[#E7E6EB] bg-white p-5">
            <h3 className="font-display text-[15px] font-semibold text-[#4C1D95]">
              Introduction
            </h3>
            <p className="mt-2.5 text-[14px] leading-[1.55] text-[#1F2937]">
              {profile.about || 'No introduction added yet.'}
            </p>
          </section>

          {/* 2. Experience (directly under Introduction; scrolls when > 3 items) */}
          <section className="rounded-[14px] border border-[#E7E6EB] bg-white p-5">
            <h3 className="font-display text-[15px] font-semibold text-[#4C1D95]">
              Experience
            </h3>
            {profile.experience.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#6B7280]">
                No experience added yet.
              </p>
            ) : (
              <div
                className={`mt-3 space-y-2.5 ${
                  profile.experience.length > 3
                    ? 'max-h-[246px] overflow-y-auto pr-1.5'
                    : ''
                }`}
              >
                {profile.experience.map((exp, idx) => {
                  const isCurrent =
                    idx === 0 || exp.period.toLowerCase().includes('present');
                  return (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between gap-3 rounded-[12px] border border-[#E7E6EB] bg-[#F6F5FA] p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border font-display text-[12px] font-semibold ${
                            isCurrent
                              ? 'border-[#C4B5FD] bg-[#EDE9FE] text-[#4C1D95]'
                              : 'border-[#E7E6EB] bg-white text-[#4B5563]'
                          }`}
                        >
                          {getOrgInitials(exp.company)}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-[14px] font-semibold text-[#1F2937]">
                            {exp.role}
                          </div>
                          <div className="mt-0.5 truncate text-[12px] font-medium text-[#4C1D95]">
                            {exp.company}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <span className="inline-flex items-center gap-1 rounded-[8px] border border-[#E7E6EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4B5563] tabular-nums whitespace-nowrap">
                          <Calendar size={11} className="text-[#6D28D9]" />
                          <span>{exp.period}</span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Certificates (under Experience, issuer logo left, count top right, no Verified text) */}
          <section className="rounded-[14px] border border-[#E7E6EB] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[15px] font-semibold text-[#4C1D95]">
                Certificates
              </h3>
              <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[12px] font-semibold text-[#4C1D95] tabular-nums">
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
                    className="flex items-center justify-between gap-3 rounded-[12px] border border-[#E7E6EB] bg-[#F6F5FA] p-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#C4B5FD] bg-[#EDE9FE] font-display text-[12px] font-semibold text-[#4C1D95]">
                        {getOrgInitials(cert.issuer)}
                      </div>
                      <div className="min-w-0 truncate text-[14px] font-semibold text-[#1F2937]">
                        {cert.title}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="inline-flex items-center rounded-[8px] border border-[#E7E6EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4B5563] tabular-nums whitespace-nowrap">
                        {cert.issuer} {cert.date}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Projects (under Certificates, count top right) */}
          <section className="rounded-[14px] border border-[#E7E6EB] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[15px] font-semibold text-[#4C1D95]">
                Projects
              </h3>
              <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[12px] font-semibold text-[#4C1D95] tabular-nums">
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
                    className="flex flex-col justify-between rounded-[12px] border border-[#E7E6EB] bg-[#F6F5FA] p-4"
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
                          className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#4C1D95]"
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
          <section className="rounded-[14px] border border-[#E7E6EB] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[15px] font-semibold text-[#4C1D95]">
                Skills
              </h3>
              <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[12px] font-semibold text-[#4C1D95] tabular-nums">
                {profile.skills.length}
              </span>
            </div>
            {profile.skills.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#6B7280]">
                No skills added yet.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {profile.skills.map((skill) => (
                  <span
                    key={skill.name}
                    className="rounded-full bg-[#EDE9FE] px-3.5 py-1.5 text-[12px] font-semibold text-[#4C1D95] whitespace-nowrap"
                  >
                    {skill.name}
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>
      </article>
    </div>
  );
};
