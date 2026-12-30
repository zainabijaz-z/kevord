import React from 'react';
import {Lock, MessageCircle, Plus, Users} from 'lucide-react';
import type {CommunityFilter, CommunityGroup} from '../types';
import {formatCompactCount, formatNotificationCount} from '../utils/formatCount';
import {getSafeImageUrl} from '../utils/safeImageUrl';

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
}

const COMMUNITY_FILTERS: CommunityFilter[] = [
  'All',
  'My communities',
  'Discover',
  'Locked',
];

const SHADE_CLASSES: Record<0 | 1 | 2, string> = {
  0: 'bg-gradient-to-br from-[#EDE9FE] via-[#DDD6FE] to-[#C4B5FD]',
  1: 'bg-gradient-to-br from-[#DDD6FE] via-[#C4B5FD] to-[#A78BFA]/70',
  2: 'bg-gradient-to-br from-[#F5F3FF] via-[#EDE9FE] to-[#DDD6FE]',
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
}) => {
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
                  ? 'bg-[#6D28D9] text-white'
                  : 'bg-[#EDE9FE] text-[#6D28D9] hover:bg-[#DDD6FE]'
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>

      {visibleCommunities.length === 0 ? (
        <div
          className="rounded-[16px] border border-[#E7E6EB] bg-white p-8 text-center"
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
              className="mt-3 rounded-[10px] bg-[#6D28D9] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#5B21B6] cursor-pointer"
            >
              Create first community
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onFilterChange('All')}
              className="mt-3 rounded-[10px] bg-[#6D28D9] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#5B21B6] cursor-pointer"
            >
              Show all communities
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleCommunities.map((group) => {
            const isOwner = group.ownerId === currentUserId;
            const isMember =
              isOwner || group.members.some((m) => m.id === currentUserId);
            const canManage = isOwner || isAdmin;
            const canOpenChat = isMember || isAdmin;
            const unreadCount = unreadCountsByCommunity[group.id] ?? 0;
            const unreadLabel = formatNotificationCount(unreadCount);

            return (
              <article
                key={group.id}
                className="group flex flex-col justify-between overflow-hidden rounded-[16px] border border-[#E7E6EB] bg-white transition-all duration-150 hover:border-[#DDD6FE]"
                style={{boxShadow: 'var(--shadow-card)'}}
              >
                <div>
                  {/* Full-width edge-to-edge 86px Banner + Right-side Unread Notification Badge half over banner */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => onOpenCommunity(group, canOpenChat ? 'chat' : 'info')}
                      className="relative block h-[96px] w-full overflow-hidden border-b border-[#E7E6EB]/80 text-left cursor-pointer"
                    >
                      <div
                        className={`h-full w-full ${
                          getSafeImageUrl(group.bannerUrl)
                            ? 'bg-[#EDE9FE]'
                            : SHADE_CLASSES[group.shadeVariant]
                        }`}
                      >
                        {getSafeImageUrl(group.bannerUrl) ? (
                          <img
                            src={getSafeImageUrl(group.bannerUrl)!}
                            alt={`${group.name} banner`}
                            decoding="sync"
                            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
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
                        )}
                      </div>
                    </button>

                    {canOpenChat && unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenCommunity(group, 'chat')}
                        title={`${unreadCount} unread ${unreadCount === 1 ? 'message' : 'messages'}`}
                        aria-label={`${unreadCount} unread ${unreadCount === 1 ? 'message' : 'messages'} in ${group.name}`}
                        className="absolute right-3.5 bottom-0 z-20 inline-flex h-[26px] min-w-[26px] translate-y-1/2 items-center justify-center rounded-full border-[2.5px] border-white bg-[#6D28D9] px-1.5 text-[11.5px] font-semibold leading-none text-white shadow-sm transition-transform duration-150 hover:scale-[1.06] hover:bg-[#5B21B6] tabular-nums cursor-pointer"
                      >
                        {unreadLabel}
                      </button>
                    )}
                  </div>

                  {/* Overlapping Larger 64px Avatar + Community Name & Owner beside it */}
                  <div className="relative z-10 flex items-center gap-3.5 px-4 pt-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenCommunity(group, canOpenChat ? 'chat' : 'info')}
                      className="-mt-9 flex h-[64px] w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3.5px] border-white bg-[#C4B5FD] font-display text-[20px] font-semibold text-[#4C1D95] shadow-md transition-transform duration-150 hover:scale-[1.03] cursor-pointer"
                    >
                      {getSafeImageUrl(group.avatarUrl) ? (
                        <img
                          src={getSafeImageUrl(group.avatarUrl)!}
                          alt={group.name}
                          decoding="sync"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        group.initials
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenCommunity(group, canOpenChat ? 'chat' : 'info')}
                        className="block w-full truncate text-left font-display text-[16px] font-semibold leading-snug text-[#1F2937] transition-colors hover:text-[#6D28D9] cursor-pointer"
                      >
                        {group.name}
                      </button>
                      <p className="mt-0.5 truncate text-[12px] font-medium text-[#6B7280]">
                        Owner: {group.ownerName}
                      </p>
                    </div>
                  </div>

                  {/* Category, Members & Description */}
                  <div className="px-4 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#EDE9FE] px-3 py-0.5 text-[12px] font-semibold text-[#4C1D95] whitespace-nowrap">
                        {group.category}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F6F5FA] px-2.5 py-0.5 text-[12px] font-semibold text-[#4B5563] tabular-nums whitespace-nowrap">
                        <Users size={11} className="text-[#6D28D9]" />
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

                {/* Divider line separating community details from action buttons (matching PostCard divider) */}
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#E7E6EB] px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenCommunity(group, 'info')}
                    className="text-[12px] font-semibold text-[#6D28D9] hover:underline cursor-pointer"
                  >
                    {canManage ? 'Manage' : 'Info'}
                  </button>

                  {canOpenChat ? (
                    <button
                      type="button"
                      onClick={() => onOpenCommunity(group, 'chat')}
                      className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] bg-[#6D28D9] px-4 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#5B21B6] cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle size={14} />
                      <span>Open chat</span>
                    </button>
                  ) : group.inviteOnly ? (
                    <button
                      type="button"
                      disabled
                      title="Only people added by the owner can join"
                      className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] border border-[#E7E6EB] bg-[#F3F4F6] px-4 text-[13px] font-semibold text-[#9CA3AF] cursor-not-allowed whitespace-nowrap"
                    >
                      <Lock size={13} />
                      <span>Locked</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onJoinCommunity(group.id)}
                      className="h-[36px] rounded-[10px] bg-[#6D28D9] px-[18px] text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#5B21B6] cursor-pointer whitespace-nowrap"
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
        className="fixed right-7 bottom-7 z-30 flex h-[48px] w-[48px] items-center justify-center rounded-full bg-[#6D28D9] text-white transition-transform duration-150 hover:scale-[1.04] hover:bg-[#5B21B6] cursor-pointer"
        style={{boxShadow: 'var(--shadow-fab)'}}
      >
        <Plus size={22} strokeWidth={2.5} />
      </button>
    </div>
  );
};
