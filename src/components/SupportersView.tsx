import React, {useEffect, useState} from 'react';
import {Check, Clock, MapPin, MessageCircle, UserCog, UserMinus, UserPlus, X} from 'lucide-react';
import type {SupporterFilter, SupporterItem} from '../types';
import {getStatusCircleMeta} from '../utils/profileBadge';
import {
  AccountBadges,
  type AccountBadgeEditorConfig,
} from './AccountBadge';
import {formatNotificationCount} from '../utils/formatCount';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {ImageLightbox} from './ImageLightbox';

interface SupportersViewProps {
  supporters: SupporterItem[];
  filter: SupporterFilter;
  isOwner?: boolean;
  isActualOwner?: boolean;
  isAdmin?: boolean;
  currentUserId?: string;
  onFilterChange: (filter: SupporterFilter) => void;
  onToggleSupporter: (supporterId: string) => void;
  onRespondSupporter: (
    senderId: string,
    action: 'accept' | 'decline'
  ) => void;
  onOpenUserProfile: (name: string) => void;
  onOpenVentChat?: (person: SupporterItem) => void;
  onAdminManageSupporters?: (person: SupporterItem) => void;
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
}

const SUPPORTER_FILTERS: SupporterFilter[] = [
  'All',
  'My supporters',
  'Pending',
  'Sent',
];

function resolveRelationship(person: SupporterItem) {
  if (person.relationshipStatus) return person.relationshipStatus;
  return person.isSupporter ? 'accepted' : 'none';
}

