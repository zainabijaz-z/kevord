import React, {useEffect, useMemo, useState} from 'react';
import {Check, CheckCircle2, Clock, Lock, MessageCircle, Trash2, UserCog, UserMinus, UserPlus, X} from 'lucide-react';
import {
  AccountBadges,
  type AccountBadgeEditorConfig,
} from './AccountBadge';
import {PostCard} from './PostCard';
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
  PostFilter,
  SearchScope,
  SupporterFilter,
  SupporterItem,
} from '../types';
import {getStatusCircleMeta} from '../utils/profileBadge';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {formatCompactCount} from '../utils/formatCount';

interface SearchViewProps {
  query: string;
  onQueryChange: (q: string) => void;
  scope: SearchScope;
  onScopeChange: (scope: SearchScope) => void;
  postFilter?: PostFilter;
  courseCategory?: CourseCategory;
  jobFilter?: JobFilter;
  supporterFilter?: SupporterFilter;
  communityFilter?: CommunityFilter;
  posts: FeedPost[];
  currentUserId: string;
  currentUserName?: string;
  currentUserIsOwner?: boolean;
  currentUserIsActualOwner?: boolean;
  currentUserIsAdmin?: boolean;
  currentUserIsInstructor?: boolean;
  courses: CourseItem[];
  jobs: JobItem[];
  canApplyJobs?: boolean;
  applyBlockedReason?: string;
  communities: CommunityGroup[];
  supporters: SupporterItem[];
  services?: EcosystemRecord[];
  projects?: EcosystemRecord[];
  organizations?: EcosystemRecord[];
  onNavigate: (tab: NavTab) => void;
  onToggleEnroll: (courseId: string) => void;
  onDeleteCourse?: (courseId: string) => void;
  onManageCourse?: (course: CourseItem) => void;
  onApplyJob: (job: JobItem) => void;
  onToggleSupporter: (supporterId: string) => void;
  onRespondSupporter?: (
    senderId: string,
    action: 'accept' | 'decline'
  ) => void;
  onOpenUserProfile: (name: string) => void;
  onOpenVentChat?: (person: SupporterItem) => void;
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
  onToggleLike: (postId: string) => void;
  onAddComment: (postId: string, text: string) => void;
  onDeleteComment?: (postId: string, commentId: string) => void;
  onToggleCommentLike: (postId: string, commentId: string, replyId?: string) => void;
  onAddCommentReply: (
    postId: string,
    commentId: string,
    text: string,
    replyToAuthorId?: string
  ) => void;
  onDeleteCommentReply?: (
    postId: string,
    commentId: string,
    replyId: string
  ) => void;
  onDeletePost?: (postId: string) => void;
  savedPostIds?: Set<string>;
  onToggleRepost?: (postId: string) => void;
  onEditPost?: (
    postId: string,
    updates: {tag: FeedPost['tag']; body: string}
  ) => Promise<void> | void;
  onToggleSavePost?: (post: FeedPost) => void;
  onReportPost?: (
    postId: string,
    payload: {reason: string; details: string}
  ) => Promise<void> | void;
  onNotify?: (message: string) => void;
  onOpenPost?: (postId: string) => void;
  onShareToVent?: (post: FeedPost) => void;
}

