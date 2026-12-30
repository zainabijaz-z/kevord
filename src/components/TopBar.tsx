import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Award,
  Bell,
  Bookmark,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronDown,
  FileText,
  FolderKanban,
  HelpCircle,
  IdCard,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  Repeat2,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type {
  CommunityFilter,
  CommunityGroup,
  CourseCategory,
  CourseItem,
  EcosystemRecord,
  FeedPost,
  JobFilter,
  JobItem,
  NavTab,
  NotificationItem,
  PostFilter,
  SearchScope,
  SupporterFilter,
  SupporterItem,
  UpdatesFilter,
  UserProfile,
} from '../types';
import {BrandLogo} from './BrandLogo';
import {getStatusCircleMeta, hasActivePassport, resolveProfileBadge} from '../utils/profileBadge';
import {formatCompactCount, formatNotificationCount} from '../utils/formatCount';

interface TopBarProps {
  activeTab: NavTab;
  profile?: UserProfile;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: () => void;
  searchScope: SearchScope;
  onSearchScopeChange: (scope: SearchScope) => void;
  postFilter: PostFilter;
  onPostFilterChange: (filter: PostFilter) => void;
  courseCategory: CourseCategory;
  onCourseCategoryChange: (category: CourseCategory) => void;
  jobFilter: JobFilter;
  onJobFilterChange: (filter: JobFilter) => void;
  supporterFilter: SupporterFilter;
  onSupporterFilterChange: (filter: SupporterFilter) => void;
  communityFilter: CommunityFilter;
  onCommunityFilterChange: (filter: CommunityFilter) => void;
  updatesFilter?: UpdatesFilter;
  onUpdatesFilterChange?: (filter: UpdatesFilter) => void;
  isOwnerOrManager?: boolean;
  currentUserId: string;
  onResetFilters: () => void;
  posts: FeedPost[];
  courses: CourseItem[];
  jobs: JobItem[];
  communities: CommunityGroup[];
  supporters: SupporterItem[];
  services?: EcosystemRecord[];
  projects?: EcosystemRecord[];
  organizations?: EcosystemRecord[];
  ventUnreadCount?: number;
  onNavigate: (tab: NavTab) => void;
  onOpenUserProfile: (name: string) => void;
  onShowJobDetails: (job: JobItem) => void;
  onOpenPostModal: (post: FeedPost) => void;
  onOpenPortfolio?: () => void;
  onOpenHelpCenter?: () => void;
  onSignOut?: () => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onDeleteAllNotifications?: () => void;
  onNotificationClick: (item: NotificationItem) => void;
  onDeleteNotification?: (item: NotificationItem) => void;
  onMarkNotificationUnread?: (item: NotificationItem) => void;
  onOpenMobileMenu: () => void;
}

const FILTER_SCOPES: SearchScope[] = [
  'All',
  'Supporters',
  'Communities',
  'Courses',
  'Opportunities',
  'Services',
  'Projects',
  'Organizations',
  'Posts',
];

const POST_FILTERS: PostFilter[] = ['Latest', 'Top this week', 'Following'];
const JOB_FILTERS: JobFilter[] = ['All', 'Remote', 'Fixed price', 'Hourly'];
const COURSE_CATEGORIES: CourseCategory[] = [
  'All',
  'Enrolled',
  'Frontend',
  'Cloud',
  'Security',
  'Systems',
];
const SUPPORTER_FILTERS: SupporterFilter[] = [
  'All',
  'Recommended',
  'My supporters',
  'Pending',
  'Sent',
];
const COMMUNITY_FILTERS: CommunityFilter[] = [
  'All',
  'My communities',
  'Discover',
  'Locked',
];
const UPDATES_FILTERS: UpdatesFilter[] = [
  'All',
  'Live',
  'Scheduled',
  'Ready',
  'Stopped',
  'History',
];

