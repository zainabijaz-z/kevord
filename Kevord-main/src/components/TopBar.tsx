import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Bell,
  BookOpen,
  Briefcase,
  FileText,
  Menu,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  CommunityFilter,
  CommunityGroup,
  CourseCategory,
  CourseItem,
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
} from '../types';
import {getStatusCircleMeta} from '../utils/profileBadge';
import {AccountBadges} from './AccountBadge';
import {formatCompactCount} from '../utils/formatCount';

interface TopBarProps {
  activeTab: NavTab;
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
  onNavigate: (tab: NavTab) => void;
  onOpenUserProfile: (name: string) => void;
  onShowJobDetails: (job: JobItem) => void;
  onOpenPostModal: (post: FeedPost) => void;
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
  'Posts',
  'Opportunities',
  'Courses',
  'Communities',
  'Supporters',
];

const POST_FILTERS: PostFilter[] = ['Latest', 'Top this week', 'Following'];

const JOB_FILTERS: JobFilter[] = [
  'All',
  'Remote',
  'Fixed price',
  'Hourly',
];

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

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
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
  onNavigate,
  onOpenUserProfile,
  onShowJobDetails,
  onOpenPostModal,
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
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [compactPlaceholder, setCompactPlaceholder] = useState(false);
  const [notifContextMenu, setNotifContextMenu] = useState<{
    item: NotificationItem;
    x: number;
    y: number;
  } | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const inputEl = searchInputRef.current;
    if (!inputEl) return;
    const updatePlaceholder = () => {
      setCompactPlaceholder(
        inputEl.clientWidth < 305 || window.innerWidth <= 700
      );
    };
    updatePlaceholder();
    window.addEventListener('resize', updatePlaceholder);
    if (typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', updatePlaceholder);
    }
    const observer = new ResizeObserver(updatePlaceholder);
    observer.observe(inputEl);
    return () => {
      window.removeEventListener('resize', updatePlaceholder);
      observer.disconnect();
    };
  }, []);

  const [seenGoldenIds, setSeenGoldenIds] = useState<Set<string>>(() => new Set());
  const hasUnread = notifications.some((n) => n.unread);
  const showGoldenBellDot = notifications.some(
    (n) =>
      n.unread &&
      String(n.targetTab).startsWith('epassport_payment:') &&
      !seenGoldenIds.has(n.id)
  );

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
        setSearchDropdownOpen(false);
      }
    };
    if (notifOpen || filterOpen || searchDropdownOpen || notifContextMenu) {
      document.addEventListener('pointerdown', handleOutside);
      window.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [notifOpen, filterOpen, searchDropdownOpen, notifContextMenu]);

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
        posts: [] as FeedPost[],
        jobs: [] as JobItem[],
        courses: [] as CourseItem[],
        communities: [] as CommunityGroup[],
        total: 0,
      };
    }

    const showPeople = searchScope === 'All' || searchScope === 'Supporters';
    const showPosts = searchScope === 'All' || searchScope === 'Posts';
    const showJobs = searchScope === 'All' || searchScope === 'Opportunities';
    const showCourses = searchScope === 'All' || searchScope === 'Courses';
    const showCommunities =
      searchScope === 'All' || searchScope === 'Communities';

    const matchedSupporters = showPeople
      ? supporters.filter((s) => {
          const rel =
            s.relationshipStatus ?? (s.isSupporter ? 'accepted' : 'none');
          if (supporterFilter === 'Recommended' && rel !== 'none') return false;
          if (supporterFilter === 'My supporters' && rel !== 'accepted') {
            return false;
          }
          if (supporterFilter === 'Pending' && rel !== 'pending_received') {
            return false;
          }
          if (supporterFilter === 'Sent' && rel !== 'pending_sent') {
            return false;
          }
          return (
            s.name.toLowerCase().includes(q) ||
            s.role.toLowerCase().includes(q) ||
            s.guild.toLowerCase().includes(q) ||
            s.skills.some((skill) => skill.toLowerCase().includes(q))
          );
        })
      : [];

    const matchedPosts = showPosts
      ? posts
          .filter((p) => {
            if (
              postFilter === 'Top this week' &&
              !(p.isTopThisWeek || p.likes >= 50)
            ) {
              return false;
            }
            if (postFilter === 'Following' && !p.isFollowing) return false;
            return (
              p.authorName.toLowerCase().includes(q) ||
              p.body.toLowerCase().includes(q) ||
              p.tag.toLowerCase().includes(q)
            );
          })
          .sort((a, b) =>
            postFilter === 'Top this week'
              ? b.likes - a.likes
              : b.createdAtOrder - a.createdAtOrder
          )
      : [];

    const matchedJobs = showJobs
      ? jobs.filter((j) => {
          if (jobFilter === 'Remote' && !j.isRemote) return false;
          if (jobFilter === 'Fixed price' && j.pricingType !== 'Fixed price') {
            return false;
          }
          if (jobFilter === 'Hourly' && j.pricingType !== 'Hourly') return false;
          return (
            j.title.toLowerCase().includes(q) ||
            j.company.toLowerCase().includes(q) ||
            j.country.toLowerCase().includes(q) ||
            j.tags.some((t) => t.toLowerCase().includes(q))
          );
        })
      : [];

    const matchedCourses = showCourses
      ? courses.filter((c) => {
          if (courseCategory === 'Enrolled' && !c.enrolled) {
            return false;
          }
          if (
            courseCategory !== 'All' &&
            courseCategory !== 'Enrolled' &&
            c.category !== courseCategory
          ) {
            return false;
          }
          return (
            c.title.toLowerCase().includes(q) ||
            c.instructor.toLowerCase().includes(q) ||
            c.category.toLowerCase().includes(q)
          );
        })
      : [];

    const matchedCommunities = showCommunities
      ? communities.filter((g) => {
          const isMember =
            g.ownerId === currentUserId ||
            g.members.some((m) => m.id === currentUserId);
          if (communityFilter === 'My communities' && !isMember) return false;
          if (communityFilter === 'Discover' && isMember) return false;
          if (communityFilter === 'Locked' && !g.inviteOnly) return false;
          return (
            g.name.toLowerCase().includes(q) ||
            g.category.toLowerCase().includes(q) ||
            g.description.toLowerCase().includes(q)
          );
        })
      : [];

    return {
      supporters: matchedSupporters,
      posts: matchedPosts,
      jobs: matchedJobs,
      courses: matchedCourses,
      communities: matchedCommunities,
      total:
        matchedSupporters.length +
        matchedPosts.length +
        matchedJobs.length +
        matchedCourses.length +
        matchedCommunities.length,
    };
  }, [
    q,
    searchScope,
    supporters,
    supporterFilter,
    posts,
    postFilter,
    jobs,
    jobFilter,
    courses,
    courseCategory,
    communities,
    communityFilter,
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
      className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
        active
          ? 'bg-[#6D28D9] text-white'
          : 'bg-[#EDE9FE] text-[#6D28D9] hover:bg-[#DDD6FE]'
      }`}
    >
      {label}
    </button>
  );

  const showLiveDropdown =
    trimmedQuery.length > 0 &&
    searchDropdownOpen &&
    activeTab !== 'owner_updates';

  return (
    <header className="mb-6 flex items-center gap-3">
      {/* Mobile menu trigger */}
      <button
        type="button"
        onClick={onOpenMobileMenu}
        aria-label="Open navigation menu"
        className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[10px] border border-[#E7E6EB] bg-white text-[#4B5563] hover:bg-[#EDE9FE] hover:text-[#4C1D95] min-[701px]:hidden cursor-pointer"
      >
        <Menu size={18} />
      </button>

      {/* Full-width Search Bar + Filter Button on its right side */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <div className="relative min-w-0 flex-1" ref={searchBoxRef}>
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#757575]"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (searchQuery.trim().length > 0) {
                setSearchDropdownOpen(true);
              }
            }}
            onChange={(e) => {
              const next = e.target.value;
              onSearchChange(next);
              setSearchDropdownOpen(next.trim().length > 0);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              activeTab !== 'home' || compactPlaceholder
                ? 'Search'
                : 'Search people, posts, courses, opportunities, communities...'
            }
            aria-label={
              activeTab !== 'home' || compactPlaceholder
                ? 'Search'
                : 'Search people, posts, courses, opportunities, communities'
            }
            className="h-[40px] w-full rounded-[12px] border border-[#E7E6EB] bg-white pr-9 pl-10 text-[13px] text-[#1F2937] placeholder:text-[#757575] transition-colors focus:border-[#6D28D9] focus:outline-none"
          />

          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                setSearchDropdownOpen(false);
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              title="Clear search"
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#6B7280] transition-colors hover:bg-[#EDE9FE] hover:text-[#4C1D95] cursor-pointer"
            >
              <X size={14} />
            </button>
          )}

          {/* Instant Live Search Dropdown */}
          {showLiveDropdown && (
            <div
              className="absolute right-0 left-0 z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-[16px] border border-[#E7E6EB] bg-white p-2.5"
              style={{boxShadow: 'var(--shadow-passport)'}}
            >
              {searchResults.total === 0 ? (
                <div className="px-3 py-5 text-center text-[13px] text-[#6B7280]">
                  No results found for "{trimmedQuery}".
                </div>
              ) : (
                <div className="space-y-2.5">
                  {searchResults.supporters.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                        <Users size={12} className="text-[#6D28D9]" />
                        <span>Supporters ({searchResults.supporters.length})</span>
                      </div>
                      <div className="space-y-0.5">
                        {searchResults.supporters.slice(0, 4).map((person) => {
                          const badgeMeta = getStatusCircleMeta(
                            person.badge,
                            person.isOnline
                          );
                          return (
                            <button
                              key={person.id}
                              type="button"
                              onClick={() => {
                                setSearchDropdownOpen(false);
                                onOpenUserProfile(person.name);
                              }}
                              className="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-[#F6F5FA] cursor-pointer"
                            >
                              <div className="relative inline-flex shrink-0">
                                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#C4B5FD] text-[11px] font-semibold text-[#4C1D95]">
                                  {person.initials}
                                </div>
                                <span
                                  className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${badgeMeta.dotClass}`}
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-[13px] font-semibold text-[#1F2937]">
                                    {person.name}
                                  </span>
                                  <AccountBadges
                                    isOwner={Boolean(person.isOwner)}
                                    isManager={Boolean(person.isManager)}
                                    isAdmin={Boolean(person.isAdmin)}
                                    isInstructor={Boolean(person.isInstructor)}
                                    isVerified={Boolean(person.isVerified)}
                                    passportType={person.passportType}
                                    hasSilverPassport={person.hasSilverPassport}
                                    hasGoldenPassport={person.hasGoldenPassport}
                                    size="xs"
                                  />
                                </div>
                                <div className="truncate text-[11px] text-[#6B7280]">
                                  {person.role}
                                </div>
                              </div>
                              <span className="shrink-0 rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-semibold text-[#4C1D95]">
                                {person.relationshipStatus === 'pending_received'
                                  ? 'Pending'
                                  : person.relationshipStatus === 'pending_sent'
                                    ? 'Sent'
                                    : person.isSupporter
                                      ? 'My supporter'
                                      : 'Member'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {searchResults.posts.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                        <FileText size={12} className="text-[#6D28D9]" />
                        <span>Posts ({searchResults.posts.length})</span>
                      </div>
                      <div className="space-y-0.5">
                        {searchResults.posts.slice(0, 4).map((post) => (
                          <button
                            key={post.id}
                            type="button"
                            onClick={() => {
                              setSearchDropdownOpen(false);
                              onOpenPostModal(post);
                            }}
                            className="flex w-full items-start justify-between gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-[#F6F5FA] cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[12px] font-semibold text-[#1F2937]">
                                {post.authorName}
                              </div>
                              <div className="line-clamp-1 text-[12px] text-[#4B5563]">
                                {post.body}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-semibold text-[#4C1D95]">
                              {post.tag}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.jobs.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                        <Briefcase size={12} className="text-[#6D28D9]" />
                        <span>Opportunities ({searchResults.jobs.length})</span>
                      </div>
                      <div className="space-y-0.5">
                        {searchResults.jobs.slice(0, 4).map((job) => (
                          <button
                            key={job.id}
                            type="button"
                            onClick={() => {
                              setSearchDropdownOpen(false);
                              onShowJobDetails(job);
                            }}
                            className="flex w-full items-center justify-between gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-[#F6F5FA] cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13px] font-semibold text-[#1F2937]">
                                {job.title}
                              </div>
                              <div className="truncate text-[11px] text-[#6B7280]">
                                {job.company} · {job.country}
                              </div>
                            </div>
                            <span className="shrink-0 text-[12px] font-semibold text-[#4C1D95] tabular-nums">
                              {job.rateLabel}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.courses.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                        <BookOpen size={12} className="text-[#6D28D9]" />
                        <span>Courses ({searchResults.courses.length})</span>
                      </div>
                      <div className="space-y-0.5">
                        {searchResults.courses.slice(0, 4).map((course) => (
                          <button
                            key={course.id}
                            type="button"
                            onClick={() => {
                              setSearchDropdownOpen(false);
                              onCourseCategoryChange(course.category);
                              onNavigate('courses');
                            }}
                            className="flex w-full items-center justify-between gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-[#F6F5FA] cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13px] font-semibold text-[#1F2937]">
                                {course.title}
                              </div>
                              <div className="truncate text-[11px] text-[#6B7280]">
                                {course.instructor} · {course.category}
                              </div>
                            </div>
                            <span className="shrink-0 text-[12px] font-semibold text-[#4C1D95] tabular-nums">
                              {Math.max(0, Number(course.price) || 0) === 0
                                ? 'Free'
                                : `PKR ${Math.max(0, Number(course.price) || 0).toLocaleString()}`}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.communities.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                        <Users size={12} className="text-[#6D28D9]" />
                        <span>
                          Communities ({searchResults.communities.length})
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        {searchResults.communities.slice(0, 3).map((group) => (
                          <button
                            key={group.id}
                            type="button"
                            onClick={() => {
                              setSearchDropdownOpen(false);
                              onNavigate('community');
                            }}
                            className="flex w-full items-center justify-between gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-[#F6F5FA] cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13px] font-semibold text-[#1F2937]">
                                {group.name}
                              </div>
                              <div className="truncate text-[11px] text-[#6B7280]">
                                {group.category} · {formatCompactCount(group.members.length)}{' '}
                                {group.members.length === 1 ? 'member' : 'members'}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="border-t border-[#E7E6EB] pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchDropdownOpen(false);
                        onSearchSubmit();
                      }}
                      className="flex w-full items-center justify-center rounded-[10px] bg-[#EDE9FE] py-2 text-[12px] font-semibold text-[#4C1D95] transition-colors hover:bg-[#DDD6FE] cursor-pointer"
                    >
                      View all results ({formatCompactCount(searchResults.total)})
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Comprehensive Filter Button at right side of Search Bar */}
        <div className="relative shrink-0" ref={filterRef}>
          <button
            type="button"
            onClick={() => setFilterOpen((prev) => !prev)}
            aria-label="Filter content and search results"
            aria-expanded={filterOpen}
            className={`flex h-[40px] items-center gap-2 rounded-[12px] border px-3.5 text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeFilterCount > 0
                ? 'border-[#6D28D9] bg-[#EDE9FE] text-[#4C1D95]'
                : 'border-[#E7E6EB] bg-white text-[#4B5563] hover:border-[#DDD6FE] hover:text-[#4C1D95]'
            }`}
          >
            <SlidersHorizontal size={15} strokeWidth={1.9} />
            <span className="hidden min-[701px]:inline">Filter</span>
            {activeFilterCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#6D28D9] px-1.5 text-[11px] font-semibold text-white tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          {filterOpen && (
            <div
              className="absolute right-0 z-50 mt-2 max-h-[75vh] w-[295px] overflow-y-auto rounded-[16px] border border-[#E7E6EB] bg-white p-4 sm:w-[350px]"
              style={{boxShadow: 'var(--shadow-passport)'}}
            >
              <div className="mb-3 flex items-center justify-between border-b border-[#E7E6EB] pb-2.5">
                <span className="font-display text-[14px] font-semibold text-[#4C1D95]">
                  Filters
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="text-[12px] font-semibold text-[#6D28D9] hover:underline cursor-pointer"
                  >
                    Reset all
                  </button>
                )}
              </div>

              <div className="space-y-4">
                {/* Section / Content Scope */}
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                    Category
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {FILTER_SCOPES.map((scope) =>
                      renderFilterChip(scope, searchScope === scope, () => {
                        onSearchScopeChange(scope);
                        if (!trimmedQuery) {
                          if (scope === 'Posts') onNavigate('home');
                          else if (scope === 'Opportunities') onNavigate('jobs');
                          else if (scope === 'Courses') onNavigate('courses');
                          else if (scope === 'Communities') onNavigate('community');
                          else if (scope === 'Supporters') onNavigate('supporters');
                        }
                      })
                    )}
                  </div>
                </div>

                {/* Posts Type */}
                <div className="border-t border-[#E7E6EB] pt-3">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                    Posts
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {POST_FILTERS.map((filter) =>
                      renderFilterChip(filter, postFilter === filter, () => {
                        onPostFilterChange(filter);
                        if (
                          !trimmedQuery &&
                          activeTab !== 'home' &&
                          activeTab !== 'search'
                        ) {
                          onNavigate('home');
                        }
                      })
                    )}
                  </div>
                </div>

                {/* Opportunities / Job Type */}
                <div className="border-t border-[#E7E6EB] pt-3">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                    Opportunities
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {JOB_FILTERS.map((filter) =>
                      renderFilterChip(filter, jobFilter === filter, () => {
                        onJobFilterChange(filter);
                        if (
                          !trimmedQuery &&
                          activeTab !== 'jobs' &&
                          activeTab !== 'search'
                        ) {
                          onNavigate('jobs');
                        }
                      })
                    )}
                  </div>
                </div>

                {/* Courses Category */}
                <div className="border-t border-[#E7E6EB] pt-3">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                    Courses
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COURSE_CATEGORIES.map((category) =>
                      renderFilterChip(
                        category,
                        courseCategory === category,
                        () => {
                          onCourseCategoryChange(category);
                          if (
                            !trimmedQuery &&
                            activeTab !== 'courses' &&
                            activeTab !== 'search'
                          ) {
                            onNavigate('courses');
                          }
                        }
                      )
                    )}
                  </div>
                </div>

                {/* Communities */}
                <div className="border-t border-[#E7E6EB] pt-3">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                    Communities
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMUNITY_FILTERS.map((filter) =>
                      renderFilterChip(filter, communityFilter === filter, () => {
                        onCommunityFilterChange(filter);
                        if (
                          !trimmedQuery &&
                          activeTab !== 'community' &&
                          activeTab !== 'search'
                        ) {
                          onNavigate('community');
                        }
                      })
                    )}
                  </div>
                </div>

                {/* Supporters */}
                <div className="border-t border-[#E7E6EB] pt-3">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                    Supporters
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SUPPORTER_FILTERS.map((filter) =>
                      renderFilterChip(filter, supporterFilter === filter, () => {
                        onSupporterFilterChange(filter);
                        if (
                          !trimmedQuery &&
                          activeTab !== 'supporters' &&
                          activeTab !== 'search'
                        ) {
                          onNavigate('supporters');
                        }
                      })
                    )}
                  </div>
                </div>

                {/* Updates (Owners & Managers) */}
                {isOwnerOrManager && onUpdatesFilterChange && (
                  <div className="border-t border-[#E7E6EB] pt-3">
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                      Updates
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {UPDATES_FILTERS.map((filter) =>
                        renderFilterChip(filter, updatesFilter === filter, () => {
                          onUpdatesFilterChange(filter);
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

      {/* 40px Notification Button with golden or violet dot */}
      <div className="relative shrink-0" ref={notifRef}>
        <button
          type="button"
          onClick={() => {
            setNotifOpen((prev) => {
              const next = !prev;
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
              return next;
            });
          }}
          aria-label="Notifications"
          className="relative flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[#E7E6EB] bg-white text-[#4B5563] transition-colors hover:border-[#DDD6FE] hover:text-[#4C1D95] cursor-pointer"
        >
          <Bell size={17} strokeWidth={1.85} />
          {hasUnread && (
            <span
              aria-label={
                showGoldenBellDot
                  ? 'Unread E-Passport notification'
                  : 'Unread notifications'
              }
              className={`absolute top-2.5 right-2.5 h-2 w-2 rounded-full ${
                showGoldenBellDot ? 'bg-[#D97706]' : 'bg-[#6D28D9]'
              }`}
            />
          )}
        </button>

        {notifOpen && (
          <div
            className="absolute right-0 z-40 mt-2 w-[310px] rounded-[16px] border border-[#E7E6EB] bg-white p-4"
            style={{boxShadow: 'var(--shadow-card)'}}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="font-display text-[14px] font-semibold text-[#4C1D95]">
                Notifications
              </span>
              {notifications.length > 0 && (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!hasUnread}
                    onClick={onMarkAllRead}
                    className={`text-[11.5px] font-semibold transition-colors ${
                      hasUnread
                        ? 'text-[#6D28D9] hover:underline cursor-pointer'
                        : 'text-[#9CA3AF] cursor-default'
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
                      className="text-[11.5px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
                    >
                      Delete all
                    </button>
                  )}
                </div>
              )}
            </div>
            {notifications.length === 0 ? (
              <div className="py-6 text-center text-[12px] text-[#6B7280]">
                No notifications yet.
              </div>
            ) : (
              <div
                onScroll={() => setNotifContextMenu(null)}
                className="max-h-[340px] divide-y divide-[#E7E6EB] overflow-y-auto"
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
                      className="group flex w-full items-start gap-2 rounded-[8px] px-1.5 py-2.5 transition-colors hover:bg-[#F6F5FA]"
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
                                : 'bg-[#6D28D9]'
                              : 'bg-[#E7E6EB]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] leading-snug text-[#1F2937]">
                            {n.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B7280]">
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
                          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-[#E7E6EB] bg-white text-[#6B7280] transition-colors hover:border-[#FECACA] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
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
              boxShadow: 'var(--shadow-passport)',
            }}
            className="fixed z-[100] w-[168px] rounded-[10px] border border-[#E7E6EB] bg-white p-1"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onMarkNotificationUnread?.(notifContextMenu.item);
                setNotifContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-[#1F2937] transition-colors hover:bg-[#EDE9FE] hover:text-[#4C1D95] cursor-pointer"
            >
              <span className="h-2 w-2 rounded-full bg-[#6D28D9]" />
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
                className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2] cursor-pointer"
              >
                <Trash2 size={13} />
                <span>Delete</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
