import React, {useEffect, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Handshake,
  Home,
  IdCard,
  MessageCircle,
  ShieldCheck,
  Store,
  Users,
  X,
} from 'lucide-react';
import {BrandLogo, BrandMark} from './BrandLogo';
import type {NavTab, UserProfile} from '../types';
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
  pendingInvitationsCount?: number;
}

interface SubmenuItem {
  id: NavTab;
  label: string;
}

interface NavEntry {
  id: string;
  tab?: NavTab;
  label: string;
  icon: React.ComponentType<{
    size?: number;
    strokeWidth?: number;
    className?: string;
  }>;
  bold?: boolean;
  accentIcon?: boolean;
  children?: SubmenuItem[];
}

// Primary top-level sidebar entries (Settings moved to Profile dropdown)
const NAV_ENTRIES: NavEntry[] = [
  {id: 'home', tab: 'home', label: 'Home', icon: Home},
  {
    id: 'learning_space',
    label: 'Learning Space',
    icon: GraduationCap,
    children: [
      {id: 'community', label: 'Communities'},
      {id: 'courses', label: 'Courses'},
    ],
  },
  {id: 'vent', tab: 'vent', label: 'Vent', icon: MessageCircle},
  {
    id: 'marketplace',
    label: 'Marketplace',
    icon: Store,
    children: [
      {id: 'jobs', label: 'Jobs & Opportunities'},
      {id: 'marketplace_freelance', label: 'Freelance Projects'},
      {id: 'marketplace_services', label: 'Services'},
      {id: 'marketplace_listings', label: 'My Listings'},
      {id: 'marketplace_orders', label: 'My Orders'},
    ],
  },
  {
    id: 'collaboration',
    label: 'Collaboration',
    icon: Handshake,
    children: [
      {id: 'collab_my_projects', label: 'My Projects'},
      {id: 'collab_explore', label: 'Explore Projects'},
      {id: 'collab_my_collabs', label: 'My Collaborations'},
      {id: 'collab_workspace', label: 'Team Workspace'},
      {id: 'collab_invitations', label: 'Invitations'},
    ],
  },
  {id: 'supporters', tab: 'supporters', label: 'Supporters', icon: Users},
  {id: 'billing', tab: 'billing', label: 'E-Passport', icon: IdCard},
  {
    id: 'official',
    tab: 'official',
    label: 'KEVORD Official',
    icon: ShieldCheck,
    bold: true,
    accentIcon: true,
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapse,
  pendingSupportersCount = 0,
  communityMessagesCount = 0,
  ventUnreadCount = 0,
  pendingInvitationsCount = 0,
}) => {
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);
  const [touchExpandedGroup, setTouchExpandedGroup] = useState<string | null>(null);
  const [collapsedFlyout, setCollapsedFlyout] = useState<string | null>(null);
  const flyoutRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!collapsedFlyout) return;
    const handleOutside = (e: MouseEvent) => {
      if (flyoutRef.current && !flyoutRef.current.contains(e.target as Node)) {
        setCollapsedFlyout(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCollapsedFlyout(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [collapsedFlyout]);

  const handleNav = (tab: NavTab) => {
    onSelectTab(tab);
    onCloseMobile();
    setHoveredGroup(null);
    setTouchExpandedGroup(null);
    setCollapsedFlyout(null);
  };

  const getBadgeCountForTab = (tab: NavTab): number => {
    if (tab === 'vent') return ventUnreadCount;
    if (tab === 'community') return communityMessagesCount;
    if (tab === 'supporters') return pendingSupportersCount;
    if (tab === 'collab_invitations') return pendingInvitationsCount;
    return 0;
  };

  const getBadgeCountForGroup = (entry: NavEntry): number => {
    if (entry.tab) return getBadgeCountForTab(entry.tab);
    if (!entry.children) return 0;
    return entry.children.reduce((sum, child) => sum + getBadgeCountForTab(child.id), 0);
  };

  const renderContent = (isCollapsed: boolean, isMobileDrawer: boolean) => (
    <div
      className={`relative flex h-full flex-col border-r border-[#E2E8F0] bg-white transition-[width,padding] duration-200 ${
        isCollapsed ? 'w-[72px] px-2.5' : 'w-[244px] px-3'
      }`}
    >
      {/* Collapse/Expand trigger on desktop sidebar right seam */}
      {!isMobileDrawer && (
        <button
          type="button"
          onClick={() => {
            setCollapsedFlyout(null);
            onToggleCollapse();
          }}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute top-[18px] -right-[13px] z-40 flex h-[26px] w-[26px] items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#475569] shadow-xs transition-colors hover:border-[#94A3B8] hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
        >
          {isCollapsed ? (
            <ChevronRight size={14} strokeWidth={2} />
          ) : (
            <ChevronLeft size={14} strokeWidth={2} />
          )}
        </button>
      )}

      {/* Brand row */}
      <div
        className={`flex h-[60px] shrink-0 items-center border-b border-[#F1F5F9] ${
          isCollapsed ? 'justify-center' : 'justify-between px-2'
        }`}
      >
        {isCollapsed ? (
          <button
            type="button"
            onClick={() => handleNav('home')}
            title="KEVORD — Home"
            className="flex h-9 w-9 items-center justify-center rounded-lg cursor-pointer hover:bg-[#F8FAFC]"
          >
            <BrandMark variant="sidebar" size={26} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="cursor-pointer text-left focus-visible:outline-[#1E3A8A]"
          >
            <BrandLogo variant="sidebar" showText />
          </button>
        )}

        {isMobileDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Primary 8 Navigation Entries */}
      <nav
        aria-label="Primary navigation"
        className="mt-3 flex-1 space-y-0.5 overflow-y-auto pb-4 pr-0.5"
      >
        {NAV_ENTRIES.map((entry) => {
          const Icon = entry.icon;
          const hasChildren = Boolean(entry.children?.length);
          const isDirectActive = entry.tab === activeTab;
          const isGroupActive = Boolean(
            hasChildren && entry.children?.some((c) => c.id === activeTab)
          );
          const isActive = isDirectActive || isGroupActive;
          const isExpanded = isMobileDrawer
            ? touchExpandedGroup === entry.id
            : hoveredGroup === entry.id;
          const badgeCount = getBadgeCountForGroup(entry);
          const badgeLabel = formatNotificationCount(badgeCount, 999);

          if (!hasChildren && entry.tab) {
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => handleNav(entry.tab!)}
                title={
                  badgeCount > 0 ? `${entry.label} (${badgeCount})` : entry.label
                }
                aria-current={isDirectActive ? 'page' : undefined}
                className={`relative flex h-[40px] w-full items-center rounded-lg text-[13.5px] transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  isCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
                } ${
                  isDirectActive
                    ? `bg-[#0F172A] ${entry.bold ? 'font-bold' : 'font-medium'} text-white shadow-xs`
                    : `${entry.bold ? 'font-bold text-[#0F172A]' : 'font-medium text-[#334155]'} hover:bg-[#F1F5F9] hover:text-[#0F172A]`
                }`}
              >
                <Icon
                  size={17}
                  strokeWidth={entry.bold ? 2.1 : 1.8}
                  className={
                    isDirectActive
                      ? 'text-white shrink-0'
                      : entry.accentIcon
                        ? 'text-[#1E3A8A] shrink-0'
                        : 'text-[#64748B] shrink-0'
                  }
                />
                {!isCollapsed && (
                  <>
                    <span className="flex-1 truncate text-left">{entry.label}</span>
                    {badgeCount > 0 && (
                      <span
                        className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold leading-none tabular-nums ${
                          isDirectActive
                            ? 'bg-white text-[#0F172A]'
                            : 'bg-[#1E3A8A] text-white'
                        }`}
                      >
                        {badgeLabel}
                      </span>
                    )}
                  </>
                )}
                {isCollapsed && badgeCount > 0 && (
                  <span className="absolute top-1 right-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#1E3A8A] px-1 py-0.5 text-[9px] font-semibold leading-none text-white tabular-nums">
                    {badgeLabel}
                  </span>
                )}
              </button>
            );
          }

          // Hover-reveal group entry (no arrows on desktop; tap toggle on mobile drawer)
          return (
            <div
              key={entry.id}
              className="relative"
              ref={collapsedFlyout === entry.id ? flyoutRef : undefined}
              onMouseEnter={() => {
                if (isMobileDrawer) return;
                if (isCollapsed) {
                  setCollapsedFlyout(entry.id);
                } else {
                  setHoveredGroup(entry.id);
                }
              }}
              onMouseLeave={() => {
                if (isMobileDrawer) return;
                if (isCollapsed) {
                  setCollapsedFlyout((prev) => (prev === entry.id ? null : prev));
                } else {
                  setHoveredGroup((prev) => (prev === entry.id ? null : prev));
                }
              }}
            >
              <button
                type="button"
                onClick={() => {
                  if (isMobileDrawer) {
                    setTouchExpandedGroup((prev) =>
                      prev === entry.id ? null : entry.id
                    );
                  }
                }}
                aria-expanded={isCollapsed ? collapsedFlyout === entry.id : isExpanded}
                title={entry.label}
                className={`relative flex h-[40px] w-full items-center rounded-lg text-[13.5px] transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  isCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
                } ${
                  isActive || isExpanded
                    ? 'bg-[#F1F5F9] font-semibold text-[#0F172A]'
                    : 'font-medium text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                <Icon
                  size={17}
                  strokeWidth={1.8}
                  className={isActive || isExpanded ? 'text-[#0F172A] shrink-0' : 'text-[#64748B] shrink-0'}
                />
                {!isCollapsed && (
                  <>
                    <span className="flex-1 truncate text-left">{entry.label}</span>
                    {badgeCount > 0 && !isExpanded && (
                      <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#1E3A8A] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white tabular-nums">
                        {badgeLabel}
                      </span>
                    )}
                  </>
                )}
                {isCollapsed && badgeCount > 0 && (
                  <span className="absolute top-1 right-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#1E3A8A] px-1 py-0.5 text-[9px] font-semibold leading-none text-white tabular-nums">
                    {badgeLabel}
                  </span>
                )}
              </button>

              {/* Hover-revealed submenu inside full sidebar (zero gap from parent button) */}
              {!isCollapsed && (
                <div
                  aria-hidden={!isExpanded}
                  className={`grid transition-[grid-template-rows,opacity] duration-150 ease-out ${
                    isExpanded
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'pointer-events-none grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="ml-[21px] space-y-0.5 border-l border-[#E2E8F0] pt-0.5 pl-2.5 pb-1">
                      {entry.children!.map((child) => {
                        const isChildActive = activeTab === child.id;
                        const childBadge = getBadgeCountForTab(child.id);
                        return (
                          <button
                            key={child.id}
                            type="button"
                            tabIndex={isExpanded ? 0 : -1}
                            onClick={() => handleNav(child.id)}
                            aria-current={isChildActive ? 'page' : undefined}
                            className={`flex h-[34px] w-full items-center justify-between gap-2 rounded-md px-2.5 text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                              isChildActive
                                ? 'bg-[#0F172A] font-medium text-white'
                                : 'font-normal text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                            }`}
                          >
                            <span className="truncate">{child.label}</span>
                            {childBadge > 0 && (
                              <span
                                className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums ${
                                  isChildActive
                                    ? 'bg-white text-[#0F172A]'
                                    : 'bg-[#1E3A8A] text-white'
                                }`}
                              >
                                {formatNotificationCount(childBadge, 99)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Collapsed icon-rail hover flyout menu with seamless hover bridge */}
              {isCollapsed && collapsedFlyout === entry.id && (
                <div
                  className="fixed left-[72px] z-50 pl-1.5"
                  style={{marginTop: '-40px'}}
                >
                  <div
                    role="menu"
                    aria-label={entry.label}
                    className="w-52 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg"
                  >
                    <div className="border-b border-[#F1F5F9] px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                      {entry.label}
                    </div>
                    <div className="mt-1 space-y-0.5">
                      {entry.children!.map((child) => {
                        const isChildActive = activeTab === child.id;
                        const childBadge = getBadgeCountForTab(child.id);
                        return (
                          <button
                            key={child.id}
                            type="button"
                            role="menuitem"
                            onClick={() => handleNav(child.id)}
                            className={`flex h-8 w-full items-center justify-between rounded-md px-2.5 text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                              isChildActive
                                ? 'bg-[#0F172A] font-medium text-white'
                                : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                            }`}
                          >
                            <span className="truncate">{child.label}</span>
                            {childBadge > 0 && (
                              <span
                                className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums ${
                                  isChildActive
                                    ? 'bg-white text-[#0F172A]'
                                    : 'bg-[#1E3A8A] text-white'
                                }`}
                              >
                                {formatNotificationCount(childBadge, 99)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden min-[701px]:fixed min-[701px]:inset-y-0 min-[701px]:left-0 min-[701px]:z-30 min-[701px]:block transition-[width] duration-200 ${
          collapsed ? 'min-[701px]:w-[72px]' : 'min-[701px]:w-[244px]'
        }`}
      >
        {renderContent(collapsed, false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-[60] flex min-[701px]:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full shadow-xl">
            {renderContent(false, true)}
          </div>
        </div>
      )}
    </>
  );
};