const SCOPES: SearchScope[] = [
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

export const SearchView: React.FC<SearchViewProps> = ({
  query,
  onQueryChange,
  scope,
  onScopeChange,
  postFilter = 'Latest',
  courseCategory = 'All',
  jobFilter = 'All',
  supporterFilter = 'All',
  communityFilter = 'All',
  posts,
  currentUserId,
  currentUserName,
  currentUserIsOwner = false,
  currentUserIsActualOwner = false,
  currentUserIsAdmin = false,
  currentUserIsInstructor = false,
  courses,
  jobs,
  canApplyJobs = true,
  applyBlockedReason = 'Get the Silver E-Passport to apply',
  communities,
  supporters,
  services = [],
  projects = [],
  organizations = [],
  onNavigate,
  onToggleEnroll,
  onDeleteCourse,
  onManageCourse,
  onApplyJob,
  onToggleSupporter,
  onRespondSupporter,
  onOpenUserProfile,
  onOpenVentChat,
  onAdminUpdateBadges,
  updatingBadges = false,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onToggleCommentLike,
  onAddCommentReply,
  onDeleteCommentReply,
  onDeletePost,
  savedPostIds,
  onToggleRepost,
  onEditPost,
  onToggleSavePost,
  onReportPost,
  onNotify,
  onOpenPost,
  onShareToVent,
}) => {
  const [visiblePostCount, setVisiblePostCount] = useState(10);

  // Reset back to 10 recent posts whenever search query or filters change
  useEffect(() => {
    setVisiblePostCount(10);
  }, [query, scope, postFilter, courseCategory, jobFilter, supporterFilter, communityFilter]);

  const q = query.trim().toLowerCase();

  const matchedPosts = useMemo(() => {
    const filtered = posts
      .filter((p) => {
        if (postFilter === 'Top this week' && !(p.isTopThisWeek || p.likes >= 50)) {
          return false;
        }
        if (postFilter === 'Following' && !p.isFollowing) return false;
        if (!q) return true;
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
      );
    return filtered;
  }, [posts, postFilter, q]);

  const matchedCourses = useMemo(
    () =>
      courses.filter((c) => {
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
          !q ||
          c.title.toLowerCase().includes(q) ||
          c.instructor.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      }),
    [courses, courseCategory, q]
  );

  const matchedJobs = useMemo(
    () =>
      jobs.filter((j) => {
        if (jobFilter === 'Remote' && !j.isRemote) return false;
        if (jobFilter === 'Fixed price' && j.pricingType !== 'Fixed price') {
          return false;
        }
        if (jobFilter === 'Hourly' && j.pricingType !== 'Hourly') return false;
        return (
          !q ||
          j.title.toLowerCase().includes(q) ||
          j.company.toLowerCase().includes(q) ||
          j.tags.some((t) => t.toLowerCase().includes(q))
        );
      }),
    [jobs, jobFilter, q]
  );

  const matchedCommunities = useMemo(
    () =>
      communities.filter((g) => {
        const isMember =
          g.ownerId === currentUserId ||
          g.members.some((m) => m.id === currentUserId);
        if (communityFilter === 'My communities' && !isMember) return false;
        if (communityFilter === 'Discover' && isMember) return false;
        if (communityFilter === 'Locked' && !g.inviteOnly) return false;
        return (
          !q ||
          g.name.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q) ||
          g.description.toLowerCase().includes(q)
        );
      }),
    [communities, communityFilter, currentUserId, q]
  );

  const matchedSupporters = useMemo(
    () =>
      supporters.filter((s) => {
        const rel =
          s.relationshipStatus ?? (s.isSupporter ? 'accepted' : 'none');
        if (supporterFilter === 'My supporters' && rel !== 'accepted') {
          return false;
        }
        if (supporterFilter === 'Pending' && rel !== 'pending_received') {
          return false;
        }
        if (supporterFilter === 'Sent' && rel !== 'pending_sent') return false;
        return (
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.role.toLowerCase().includes(q) ||
          s.guild.toLowerCase().includes(q) ||
          s.skills.some((skill) => skill.toLowerCase().includes(q))
        );
      }),
    [supporters, supporterFilter, q]
  );

  const matchedServices = useMemo(
    () =>
      services.filter((s) => {
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          String(s.payload?.category ?? '').toLowerCase().includes(q) ||
          String(s.payload?.description ?? '').toLowerCase().includes(q)
        );
      }),
    [services, q]
  );

  const matchedProjects = useMemo(
    () =>
      projects.filter((p) => {
        if (!q) return true;
        const stack = Array.isArray(p.payload?.skills)
          ? p.payload.skills.join(' ').toLowerCase()
          : '';
        return (
          p.title.toLowerCase().includes(q) ||
          String(p.payload?.description ?? '').toLowerCase().includes(q) ||
          stack.includes(q)
        );
      }),
    [projects, q]
  );

  const matchedOrganizations = useMemo(
    () =>
      organizations.filter((o) => {
        if (!q) return true;
        return (
          o.title.toLowerCase().includes(q) ||
          String(o.payload?.sector ?? '').toLowerCase().includes(q) ||
          String(o.payload?.description ?? '').toLowerCase().includes(q)
        );
      }),
    [organizations, q]
  );

  const showPosts = scope === 'All' || scope === 'Posts';
  const showCourses = scope === 'All' || scope === 'Courses';
  const showJobs = scope === 'All' || scope === 'Opportunities';
  const showCommunities = scope === 'All' || scope === 'Communities';
  const showSupporters = scope === 'All' || scope === 'Supporters';
  const showServices = scope === 'All' || scope === 'Services';
  const showProjects = scope === 'All' || scope === 'Projects';
  const showOrganizations = scope === 'All' || scope === 'Organizations';

  const visiblePosts = matchedPosts.slice(0, visiblePostCount);
  const remainingPosts = matchedPosts.length - visiblePosts.length;

  const totalResults =
    (showPosts ? matchedPosts.length : 0) +
    (showCourses ? matchedCourses.length : 0) +
    (showJobs ? matchedJobs.length : 0) +
    (showCommunities ? matchedCommunities.length : 0) +
    (showSupporters ? matchedSupporters.length : 0) +
    (showServices ? matchedServices.length : 0) +
    (showProjects ? matchedProjects.length : 0) +
    (showOrganizations ? matchedOrganizations.length : 0);

  return (
    <div className="space-y-5">
      {/* Scope Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {SCOPES.map((item) => {
          const active = scope === item;
          return (
            <button
              key={item}
              type="button"
              onClick={() => onScopeChange(item)}
              className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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

      {totalResults === 0 ? (
        <div
          className="rounded-[16px] border border-[#E2E8F0] bg-white p-8 text-center"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          <p className="text-[14px] text-[#6B7280]">
            No results found for "{query}".
          </p>
          <button
            type="button"
            onClick={() => {
              onQueryChange('');
              onScopeChange('All');
            }}
            className="mt-3 rounded-[10px] bg-[#0F172A] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {showPosts && matchedPosts.length > 0 && (
            <section className="space-y-3">
              <div className="space-y-3.5">
                {visiblePosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUserId={currentUserId}
                    currentUserName={currentUserName}
                    currentUserIsOwner={currentUserIsOwner}
                    currentUserIsAdmin={currentUserIsAdmin}
                    saved={savedPostIds?.has(post.id) ?? false}
                    onToggleLike={onToggleLike}
                    onToggleRepost={onToggleRepost}
                    onEditPost={onEditPost}
                    onToggleSavePost={onToggleSavePost}
                    onReportPost={onReportPost}
                    onNotify={onNotify}
                    onOpenPost={onOpenPost}
                    onShareToVent={onShareToVent}
                    onAddComment={onAddComment}
                    onDeleteComment={onDeleteComment}
                    onToggleCommentLike={onToggleCommentLike}
                    onAddCommentReply={onAddCommentReply}
                    onDeleteCommentReply={onDeleteCommentReply}
                    onAuthorClick={onOpenUserProfile}
                    onDeletePost={onDeletePost}
                  />
                ))}
              </div>

              {remainingPosts > 0 && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisiblePostCount((prev) => prev + 10)}
                    className="h-[40px] rounded-[10px] border border-[#0F172A] bg-white px-6 text-[13px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer tabular-nums"
                  >
                    Show more
                  </button>
                </div>
              )}
            </section>
          )}

          {showCourses && matchedCourses.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                  Courses ({formatCompactCount(matchedCourses.length)})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="text-[13px] font-semibold text-[#0F172A] hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {matchedCourses.map((course) => {
                  const isCourseCreator = Boolean(
                    currentUserId && course.creatorId === currentUserId
                  );
                  const canManageCourse = Boolean(
                    currentUserIsOwner ||
                      currentUserIsAdmin ||
                      (currentUserIsInstructor && isCourseCreator)
                  );
                  const isFull = course.seatsLeft === 0 && !course.enrolled;
                  const safeBannerUrl = getSafeImageUrl(course.bannerUrl);
                  const coursePrice = Math.max(0, Number(course.price) || 0);
                  return (
                    <div
                      key={course.id}
                      className="flex flex-col justify-between overflow-hidden rounded-[16px] border border-[#E2E8F0] bg-white"
                      style={{boxShadow: 'var(--shadow-card)'}}
                    >
                      {safeBannerUrl && (
                        <div className="h-[88px] w-full shrink-0 overflow-hidden border-b border-[#E2E8F0]/70 bg-[#F1F5F9]">
                          <img
                            src={safeBannerUrl}
                            alt={`${course.title} banner`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <h3 className="font-display text-[15px] font-semibold text-[#1F2937]">
                            {course.title}
                          </h3>
                          <p className="mt-1 text-[12px] text-[#6B7280]">
                            Instructor: {course.instructor}
                          </p>
                          <p className="mt-1 text-[11.5px] font-medium text-[#0F172A] tabular-nums">
                            {course.seatsLeft === null
                              ? 'Unlimited seats'
                              : `${course.seatsLeft} seats left`}
                          </p>
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-2">
                          <span className="font-display text-[15px] font-semibold text-[#0F172A] tabular-nums">
                            {coursePrice === 0 ? 'Free' : `PKR ${coursePrice.toLocaleString()}`}
                          </span>
                          <div className="flex items-center gap-2">
                            {canManageCourse && onManageCourse && (
                              <button
                                type="button"
                                onClick={() => onManageCourse(course)}
                                aria-label={`Manage ${course.title}`}
                                title="Manage course learners"
                                className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                              >
                                <UserCog size={14} />
                              </button>
                            )}
                            {(currentUserIsOwner || currentUserIsAdmin) && onDeleteCourse && (
                              <button
                                type="button"
                                onClick={() => onDeleteCourse(course.id)}
                                aria-label={`Delete ${course.title}`}
                                title="Delete course"
                                className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] border border-[#FECACA] bg-white text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                            {isCourseCreator ? (
                              <span className="inline-flex h-[34px] items-center rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12px] font-semibold text-[#0F172A] whitespace-nowrap">
                                Your course
                              </span>
                            ) : course.enrolled ? (
                              <span className="inline-flex h-[34px] items-center gap-1 rounded-[10px] border border-[#CBD5E1] bg-[#F1F5F9] px-3 text-[12px] font-semibold text-[#0F172A] whitespace-nowrap">
                                <Check size={13} />
                                <span>Enrolled</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={isFull}
                                onClick={() => onToggleEnroll(course.id)}
                                className={`h-[34px] rounded-[10px] px-4 text-[12px] font-semibold whitespace-nowrap ${
                                  isFull
                                    ? 'border border-[#E2E8F0] bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
                                    : 'bg-[#0F172A] text-white hover:bg-[#1E293B] cursor-pointer'
                                }`}
                              >
                                {isFull
                                  ? 'Full'
                                  : coursePrice > 0
                                    ? `Enroll · PKR ${coursePrice.toLocaleString()}`
                                    : 'Enroll Free'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {showJobs && matchedJobs.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                  Opportunities ({formatCompactCount(matchedJobs.length)})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('jobs')}
                  className="text-[13px] font-semibold text-[#0F172A] hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>
              <div className="space-y-3">
                {matchedJobs.map((job) => {
                  const isOwnJob = Boolean(
                    job.postedById && currentUserId && job.postedById === currentUserId
                  );
                  const canApplyThisJob = !isOwnJob && canApplyJobs;
                  return (
                    <div
                      key={job.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-[#E2E8F0] bg-white px-5 py-4"
                      style={{boxShadow: 'var(--shadow-card)'}}
                    >
                      <div>
                        <h3 className="font-display text-[15px] font-semibold text-[#1F2937]">
                          {job.title}
                        </h3>
                        <p className="text-[12px] text-[#6B7280]">
                          {job.company}, {job.country} | {job.rateLabel}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isOwnJob || (!job.applied && !canApplyThisJob)}
                        title={
                          isOwnJob
                            ? 'Locked — you posted this job'
                            : job.applied
                              ? 'Applied'
                              : !canApplyThisJob
                                ? applyBlockedReason
                                : 'Apply'
                        }
                        onClick={() => onApplyJob(job)}
                        className={`inline-flex h-[34px] items-center gap-1.5 rounded-[10px] px-4 text-[12px] font-semibold transition-colors whitespace-nowrap ${
                          isOwnJob
                            ? 'border border-[#E2E8F0] bg-[#F3F4F6] text-[#6B7280] cursor-not-allowed'
                            : job.applied
                              ? 'border border-[#0F172A] bg-white text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer'
                              : canApplyThisJob
                                ? 'bg-[#0F172A] text-white hover:bg-[#1E293B] cursor-pointer'
                                : 'border border-[#E2E8F0] bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
                        }`}
                      >
                        {isOwnJob ? (
                          <Lock size={12} />
                        ) : job.applied ? (
                          <CheckCircle2 size={13} />
                        ) : !canApplyThisJob ? (
                          <Lock size={12} />
                        ) : null}
                        <span>
                          {isOwnJob
                            ? 'Locked · Your job'
                            : job.applied
                              ? 'Applied'
                              : 'Apply'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {showCommunities && matchedCommunities.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                  Communities ({formatCompactCount(matchedCommunities.length)})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('community')}
                  className="text-[13px] font-semibold text-[#0F172A] hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {matchedCommunities.map((group) => (
                  <div
                    key={group.id}
                    className="rounded-[16px] border border-[#E2E8F0] bg-white p-4"
                    style={{boxShadow: 'var(--shadow-card)'}}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                        {group.name}
                      </h3>
                      <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                        {group.category}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-[#4B5563]">
                      {group.description}
                    </p>
                    <p className="mt-2 text-[11px] text-[#6B7280] tabular-nums">
                      {formatCompactCount(group.members.length)}{' '}
                      {group.members.length === 1 ? 'member' : 'members'}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {showSupporters && matchedSupporters.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                  Supporters ({formatCompactCount(matchedSupporters.length)})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('supporters')}
                  className="text-[13px] font-semibold text-[#0F172A] hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {matchedSupporters.map((person) => {
                  const badgeMeta = getStatusCircleMeta(
                    person.badge,
                    person.isOnline
                  );
                  return (
                    <div
                      key={person.id}
                      className="flex items-center justify-between gap-3 rounded-[16px] border border-[#E2E8F0] bg-white p-4"
                      style={{boxShadow: 'var(--shadow-card)'}}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative inline-flex shrink-0">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#CBD5E1] text-[13px] font-semibold text-[#0F172A]">
                            {person.initials}
                          </div>
                          <span
                            title={badgeMeta.meaning}
                            aria-label={badgeMeta.meaning}
                            className={`absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-[2.5px] border-white ${badgeMeta.dotClass}`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenUserProfile(person.name)}
                              className="block max-w-full truncate text-left font-display text-[14px] font-semibold text-[#1F2937] hover:text-[#0F172A] cursor-pointer"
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
                                (currentUserIsActualOwner ||
                                  ((currentUserIsOwner || currentUserIsAdmin) &&
                                    !person.isOwner))
                                  ? ({
                                      canEditOwner: Boolean(currentUserIsActualOwner),
                                      canEditManager: currentUserIsOwner,
                                      canEditAdmin: currentUserIsOwner,
                                      canEditInstructor: currentUserIsOwner,
                                      canEditVerified:
                                        Boolean(currentUserIsActualOwner) ||
                                        ((currentUserIsOwner || currentUserIsAdmin) &&
                                          !person.isOwner),
                                      disableOwnerRemoval: Boolean(
                                        currentUserId &&
                                          person.id === currentUserId &&
                                          person.isOwner
                                      ),
                                      disableManagerRemoval: Boolean(
                                        currentUserId &&
                                          person.id === currentUserId &&
                                          !currentUserIsActualOwner &&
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
                          {person.role &&
                            person.role.trim().toLowerCase() !== 'kevord member' &&
                            person.role.trim().toLowerCase() !== 'axion member' && (
                              <p className="truncate text-[12px] text-[#6B7280]">
                                {person.role}
                              </p>
                            )}
                        </div>
                      </div>
                      {person.relationshipStatus === 'pending_received' &&
                      onRespondSupporter ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onRespondSupporter(person.id, 'accept')
                            }
                            className="inline-flex h-[32px] items-center gap-1 rounded-[10px] bg-[#0F172A] px-2.5 text-[12px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                          >
                            <Check size={13} />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRespondSupporter(person.id, 'decline')
                            }
                            aria-label={`Decline ${person.name}`}
                            className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-[10px] bg-[#FEE2E2] text-[#DC2626] hover:bg-[#FECACA] cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : person.relationshipStatus === 'pending_sent' ? (
                        <button
                          type="button"
                          onClick={() => onToggleSupporter(person.id)}
                          className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-[10px] bg-[#F3F4F6] px-3 text-[12px] font-semibold text-[#4B5563] transition-colors hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Clock size={12} />
                          <span>Cancel</span>
                        </button>
                      ) : (
                        <div className="flex shrink-0 items-center gap-1.5">
                          {person.isSupporter && onOpenVentChat && (
                            <button
                              type="button"
                              onClick={() => onOpenVentChat(person)}
                              aria-label={`Message ${person.name} in Vent`}
                              title={`Message ${person.name} in Vent`}
                              className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#4B5563] transition-colors hover:bg-[#F8FAFC] hover:text-[#1F2937] cursor-pointer"
                            >
                              <MessageCircle size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleSupporter(person.id)}
                            className={`inline-flex h-[32px] shrink-0 items-center gap-1 rounded-[10px] px-3 text-[12px] font-semibold transition-colors cursor-pointer ${
                              person.isSupporter
                                ? 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#FEE2E2] hover:text-[#DC2626]'
                                : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                            }`}
                          >
                            {person.isSupporter ? (
                              <>
                                <UserMinus size={13} />
                                <span>Remove</span>
                              </>
                            ) : (
                              <>
                                <UserPlus size={13} />
                                <span>Add</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {showServices && matchedServices.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Services ({matchedServices.length})
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {matchedServices.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onNavigate('marketplace_services')}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-4 text-left hover:border-[#94A3B8] cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold text-[#1E3A8A] uppercase">
                      {String(s.payload?.category ?? 'Service')}
                    </div>
                    <div className="mt-1 font-semibold text-[#0F172A]">{s.title}</div>
                    <div className="mt-1 line-clamp-2 text-[12.5px] text-[#64748B]">
                      {String(s.payload?.description ?? '')}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {showProjects && matchedProjects.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Projects ({matchedProjects.length})
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {matchedProjects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      onNavigate(
                        p.kind === 'freelance_project'
                          ? 'marketplace_freelance'
                          : 'collab_explore'
                      )
                    }
                    className="rounded-xl border border-[#E2E8F0] bg-white p-4 text-left hover:border-[#94A3B8] cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold text-[#1E3A8A] uppercase">
                      {p.kind === 'freelance_project' ? 'Freelance Project' : 'Collaboration'}
                    </div>
                    <div className="mt-1 font-semibold text-[#0F172A]">{p.title}</div>
                    <div className="mt-1 line-clamp-2 text-[12.5px] text-[#64748B]">
                      {String(p.payload?.description ?? '')}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {showOrganizations && matchedOrganizations.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Organizations ({matchedOrganizations.length})
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {matchedOrganizations.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => onNavigate('organizations')}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-4 text-left hover:border-[#94A3B8] cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold text-[#1E3A8A] uppercase">
                      {String(o.payload?.sector ?? 'Organization')}
                    </div>
                    <div className="mt-1 font-semibold text-[#0F172A]">{o.title}</div>
                    <div className="mt-1 line-clamp-2 text-[12.5px] text-[#64748B]">
                      {String(o.payload?.description ?? '')}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
