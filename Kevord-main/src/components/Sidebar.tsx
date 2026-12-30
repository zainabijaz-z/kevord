import React from 'react';
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  History,
  Home,
  IdCard,
  MessageCircle,
  MessagesSquare,
  Settings,
  Users,
  X,
} from 'lucide-react';
import {BrandLogo, BrandMark} from './BrandLogo';
import {
  AccountBadges,
  type AccountBadgeEditorConfig,
} from './AccountBadge';
import type {NavTab, UserProfile} from '../types';
import {
  getPassportType,
  getStatusCircleMeta,
  hasActivePassport,
  hasGoldenPassport,
  hasSilverPassport,
  resolveProfileBadge,
} from '../utils/profileBadge';
import {formatNotificationCount} from '../utils/formatCount';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  profile: UserProfile;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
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
  pendingSupportersCount?: number;
  pendingPassportRequestsCount?: number;
  communityMessagesCount?: number;
  ventUnreadCount?: number;
}

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{
    size?: number;
    strokeWidth?: number;
    className?: string;
  }>;
}[] = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'community', label: 'Community', icon: MessagesSquare},
  {id: 'vent', label: 'Vent', icon: MessageCircle},
  {id: 'courses', label: 'Courses', icon: GraduationCap},
  {id: 'jobs', label: 'Opportunities', icon: Briefcase},
  {id: 'supporters', label: 'Supporters', icon: Users},
  {id: 'billing', label: 'E-Passport', icon: IdCard},
  {id: 'owner_requests', label: 'Request', icon: ClipboardCheck},
  {id: 'owner_updates', label: 'Updates', icon: History},
  {id: 'settings', label: 'Settings', icon: Settings},
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  profile,
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapse,
  onAdminUpdateBadges,
  updatingBadges = false,
  pendingSupportersCount = 0,
  pendingPassportRequestsCount = 0,
  communityMessagesCount = 0,
  ventUnreadCount = 0,
}) => {
  const isVerified = hasActivePassport(profile);
  const passportType = getPassportType(profile);
  const hasSilver = hasSilverPassport(profile);
  const hasGolden = hasGoldenPassport(profile);
  const gatedBadge = resolveProfileBadge(profile.badge, isVerified);
  const badgeMeta = getStatusCircleMeta(gatedBadge, profile.isOnline);
  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.id === 'owner_requests') {
      return Boolean(profile.isOwner || profile.isManager);
    }
    if (item.id === 'owner_updates') {
      return Boolean(profile.isOwner || profile.isManager);
    }
    return true;
  });
  const badgeEditorConfig: AccountBadgeEditorConfig | undefined =
    onAdminUpdateBadges && profile.id && (profile.isOwner || profile.isManager)
      ? {
          canEditOwner: Boolean(profile.isOwner),
          canEditManager: Boolean(profile.isOwner || profile.isManager),
          canEditInstructor: true,
          canEditVerified: true,
          disableOwnerRemoval: false,
          disableManagerRemoval: Boolean(!profile.isOwner && profile.isManager),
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

  const handleNav = (tab: NavTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const renderContent = (isCollapsed: boolean, isMobileDrawer: boolean) => (
    <div
      className={`relative flex h-full flex-col justify-between border-r border-[#E7E6EB] bg-white py-6 transition-[width,padding] duration-200 ${
        isCollapsed ? 'w-[76px] px-3' : 'w-[232px] px-3.5'
      }`}
    >
      {/* Collapse/Expand button positioned directly over the sidebar's right border line */}
      {!isMobileDrawer && (
        <button
          type="button"
          onClick={onToggleCollapse}
          title={isCollapsed ? 'Open sidebar' : 'Close sidebar'}
          aria-label={isCollapsed ? 'Open sidebar' : 'Close sidebar'}
          className="absolute top-6 -right-[14px] z-40 flex h-[28px] w-[28px] items-center justify-center rounded-full border border-[#E7E6EB] bg-white text-[#4B5563] transition-colors hover:border-[#C4B5FD] hover:bg-[#EDE9FE] hover:text-[#4C1D95] cursor-pointer"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          {isCollapsed ? (
            <ChevronRight size={15} strokeWidth={2} />
          ) : (
            <ChevronLeft size={15} strokeWidth={2} />
          )}
        </button>
      )}

      <div>
        {/* Brand header */}
        <div
          className={`flex items-center pb-6 ${
            isCollapsed ? 'justify-center' : 'justify-between px-2.5'
          }`}
        >
          {isCollapsed ? (
            <button
              type="button"
              onClick={() => handleNav('home')}
              title="Kevord — Home"
              className="flex h-9 items-center justify-center cursor-pointer"
            >
              <BrandMark variant="sidebar" size={28} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('home')}
              className="cursor-pointer text-left"
            >
              <BrandLogo variant="sidebar" showText />
            </button>
          )}

          {isMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Navigation links */}
        <nav aria-label="Primary navigation" className="space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const badgeCount =
              item.id === 'community' && communityMessagesCount > 0
                ? communityMessagesCount
                : item.id === 'vent' && ventUnreadCount > 0
                  ? ventUnreadCount
                  : item.id === 'supporters' && pendingSupportersCount > 0
                    ? pendingSupportersCount
                    : item.id === 'owner_requests' && pendingPassportRequestsCount > 0
                      ? pendingPassportRequestsCount
                      : 0;
            const badgeSuffix =
              item.id === 'community' || item.id === 'vent'
                ? 'unread messages'
                : 'pending';
            const badgeLabel = formatNotificationCount(badgeCount, 999);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                title={
                  badgeCount > 0
                    ? `${item.label} (${badgeCount} ${badgeSuffix})`
                    : item.label
                }
                aria-label={
                  badgeCount > 0
                    ? `${item.label}, ${badgeCount} ${badgeSuffix}`
                    : item.label
                }
                className={`relative flex h-[40px] w-full items-center rounded-[10px] text-[14px] transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  isCollapsed ? 'justify-center px-0' : 'gap-3 px-3'
                } ${
                  isActive
                    ? 'bg-[#EDE9FE] font-semibold text-[#4C1D95]'
                    : 'font-normal text-[#4B5563] hover:bg-[#F6F5FA] hover:text-[#1F2937]'
                }`}
              >
                <Icon
                  size={18}
                  strokeWidth={1.75}
                  className={isActive ? 'text-[#4C1D95]' : 'text-[#4B5563]'}
                />
                {!isCollapsed && (
                  <>
                    <span className="flex-1 text-left">{item.label}</span>
                    {badgeCount > 0 && (
                      <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#6D28D9] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums">
                        {badgeLabel}
                      </span>
                    )}
                  </>
                )}
                {isCollapsed && badgeCount > 0 && (
                  <span className="absolute top-1 right-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#6D28D9] px-1 py-0.5 text-[9.5px] font-semibold leading-none text-white tabular-nums">
                    {badgeLabel}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom area: Clickable Profile (hidden blank placeholders until real profile exists) */}
      <div className="pt-4">
        {!profile.id && !profile.fullName ? (
          <div className="h-[58px] rounded-[12px] border border-transparent" aria-hidden="true" />
        ) : isCollapsed ? (
          <button
            type="button"
            onClick={() => handleNav('profile')}
            title={`${profile.fullName} — My Profile`}
            aria-label="Open My Profile"
            className={`flex h-[44px] w-full items-center justify-center rounded-[10px] transition-colors duration-150 cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-[#EDE9FE]'
                : 'bg-transparent hover:bg-[#F6F5FA]'
            }`}
          >
            <span className="relative inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#C4B5FD] text-[12px] font-semibold text-[#4C1D95]">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                profile.initials
              )}
              <span
                title={badgeMeta.meaning}
                aria-label={badgeMeta.meaning}
                className={`absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-[2.5px] border-white ${badgeMeta.dotClass}`}
              />
            </span>
          </button>
        ) : (
          <div
            role="button"
            tabIndex={0}
            onClick={() => handleNav('profile')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleNav('profile');
              }
            }}
            title={`${profile.fullName} — My Profile`}
            aria-label="Open My Profile"
            className={`mt-1.5 flex w-full items-center gap-2.5 rounded-[12px] border p-2.5 text-left transition-colors duration-150 cursor-pointer ${
              activeTab === 'profile'
                ? 'border-[#C4B5FD] bg-[#EDE9FE]'
                : 'border-[#E7E6EB] bg-[#F6F5FA] hover:border-[#DDD6FE]'
            }`}
          >
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#C4B5FD] text-[12px] font-semibold text-[#4C1D95]">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                profile.initials
              )}
              <span
                title={badgeMeta.meaning}
                aria-label={badgeMeta.meaning}
                className={`absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-[2.5px] border-[#F6F5FA] ${badgeMeta.dotClass}`}
              />
            </div>
            {(() => {
              const rawSpecialty = (profile.headline ?? '').split('|')[0].trim();
              const specialty =
                rawSpecialty &&
                rawSpecialty.toLowerCase() !== 'axion member' &&
                rawSpecialty.toLowerCase() !== 'kevord member'
                  ? rawSpecialty
                  : '';
              return (
                <div className="flex min-w-0 flex-1 flex-col justify-center">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-semibold text-[#1F2937]">
                      {profile.fullName}
                    </span>
                    <AccountBadges
                      isOwner={Boolean(profile.isOwner)}
                      isManager={Boolean(profile.isManager)}
                      isAdmin={Boolean(profile.isAdmin)}
                      isInstructor={Boolean(profile.isInstructor)}
                      isVerified={isVerified}
                      passportType={passportType}
                      hasSilverPassport={hasSilver}
                      hasGoldenPassport={hasGolden}
                      size="xs"
                      editable={badgeEditorConfig}
                    />
                  </div>
                  {specialty && (
                    <div className="truncate text-[11px] leading-tight text-[#6B7280]">
                      {specialty}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar (Collapsible to Icon-Only Rail, active above 700px) */}
      <aside
        className={`hidden min-[701px]:fixed min-[701px]:inset-y-0 min-[701px]:left-0 min-[701px]:z-30 min-[701px]:block transition-[width] duration-200 ${
          collapsed ? 'min-[701px]:w-[76px]' : 'min-[701px]:w-[232px]'
        }`}
      >
        {renderContent(collapsed, false)}
      </aside>

      {/* Mobile Slide-over Drawer (active at 700px and below) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[60] flex min-[701px]:hidden">
          <div
            className="fixed inset-0 bg-[#1F2937]/25"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{renderContent(false, true)}</div>
        </div>
      )}
    </>
  );
};