// EXACT 6 applications in the Six-Cube App Launcher (NO Finance, NO KEVORD AI)
const LAUNCHER_APPS: {
  id: NavTab;
  name: string;
  subtitle: string;
  icon: React.ComponentType<{size?: number; strokeWidth?: number; className?: string}>;
}[] = [
  {
    id: 'official',
    name: 'KEVORD Official',
    subtitle: 'Updates & support',
    icon: ShieldCheck,
  },
  {
    id: 'events',
    name: 'Events',
    subtitle: 'Sessions & meetups',
    icon: CalendarDays,
  },
  {
    id: 'skill_exchange',
    name: 'Skill Exchange',
    subtitle: 'Peer mentorship',
    icon: Repeat2,
  },
  {
    id: 'organizations',
    name: 'Organizations',
    subtitle: 'Teams & studios',
    icon: Building2,
  },
  {
    id: 'credentials',
    name: 'Credentials & Achievements',
    subtitle: 'Certificates & badges',
    icon: Award,
  },
  {
    id: 'saved',
    name: 'Saved Items',
    subtitle: 'Your bookmarks',
    icon: Bookmark,
  },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  profile,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  searchScope,
  onSearchScopeChange,
  postFilter,
  onPostFilterChange,
  courseCategory,
  onCourseCategoryChange,
  jobFilter,
  onJobFilterChange,
  supporterFilter,
  onSupporterFilterChange,
  communityFilter,
  onCommunityFilterChange,
  updatesFilter = 'All',
  onUpdatesFilterChange,
  isOwnerOrManager = false,
  currentUserId,
  onResetFilters,
  posts,
  courses,
  jobs,
  communities,
  supporters,
  services = [],
  projects = [],
  organizations = [],
  ventUnreadCount = 0,
  onNavigate,
  onOpenUserProfile,
  onShowJobDetails,
  onOpenPostModal,
  onOpenPortfolio,
  onOpenHelpCenter,
  onSignOut,
  notifications,
  onMarkAllRead,
  onDeleteAllNotifications,
  onNotificationClick,
  onDeleteNotification,
  onMarkNotificationUnread,
  onOpenMobileMenu,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [notifContextMenu, setNotifContextMenu] = useState<{
    item: NotificationItem;
    x: number;
    y: number;
  } | null>(null);
  const [seenGoldenIds, setSeenGoldenIds] = useState<Set<string>>(() => new Set());

  const notifRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const hasUnread = notifications.some((n) => n.unread);
  const unreadNotifCount = notifications.filter((n) => n.unread).length;
  const showGoldenBellDot = notifications.some(
    (n) =>
      n.unread &&
      String(n.targetTab).startsWith('epassport_payment:') &&
      !seenGoldenIds.has(n.id)
  );

  const isVerified = profile ? hasActivePassport(profile) : false;
  const gatedBadge = profile ? resolveProfileBadge(profile.badge, isVerified) : 'none';
  const badgeMeta = getStatusCircleMeta(gatedBadge, profile?.isOnline);

  useEffect(() => {
    const handleOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (notifMenuRef.current && !notifMenuRef.current.contains(target)) {
        setNotifContextMenu(null);
      }
      if (
        notifRef.current &&
        !notifRef.current.contains(target) &&
        !(notifMenuRef.current && notifMenuRef.current.contains(target))
      ) {
        setNotifOpen(false);
        setNotifContextMenu(null);
      }
      if (filterRef.current && !filterRef.current.contains(target)) {
        setFilterOpen(false);
      }
      if (launcherRef.current && !launcherRef.current.contains(target)) {
        setLauncherOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchDropdownOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (notifContextMenu) {
          setNotifContextMenu(null);
          return;
        }
        setNotifOpen(false);
        setFilterOpen(false);
        setLauncherOpen(false);
        setProfileOpen(false);
        setSearchDropdownOpen(false);
      }
    };
    if (
      notifOpen ||
      filterOpen ||
      launcherOpen ||
      profileOpen ||
      searchDropdownOpen ||
      notifContextMenu
    ) {
      document.addEventListener('pointerdown', handleOutside);
      window.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [
    notifOpen,
    filterOpen,
    launcherOpen,
    profileOpen,
    searchDropdownOpen,
    notifContextMenu,
  ]);

  const activeFilterCount =
    (searchScope !== 'All' ? 1 : 0) +
    (postFilter !== 'Latest' ? 1 : 0) +
    (jobFilter !== 'All' ? 1 : 0) +
    (courseCategory !== 'All' ? 1 : 0) +
    (communityFilter !== 'All' ? 1 : 0) +
    (supporterFilter !== 'All' ? 1 : 0) +
    (activeTab === 'owner_updates' && updatesFilter !== 'All' ? 1 : 0);

  const trimmedQuery = searchQuery.trim();
  const q = trimmedQuery.toLowerCase();

  const searchResults = useMemo(() => {
    if (!q) {
      return {
        supporters: [] as SupporterItem[],
        communities: [] as CommunityGroup[],
        courses: [] as CourseItem[],
        jobs: [] as JobItem[],
        services: [] as EcosystemRecord[],
        projects: [] as EcosystemRecord[],
        organizations: [] as EcosystemRecord[],
        posts: [] as FeedPost[],
        total: 0,
      };
    }

    const allow = (scope: SearchScope) => searchScope === 'All' || searchScope === scope;

    const matchedSupporters = allow('Supporters')
      ? supporters.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.role.toLowerCase().includes(q) ||
            s.guild.toLowerCase().includes(q) ||
            s.skills.some((skill) => skill.toLowerCase().includes(q))
        )
      : [];

    const matchedCommunities = allow('Communities')
      ? communities.filter(
          (g) =>
            g.name.toLowerCase().includes(q) ||
            g.category.toLowerCase().includes(q) ||
            g.description.toLowerCase().includes(q)
        )
      : [];

    const matchedCourses = allow('Courses')
      ? courses.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.instructor.toLowerCase().includes(q) ||
            c.category.toLowerCase().includes(q)
        )
      : [];

    const matchedJobs = allow('Opportunities')
      ? jobs.filter(
          (j) =>
            j.title.toLowerCase().includes(q) ||
            j.company.toLowerCase().includes(q) ||
            j.country.toLowerCase().includes(q) ||
            j.tags.some((t) => t.toLowerCase().includes(q))
        )
      : [];

    const matchedServices = allow('Services')
      ? services.filter((s) => {
          const cat = String(s.payload?.category ?? '').toLowerCase();
          const desc = String(s.payload?.description ?? '').toLowerCase();
          return (
            s.title.toLowerCase().includes(q) || cat.includes(q) || desc.includes(q)
          );
        })
      : [];

    const matchedProjects = allow('Projects')
      ? projects.filter((p) => {
          const desc = String(p.payload?.description ?? '').toLowerCase();
          const stack = Array.isArray(p.payload?.skills)
            ? p.payload.skills.join(' ').toLowerCase()
            : '';
          return (
            p.title.toLowerCase().includes(q) || desc.includes(q) || stack.includes(q)
          );
        })
      : [];

    const matchedOrganizations = allow('Organizations')
      ? organizations.filter((o) => {
          const sector = String(o.payload?.sector ?? '').toLowerCase();
          const desc = String(o.payload?.description ?? '').toLowerCase();
          return (
            o.title.toLowerCase().includes(q) || sector.includes(q) || desc.includes(q)
          );
        })
      : [];

    const matchedPosts = allow('Posts')
      ? posts.filter(
          (p) =>
            p.authorName.toLowerCase().includes(q) ||
            p.body.toLowerCase().includes(q) ||
            p.tag.toLowerCase().includes(q)
        )
      : [];

    return {
      supporters: matchedSupporters,
      communities: matchedCommunities,
      courses: matchedCourses,
      jobs: matchedJobs,
      services: matchedServices,
      projects: matchedProjects,
      organizations: matchedOrganizations,
      posts: matchedPosts,
      total:
        matchedSupporters.length +
        matchedCommunities.length +
        matchedCourses.length +
        matchedJobs.length +
        matchedServices.length +
        matchedProjects.length +
        matchedOrganizations.length +
        matchedPosts.length,
    };
  }, [
    q,
    searchScope,
    supporters,
    communities,
    courses,
    jobs,
    services,
    projects,
    organizations,
    posts,
    currentUserId,
  ]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (trimmedQuery) {
        setSearchDropdownOpen(false);
        onSearchSubmit();
      }
    } else if (e.key === 'Escape') {
      setSearchDropdownOpen(false);
    }
  };

  const renderFilterChip = (
    label: string,
    active: boolean,
    onClick: () => void
  ) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
        active
          ? 'bg-[#0F172A] text-white'
          : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0] hover:text-[#0F172A]'
      }`}
    >
      {label}
    </button>
  );

  const showLiveDropdown =
    trimmedQuery.length > 0 &&
    searchDropdownOpen &&
    activeTab !== 'owner_updates';

  const closeAllPanels = () => {
    setNotifOpen(false);
    setFilterOpen(false);
    setLauncherOpen(false);
    setProfileOpen(false);
    setSearchDropdownOpen(false);
    setNotifContextMenu(null);
  };

  return (
    <header className="sticky top-0 z-30 flex h-[60px] w-full items-center gap-2.5 border-b border-[#E2E8F0] bg-white/95 px-3 backdrop-blur-xs sm:px-5 lg:px-6">
      {/* Mobile menu trigger */}
      <button
        type="button"
        onClick={onOpenMobileMenu}
        aria-label="Open navigation menu"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A] min-[701px]:hidden cursor-pointer"
      >
        <Menu size={18} />
      </button>

      {/* Mobile KEVORD logo */}
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="shrink-0 min-[701px]:hidden cursor-pointer"
        aria-label="KEVORD Home"
      >
        <BrandLogo variant="sidebar" showText={false} />
      </button>

      {/* Global Search + Filter */}
      <div className="flex min-w-0 flex-1 items-center gap-2 max-w-[680px]">
        <div className="relative min-w-0 flex-1" ref={searchBoxRef}>
          <Search
            size={15}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#64748B]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setSearchDropdownOpen(true);
            }}
            onFocus={() => setSearchDropdownOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder="Search people, communities, courses, jobs, services, projects, organizations..."
            aria-label="Global search"
            className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pr-8 pl-9 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:border-[#0F172A] focus:bg-white focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#0F172A] cursor-pointer"
            >
              <X size={13} />
            </button>
          )}

          {showLiveDropdown && (
            <div className="absolute right-0 left-0 z-50 mt-1.5 max-h-[70vh] overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-xl">
              {searchResults.total === 0 ? (
                <div className="px-3 py-6 text-center text-[13px] text-[#64748B]">
                  No results matching <span className="font-medium text-[#0F172A]">“{trimmedQuery}”</span>.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {searchResults.supporters.length > 0 && (
                    <div>
                      <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                        People ({searchResults.supporters.length})
                      </div>
                      {searchResults.supporters.slice(0, 3).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            onOpenUserProfile(s.name);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-[10.5px] font-semibold text-white">
                            {s.initials}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-[#0F172A]">
                              {s.name}
                            </div>
                            <div className="truncate text-[11.5px] text-[#64748B]">
                              {s.role}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.communities.length > 0 && (
                    <div className="border-t border-[#F1F5F9] pt-2">
                      <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                        Communities ({searchResults.communities.length})
                      </div>
                      {searchResults.communities.slice(0, 2).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            onNavigate('community');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <Users size={15} className="shrink-0 text-[#1E3A8A]" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-[#0F172A]">
                              {c.name}
                            </div>
                            <div className="truncate text-[11.5px] text-[#64748B]">
                              {c.category} · {c.membersCount} members
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.courses.length > 0 && (
                    <div className="border-t border-[#F1F5F9] pt-2">
                      <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                        Courses ({searchResults.courses.length})
                      </div>
                      {searchResults.courses.slice(0, 2).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            onNavigate('courses');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <BookOpen size={15} className="shrink-0 text-[#1E3A8A]" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-[#0F172A]">
                              {c.title}
                            </div>
                            <div className="truncate text-[11.5px] text-[#64748B]">
                              {c.instructor} · {c.category}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.jobs.length > 0 && (
                    <div className="border-t border-[#F1F5F9] pt-2">
                      <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                        Jobs & Opportunities ({searchResults.jobs.length})
                      </div>
                      {searchResults.jobs.slice(0, 2).map((j) => (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            onShowJobDetails(j);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <Briefcase size={15} className="shrink-0 text-[#1E3A8A]" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-[#0F172A]">
                              {j.title}
                            </div>
                            <div className="truncate text-[11.5px] text-[#64748B]">
                              {j.company} · {j.rateLabel}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.services.length > 0 && (
                    <div className="border-t border-[#F1F5F9] pt-2">
                      <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                        Services ({searchResults.services.length})
                      </div>
                      {searchResults.services.slice(0, 2).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            onNavigate('marketplace_services');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <Wrench size={15} className="shrink-0 text-[#1E3A8A]" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-[#0F172A]">
                              {s.title}
                            </div>
                            <div className="truncate text-[11.5px] text-[#64748B]">
                              {String(s.payload?.category ?? 'Service')}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.projects.length > 0 && (
                    <div className="border-t border-[#F1F5F9] pt-2">
                      <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                        Projects ({searchResults.projects.length})
                      </div>
                      {searchResults.projects.slice(0, 2).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            onNavigate(
                              p.kind === 'freelance_project'
                                ? 'marketplace_freelance'
                                : 'collab_explore'
                            );
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <FolderKanban size={15} className="shrink-0 text-[#1E3A8A]" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-[#0F172A]">
                              {p.title}
                            </div>
                            <div className="truncate text-[11.5px] text-[#64748B]">
                              {p.kind === 'freelance_project' ? 'Freelance' : 'Collaboration'}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.organizations.length > 0 && (
                    <div className="border-t border-[#F1F5F9] pt-2">
                      <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                        Organizations ({searchResults.organizations.length})
                      </div>
                      {searchResults.organizations.slice(0, 2).map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            onNavigate('organizations');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <Building2 size={15} className="shrink-0 text-[#1E3A8A]" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-[#0F172A]">
                              {o.title}
                            </div>
                            <div className="truncate text-[11.5px] text-[#64748B]">
                              {String(o.payload?.sector ?? 'Organization')}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.posts.length > 0 && (
                    <div className="border-t border-[#F1F5F9] pt-2">
                      <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                        Posts ({searchResults.posts.length})
                      </div>
                      {searchResults.posts.slice(0, 2).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            onOpenPostModal(p);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <FileText size={15} className="shrink-0 text-[#1E3A8A]" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-[#0F172A]">
                              {p.authorName}
                            </div>
                            <div className="truncate text-[11.5px] text-[#64748B]">
                              {p.body}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setSearchDropdownOpen(false);
                      onSearchSubmit();
                    }}
                    className="mt-1 flex w-full items-center justify-center rounded-lg border-t border-[#E2E8F0] bg-[#F8FAFC] py-2 text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    View all {searchResults.total} results
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Filter button */}
        <div className="relative hidden sm:block" ref={filterRef}>
          <button
            type="button"
            onClick={() => {
              const next = !filterOpen;
              closeAllPanels();
              setFilterOpen(next);
            }}
            aria-expanded={filterOpen}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeFilterCount > 0
                ? 'border-[#0F172A] bg-[#0F172A] text-white'
                : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            <SlidersHorizontal size={14} />
            <span className="hidden lg:inline">Filter</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] font-semibold text-[#0F172A] tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          {filterOpen && (
            <div className="absolute right-0 z-50 mt-2 max-h-[75vh] w-[320px] overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xl">
              <div className="mb-3 flex items-center justify-between border-b border-[#F1F5F9] pb-2">
                <span className="font-display text-[13.5px] font-semibold text-[#0F172A]">
                  Search & Feed Filters
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="text-[12px] font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="space-y-3.5">
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                    Category
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {FILTER_SCOPES.map((scope) =>
                      renderFilterChip(scope, searchScope === scope, () =>
                        onSearchScopeChange(scope)
                      )
                    )}
                  </div>
                </div>
                <div className="border-t border-[#F1F5F9] pt-3">
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                    Posts
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {POST_FILTERS.map((f) =>
                      renderFilterChip(f, postFilter === f, () => onPostFilterChange(f))
                    )}
                  </div>
                </div>
                <div className="border-t border-[#F1F5F9] pt-3">
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                    Opportunities
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {JOB_FILTERS.map((f) =>
                      renderFilterChip(f, jobFilter === f, () => onJobFilterChange(f))
                    )}
                  </div>
                </div>
                <div className="border-t border-[#F1F5F9] pt-3">
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                    Courses
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COURSE_CATEGORIES.map((c) =>
                      renderFilterChip(c, courseCategory === c, () =>
                        onCourseCategoryChange(c)
                      )
                    )}
                  </div>
                </div>
                <div className="border-t border-[#F1F5F9] pt-3">
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                    Communities
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMUNITY_FILTERS.map((f) =>
                      renderFilterChip(f, communityFilter === f, () =>
                        onCommunityFilterChange(f)
                      )
                    )}
                  </div>
                </div>
                <div className="border-t border-[#F1F5F9] pt-3">
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                    Supporters
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SUPPORTER_FILTERS.map((f) =>
                      renderFilterChip(f, supporterFilter === f, () =>
                        onSupporterFilterChange(f)
                      )
                    )}
                  </div>
                </div>
                {isOwnerOrManager && onUpdatesFilterChange && (
                  <div className="border-t border-[#F1F5F9] pt-3">
                    <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
                      Updates
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {UPDATES_FILTERS.map((f) =>
                        renderFilterChip(f, updatesFilter === f, () => {
                          onUpdatesFilterChange(f);
                          if (activeTab !== 'owner_updates') {
                            onNavigate('owner_updates');
                          }
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Utility Controls */}
      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        {/* Messages shortcut (Vent) */}
        <button
          type="button"
          onClick={() => {
            closeAllPanels();
            onNavigate('vent');
          }}
          aria-label="Messages"
          title="Messages (Vent)"
          className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
            activeTab === 'vent'
              ? 'border-[#0F172A] bg-[#0F172A] text-white'
              : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
          }`}
        >
          <MessageSquare size={16} strokeWidth={1.85} />
          {ventUnreadCount > 0 && (
            <span className="absolute -top-1 -right-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#1E3A8A] px-1 py-0.5 text-[9.5px] font-semibold leading-none text-white tabular-nums">
              {formatNotificationCount(ventUnreadCount, 99)}
            </span>
          )}
        </button>

        {/* Notifications Bell (preserves all existing read/unread/delete/golden dot behavior) */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              const next = !notifOpen;
              closeAllPanels();
              setNotifOpen(next);
              if (next) {
                const unreadGoldenIds = notifications
                  .filter(
                    (n) =>
                      n.unread &&
                      String(n.targetTab).startsWith('epassport_payment:')
                  )
                  .map((n) => n.id);
                if (unreadGoldenIds.length > 0) {
                  setSeenGoldenIds((prevSet) => {
                    const merged = new Set(prevSet);
                    for (const id of unreadGoldenIds) merged.add(id);
                    return merged;
                  });
                }
              }
            }}
            aria-label="Notifications"
            title="Notifications"
            className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              notifOpen
                ? 'border-[#0F172A] bg-[#0F172A] text-white'
                : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            <Bell size={16} strokeWidth={1.85} />
            {hasUnread && (
              <span
                aria-label={
                  showGoldenBellDot
                    ? 'Unread E-Passport notification'
                    : `${unreadNotifCount} unread notifications`
                }
                className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ring-white ${
                  showGoldenBellDot ? 'bg-[#D97706]' : 'bg-[#1E3A8A]'
                }`}
              />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 z-50 mt-2 w-[310px] sm:w-[340px] rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xl">
              <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2">
                <span className="font-display text-[13.5px] font-semibold text-[#0F172A]">
                  Notifications
                </span>
                {notifications.length > 0 && (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!hasUnread}
                      onClick={onMarkAllRead}
                      className={`text-[11.5px] font-medium transition-colors ${
                        hasUnread
                          ? 'text-[#1E3A8A] hover:underline cursor-pointer'
                          : 'text-[#94A3B8] cursor-default'
                      }`}
                    >
                      Mark all read
                    </button>
                    {onDeleteAllNotifications && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifContextMenu(null);
                          onDeleteAllNotifications();
                        }}
                        className="text-[11.5px] font-medium text-[#DC2626] hover:underline cursor-pointer"
                      >
                        Delete all
                      </button>
                    )}
                  </div>
                )}
              </div>
              {notifications.length === 0 ? (
                <div className="py-6 text-center text-[12.5px] text-[#64748B]">
                  No notifications yet.
                </div>
              ) : (
                <div
                  onScroll={() => setNotifContextMenu(null)}
                  className="max-h-[340px] divide-y divide-[#F1F5F9] overflow-y-auto"
                >
                  {notifications.map((n) => {
                    const isPassportAccepted = String(n.targetTab).startsWith(
                      'epassport_payment:'
                    );
                    return (
                      <div
                        key={n.id}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const menuW = 168;
                          const menuH = 82;
                          const x = Math.min(
                            e.clientX,
                            window.innerWidth - menuW - 10
                          );
                          const y = Math.min(
                            e.clientY,
                            window.innerHeight - menuH - 10
                          );
                          setNotifContextMenu({
                            item: n,
                            x: Math.max(10, x),
                            y: Math.max(10, y),
                          });
                        }}
                        className="group flex w-full items-start gap-2 rounded-lg px-1.5 py-2.5 transition-colors hover:bg-[#F8FAFC]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setNotifContextMenu(null);
                            setNotifOpen(false);
                            onNotificationClick(n);
                          }}
                          className="flex min-w-0 flex-1 items-start gap-2.5 text-left cursor-pointer"
                        >
                          <span
                            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                              n.unread
                                ? isPassportAccepted
                                  ? 'bg-[#D97706]'
                                  : 'bg-[#1E3A8A]'
                                : 'bg-[#CBD5E1]'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] leading-snug text-[#0F172A]">
                              {n.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#64748B]">
                              {n.timeAgo}
                            </p>
                          </div>
                        </button>
                        {onDeleteNotification && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNotifContextMenu(null);
                              onDeleteNotification(n);
                            }}
                            aria-label="Delete notification"
                            title="Delete notification"
                            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:border-[#FECACA] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {notifContextMenu && (
            <div
              ref={notifMenuRef}
              role="menu"
              style={{
                left: `${notifContextMenu.x}px`,
                top: `${notifContextMenu.y}px`,
              }}
              className="fixed z-[100] w-[168px] rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onMarkNotificationUnread?.(notifContextMenu.item);
                  setNotifContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
              >
                <span className="h-2 w-2 rounded-full bg-[#1E3A8A]" />
                <span>Mark as unread</span>
              </button>
              {onDeleteNotification && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDeleteNotification(notifContextMenu.item);
                    setNotifContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[#DC2626] transition-colors hover:bg-[#FEE2E2] cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>Delete</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Six-Cube App Launcher */}
        <div className="relative" ref={launcherRef}>
          <button
            type="button"
            onClick={() => {
              const next = !launcherOpen;
              closeAllPanels();
              setLauncherOpen(next);
            }}
            aria-label="Open application launcher"
            aria-expanded={launcherOpen}
            title="Apps"
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              launcherOpen ||
              LAUNCHER_APPS.some((a) => a.id === activeTab)
                ? 'border-[#0F172A] bg-[#0F172A] text-white'
                : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            <LayoutGrid size={16} strokeWidth={1.85} />
          </button>

          {launcherOpen && (
            <div
              role="menu"
              aria-label="KEVORD Applications"
              className="absolute right-0 z-50 mt-2 w-[310px] sm:w-[344px] rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-xl"
            >
              <div className="mb-2.5 flex items-center justify-between px-1">
                <span className="font-display text-[13px] font-semibold text-[#0F172A]">
                  KEVORD Apps
                </span>
                <span className="text-[11px] font-medium text-[#64748B]">
                  6 Applications
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {LAUNCHER_APPS.map((app) => {
                  const Icon = app.icon;
                  const isActive = activeTab === app.id;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setLauncherOpen(false);
                        onNavigate(app.id);
                      }}
                      className={`group flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#0F172A] bg-[#0F172A] text-white'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#94A3B8] hover:bg-white'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                          isActive
                            ? 'bg-white/15 text-white'
                            : 'bg-white text-[#1E3A8A] border border-[#E2E8F0] group-hover:bg-[#0F172A] group-hover:text-white group-hover:border-[#0F172A]'
                        }`}
                      >
                        <Icon size={16} strokeWidth={1.85} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold leading-tight">
                          {app.name}
                        </div>
                        <div
                          className={`mt-0.5 text-[11px] leading-tight ${
                            isActive ? 'text-slate-300' : 'text-[#64748B]'
                          }`}
                        >
                          {app.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Avatar Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              const next = !profileOpen;
              closeAllPanels();
              setProfileOpen(next);
            }}
            aria-label="Account menu"
            aria-expanded={profileOpen}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white pl-1 pr-2 transition-colors hover:bg-[#F8FAFC] cursor-pointer"
          >
            <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-[11px] font-semibold text-white">
              {profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName || 'Profile'}
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                profile?.initials || 'ME'
              )}
              <span
                title={badgeMeta.meaning}
                className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${badgeMeta.dotClass}`}
              />
            </span>
            <ChevronDown size={13} className="hidden text-[#64748B] sm:block" />
          </button>

          {profileOpen && (
            <div
              role="menu"
              aria-label="User profile menu"
              className="absolute right-0 z-50 mt-2 w-[240px] rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl"
            >
              {profile && (
                <div className="mb-1 border-b border-[#F1F5F9] px-3 py-2">
                  <div className="truncate text-[13px] font-semibold text-[#0F172A]">
                    {profile.fullName || 'KEVORD Member'}
                  </div>
                  <div className="truncate text-[11.5px] text-[#64748B]">
                    {profile.headline || profile.passportRole || 'Verified Ecosystem'}
                  </div>
                </div>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate('profile');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <User size={15} className="text-[#64748B]" />
                <span>My Profile</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate('billing');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <IdCard size={15} className="text-[#64748B]" />
                <span>My E-Passport</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate('settings');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <Settings size={15} className="text-[#64748B]" />
                <span>Account Settings</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  if (onOpenHelpCenter) {
                    onOpenHelpCenter();
                  } else {
                    onNavigate('official');
                  }
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <HelpCircle size={15} className="text-[#64748B]" />
                <span>Help Center</span>
              </button>

              {onSignOut && (
                <div className="mt-1 border-t border-[#F1F5F9] pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    <LogOut size={15} />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
