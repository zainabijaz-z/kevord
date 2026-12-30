import React, {useEffect, useRef, useState} from 'react';
import {
  Flag,
  Globe,
  Lock,
  MessageCircle,
  MoreVertical,
  Pencil,
  Plus,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {CommunityFilter, CommunityGroup} from '../types';
import {formatCompactCount, formatNotificationCount} from '../utils/formatCount';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {buildCommunityPath} from '../utils/seoRouter';
import {ImageLightbox} from './ImageLightbox';

interface CommunityViewProps {
  communities: CommunityGroup[];
  currentUserId: string;
  isAdmin?: boolean;
  filter: CommunityFilter;
  unreadCountsByCommunity?: Record<string, number>;
  onFilterChange: (filter: CommunityFilter) => void;
  onOpenCommunity: (group: CommunityGroup, initialTab?: 'chat' | 'info' | 'settings') => void;
  onJoinCommunity: (groupId: string) => void;
  onOpenCreateCommunity: () => void;
  onEditCommunity?: (group: CommunityGroup) => void;
  onDeleteCommunity?: (groupId: string) => void;
  onReportCommunity?: (groupId: string, reason: string, details: string) => void;
  onNotify?: (message: string, tone?: 'default' | 'success') => void;
}

const COMMUNITY_FILTERS: CommunityFilter[] = [
  'All',
  'My communities',
];

const REPORT_REASONS = [
  'Spam or misleading content',
  'Harassment or abusive behavior',
  'Inappropriate or unsafe material',
  'Impersonation or scam',
  'Other',
];

const SHADE_CLASSES: Record<0 | 1 | 2, string> = {
  0: 'bg-gradient-to-br from-[#F1F5F9] via-[#E2E8F0] to-[#CBD5E1]',
  1: 'bg-gradient-to-br from-[#E2E8F0] via-[#CBD5E1] to-[#A78BFA]/70',
  2: 'bg-gradient-to-br from-[#F5F3FF] via-[#F1F5F9] to-[#E2E8F0]',
};

export const CommunityView: React.FC<CommunityViewProps> = ({
  communities,
  currentUserId,
  isAdmin = false,
  filter,
  unreadCountsByCommunity = {},
  onFilterChange,
  onOpenCommunity,
  onJoinCommunity,
  onOpenCreateCommunity,
  onEditCommunity,
  onDeleteCommunity,
  onReportCommunity,
  onNotify,
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
    caption: string;
  } | null>(null);
  const [reportingGroup, setReportingGroup] = useState<CommunityGroup | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuId(null);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenuId]);

  const handleShareCommunity = async (group: CommunityGroup) => {
    setOpenMenuId(null);
    const path = buildCommunityPath(group.id, group.name);
    const url = `${window.location.origin}${path}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        onNotify?.('Community link copied to clipboard', 'success');
      } else {
        onNotify?.(`Community link ready: ${url}`);
      }
    } catch {
      onNotify?.('Could not copy community link');
    }
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingGroup) return;
    onReportCommunity?.(reportingGroup.id, reportReason, reportDetails.trim());
    if (!onReportCommunity) {
      onNotify?.(`Report submitted for "${reportingGroup.name}"`, 'success');
    }
    setReportingGroup(null);
    setReportReason(REPORT_REASONS[0]);
    setReportDetails('');
  };

  const visibleCommunities = communities.filter((group) => {
    const isOwner = group.ownerId === currentUserId;
    const isMember =
      isOwner || group.members.some((m) => m.id === currentUserId);
    if (filter === 'My communities') return isMember;
    if (filter === 'Discover') return !isMember;
    if (filter === 'Locked') return group.inviteOnly;
    return true;
  });

  return (
    <div className="relative space-y-5">
      {/* Filter pills (desktop > 700px; mobile <= 700px uses TopBar Filter) */}
      <div className="hidden min-[701px]:flex flex-wrap items-center gap-2">
        {COMMUNITY_FILTERS.map((item) => {
          const active = filter === item;
          return (
            <button
              key={item}
              type="button"
              onClick={() => onFilterChange(item)}
              className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>

      {visibleCommunities.length === 0 ? (
        <div
          className="rounded-[16px] border border-[#E2E8F0] bg-white p-8 text-center"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          <p className="text-[14px] text-[#6B7280]">
            {communities.length === 0
              ? 'No communities have been created yet. Start the first community.'
              : `No communities match the "${filter}" filter.`}
          </p>
          {communities.length === 0 ? (
            <button
              type="button"
              onClick={onOpenCreateCommunity}
              className="mt-3 rounded-[10px] bg-[#0F172A] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
            >
              Create first community
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onFilterChange('All')}
              className="mt-3 rounded-[10px] bg-[#0F172A] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
            >
              Show all communities
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleCommunities.map((group) => {
            const isOwner = Boolean(currentUserId && group.ownerId === currentUserId);
            const isMember =
              isOwner || group.members.some((m) => m.id === currentUserId);
            const canManage = isOwner || isAdmin;
            const canOpenChat = isMember || isAdmin;
            const unreadCount = unreadCountsByCommunity[group.id] ?? 0;
            const unreadLabel = formatNotificationCount(unreadCount);
            const safeBannerUrl = getSafeImageUrl(group.bannerUrl);
            const safeAvatarUrl = getSafeImageUrl(group.avatarUrl);
            const isMenuOpen = openMenuId === group.id;

            return (
              <article
                key={group.id}
                className="group relative flex flex-col justify-between rounded-[16px] border border-[#E2E8F0] bg-white transition-all duration-150 hover:border-[#CBD5E1]"
                style={{boxShadow: 'var(--shadow-card)'}}
              >
                <div>
                  {/* Full-width edge-to-edge Banner (click to view full image when present) */}
                  <div className="relative">
                    {safeBannerUrl ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxImage({
                            src: safeBannerUrl,
                            alt: `${group.name} banner`,
                            caption: `${group.name} — Banner`,
                          });
                        }}
                        title="View banner"
                        aria-label={`View ${group.name} banner`}
                        className="relative block h-[96px] w-full overflow-hidden rounded-t-[15px] border-b border-[#E2E8F0]/80 bg-[#F1F5F9] text-left cursor-zoom-in"
                      >
                        <img
                          src={safeBannerUrl}
                          alt={`${group.name} banner`}
                          decoding="sync"
                          className="h-full w-full object-cover object-center transition-transform duration-300 hover:scale-[1.03]"
                        />
                      </button>
                    ) : (
                      <div
                        className={`relative h-[96px] w-full overflow-hidden rounded-t-[15px] border-b border-[#E2E8F0]/80 ${SHADE_CLASSES[group.shadeVariant]}`}
                      >
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 320 90"
                          className="pointer-events-none h-full w-full opacity-55"
                          fill="none"
                          preserveAspectRatio="none"
                        >
                          <path
                            d="M0 32 Q80 10 160 32 T320 32"
                            stroke="#FFFFFF"
                            strokeWidth="1.2"
                          />
                          <path
                            d="M0 58 Q80 36 160 58 T320 58"
                            stroke="#FFFFFF"
                            strokeWidth="1"
                          />
                          <circle
                            cx="274"
                            cy="38"
                            r="24"
                            stroke="#FFFFFF"
                            strokeWidth="1"
                            strokeDasharray="3 3"
                          />
                        </svg>
                      </div>
                    )}

                    {canOpenChat && unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenCommunity(group, 'chat')}
                        title={`${unreadCount} unread ${unreadCount === 1 ? 'message' : 'messages'}`}
                        aria-label={`${unreadCount} unread ${unreadCount === 1 ? 'message' : 'messages'} in ${group.name}`}
                        className="absolute right-3.5 bottom-0 z-20 inline-flex h-[26px] min-w-[26px] translate-y-1/2 items-center justify-center rounded-full border-[2.5px] border-white bg-[#0F172A] px-1.5 text-[11.5px] font-semibold leading-none text-white shadow-sm transition-transform duration-150 hover:scale-[1.06] hover:bg-[#1E293B] tabular-nums cursor-pointer"
                      >
                        {unreadLabel}
                      </button>
                    )}
                  </div>

                  {/* Overlapping 64px Avatar + Community Name & Owner + Three-dots menu */}
                  <div className="pointer-events-none relative z-20 flex items-center gap-3 px-4 pt-2.5">
                    {safeAvatarUrl ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxImage({
                            src: safeAvatarUrl,
                            alt: `${group.name} profile image`,
                            caption: group.name,
                          });
                        }}
                        title="View profile image"
                        aria-label={`View ${group.name} profile image`}
                        className="pointer-events-auto -mt-9 flex h-[64px] w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3.5px] border-white bg-[#CBD5E1] shadow-md transition-transform duration-150 hover:scale-[1.03] cursor-zoom-in"
                      >
                        <img
                          src={safeAvatarUrl}
                          alt={group.name}
                          decoding="sync"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="pointer-events-auto -mt-9 flex h-[64px] w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3.5px] border-white bg-[#CBD5E1] font-display text-[20px] font-semibold text-[#0F172A] shadow-md">
                        {group.initials}
                      </div>
                    )}

                    <div className="pointer-events-auto min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenCommunity(group, canOpenChat ? 'chat' : 'info')}
                        className="block w-full truncate text-left font-display text-[16px] font-semibold leading-snug text-[#1F2937] transition-colors hover:text-[#0F172A] cursor-pointer"
                      >
                        {group.name}
                      </button>
                      <p className="mt-0.5 truncate text-[12px] font-medium text-[#6B7280]">
                        Owner: {group.ownerName}
                      </p>
                    </div>

                    <div
                      ref={isMenuOpen ? menuContainerRef : undefined}
                      className="pointer-events-auto relative shrink-0"
                    >
                      <button
                        type="button"
                        aria-label={`More options for ${group.name}`}
                        aria-expanded={isMenuOpen}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId((prev) =>
                            prev === group.id ? null : group.id
                          );
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                      >
                        <MoreVertical size={16} />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          className="absolute top-9 right-0 z-40 w-[200px] overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white py-1 shadow-xl"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleShareCommunity(group)}
                            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#1E293B] hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <Share2 size={14} className="text-[#475569]" />
                            <span>Share community link</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              setReportingGroup(group);
                            }}
                            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#1E293B] hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <Flag size={14} className="text-[#475569]" />
                            <span>Report community</span>
                          </button>

                          {isOwner && (
                            <>
                              <div className="my-1 border-t border-[#E2E8F0]" />
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  if (onEditCommunity) {
                                    onEditCommunity(group);
                                  } else {
                                    onOpenCommunity(group, 'settings');
                                  }
                                }}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                              >
                                <Pencil size={14} className="text-[#0F172A]" />
                                <span>Edit community</span>
                              </button>
                              {onDeleteCommunity && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onDeleteCommunity(group.id);
                                  }}
                                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                                >
                                  <Trash2 size={14} />
                                  <span>Delete community</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Category, Visibility, Members & Description */}
                  <div className="px-4 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#F1F5F9] px-3 py-0.5 text-[12px] font-semibold text-[#0F172A] whitespace-nowrap">
                        {group.category}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#475569] whitespace-nowrap">
                        {group.inviteOnly ? (
                          <Lock size={11} className="text-[#0F172A]" />
                        ) : (
                          <Globe size={11} className="text-[#0F172A]" />
                        )}
                        <span>{group.inviteOnly ? 'Locked' : 'Public'}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-0.5 text-[12px] font-semibold text-[#4B5563] tabular-nums whitespace-nowrap">
                        <Users size={11} className="text-[#0F172A]" />
                        <span>
                          {formatCompactCount(group.members.length)}{' '}
                          {group.members.length === 1 ? 'member' : 'members'}
                        </span>
                      </span>
                    </div>

                    <p className="mt-2.5 line-clamp-2 min-h-[36px] text-[12px] leading-[1.5] text-[#4B5563]">
                      {group.description}
                    </p>
                  </div>
                </div>

                {/* Divider line separating community details from action buttons */}
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#E2E8F0] px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenCommunity(group, 'info')}
                    className="text-[12px] font-semibold text-[#0F172A] hover:underline cursor-pointer"
                  >
                    {canManage ? 'Manage' : 'Info'}
                  </button>

                  {canOpenChat ? (
                    <button
                      type="button"
                      onClick={() => onOpenCommunity(group, 'chat')}
                      className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-4 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle size={14} />
                      <span>Open chat</span>
                    </button>
                  ) : group.inviteOnly ? (
                    <button
                      type="button"
                      disabled
                      title="Only people added by the owner can join"
                      className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] border border-[#E2E8F0] bg-[#F3F4F6] px-4 text-[13px] font-semibold text-[#9CA3AF] cursor-not-allowed whitespace-nowrap"
                    >
                      <Lock size={13} />
                      <span>Locked</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onJoinCommunity(group.id)}
                      className="h-[36px] rounded-[10px] bg-[#0F172A] px-[18px] text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                    >
                      Join
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Floating Action Button: bottom right to create a community */}
      <button
        type="button"
        onClick={onOpenCreateCommunity}
        aria-label="Create community"
        title="Create community"
        className="fixed right-7 bottom-7 z-30 flex h-[48px] w-[48px] items-center justify-center rounded-full bg-[#0F172A] text-white transition-transform duration-150 hover:scale-[1.04] hover:bg-[#1E293B] cursor-pointer"
        style={{boxShadow: 'var(--shadow-fab)'}}
      >
        <Plus size={22} strokeWidth={2.5} />
      </button>

      {/* Report Community Modal */}
      {reportingGroup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setReportingGroup(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Report ${reportingGroup.name}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[16px] border border-[#E2E8F0] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Report community
              </h2>
              <button
                type="button"
                onClick={() => setReportingGroup(null)}
                aria-label="Close report dialog"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-1 text-[12.5px] text-[#64748B]">
              Reporting <strong className="text-[#0F172A]">{reportingGroup.name}</strong>
            </p>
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
                  {REPORT_REASONS.map((reason) => (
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
                  placeholder="Share context to help our moderation team review this report..."
                  className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] p-3 text-[13px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReportingGroup(null)}
                  className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-4 text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-[36px] rounded-[10px] bg-[#0F172A] px-4 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                >
                  Submit report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full-size Image / Banner Lightbox */}
      <ImageLightbox
        src={lightboxImage?.src}
        alt={lightboxImage?.alt ?? ''}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