export const SupportersView: React.FC<SupportersViewProps> = ({
  supporters,
  filter,
  isOwner = false,
  isActualOwner = false,
  isAdmin = false,
  currentUserId,
  onFilterChange,
  onToggleSupporter,
  onRespondSupporter,
  onOpenUserProfile,
  onOpenVentChat,
  onAdminManageSupporters,
  onAdminUpdateBadges,
  updatingBadges = false,
}) => {
  const [visibleLimit, setVisibleLimit] = useState(12);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
    caption: string;
  } | null>(null);

  useEffect(() => {
    setVisibleLimit(12);
  }, [filter]);

  const pendingIncomingCount = supporters.filter(
    (s) => resolveRelationship(s) === 'pending_received'
  ).length;
  const sentOutgoingCount = supporters.filter(
    (s) => resolveRelationship(s) === 'pending_sent'
  ).length;

  const filteredSupporters =
    filter === 'My supporters'
      ? supporters.filter(
          (person) => resolveRelationship(person) === 'accepted'
        )
      : filter === 'Pending'
        ? supporters.filter(
            (person) => resolveRelationship(person) === 'pending_received'
          )
        : filter === 'Sent'
          ? supporters.filter(
              (person) => resolveRelationship(person) === 'pending_sent'
            )
          : (() => {
                const pendingIncoming = supporters.filter(
                  (p) => resolveRelationship(p) === 'pending_received'
                );
                const notAdded = supporters.filter(
                  (p) => resolveRelationship(p) === 'none'
                );
                const sent = supporters.filter(
                  (p) => resolveRelationship(p) === 'pending_sent'
                );
                const added = supporters.filter(
                  (p) => resolveRelationship(p) === 'accepted'
                );
                return [...pendingIncoming, ...notAdded, ...sent, ...added];
              })();

  const visibleSupporters = filteredSupporters.slice(0, visibleLimit);
  const hasMore = filteredSupporters.length > visibleLimit;

  const renderCard = (person: SupporterItem) => {
    const badgeMeta = getStatusCircleMeta(person.badge, person.isOnline);
    const status = resolveRelationship(person);

    return (
      <article
        key={person.id}
        className="flex flex-col justify-between overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white transition-colors duration-150 hover:border-[#CBD5E1]"
        style={{boxShadow: 'var(--shadow-card)'}}
      >
        <div>
          {/* Banner (Custom Image or Subtle Lavender Guilloché Accent) */}
          <div className="relative h-[74px] overflow-hidden border-b border-[#E2E8F0] bg-[#F1F5F9]">
            {getSafeImageUrl(person.bannerUrl) ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxImage({
                    src: getSafeImageUrl(person.bannerUrl)!,
                    alt: `${person.name} banner`,
                    caption: `${person.name} — Banner`,
                  });
                }}
                title="View full banner"
                aria-label={`View ${person.name} banner`}
                className="absolute inset-0 h-full w-full cursor-zoom-in"
              >
                <img
                  src={getSafeImageUrl(person.bannerUrl)!}
                  alt={`${person.name} banner`}
                  decoding="sync"
                  className="h-full w-full object-cover object-center transition-transform duration-300 hover:scale-[1.03]"
                />
              </button>
            ) : (
              <svg
                aria-hidden="true"
                viewBox="0 0 300 60"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-65"
                fill="none"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 24 Q75 6 150 24 T300 24"
                  stroke="#CBD5E1"
                  strokeWidth="1.2"
                />
                <path
                  d="M0 42 Q75 24 150 42 T300 42"
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
              </svg>
            )}
          </div>

          {/* Overlapping Avatar + Half-on-Banner Action Row */}
          <div className="relative z-10 -mt-7 flex items-center justify-between gap-2 px-5">
            <div className="relative inline-flex shrink-0">
              {getSafeImageUrl(person.avatarUrl) ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxImage({
                      src: getSafeImageUrl(person.avatarUrl)!,
                      alt: person.name,
                      caption: person.name,
                    });
                  }}
                  title="View profile picture"
                  aria-label={`View ${person.name} profile picture`}
                  className="flex h-[56px] w-[56px] items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-[#CBD5E1] shadow-sm transition-transform duration-150 hover:scale-[1.03] cursor-zoom-in"
                >
                  <img
                    src={getSafeImageUrl(person.avatarUrl)!}
                    alt={person.name}
                    decoding="sync"
                    className="h-full w-full object-cover"
                  />
                </button>
              ) : (
                <div className="flex h-[56px] w-[56px] items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-[#CBD5E1] font-display text-[17px] font-semibold text-[#0F172A] shadow-sm">
                  {person.initials}
                </div>
              )}
              <span
                title={badgeMeta.meaning}
                aria-label={badgeMeta.meaning}
                className={`absolute -right-0.5 -bottom-0.5 h-[18px] w-[18px] rounded-full border-[3px] border-white ${badgeMeta.dotClass}`}
              />
            </div>

            <div className="flex items-center gap-1.5">
              {isAdmin && onAdminManageSupporters && (
                <button
                  type="button"
                  onClick={() => onAdminManageSupporters(person)}
                  aria-label={`Manage supporters for ${person.name}`}
                  title="Manage user's supporters"
                  className="inline-flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[10px] border-[2.5px] border-white bg-white text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <UserCog size={14} />
                </button>
              )}

              {status === 'pending_received' ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRespondSupporter(person.id, 'accept')}
                    className="inline-flex h-[34px] shrink-0 items-center gap-1 rounded-[10px] border-[2.5px] border-white bg-[#0F172A] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                  >
                    <Check size={13} />
                    <span>Accept</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondSupporter(person.id, 'decline')}
                    aria-label={`Decline request from ${person.name}`}
                    title="Decline request"
                    className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] border-[2.5px] border-white bg-[#FEE2E2] text-[#DC2626] transition-colors hover:bg-[#FECACA] cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : status === 'pending_sent' ? (
                <button
                  type="button"
                  onClick={() => onToggleSupporter(person.id)}
                  title="Cancel sent supporter request"
                  className="inline-flex h-[36px] shrink-0 items-center gap-1.5 rounded-[10px] border-[2.5px] border-white bg-[#F3F4F6] px-3.5 text-[12px] font-semibold text-[#4B5563] transition-colors hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer whitespace-nowrap"
                >
                  <Clock size={13} />
                  <span>Cancel request</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  {status === 'accepted' && onOpenVentChat && (
                    <button
                      type="button"
                      onClick={() => onOpenVentChat(person)}
                      aria-label={`Message ${person.name} in Vent`}
                      title={`Message ${person.name} in Vent`}
                      className="inline-flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#4B5563] transition-colors hover:bg-[#F8FAFC] hover:text-[#1F2937] cursor-pointer"
                    >
                      <MessageCircle size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleSupporter(person.id)}
                    className={`inline-flex h-[36px] shrink-0 items-center gap-1.5 rounded-[10px] border-[2.5px] border-white px-3.5 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      status === 'accepted'
                        ? 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#FEE2E2] hover:text-[#DC2626]'
                        : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                    }`}
                  >
                    {status === 'accepted' ? (
                      <>
                        <UserMinus size={14} />
                        <span>Remove</span>
                      </>
                    ) : (
                      <>
                        <UserPlus size={14} />
                        <span>Add</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Full-width Name, Role & Location Metadata */}
          <div className="px-5 pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenUserProfile(person.name)}
                  className="block min-w-0 truncate text-left font-display text-[16px] font-semibold text-[#1F2937] transition-colors hover:text-[#0F172A] cursor-pointer"
                >
                  {person.name}
                </button>
                <AccountBadges
                  isOwner={Boolean(person.isOwner)}
                  isManager={Boolean(person.isManager)}
                  isInstructor={Boolean(person.isInstructor)}
                  isVerified={Boolean(person.isVerified)}
                  passportType={person.passportType}
                  hasSilverPassport={person.hasSilverPassport}
                  hasGoldenPassport={person.hasGoldenPassport}
                  size="xs"
                  editable={
                    onAdminUpdateBadges &&
                    (isActualOwner || ((isOwner || isAdmin) && !person.isOwner))
                      ? ({
                          canEditOwner: Boolean(isActualOwner),
                          canEditManager: isOwner,
                          canEditAdmin: isOwner,
                          canEditInstructor: isOwner,
                          canEditVerified:
                            Boolean(isActualOwner) ||
                            ((isOwner || isAdmin) && !person.isOwner),
                          disableOwnerRemoval: Boolean(
                            currentUserId &&
                              person.id === currentUserId &&
                              person.isOwner
                          ),
                          disableManagerRemoval: Boolean(
                            currentUserId &&
                              person.id === currentUserId &&
                              !isActualOwner &&
                              person.isManager
                          ),
                          loading: updatingBadges,
                          onToggleBadge: (badge) => {
                            const hasSilver = Boolean(
                              person.hasSilverPassport ??
                                (person.passportType === 'both' ||
                                  person.passportType === 'talent' ||
                                  (!person.passportType && person.isVerified))
                            );
                            const hasGolden = Boolean(
                              person.hasGoldenPassport ??
                                (person.passportType === 'both' ||
                                  person.passportType === 'employer')
                            );
                            if (badge === 'owner') {
                              return onAdminUpdateBadges(person.id, {
                                isOwner: !person.isOwner,
                              });
                            }
                            if (badge === 'manager') {
                              return onAdminUpdateBadges(person.id, {
                                isManager: !person.isManager,
                              });
                            }
                            if (badge === 'admin') {
                              return onAdminUpdateBadges(person.id, {
                                isAdmin: !person.isAdmin,
                              });
                            }
                            if (badge === 'instructor') {
                              return onAdminUpdateBadges(person.id, {
                                isInstructor: !person.isInstructor,
                              });
                            }
                            if (badge === 'employer') {
                              return onAdminUpdateBadges(person.id, {
                                hasGoldenPassport: !hasGolden,
                              });
                            }
                            if (badge === 'talent') {
                              return onAdminUpdateBadges(person.id, {
                                hasSilverPassport: !hasSilver,
                              });
                            }
                            return onAdminUpdateBadges(person.id, {
                              hasSilverPassport: !hasSilver,
                            });
                          },
                        } satisfies AccountBadgeEditorConfig)
                      : undefined
                  }
                />
              </div>
              {status === 'pending_received' && (
                <span className="shrink-0 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                  Requested you
                </span>
              )}
              {status === 'pending_sent' && (
                <span className="shrink-0 rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-semibold text-[#4B5563]">
                  Sent
                </span>
              )}
            </div>
            {person.role &&
              person.role.trim().toLowerCase() !== 'kevord member' &&
              person.role.trim().toLowerCase() !== 'axion member' && (
                <p className="mt-0.5 line-clamp-1 text-[13px] text-[#4B5563]">
                  {person.role}
                </p>
              )}

            <div className="mt-2.5 flex items-center gap-2 text-[12px] text-[#6B7280] whitespace-nowrap">
              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                <MapPin size={12} className="shrink-0 text-[#0F172A]" />
                <span className="truncate">{person.location}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 tabular-nums">
                {person.mutualCount} mutual
              </span>
            </div>
          </div>
        </div>

        {/* Clean Skills Footer with Full-Width Divider */}
        <div className="mt-3 border-t border-[#E2E8F0] px-5 pt-3 pb-4">
          {person.skills.length === 0 ? (
            <span className="text-[11px] text-[#6B7280]">
              No skills listed yet
            </span>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {person.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#4B5563] whitespace-nowrap"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>
      </article>
    );
  };

  const emptyMessage =
    filter === 'My supporters'
      ? 'No supporters added yet.'
      : filter === 'Pending'
        ? 'No pending supporter requests from other users.'
        : filter === 'Sent'
          ? 'No outgoing supporter requests awaiting acceptance.'
          : 'No other members have joined yet.';

  return (
    <div className="space-y-5">
      {/* Filter Row */}
      <div className="flex flex-wrap items-center gap-2">
        {SUPPORTER_FILTERS.map((tab) => {
          const active = filter === tab;
          const badgeCount =
            tab === 'Pending'
              ? pendingIncomingCount
              : tab === 'Sent'
                ? sentOutgoingCount
                : 0;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onFilterChange(tab)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
              }`}
            >
              <span>{tab}</span>
              {badgeCount > 0 && (
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[#0F172A] text-white'
                  }`}
                >
                  {formatNotificationCount(badgeCount, 999)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {visibleSupporters.length === 0 ? (
        <div
          className="rounded-[16px] border border-[#E2E8F0] bg-white p-8 text-center text-[13px] text-[#6B7280]"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          {emptyMessage}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleSupporters.map(renderCard)}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 12)}
                className="h-[38px] rounded-[10px] border border-[#0F172A] bg-white px-5 text-[13px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
              >
                Show more
              </button>
            </div>
          )}
        </>
      )}

      <ImageLightbox
        src={lightboxImage?.src}
        alt={lightboxImage?.alt ?? ''}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
