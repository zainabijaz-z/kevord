import {ArrowLeft, CheckCircle2, Menu, ShieldAlert, ShieldCheck, X} from 'lucide-react';
import {Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {apiRequest} from './lib/api';
import {
  broadcastSessionClaimed,
  clearClientSessionId,
  getClientSessionId,
  getOrCreateClientSessionId,
  onSessionReplaced,
  rotateClientSessionId,
  subscribeToSessionReplacedBroadcast,
} from './lib/sessionGuard';
import {AuthScreen, type AuthCompletionPayload} from './components/AuthScreen';
import {CourseDetailModal} from './components/CourseDetailModal';
import {HomeView} from './components/HomeView';
import {ConfirmDialog} from './components/ConfirmDialog';
import {
  AddJobModal,
  type AdminDirectoryPerson,
  AdminManageSupportersModal,
  BillingActionModal,
  type BillingActionConfirmPayload,
  CommunityDetailModal,
  CreateCommunityModal,
  CreateCourseModal,
  EditProfileModal,
  type EditProfileSection,
  JobApplicantsModal,
  JobApplyModal,
  JobDetailsModal,
  ManageCourseAdminModal,
  NewPostModal,
  PassportVerifyModal,
} from './components/Modals';
import {CustomHtmlOverrideView} from './components/CustomHtmlOverrideView';
import {ProfileIntroModal} from './components/ProfileIntroModal';
import {
  OwnerAcceptPassportModal,
  PassportPaymentModal,
} from './components/PassportRequestModals';
import {PostCard} from './components/PostCard';
import {RightSidebar} from './components/RightSidebar';
import {Sidebar} from './components/Sidebar';
import {TopBar} from './components/TopBar';
import {applyAppTheme, getStoredTheme, type AppTheme} from './utils/theme';

const BillingView = lazy(() =>
  import('./components/BillingView').then((m) => ({default: m.BillingView}))
);
const CommunityView = lazy(() =>
  import('./components/CommunityView').then((m) => ({default: m.CommunityView}))
);
const CoursesView = lazy(() =>
  import('./components/CoursesView').then((m) => ({default: m.CoursesView}))
);
const JobsView = lazy(() =>
  import('./components/JobsView').then((m) => ({default: m.JobsView}))
);
const OwnerPassportRequestsPanel = lazy(() =>
  import('./components/OwnerPassportRequestsPanel').then((m) => ({
    default: m.OwnerPassportRequestsPanel,
  }))
);
const OwnerUpdatesPanel = lazy(() =>
  import('./components/OwnerUpdatesPanel').then((m) => ({
    default: m.OwnerUpdatesPanel,
  }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({default: m.ProfileView}))
);
const SearchView = lazy(() =>
  import('./components/SearchView').then((m) => ({default: m.SearchView}))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({default: m.SettingsView}))
);
const SupportersView = lazy(() =>
  import('./components/SupportersView').then((m) => ({
    default: m.SupportersView,
  }))
);
const VentPanel = lazy(() =>
  import('./components/VentPanel').then((m) => ({default: m.VentPanel}))
);
const OfficialView = lazy(() =>
  import('./components/OfficialView').then((m) => ({default: m.OfficialView}))
);
const MarketplaceView = lazy(() =>
  import('./components/MarketplaceView').then((m) => ({default: m.MarketplaceView}))
);
const CollaborationView = lazy(() =>
  import('./components/CollaborationView').then((m) => ({default: m.CollaborationView}))
);
const NotificationsView = lazy(() =>
  import('./components/NotificationsView').then((m) => ({default: m.NotificationsView}))
);
const EventsView = lazy(() =>
  import('./components/AppLauncherViews').then((m) => ({default: m.EventsView}))
);
const SkillExchangeView = lazy(() =>
  import('./components/AppLauncherViews').then((m) => ({default: m.SkillExchangeView}))
);
const OrganizationsView = lazy(() =>
  import('./components/AppLauncherViews').then((m) => ({default: m.OrganizationsView}))
);
const CredentialsView = lazy(() =>
  import('./components/AppLauncherViews').then((m) => ({default: m.CredentialsView}))
);
const SavedItemsView = lazy(() =>
  import('./components/AppLauncherViews').then((m) => ({default: m.SavedItemsView}))
);
import {
  INITIAL_BILLING,
  INITIAL_COMMUNITIES,
  INITIAL_COURSES,
  INITIAL_JOBS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_PROFILE,
  INITIAL_SETTINGS,
  INITIAL_SUPPORTERS,
} from './data/mockData';
import type {
  BillingState,
  CommunityCategory,
  CommunityFilter,
  CommunityGroup,
  CommunityMember,
  CourseCategory,
  CourseItem,
  EcosystemRecord,
  FeedPost,
  JobApplicationItem,
  JobFilter,
  JobItem,
  MessageRetentionPeriod,
  NavTab,
  NotificationItem,
  OfficialTab,
  OwnerDirectoryEntry,
  PassportPlanInfo,
  PassportRequestRecord,
  PassportType,
  PendingWorkItem,
  PostFilter,
  ScheduledPostItem,
  SearchScope,
  SettingsState,
  SiteLiveState,
  SupporterFilter,
  UpdatesFilter,
  SupporterItem,
  UserPassportType,
  UserProfile,
  VentMessage,
} from './types';
import {
  createEcosystemRecord,
  deleteEcosystemRecord,
  fetchEcosystemRecords,
} from './services/ecosystemService';
import {
  broadcastVentEvent,
  deleteVentMessage,
  editVentMessage,
  fetchVentConversations,
  fetchVentMessages,
  formatVentTimePk,
  markVentMessageEdited,
  readDemoVentMessages,
  readOpenVentPeerIds,
  readVentEditedMap,
  readVentLastReadMap,
  saveDemoVentMessages,
  saveOpenVentPeerIds,
  saveVentLastReadMap,
  sendVentMessage,
  subscribeToVentBroadcast,
} from './services/ventService';
import {
  fetchPublicSiteLiveState,
  subscribeToSiteLiveState,
} from './services/siteUpdatesService';
import {subscribeToLiveEvents} from './lib/liveEvents';
import {getSupabaseClient, isSupabaseConfigured} from './lib/supabase';
import {
  checkCurrentUserTwoFactorStatus,
  deleteAccount,
  signOutAccount,
  updateAccountEmail,
  updateAccountPassword,
} from './services/authService';
import {
  depositBillingFunds,
  fetchBillingOverview,
  purchaseVerifiedPassport,
  updateSelectedPayoutMethod,
  withdrawBillingFunds,
} from './services/billingService';
import {
  addCommentReply,
  addPostComment,
  cancelScheduledPostById,
  createPost,
  deleteCommentReply,
  deletePostById,
  deletePostComment,
  fetchPosts,
  fetchScheduledPosts,
  reportFeedPost,
  subscribeToFeedUpdates,
  toggleCommentOrReplyLike,
  togglePostLike,
  togglePostRepost,
  updateFeedPost,
} from './services/postsService';
import {
  addCommunityMember,
  broadcastCommunityMessage,
  broadcastCommunityMessageDelete,
  broadcastCommunityMessageEdit,
  createCommunity,
  deleteCommunity,
  deleteCommunityMessage,
  editCommunityMessage,
  fetchCommunities,
  joinCommunity,
  leaveCommunity,
  removeCommunityMember,
  reportCommunity,
  sendCommunityMessage,
  subscribeToCommunityBroadcast,
  subscribeToCommunityMessages,
  updateCommunity,
} from './services/communityService';
import {
  adminAddCourseUser,
  adminRemoveCourseUser,
  createCourse,
  deleteCourseById,
  fetchCourses,
  reportCourse,
  subscribeToCourseUpdates,
  toggleCourseEnrollment,
  updateCourseBanner,
  updateCourseDetails,
  updateCourseMeetingLink,
  updateCourseOwner,
} from './services/coursesService';
import {
  deleteAllNotifications,
  deleteNotification,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationUnread,
  subscribeToNotifications,
} from './services/notificationsService';
import {
  applyToOpportunity,
  createOpportunity,
  deleteOpportunity,
  fetchOpportunities,
  fetchOpportunityApplications,
  reportOpportunity,
  subscribeToOpportunityUpdates,
  updateOpportunity,
  updateOpportunityApplicationStatus,
} from './services/opportunitiesService';
import {
  deleteUserByAdmin,
  fetchMyProfile,
  fetchProfileDirectory,
  fetchUserSettings,
  fetchVerifiedPassportDetails,
  sendPresenceHeartbeat,
  sendPresenceOffline,
  subscribeToOnlinePresence,
  subscribeToProfileUpdates,
  updateMyProfile,
  updateUserBadgesByAdmin,
  updateUserSettings,
} from './services/profileService';
import {
  adminAddUserSupporter,
  adminRemoveUserSupporter,
  fetchSupporters,
  fetchUserSupportersByAdmin,
  removeOrCancelSupporter,
  respondToSupporterRequest,
  sendSupporterRequest,
  subscribeToSupporterRequests,
} from './services/supporterService';
import {
  acceptPassportRequest,
  cancelPassportRequest,
  confirmPassportRequest,
  DEFAULT_PASSPORT_PLANS,
  fetchPassportRequestById,
  fetchPassportRequests,
  submitPassportPaymentProof,
  submitPassportRequest,
  subscribeToPassportRequests,
} from './services/passportRequestService';
import {formatCompactCount} from './utils/formatCount';
import {
  getPassportType,
  hasActivePassport,
  hasEmployerPassport,
  hasGoldenPassport,
  hasSilverPassport,
  hasTalentPassport,
  resolveProfileBadge,
} from './utils/profileBadge';
import {
  appendUserCommunityMessage,
  clearUserCommunityMessages,
  type CommunityReadState,
  countUnreadCommunityMessages,
  DEFAULT_MESSAGE_RETENTION,
  deleteUserCommunityMessage,
  editUserCommunityMessage,
  getMessageRetentionLabel,
  isCommunityMessageDeleted,
  loadUserCommunityMessages,
  loadUserCommunityReadState,
  loadUserMessageRetention,
  markCommunityMessagesRead,
  pruneDeletedCommunityMessages,
  pruneUserCommunityMessages,
  recordDeletedCommunityMessageId,
  removeCommunityLocalMessages,
  removeCommunityReadState,
  saveUserMessageRetention,
} from './utils/communityLocalStore';
import {formatPkDate, formatPkDateTime} from './utils/pakistanLocale';
import {normalizeGoogleMeetLink} from './utils/meetingLink';
import {
  applyPageSeoMeta,
  buildCommunityPath,
  buildCoursePath,
  buildOpportunityPath,
  buildProfilePath,
  getTabSeoMeta,
  parseAppRoute,
  slugify,
  tabToPath,
} from './utils/seoRouter';
import {
  buildUserProfileByName,
  findProfileByRouteKey,
} from './utils/userDirectory';

const LEGACY_STORAGE_KEY = 'axion_dashboard_state_v3';
const STORAGE_KEY = 'kevord_dashboard_state_v4';
const TWO_FACTOR_SESSION_KEY = 'axion_2fa_verified_uid';
const CACHED_PROFILE_KEY = 'kevord_cached_profile_v1';
const CACHED_SITE_LIVE_KEY = 'kevord_site_live_state_v1';

function readCachedProfile(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (parsed && typeof parsed.id === 'string' && parsed.id.length > 0 && parsed.fullName) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedProfile(nextProfile: UserProfile | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (nextProfile && nextProfile.id) {
      localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(nextProfile));
    } else {
      localStorage.removeItem(CACHED_PROFILE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

const CACHED_WORKSPACE_KEY = 'kevord_cached_workspace_v1';

interface CachedWorkspaceSnapshot {
  posts: FeedPost[];
  communities: CommunityGroup[];
  courses: CourseItem[];
  jobs: JobItem[];
  supporters: SupporterItem[];
  directoryProfiles: UserProfile[];
}

function readCachedWorkspace(): CachedWorkspaceSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CACHED_WORKSPACE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedWorkspaceSnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      posts: Array.isArray(parsed.posts) ? parsed.posts : [],
      communities: Array.isArray(parsed.communities) ? parsed.communities : [],
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      supporters: Array.isArray(parsed.supporters) ? parsed.supporters : [],
      directoryProfiles: Array.isArray(parsed.directoryProfiles)
        ? parsed.directoryProfiles
        : [],
    };
  } catch {
    return null;
  }
}

function saveCachedWorkspace(snapshot: CachedWorkspaceSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    // Strip embedded chat message history to keep storage compact and private
    const slimCommunities = snapshot.communities.map((g) => ({
      ...g,
      messages: [],
    }));
    localStorage.setItem(
      CACHED_WORKSPACE_KEY,
      JSON.stringify({
        ...snapshot,
        posts: snapshot.posts.slice(0, 80),
        communities: slimCommunities,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function clearCachedWorkspace(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(CACHED_WORKSPACE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function clearCachedProfile(): void {
  saveCachedProfile(null);
  clearCachedWorkspace();
}

function readCachedSiteLiveState(): SiteLiveState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CACHED_SITE_LIVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SiteLiveState;
  } catch {
    return null;
  }
}

function saveCachedSiteLiveState(live: SiteLiveState | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (live) {
      localStorage.setItem(CACHED_SITE_LIVE_KEY, JSON.stringify(live));
    } else {
      localStorage.removeItem(CACHED_SITE_LIVE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function hasVerifiedTwoFactorSession(userId: string): boolean {
  try {
    return sessionStorage.getItem(TWO_FACTOR_SESSION_KEY) === userId;
  } catch {
    return false;
  }
}

function setVerifiedTwoFactorSession(userId: string): void {
  try {
    sessionStorage.setItem(TWO_FACTOR_SESSION_KEY, userId);
  } catch {
    // Ignore storage errors
  }
}

function clearVerifiedTwoFactorSession(): void {
  try {
    sessionStorage.removeItem(TWO_FACTOR_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

const EMPTY_LIVE_PROFILE: UserProfile = {
  firstName: '',
  fullName: '',
  initials: '',
  headline: '',
  passportRole: '',
  location: '',
  connectionsLabel: '0 supporters',
  badge: 'none',
  isOnline: true,
  hasPassport: false,
  isVerified: false,
  isAdmin: false,
  isOwner: false,
  openToWork: false,
  about: '',
  passportId: '',
  scores: [],
  profileStrength: 20,
  learningStreakDays: 0,
  experience: [],
  skills: [],
  certificates: [],
  projects: [],
  activeJobsSummary: [],
};

function seedProfileFromAuthUser(
  prev: UserProfile,
  user: {id: string; email?: string | null; user_metadata?: Record<string, unknown>}
): UserProfile {
  if (prev.id && prev.id === user.id && prev.fullName) {
    return prev;
  }
  const meta = user.user_metadata ?? {};
  const rawName = String(
    meta.full_name ?? meta.name ?? meta.display_name ?? ''
  ).trim();
  const fallbackName = rawName || (user.email ? user.email.split('@')[0] : '');
  const parts = fallbackName.split(/\s+/).filter(Boolean);
  const firstName =
    String(meta.first_name ?? meta.given_name ?? '').trim() ||
    parts[0] ||
    fallbackName;
  const initials =
    parts.length >= 2
      ? `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
      : fallbackName.slice(0, 2).toUpperCase();
  const avatarUrl =
    typeof meta.avatar_url === 'string' && meta.avatar_url.trim()
      ? meta.avatar_url.trim()
      : typeof meta.picture === 'string' && meta.picture.trim()
        ? meta.picture.trim()
        : undefined;
  const location =
    typeof meta.location === 'string' ? meta.location.trim() : '';

  return {
    ...EMPTY_LIVE_PROFILE,
    id: user.id,
    firstName,
    fullName: fallbackName,
    initials,
    location,
    avatarUrl,
  };
}

const EMPTY_LIVE_BILLING: BillingState = {
  totalEarnings: 0,
  availableBalance: 0,
  pendingBalance: 0,
  monthlyEarnings: (() => {
    const names = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    const now = new Date();
    const list: {month: string; amount: number}[] = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      list.push({month: names[d.getMonth()] ?? 'Jan', amount: 0});
    }
    return list;
  })(),
  payoutMethods: ['Raast', 'JazzCash', 'Easypaisa', 'Bank Transfer (PK)'],
  selectedPayoutMethod: 'Raast',
  transactions: [],
};

const DEFAULT_LIVE_SETTINGS: SettingsState = {
  emailDigest: true,
  liveSessionReminders: true,
  jobMatchAlerts: true,
  publicPassport: true,
  openToRecruiters: true,
  accountEmail: '',
  twoFactorEnabled: false,
};

export default function App() {
  const initialRouteRef = useRef(
    typeof window !== 'undefined'
      ? parseAppRoute(window.location.pathname, window.location.search)
      : {tab: 'home' as NavTab}
  );
  const [activeTab, setActiveTab] = useState<NavTab>(initialRouteRef.current.tab);
  const [pendingRouteCommunityId, setPendingRouteCommunityId] = useState<string | null>(
    initialRouteRef.current.communityId ?? null
  );
  const [pendingRouteCourseId, setPendingRouteCourseId] = useState<string | null>(
    initialRouteRef.current.courseId ?? null
  );
  const [pendingRouteOpportunityId, setPendingRouteOpportunityId] = useState<string | null>(
    initialRouteRef.current.opportunityId ?? null
  );
  const [pendingRouteProfileSlug, setPendingRouteProfileSlug] = useState<string | null>(
    initialRouteRef.current.profileSlug ?? null
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState(
    initialRouteRef.current.searchQuery ?? ''
  );
  const [searchScope, setSearchScope] = useState<SearchScope>('All');
  const [postFilter, setPostFilter] = useState<PostFilter>('Latest');
  const [courseCategory, setCourseCategory] = useState<CourseCategory>('All');
  const [jobFilter, setJobFilter] = useState<JobFilter>('All');
  const [supporterFilter, setSupporterFilter] = useState<SupporterFilter>('All');
  const [communityFilter, setCommunityFilter] = useState<CommunityFilter>('All');
  const [updatesFilter, setUpdatesFilter] = useState<UpdatesFilter>('All');
  const [previewPostId, setPreviewPostId] = useState<string | null>(null);
  const [officialInitialTab, setOfficialInitialTab] = useState<OfficialTab | null>(null);
  const [profileInitialSection, setProfileInitialSection] = useState<
    'overview' | 'portfolio' | 'activity' | undefined
  >(undefined);
  const [ecosystemLoading, setEcosystemLoading] = useState(false);
  const [ecoServices, setEcoServices] = useState<EcosystemRecord[]>([]);
  const [ecoFreelanceProjects, setEcoFreelanceProjects] = useState<EcosystemRecord[]>([]);
  const [ecoOrders, setEcoOrders] = useState<EcosystemRecord[]>([]);
  const [ecoCollabProjects, setEcoCollabProjects] = useState<EcosystemRecord[]>([]);
  const [ecoCollabInvitations, setEcoCollabInvitations] = useState<EcosystemRecord[]>([]);
  const [ecoCollabTasks, setEcoCollabTasks] = useState<EcosystemRecord[]>([]);
  const [ecoEvents, setEcoEvents] = useState<EcosystemRecord[]>([]);
  const [ecoSkillExchanges, setEcoSkillExchanges] = useState<EcosystemRecord[]>([]);
  const [ecoOrganizations, setEcoOrganizations] = useState<EcosystemRecord[]>([]);
  const [ecoSavedItems, setEcoSavedItems] = useState<EcosystemRecord[]>(() => {
    if (isSupabaseConfigured || typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('kevord_saved_items_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as EcosystemRecord[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let active = true;
    setEcosystemLoading(true);
    Promise.all([
      fetchEcosystemRecords('service').catch(() => []),
      fetchEcosystemRecords('freelance_project').catch(() => []),
      fetchEcosystemRecords('marketplace_order').catch(() => []),
      fetchEcosystemRecords('collab_project').catch(() => []),
      fetchEcosystemRecords('collab_invitation').catch(() => []),
      fetchEcosystemRecords('collab_task').catch(() => []),
      fetchEcosystemRecords('event').catch(() => []),
      fetchEcosystemRecords('skill_exchange').catch(() => []),
      fetchEcosystemRecords('organization').catch(() => []),
      fetchEcosystemRecords('saved_item').catch(() => []),
    ])
      .then(
        ([
          svcs,
          fls,
          ords,
          cProjs,
          cInvs,
          cTasks,
          evts,
          swaps,
          orgs,
          saved,
        ]) => {
          if (!active) return;
          setEcoServices(svcs);
          setEcoFreelanceProjects(fls);
          setEcoOrders(ords);
          setEcoCollabProjects(cProjs);
          setEcoCollabInvitations(cInvs);
          setEcoCollabTasks(cTasks);
          setEcoEvents(evts);
          setEcoSkillExchanges(swaps);
          setEcoOrganizations(orgs);
          if (isSupabaseConfigured || saved.length > 0) {
            setEcoSavedItems(saved);
          }
        }
      )
      .finally(() => {
        if (active) setEcosystemLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isSupabaseConfigured || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        'kevord_saved_items_v1',
        JSON.stringify(ecoSavedItems)
      );
    } catch {
      // Ignore storage quota errors in preview mode
    }
  }, [ecoSavedItems]);

  const initialCachedProfileRef = useRef<UserProfile | null>(
    isSupabaseConfigured ? readCachedProfile() : null
  );
  const [profile, setProfile] = useState<UserProfile>(
    isSupabaseConfigured
      ? (initialCachedProfileRef.current ?? EMPTY_LIVE_PROFILE)
      : INITIAL_PROFILE
  );
  const initialCachedWorkspaceRef = useRef<CachedWorkspaceSnapshot | null>(
    isSupabaseConfigured && initialCachedProfileRef.current
      ? readCachedWorkspace()
      : null
  );
  const [directoryProfiles, setDirectoryProfiles] = useState<UserProfile[]>(
    initialCachedWorkspaceRef.current?.directoryProfiles ?? []
  );
  const [posts, setPosts] = useState<FeedPost[]>(
    isSupabaseConfigured
      ? (initialCachedWorkspaceRef.current?.posts ?? [])
      : INITIAL_POSTS
  );
  const [scheduledPosts, setScheduledPosts] = useState<ScheduledPostItem[]>([]);
  const deepLinkPostHandledRef = useRef(false);

  useEffect(() => {
    if (deepLinkPostHandledRef.current) return;
    if (typeof window === 'undefined') return;
    const postParam = new URLSearchParams(window.location.search).get('post');
    if (!postParam) {
      deepLinkPostHandledRef.current = true;
      return;
    }
    const found = posts.find((p) => p.id === postParam);
    if (found) {
      deepLinkPostHandledRef.current = true;
      setPreviewPostId(found.id);
    }
  }, [posts]);
  const [communities, setCommunities] = useState<CommunityGroup[]>(
    isSupabaseConfigured
      ? (initialCachedWorkspaceRef.current?.communities ?? [])
      : INITIAL_COMMUNITIES
  );
  const [courses, setCourses] = useState<CourseItem[]>(
    isSupabaseConfigured
      ? (initialCachedWorkspaceRef.current?.courses ?? [])
      : INITIAL_COURSES
  );
  const [jobs, setJobs] = useState<JobItem[]>(
    isSupabaseConfigured
      ? (initialCachedWorkspaceRef.current?.jobs ?? [])
      : INITIAL_JOBS
  );
  const [billing, setBilling] = useState<BillingState>(
    isSupabaseConfigured ? EMPTY_LIVE_BILLING : INITIAL_BILLING
  );
  const [pendingWorkItems, setPendingWorkItems] = useState<PendingWorkItem[]>(
    []
  );
  const [passportPrice, setPassportPrice] = useState<number>(13500);
  const [purchasingPassport, setPurchasingPassport] = useState<boolean>(false);
  const [passportRequests, setPassportRequests] = useState<
    PassportRequestRecord[]
  >([]);
  const [ownerDirectory, setOwnerDirectory] = useState<OwnerDirectoryEntry[]>(
    []
  );
  const [passportPlans, setPassportPlans] = useState<
    Record<PassportType, PassportPlanInfo>
  >(DEFAULT_PASSPORT_PLANS);
  const [savedRaastNumber, setSavedRaastNumber] = useState<string>('');
  const [loadingPassportRequests, setLoadingPassportRequests] =
    useState<boolean>(false);
  const [submittingPassportType, setSubmittingPassportType] =
    useState<PassportType | null>(null);
  const [busyPassportRequestId, setBusyPassportRequestId] = useState<
    string | null
  >(null);
  const [acceptingPassportRequest, setAcceptingPassportRequest] =
    useState<PassportRequestRecord | null>(null);
  const [paymentModalRequest, setPaymentModalRequest] =
    useState<PassportRequestRecord | null>(null);
  const [deletingUserByAdmin, setDeletingUserByAdmin] = useState<boolean>(false);
  const [updatingUserBadges, setUpdatingUserBadges] = useState<boolean>(false);
  const [siteLiveState, setSiteLiveState] = useState<SiteLiveState | null>(() =>
    readCachedSiteLiveState()
  );
  const [ventOpenPeerIds, setVentOpenPeerIds] = useState<string[]>([]);
  const [ventActivePeerId, setVentActivePeerId] = useState<string | null>(null);
  const [ventMessagesByPeer, setVentMessagesByPeer] = useState<
    Record<string, VentMessage[]>
  >({});
  const [ventUnreadByPeer, setVentUnreadByPeer] = useState<
    Record<string, number>
  >({});
  const [ventLoadingPeerId, setVentLoadingPeerId] = useState<string | null>(null);
  const [ventSending, setVentSending] = useState<boolean>(false);
  const [ventPendingShare, setVentPendingShare] = useState<{
    postId: string;
    authorName: string;
    preview: string;
    url: string;
  } | null>(null);
  const [showOwnerLogin, setShowOwnerLogin] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.pathname === '/login'
  );
  const [managingCourseId, setManagingCourseId] = useState<string | null>(null);
  const [adminSupportersTarget, setAdminSupportersTarget] =
    useState<AdminDirectoryPerson | null>(null);
  const [adminTargetSupporterIds, setAdminTargetSupporterIds] = useState<
    string[]
  >([]);
  const [loadingAdminSupporters, setLoadingAdminSupporters] =
    useState<boolean>(false);
  const [demoSupportersGraph, setDemoSupportersGraph] = useState<
    Record<string, string[]>
  >({});
  const [communityReadState, setCommunityReadState] = useState<
    Record<string, CommunityReadState>
  >({});
  const communitiesRef = useRef<CommunityGroup[]>(communities);
  communitiesRef.current = communities;
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    isSupabaseConfigured ? [] : INITIAL_NOTIFICATIONS
  );
  const [supporters, setSupporters] = useState<SupporterItem[]>(
    isSupabaseConfigured
      ? (initialCachedWorkspaceRef.current?.supporters ?? [])
      : INITIAL_SUPPORTERS
  );
  const [settings, setSettings] = useState<SettingsState>(
    isSupabaseConfigured ? DEFAULT_LIVE_SETTINGS : INITIAL_SETTINGS
  );
  const [theme, setTheme] = useState<AppTheme>(() => getStoredTheme());

  useEffect(() => {
    applyAppTheme(theme);
  }, [theme]);

  // Modal states
  const [newPostOpen, setNewPostOpen] = useState(false);
  const [newPostMode, setNewPostMode] = useState<
    'post' | 'photo' | 'video' | 'article'
  >('post');
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editIntroOpen, setEditIntroOpen] = useState(false);
  const [editProfileSection, setEditProfileSection] =
    useState<EditProfileSection>('basic');
  const [editProfileAutoAddExp, setEditProfileAutoAddExp] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [billingModalMode, setBillingModalMode] = useState<
    'deposit' | 'withdraw' | 'passport_qr' | null
  >(null);
  const [applyingJob, setApplyingJob] = useState<JobItem | null>(null);
  const [detailsJob, setDetailsJob] = useState<JobItem | null>(null);
  const [applicantsJob, setApplicantsJob] = useState<JobItem | null>(null);
  const [jobApplications, setJobApplications] = useState<JobApplicationItem[]>(
    []
  );
  const [loadingJobApplications, setLoadingJobApplications] = useState(false);
  const [updatingApplicationId, setUpdatingApplicationId] = useState<
    string | null
  >(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void | Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [activeCourseDetail, setActiveCourseDetail] = useState<CourseItem | null>(null);
  const [addJobOpen, setAddJobOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobItem | null>(null);
  const [createCourseOpen, setCreateCourseOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseItem | null>(null);
  const [createCommunityOpen, setCreateCommunityOpen] = useState(false);
  const [editingCommunity, setEditingCommunity] = useState<CommunityGroup | null>(null);
  const [activeCommunityModal, setActiveCommunityModal] = useState<{
    groupId: string;
    initialTab: 'chat' | 'info' | 'settings';
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'default' | 'success'>('default');
  const [isLoggedOut, setIsLoggedOut] = useState<boolean>(
    isSupabaseConfigured ? !initialCachedProfileRef.current : false
  );
  const [pendingOAuthTwoFactorEmail, setPendingOAuthTwoFactorEmail] = useState<
    string | null
  >(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [viewedProfileName, setViewedProfileName] = useState<string | null>(
    null
  );
  const [returnTab, setReturnTab] = useState<NavTab>('home');
  const [isAutoOnline, setIsAutoOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const [presenceReady, setPresenceReady] = useState<boolean>(false);
  const [verifyPassportId, setVerifyPassportId] = useState<string | null>(() => {
    const raw = new URLSearchParams(window.location.search).get('verify');
    return raw ? raw.trim().toUpperCase() : null;
  });
  const [verifiedPassportProfile, setVerifiedPassportProfile] =
    useState<UserProfile | null>(null);
  const [verifiedPassportPosts, setVerifiedPassportPosts] = useState<FeedPost[]>([]);
  const [verifyLookupLoading, setVerifyLookupLoading] = useState<boolean>(false);

  const hydrateLiveProfiles = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const [me, directory] = await Promise.all([
        fetchMyProfile(),
        fetchProfileDirectory(),
      ]);
      if (me) {
        setProfile(me);
        saveCachedProfile(me);
      }
      setDirectoryProfiles(directory);
    } catch {
      // Keep current profile state if transient fetch fails
    }
  }, []);

  const hydrateLivePosts = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const [livePosts, liveScheduled] = await Promise.all([
        fetchPosts(),
        fetchScheduledPosts().catch(() => [] as ScheduledPostItem[]),
      ]);
      setPosts(livePosts);
      setScheduledPosts(liveScheduled);
    } catch {
      // Keep current posts state if transient fetch fails
    }
  }, []);

  const actorIdRef = useRef<string>('');
  const claimingSessionRef = useRef<boolean>(false);
  const retentionRef = useRef<MessageRetentionPeriod>(DEFAULT_MESSAGE_RETENTION);
  const profileRolesRef = useRef<{isOwner: boolean; isAdmin: boolean}>({
    isOwner: false,
    isAdmin: false,
  });
  actorIdRef.current = profile.id || profile.passportId || '';
  retentionRef.current = settings.messageRetention ?? DEFAULT_MESSAGE_RETENTION;
  profileRolesRef.current = {
    isOwner: Boolean(profile.isOwner || profile.isOfficialOwner || profile.isManager),
    isAdmin: Boolean(profile.isOwner || profile.isOfficialOwner || profile.isManager || profile.isAdmin),
  };

  const hydrateLiveCommunities = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const liveCommunities = await fetchCommunities();
      const uid = actorIdRef.current;
      const retention = retentionRef.current;
      for (const g of liveCommunities) {
        if (Array.isArray(g.deletedMessageIds) && g.deletedMessageIds.length > 0) {
          pruneDeletedCommunityMessages(uid, g.id, g.deletedMessageIds, retention);
        }
      }
      const localByCommunity = uid
        ? loadUserCommunityMessages(uid, retention)
        : {};
      const roles = profileRolesRef.current;
      setCommunities(
        liveCommunities.map((g) => {
          const isMember =
            roles.isOwner ||
            roles.isAdmin ||
            g.ownerId === uid ||
            g.members.some((m) => m.id === uid);
          const deletedSet = new Set(g.deletedMessageIds ?? []);
          const msgs = isMember
            ? (localByCommunity[g.id] ?? []).filter(
                (m) =>
                  !deletedSet.has(m.id) &&
                  !isCommunityMessageDeleted(g.id, m.id)
              )
            : [];
          return {
            ...g,
            messages: msgs,
          };
        })
      );
    } catch {
      // Keep current communities state if transient fetch fails
    }
  }, []);

  const hydrateLiveNotifications = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const liveNotifs = await fetchNotifications();
      setNotifications(liveNotifs);
    } catch {
      // Keep current notifications state if transient fetch fails
    }
  }, []);

  const hydrateLiveSupporters = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const liveSupporters = await fetchSupporters();
      setSupporters(liveSupporters);
    } catch {
      // Keep current supporters state if transient fetch fails
    }
  }, []);

  const hydratePassportRequests = useCallback(
    async (options?: {notifyOnError?: boolean}) => {
      if (!isSupabaseConfigured) return;
      setLoadingPassportRequests(true);
      try {
        const overview = await fetchPassportRequests();
        if (overview) {
          setPassportRequests(overview.requests);
          setOwnerDirectory(overview.owners);
          setPassportPlans(overview.plans);
          if (overview.savedRaastNumber) {
            setSavedRaastNumber(overview.savedRaastNumber);
          }
        }
      } catch (err) {
        if (options?.notifyOnError) {
          showToast(
            err instanceof Error
              ? err.message
              : 'Unable to load E-Passport requests. Check connection or permissions.'
          );
        }
      } finally {
        setLoadingPassportRequests(false);
      }
    },
    []
  );

  const hydrateLiveBilling = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const overview = await fetchBillingOverview();
      if (overview) {
        setBilling(overview.billing);
        setPendingWorkItems(overview.pendingWork);
        setPassportPrice(overview.passportPrice);
      }
    } catch {
      // Keep current billing state if transient fetch fails
    }
  }, []);

  const activeTabRef = useRef<NavTab>(activeTab);
  activeTabRef.current = activeTab;
  const ventActivePeerRef = useRef<string | null>(ventActivePeerId);
  ventActivePeerRef.current = ventActivePeerId;
  const ventLastReadRef = useRef<Record<string, string>>({});
  const handledVentEventIdsRef = useRef<Set<string>>(new Set());

  const mergeVentMessagesWithEdited = useCallback(
    (
      prevList: VentMessage[] | undefined,
      nextList: VentMessage[],
      editedEventMessageId?: string
    ): VentMessage[] => {
      const editedMap = readVentEditedMap();
      const prevEditedById = new Map<string, string>();
      if (prevList) {
        for (const m of prevList) {
          if (m.editedAt) prevEditedById.set(m.id, m.editedAt);
        }
      }
      return nextList.map((m) => {
        if (m.deletedForEveryone) return m;
        if (m.editedAt) return m;
        const known =
          prevEditedById.get(m.id) ||
          editedMap[m.id] ||
          (editedEventMessageId && m.id === editedEventMessageId
            ? new Date().toISOString()
            : undefined);
        return known ? {...m, editedAt: known} : m;
      });
    },
    []
  );

  const markVentPeerRead = useCallback((peerId: string, latestIso?: string) => {
    const uid = actorIdRef.current;
    if (!peerId) return;
    const ts = latestIso || new Date().toISOString();
    ventLastReadRef.current = {
      ...ventLastReadRef.current,
      [peerId]: ts,
    };
    if (uid) {
      saveVentLastReadMap(uid, ventLastReadRef.current);
    }
    setVentUnreadByPeer((prev) =>
      prev[peerId] ? {...prev, [peerId]: 0} : prev
    );
  }, []);

  const hydrateVentConversations = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const uid = actorIdRef.current;
    try {
      const summaries = await fetchVentConversations();
      if (summaries.length === 0) return;

      const lastReadMap = uid ? readVentLastReadMap(uid) : ventLastReadRef.current;
      ventLastReadRef.current = lastReadMap;

      const nextUnread: Record<string, number> = {};
      const peerIdsWithMessages: string[] = [];

      setVentMessagesByPeer((prev) => {
        const next = {...prev};
        for (const s of summaries) {
          peerIdsWithMessages.push(s.peerId);
          const existing = prev[s.peerId] ?? [];
          if (existing.length === 0 && s.lastMessage) {
            next[s.peerId] = [s.lastMessage];
          }
          const lastRead = lastReadMap[s.peerId] || '';
          const unreadCount = s.incomingTimestamps.filter(
            (ts) => !lastRead || ts > lastRead
          ).length;
          if (
            activeTabRef.current === 'vent' &&
            ventActivePeerRef.current === s.peerId
          ) {
            nextUnread[s.peerId] = 0;
          } else {
            nextUnread[s.peerId] = unreadCount;
          }
        }
        return next;
      });

      if (peerIdsWithMessages.length > 0) {
        setVentOpenPeerIds((prev) => {
          const merged = new Set(prev);
          let changed = false;
          for (const pid of peerIdsWithMessages) {
            if (!merged.has(pid)) {
              merged.add(pid);
              changed = true;
            }
          }
          return changed ? Array.from(merged) : prev;
        });
      }

      setVentUnreadByPeer((prev) => ({...prev, ...nextUnread}));
    } catch {
      // Keep current Vent state on transient fetch failure
    }
  }, []);

  const hydrateLiveWorkspace = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    await Promise.all([
      hydrateLiveProfiles(),
      hydrateLivePosts(),
      hydrateLiveCommunities(),
      fetchCourses()
        .then((liveCourses) => setCourses(liveCourses))
        .catch(() => {}),
      fetchOpportunities()
        .then((liveJobs) => setJobs(liveJobs))
        .catch(() => {}),
      hydrateLiveNotifications(),
      hydrateLiveSupporters(),
      hydrateVentConversations(),
      hydrateLiveBilling(),
      hydratePassportRequests(),
      fetchUserSettings()
        .then((liveSettings) => {
          if (liveSettings) {
            setSettings((prev) => ({...prev, ...liveSettings}));
          }
        })
        .catch(() => {}),
    ]);
  }, [
    hydrateLiveProfiles,
    hydrateLivePosts,
    hydrateLiveCommunities,
    hydrateLiveNotifications,
    hydrateLiveSupporters,
    hydrateVentConversations,
    hydrateLiveBilling,
    hydratePassportRequests,
  ]);

  const openPassportVerificationView = (passportId: string) => {
    const cleanId = passportId.trim().toUpperCase();
    if (!cleanId) return;
    setVerifyPassportId(cleanId);
    window.history.replaceState(
      null,
      '',
      `/?verify=${encodeURIComponent(cleanId)}`
    );
  };

  const closePassportVerificationView = () => {
    setVerifyPassportId(null);
    setVerifiedPassportProfile(null);
    window.history.replaceState(null, '', window.location.pathname || '/');
  };

  const scrollToTop = () => {
    window.scrollTo({top: 0, left: 0, behavior: 'auto'});
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };

  const pushAppPath = useCallback((nextPath: string, replace = false) => {
    if (typeof window === 'undefined') return;
    const current = `${window.location.pathname}${window.location.search}`;
    if (current === nextPath) return;
    if (replace) {
      window.history.replaceState(null, '', nextPath);
    } else {
      window.history.pushState(null, '', nextPath);
    }
  }, []);

  const navigateToTab = useCallback(
    (tab: NavTab, options?: {replace?: boolean; searchQuery?: string}) => {
      setViewedProfileName(null);
      setActiveCommunityModal(null);
      setActiveCourseDetail(null);
      setDetailsJob(null);
      setPendingRouteCommunityId(null);
      setPendingRouteCourseId(null);
      setPendingRouteOpportunityId(null);
      setPendingRouteProfileSlug(null);
      setPreviewPostId(null);
      setActiveTab(tab);
      const basePath = tabToPath(tab);
      const fullPath =
        tab === 'search' && options?.searchQuery?.trim()
          ? `/search?q=${encodeURIComponent(options.searchQuery.trim())}`
          : basePath;
      pushAppPath(fullPath, options?.replace);
    },
    [pushAppPath]
  );

  const handleOpenPostPage = useCallback((postId: string) => {
    setPreviewPostId(postId);
    if (typeof window !== 'undefined') {
      const targetUrl = `/?post=${encodeURIComponent(postId)}`;
      const current = `${window.location.pathname}${window.location.search}`;
      if (current !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }
      window.scrollTo({top: 0, behavior: 'auto'});
    }
  }, []);

  const handleClosePostPage = useCallback(() => {
    setPreviewPostId(null);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.has('post')) {
        params.delete('post');
        const nextSearch = params.toString();
        const nextUrl = `${tabToPath(activeTab)}${nextSearch ? `?${nextSearch}` : ''}`;
        window.history.pushState(null, '', nextUrl);
      }
    }
  }, [activeTab]);

  // Sync browser Back / Forward navigation with app views & dedicated URLs
  useEffect(() => {
    const handlePopState = () => {
      const postParam = new URLSearchParams(window.location.search).get('post');
      setPreviewPostId(postParam ? postParam : null);
      const parsed = parseAppRoute(window.location.pathname, window.location.search);
      setActiveTab(parsed.tab);
      if (parsed.searchQuery !== undefined) {
        setSearchQuery(parsed.searchQuery);
      }
      if (parsed.communityId) {
        const match = communities.find(
          (c) => c.id === parsed.communityId || slugify(c.name) === slugify(parsed.communityId!)
        );
        setActiveCommunityModal(match ? {groupId: match.id, initialTab: 'chat'} : null);
        setPendingRouteCommunityId(match ? null : parsed.communityId);
      } else {
        setActiveCommunityModal(null);
        setPendingRouteCommunityId(null);
      }
      if (parsed.courseId) {
        const match = courses.find(
          (c) => c.id === parsed.courseId || slugify(c.title) === slugify(parsed.courseId!)
        );
        setActiveCourseDetail(match ?? null);
        setPendingRouteCourseId(match ? null : parsed.courseId);
      } else {
        setActiveCourseDetail(null);
        setPendingRouteCourseId(null);
      }
      if (parsed.opportunityId) {
        const match = jobs.find(
          (j) =>
            j.id === parsed.opportunityId || slugify(j.title) === slugify(parsed.opportunityId!)
        );
        setDetailsJob(match ?? null);
        setPendingRouteOpportunityId(match ? null : parsed.opportunityId);
      } else {
        setDetailsJob(null);
        setPendingRouteOpportunityId(null);
      }
      if (parsed.profileSlug) {
        const resolved = findProfileByRouteKey(
          parsed.profileSlug,
          profile,
          directoryProfiles,
          supporters,
          demoSupportersGraph
        );
        if (resolved) {
          setViewedProfileName(resolved.isOwn ? null : resolved.profile.fullName);
          setPendingRouteProfileSlug(null);
        } else {
          setViewedProfileName(null);
          setPendingRouteProfileSlug(parsed.profileSlug);
        }
      } else {
        setViewedProfileName(null);
        setPendingRouteProfileSlug(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [communities, courses, jobs, directoryProfiles, profile, supporters, demoSupportersGraph]);

  // Hydrate deep-linked /communities/:slug--:id, /courses/:slug--:id, /opportunities/:slug--:id, /profile/:slug
  useEffect(() => {
    if (pendingRouteCommunityId && communities.length > 0) {
      const match = communities.find(
        (c) =>
          c.id === pendingRouteCommunityId ||
          slugify(c.name) === slugify(pendingRouteCommunityId)
      );
      if (match) {
        setActiveCommunityModal({groupId: match.id, initialTab: 'chat'});
      }
      setPendingRouteCommunityId(null);
    }
  }, [pendingRouteCommunityId, communities]);

  useEffect(() => {
    if (pendingRouteCourseId && courses.length > 0) {
      const match = courses.find(
        (c) =>
          c.id === pendingRouteCourseId || slugify(c.title) === slugify(pendingRouteCourseId)
      );
      if (match) {
        setActiveCourseDetail(match);
      }
      setPendingRouteCourseId(null);
    }
  }, [pendingRouteCourseId, courses]);

  useEffect(() => {
    if (pendingRouteOpportunityId && jobs.length > 0) {
      const match = jobs.find(
        (j) =>
          j.id === pendingRouteOpportunityId ||
          slugify(j.title) === slugify(pendingRouteOpportunityId)
      );
      if (match) {
        setDetailsJob(match);
      }
      setPendingRouteOpportunityId(null);
    }
  }, [pendingRouteOpportunityId, jobs]);

  useEffect(() => {
    if (!pendingRouteProfileSlug) return;
    if (isSupabaseConfigured && directoryProfiles.length === 0 && !profile.id) return;
    const resolved = findProfileByRouteKey(
      pendingRouteProfileSlug,
      profile,
      directoryProfiles,
      supporters,
      demoSupportersGraph
    );
    if (resolved) {
      setViewedProfileName(resolved.isOwn ? null : resolved.profile.fullName);
      setPendingRouteProfileSlug(null);
    } else if (!isSupabaseConfigured || directoryProfiles.length > 0) {
      setPendingRouteProfileSlug(null);
    }
  }, [pendingRouteProfileSlug, directoryProfiles, profile, supporters, demoSupportersGraph]);

  // Automatically scroll to the top whenever navigating to any page or view
  useEffect(() => {
    scrollToTop();
  }, [activeTab, viewedProfileName, isLoggedOut, verifyPassportId]);

  // Update dynamic SEO meta tags, canonical URL, and Schema.org JSON-LD for every page & item URL
  useEffect(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    if (activeCommunityModal) {
      const group = communities.find((c) => c.id === activeCommunityModal.groupId);
      if (group) {
        const path = buildCommunityPath(group.id, group.name);
        applyPageSeoMeta({
          title: `${group.name} — Community`,
          description:
            group.description ||
            `Join ${group.name} (${group.category}) community on Kevord.`,
          path,
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: group.name,
            description: group.description || `${group.category} community on Kevord`,
            url: `${origin}${path}`,
          },
        });
        return;
      }
    }
    if (activeCourseDetail) {
      const path = buildCoursePath(activeCourseDetail.id, activeCourseDetail.title);
      applyPageSeoMeta({
        title: `${activeCourseDetail.title} — Course`,
        description: `Learn ${activeCourseDetail.title} (${activeCourseDetail.level} · ${activeCourseDetail.category}) with ${activeCourseDetail.instructor} on Kevord.`,
        path,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Course',
          name: activeCourseDetail.title,
          description: `${activeCourseDetail.level} ${activeCourseDetail.category} course taught by ${activeCourseDetail.instructor}.`,
          provider: {
            '@type': 'Organization',
            name: 'Kevord',
            url: origin,
          },
          url: `${origin}${path}`,
          offers: {
            '@type': 'Offer',
            price: Math.max(0, Number(activeCourseDetail.price) || 0),
            priceCurrency: 'PKR',
          },
        },
      });
      return;
    }
    if (detailsJob) {
      const path = buildOpportunityPath(detailsJob.id, detailsJob.title);
      applyPageSeoMeta({
        title: `${detailsJob.title} at ${detailsJob.company}`,
        description:
          detailsJob.description?.slice(0, 155) ||
          `${detailsJob.title} opportunity at ${detailsJob.company} (${detailsJob.rateLabel}) on Kevord.`,
        path,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'JobPosting',
          title: detailsJob.title,
          description:
            detailsJob.description || `${detailsJob.title} at ${detailsJob.company}`,
          hiringOrganization: {
            '@type': 'Organization',
            name: detailsJob.company,
          },
          jobLocationType: detailsJob.isRemote ? 'TELECOMMUTE' : undefined,
          url: `${origin}${path}`,
        },
      });
      return;
    }
    if (activeTab === 'profile') {
      const displayed = viewedProfileName
        ? buildUserProfileByName(
            viewedProfileName,
            profile,
            supporters,
            directoryProfiles,
            demoSupportersGraph
          )
        : profile;
      const targetName = displayed.fullName || profile.fullName;
      const path = buildProfilePath(displayed.passportId, displayed.id);
      if (path !== '/profile' && !pendingRouteProfileSlug) {
        pushAppPath(path, true);
      }
      applyPageSeoMeta({
        title: `${targetName} — Profile`,
        description: `View ${targetName}'s verified skills, experience, certificates, and E-Passport status on Kevord.`,
        path,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: targetName,
          url: `${origin}${path}`,
          memberOf: {
            '@type': 'Organization',
            name: 'Kevord',
            url: origin,
          },
        },
      });
      return;
    }
    applyPageSeoMeta(getTabSeoMeta(activeTab));
  }, [
    activeTab,
    activeCommunityModal,
    activeCourseDetail,
    detailsJob,
    viewedProfileName,
    communities,
    profile,
    supporters,
    directoryProfiles,
    demoSupportersGraph,
    pendingRouteProfileSlug,
    pushAppPath,
  ]);

  // Public E-Passport verification link lookup (?verify=ABCD-123456)
  useEffect(() => {
    if (!verifyPassportId) {
      setVerifiedPassportProfile(null);
      setVerifiedPassportPosts([]);
      setVerifyLookupLoading(false);
      return;
    }

    const findLocalVerifiedMatch = (): UserProfile | null => {
      const normalized = verifyPassportId.trim().toUpperCase();
      if (
        hasActivePassport(profile) &&
        profile.passportId.trim().toUpperCase() === normalized
      ) {
        return profile;
      }
      const dirMatch = directoryProfiles.find(
        (dp) =>
          hasActivePassport(dp) &&
          dp.passportId.trim().toUpperCase() === normalized
      );
      return dirMatch ?? null;
    };

    let cancelled = false;
    setVerifyLookupLoading(true);
    fetchVerifiedPassportDetails(verifyPassportId)
      .then(({passport: found, posts: authorPosts}) => {
        if (cancelled) return;
        if (found) {
          setVerifiedPassportProfile(found);
          setVerifiedPassportPosts(authorPosts);
          return;
        }
        setVerifiedPassportProfile(findLocalVerifiedMatch());
        setVerifiedPassportPosts([]);
      })
      .catch(() => {
        if (!cancelled) {
          setVerifiedPassportProfile(findLocalVerifiedMatch());
          setVerifiedPassportPosts([]);
        }
      })
      .finally(() => {
        if (!cancelled) setVerifyLookupLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [verifyPassportId, profile, directoryProfiles]);

  // Load public live release state on boot and stay updated live via SSE + Supabase Realtime
  // (runs even when signed out so Go Live .html / Remove .html switches every visitor immediately)
  useEffect(() => {
    let active = true;
    const refreshLiveState = () => {
      void fetchPublicSiteLiveState()
        .then((live) => {
          if (!active) return;
          setSiteLiveState(live);
          saveCachedSiteLiveState(live);
          if (!live.config.customHtml?.enabled) {
            setShowOwnerLogin(false);
          }
        })
        .catch(() => {
          // Ignore transient network errors
        });
    };

    refreshLiveState();

    const unsubSse = subscribeToLiveEvents({
      onEvent: (evt) => {
        if (evt.topic === 'site_live') {
          refreshLiveState();
        }
      },
      onReconnect: refreshLiveState,
    });
    const unsubSupabaseLive = subscribeToSiteLiveState(refreshLiveState);

    return () => {
      active = false;
      unsubSse();
      unsubSupabaseLive();
    };
  }, []);

  // Sync live Supabase session on boot when Supabase keys are configured
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !isSupabaseConfigured) {
      return;
    }

    let cancelled = false;
    supabase.auth.getSession().then(async ({data}) => {
      if (cancelled) return;
      if (data.session?.user) {
        const user = data.session.user;
        setProfile((prev) => seedProfileFromAuthUser(prev, user));
        const twoFactorEnabled = await checkCurrentUserTwoFactorStatus();
        if (cancelled) return;

        setSettings((prev) => ({
          ...prev,
          accountEmail: user.email ?? prev.accountEmail,
          twoFactorEnabled,
        }));

        if (twoFactorEnabled && !hasVerifiedTwoFactorSession(user.id)) {
          setPendingOAuthTwoFactorEmail(user.email ?? '');
          setIsLoggedOut(true);
        } else {
          setPendingOAuthTwoFactorEmail(null);
          const clientSid = getOrCreateClientSessionId();
          const urlHasOAuth =
            typeof window !== 'undefined' &&
            (window.location.search.includes('code=') ||
              window.location.hash.includes('access_token='));
          const shouldClaimFresh = urlHasOAuth || !initialCachedProfileRef.current;

          if (shouldClaimFresh && clientSid) {
            claimingSessionRef.current = true;
            try {
              await apiRequest('/api/auth/session/claim', {
                method: 'POST',
                body: JSON.stringify({sessionId: clientSid}),
              });
            } catch {
              // continue smoothly
            } finally {
              claimingSessionRef.current = false;
            }
            setIsLoggedOut(false);
            void hydrateLiveWorkspace();
          } else {
            let verifyOk = false;
            try {
              const verifyRes = await apiRequest<{valid?: boolean}>('/api/auth/session/verify');
              verifyOk = verifyRes?.valid !== false;
            } catch {
              // If another device kicked this session, apiRequest already triggered forced logout
              if (!getClientSessionId()) {
                return;
              }
            }
            if (!verifyOk && !getClientSessionId()) {
              return;
            }
            // Ensure server recognizes this restored session only when verify succeeded
            if (verifyOk && clientSid) {
              void apiRequest('/api/auth/session/claim', {
                method: 'POST',
                body: JSON.stringify({sessionId: clientSid}),
              }).catch(() => {});
            }
            setIsLoggedOut(false);
            void hydrateLiveWorkspace();
          }
        }
      } else {
        clearCachedProfile();
        setProfile(EMPTY_LIVE_PROFILE);
        setPendingOAuthTwoFactorEmail(null);
        setIsLoggedOut(true);
      }
    });

    const {data: sub} = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        clearCachedProfile();
        clearVerifiedTwoFactorSession();
        setPendingOAuthTwoFactorEmail(null);
        setProfile(EMPTY_LIVE_PROFILE);
        setDirectoryProfiles([]);
        setPosts(isSupabaseConfigured ? [] : INITIAL_POSTS);
        setCommunities(isSupabaseConfigured ? [] : INITIAL_COMMUNITIES);
        setCourses(isSupabaseConfigured ? [] : INITIAL_COURSES);
        setJobs(isSupabaseConfigured ? [] : INITIAL_JOBS);
        setBilling(isSupabaseConfigured ? EMPTY_LIVE_BILLING : INITIAL_BILLING);
        setPendingWorkItems([]);
        setSupporters(isSupabaseConfigured ? [] : INITIAL_SUPPORTERS);
        setNotifications(isSupabaseConfigured ? [] : INITIAL_NOTIFICATIONS);
        setSettings(isSupabaseConfigured ? DEFAULT_LIVE_SETTINGS : INITIAL_SETTINGS);
        setIsLoggedOut(true);
        return;
      }
      if (
        (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') &&
        hasVerifiedTwoFactorSession(session.user.id) &&
        !claimingSessionRef.current
      ) {
        setProfile((prev) => seedProfileFromAuthUser(prev, session.user));
        void hydrateLiveWorkspace();
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [hydrateLiveWorkspace]);

  useEffect(() => {
    if (!isSupabaseConfigured || isLoggedOut || activeTab !== 'jobs') return;
    void fetchOpportunities()
      .then((liveJobs) => setJobs(liveJobs))
      .catch(() => {});
  }, [activeTab, isLoggedOut]);

  // Subscribe to real-time live updates across all features (SSE + Supabase Realtime dual-path)
  useEffect(() => {
    if (!isSupabaseConfigured || isLoggedOut) return;

    const refreshCourses = () => {
      void fetchCourses()
        .then((liveCourses) => setCourses(liveCourses))
        .catch(() => {});
    };
    const refreshJobs = () => {
      void fetchOpportunities()
        .then((liveJobs) => setJobs(liveJobs))
        .catch(() => {});
    };
    const refreshAllProfilesAndFeeds = () => {
      void hydrateLiveProfiles();
      void hydrateLiveSupporters();
      void hydrateLivePosts();
      void hydrateLiveCommunities();
      refreshCourses();
      refreshJobs();
    };

    const timers = new Map<string, number>();
    const scheduleDebounced = (key: string, fn: () => void, delayMs = 180) => {
      const prev = timers.get(key);
      if (prev !== undefined) window.clearTimeout(prev);
      timers.set(
        key,
        window.setTimeout(() => {
          timers.delete(key);
          fn();
        }, delayMs)
      );
    };

    const unsubFeed = subscribeToFeedUpdates(() => {
      scheduleDebounced('posts', () => void hydrateLivePosts());
    });
    const unsubChat = subscribeToCommunityMessages(() => {
      scheduleDebounced('communities', () => void hydrateLiveCommunities());
    });
    const unsubCourses = subscribeToCourseUpdates(() => {
      scheduleDebounced('courses', refreshCourses);
    });
    const unsubOpps = subscribeToOpportunityUpdates(() => {
      scheduleDebounced('opportunities', refreshJobs);
    });
    const unsubProfiles = subscribeToProfileUpdates(() => {
      scheduleDebounced('profiles_all', refreshAllProfilesAndFeeds, 220);
    });
    const unsubSupporters = subscribeToSupporterRequests(() => {
      scheduleDebounced('supporters', () => {
        void hydrateLiveSupporters();
        void hydrateLiveProfiles();
      });
    });
    const unsubNotifs = subscribeToNotifications(profile.id, () => {
      scheduleDebounced('notifications', () => void hydrateLiveNotifications());
    });
    const unsubPassportReqs = subscribeToPassportRequests(() => {
      scheduleDebounced('passport_requests', () => {
        void hydratePassportRequests();
        void hydrateLiveProfiles();
        void hydrateLiveNotifications();
      });
    });

    const unsubSse = subscribeToLiveEvents({
      onEvent: (evt) => {
        switch (evt.topic) {
          case 'profile':
          case 'presence':
            scheduleDebounced('profiles_all', refreshAllProfilesAndFeeds, 200);
            break;
          case 'posts':
            scheduleDebounced('posts', () => void hydrateLivePosts());
            break;
          case 'communities':
            scheduleDebounced('communities', () => void hydrateLiveCommunities());
            break;
          case 'community_message': {
            if (evt.communityId && evt.message && typeof evt.message.id === 'string') {
              const incoming = evt.message as unknown as CommunityGroup['messages'][number];
              if (!isCommunityMessageDeleted(evt.communityId, incoming.id)) {
                setCommunities((prev) =>
                  prev.map((g) => {
                    if (g.id !== evt.communityId) return g;
                    if (g.messages.some((m) => m.id === incoming.id)) return g;
                    return {
                      ...g,
                      messages: [...g.messages, incoming],
                    };
                  })
                );
              }
            }
            scheduleDebounced('communities', () => void hydrateLiveCommunities(), 400);
            break;
          }
          case 'community_message_deleted': {
            const deletedCommId =
              typeof evt.communityId === 'string' ? evt.communityId : '';
            const deletedMsgId =
              typeof evt.messageId === 'string' ? evt.messageId : '';
            if (deletedCommId && deletedMsgId) {
              recordDeletedCommunityMessageId(deletedCommId, deletedMsgId);
              const uid = actorIdRef.current;
              if (uid) {
                deleteUserCommunityMessage(
                  uid,
                  deletedCommId,
                  deletedMsgId,
                  retentionRef.current
                );
              }
              setCommunities((prev) =>
                prev.map((g) =>
                  g.id === deletedCommId
                    ? {
                        ...g,
                        messages: g.messages.filter(
                          (m) => m.id !== deletedMsgId
                        ),
                      }
                    : g
                )
              );
            }
            break;
          }
          case 'community_message_edited': {
            const editedCommId =
              typeof evt.communityId === 'string' ? evt.communityId : '';
            const editedMsgId =
              typeof evt.messageId === 'string' ? evt.messageId : '';
            const editedText =
              typeof evt.message?.text === 'string' ? evt.message.text : '';
            const editedAt =
              typeof evt.message?.editedAt === 'string'
                ? evt.message.editedAt
                : new Date().toISOString();
            if (editedCommId && editedMsgId && editedText) {
              const uid = actorIdRef.current;
              if (uid) {
                editUserCommunityMessage(
                  uid,
                  editedCommId,
                  editedMsgId,
                  editedText,
                  editedAt,
                  retentionRef.current
                );
              }
              setCommunities((prev) =>
                prev.map((g) =>
                  g.id === editedCommId
                    ? {
                        ...g,
                        messages: g.messages.map((m) =>
                          m.id === editedMsgId
                            ? {...m, text: editedText, editedAt}
                            : m
                        ),
                      }
                    : g
                )
              );
            }
            break;
          }
          case 'courses':
            scheduleDebounced('courses', refreshCourses);
            break;
          case 'opportunities':
            scheduleDebounced('opportunities', refreshJobs);
            break;
          case 'supporters':
            scheduleDebounced('supporters', () => {
              void hydrateLiveSupporters();
              void hydrateLiveProfiles();
            });
            break;
          case 'notifications':
            scheduleDebounced('notifications', () => void hydrateLiveNotifications());
            break;
          case 'passport_requests':
            scheduleDebounced('passport_requests', () => {
              void hydratePassportRequests();
              void hydrateLiveProfiles();
              void hydrateLiveNotifications();
            });
            break;
          case 'billing':
            scheduleDebounced('billing', () => {
              void hydrateLiveBilling();
              void hydrateLiveProfiles();
            });
            break;
          case 'vent_message':
          case 'vent_message_edited':
          case 'vent_message_deleted': {
            const uid = actorIdRef.current;
            if (
              uid &&
              (evt.senderId === uid || evt.recipientId === uid)
            ) {
              const peerId =
                evt.senderId === uid ? evt.recipientId : evt.senderId;
              if (peerId && isSupabaseConfigured) {
                const isIncoming =
                  evt.topic === 'vent_message' &&
                  Boolean(evt.senderId && evt.senderId !== uid);
                const eventMsgId =
                  typeof evt.messageId === 'string' ? evt.messageId : '';
                let shouldIncrementUnread = isIncoming;
                if (isIncoming && eventMsgId) {
                  if (handledVentEventIdsRef.current.has(eventMsgId)) {
                    shouldIncrementUnread = false;
                  } else {
                    handledVentEventIdsRef.current.add(eventMsgId);
                    if (handledVentEventIdsRef.current.size > 200) {
                      handledVentEventIdsRef.current.clear();
                      handledVentEventIdsRef.current.add(eventMsgId);
                    }
                  }
                }
                if (isIncoming) {
                  setVentOpenPeerIds((prev) =>
                    prev.includes(peerId) ? prev : [peerId, ...prev]
                  );
                }
                if (evt.topic === 'vent_message_edited' && eventMsgId) {
                  markVentMessageEdited(eventMsgId, new Date().toISOString());
                }
                void fetchVentMessages(peerId)
                  .then((msgs) => {
                    setVentMessagesByPeer((prev) => ({
                      ...prev,
                      [peerId]: mergeVentMessagesWithEdited(
                        prev[peerId],
                        msgs,
                        evt.topic === 'vent_message_edited' ? eventMsgId : undefined
                      ),
                    }));
                    const isActivelyViewing =
                      activeTabRef.current === 'vent' &&
                      ventActivePeerRef.current === peerId;
                    if (isIncoming) {
                      if (isActivelyViewing) {
                        const latest = msgs[msgs.length - 1]?.createdAt;
                        markVentPeerRead(peerId, latest);
                      } else if (shouldIncrementUnread) {
                        setVentUnreadByPeer((prev) => ({
                          ...prev,
                          [peerId]: (prev[peerId] ?? 0) + 1,
                        }));
                      }
                    }
                  })
                  .catch(() => {});
              }
            }
            break;
          }
          case 'session_replaced': {
            const mySid = getClientSessionId();
            if (
              evt.userId &&
              actorIdRef.current &&
              evt.userId === actorIdRef.current &&
              evt.sessionId &&
              mySid &&
              evt.sessionId !== mySid
            ) {
              if (actorIdRef.current) {
                clearUserCommunityMessages(actorIdRef.current);
              }
              setCommunities((prev) => prev.map((g) => ({...g, messages: []})));
              clearCachedProfile();
              setProfile(EMPTY_LIVE_PROFILE);
              clearClientSessionId();
              clearVerifiedTwoFactorSession();
              setPendingOAuthTwoFactorEmail(null);
              setSessionNotice(
                'Someone else logged in to your account from another browser or device.'
              );
              setShowOwnerLogin(true);
              setIsLoggedOut(true);
              void signOutAccount('local');
            }
            break;
          }
          default:
            break;
        }
      },
      onReconnect: () => {
        void hydrateLiveWorkspace();
      },
    });

    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
      unsubFeed();
      unsubChat();
      unsubCourses();
      unsubOpps();
      unsubProfiles();
      unsubSupporters();
      unsubNotifs();
      unsubPassportReqs();
      unsubSse();
    };
  }, [
    isLoggedOut,
    profile.id,
    hydrateLivePosts,
    hydrateLiveCommunities,
    hydrateLiveSupporters,
    hydrateLiveProfiles,
    hydrateLiveNotifications,
    hydratePassportRequests,
    hydrateLiveBilling,
    hydrateLiveWorkspace,
  ]);

  // Real-time online/offline presence: user stays online whenever the website/app is open
  // and connected (no idle/5-minute timeout), and goes offline only when closed or disconnected.
  useEffect(() => {
    if (isLoggedOut) {
      setPresenceReady(false);
      setOnlineUserIds(new Set());
      return;
    }

    const handleOnline = () => {
      setIsAutoOnline(true);
      if (isSupabaseConfigured) {
        void sendPresenceHeartbeat();
      }
    };

    const handleOffline = () => {
      setIsAutoOnline(false);
      if (isSupabaseConfigured) {
        void sendPresenceOffline();
      }
    };

    const handlePageHide = () => {
      if (isSupabaseConfigured) {
        void sendPresenceOffline();
      }
    };

    const handlePageShow = () => {
      const connected = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setIsAutoOnline(connected);
      if (connected && isSupabaseConfigured) {
        void sendPresenceHeartbeat();
      }
    };

    handlePageShow();
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);

    const unsubPresence =
      isSupabaseConfigured && profile.id
        ? subscribeToOnlinePresence(profile.id, (ids) => {
            setOnlineUserIds(ids);
            setPresenceReady(true);
          })
        : () => {};

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      unsubPresence();
    };
  }, [isLoggedOut, profile.id]);

  // Restore saved workspace state on mount (local demo mode only when Supabase is not configured)
  useEffect(() => {
    if (isSupabaseConfigured) return;
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.profile) setProfile(parsed.profile);
      if (Array.isArray(parsed.passportRequests)) {
        setPassportRequests(parsed.passportRequests);
      }
      if (Array.isArray(parsed.posts)) {
        const seedPostsById = new Map(INITIAL_POSTS.map((p) => [p.id, p]));
        setPosts(
          parsed.posts.map((p: FeedPost) => {
            const cleanedMedia = p.media?.url?.startsWith('blob:')
              ? undefined
              : p.media;
            const seed = seedPostsById.get(p.id);
            if (!seed || seed.comments.length === 0) {
              return cleanedMedia !== p.media ? {...p, media: cleanedMedia} : p;
            }
            const existingIds = new Set(p.comments.map((c) => c.id));
            const missingSeedComments = seed.comments.filter(
              (c) => !existingIds.has(c.id)
            );
            return {
              ...p,
              media: cleanedMedia,
              comments:
                missingSeedComments.length > 0
                  ? [...p.comments, ...missingSeedComments]
                  : p.comments,
            };
          })
        );
      }
      if (parsed.courses) setCourses(parsed.courses);
      if (Array.isArray(parsed.jobs)) {
        const seedById = new Map(INITIAL_JOBS.map((j) => [j.id, j]));
        setJobs(
          parsed.jobs.map((j: JobItem) => {
            const seed = seedById.get(j.id);
            return seed ? {...seed, ...j} : j;
          })
        );
      }
      if (parsed.billing) setBilling(parsed.billing);
      if (Array.isArray(parsed.supporters)) {
        const savedById = new Map<string, SupporterItem>(
          parsed.supporters.map((s: SupporterItem) => [s.id, s])
        );
        const merged = INITIAL_SUPPORTERS.map((seed) => {
          const saved = savedById.get(seed.id);
          return saved
            ? {...seed, ...saved, isOnline: saved.isOnline ?? seed.isOnline}
            : seed;
        });
        setSupporters(merged);
      }
      if (Array.isArray(parsed.communities)) {
        const seedById = new Map(INITIAL_COMMUNITIES.map((c) => [c.id, c]));
        setCommunities(
          parsed.communities
            .filter((c: CommunityGroup) => c && typeof c.name === 'string')
            .map((c: CommunityGroup) => {
              const seed = seedById.get(c.id);
              const members = Array.isArray(c.members)
                ? c.members
                : seed?.members ?? [];
              const messages = Array.isArray(c.messages)
                ? c.messages.slice(-5)
                : seed?.messages ?? [];
              return {
                ...(seed ?? {}),
                ...c,
                category: c.category ?? seed?.category ?? 'General',
                ownerId: c.ownerId ?? seed?.ownerId ?? profile.passportId,
                ownerName: c.ownerName ?? seed?.ownerName ?? profile.fullName,
                shadeVariant: c.shadeVariant ?? seed?.shadeVariant ?? 0,
                inviteOnly: Boolean(c.inviteOnly ?? seed?.inviteOnly ?? false),
                avatarUrl: c.avatarUrl?.startsWith('blob:')
                  ? undefined
                  : c.avatarUrl,
                bannerUrl: c.bannerUrl?.startsWith('blob:')
                  ? undefined
                  : c.bannerUrl,
                members,
                messages,
              };
            })
        );
      }
      if (parsed.settings) {
        setSettings({...INITIAL_SETTINGS, ...parsed.settings});
      }
    } catch {
      // Ignore malformed localStorage cache
    }
  }, []);

  // Persist workspace state locally only when Supabase is not configured
  useEffect(() => {
    if (isSupabaseConfigured) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          profile,
          posts,
          communities,
          courses,
          jobs,
          billing,
          supporters,
          settings,
          passportRequests,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    profile,
    posts,
    communities,
    courses,
    jobs,
    billing,
    supporters,
    settings,
    passportRequests,
  ]);

  const showToast = (message: string, tone: 'default' | 'success' = 'default') => {
    setToastTone(tone);
    setToast(message);
    setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 2800);
  };

  const activeActorId = profile.id || profile.passportId;

  const handleToggleLike = async (postId: string) => {
    if (isSupabaseConfigured) {
      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId) return post;
          const nextLiked = !post.likedByMe;
          return {
            ...post,
            likedByMe: nextLiked,
            likes: Math.max(0, post.likes + (nextLiked ? 1 : -1)),
          };
        })
      );
      try {
        const res = await togglePostLike(postId);
        setPosts((prev) =>
          prev.map((post) =>
            post.id === postId
              ? {...post, likedByMe: res.likedByMe, likes: res.likes}
              : post
          )
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to update post like'
        );
        void hydrateLivePosts();
      }
      return;
    }

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const nextLiked = !post.likedByMe;
        return {
          ...post,
          likedByMe: nextLiked,
          likes: post.likes + (nextLiked ? 1 : -1),
        };
      })
    );
  };

  const handleToggleRepost = async (postId: string) => {
    const existing = posts.find((p) => p.id === postId);
    if (!existing) return;
    const nextShared = !existing.sharedByMe;
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          sharedByMe: nextShared,
          shares: Math.max(0, (post.shares ?? 0) + (nextShared ? 1 : -1)),
        };
      })
    );

    if (isSupabaseConfigured) {
      try {
        const res = await togglePostRepost(postId);
        setPosts((prev) =>
          prev.map((post) =>
            post.id === postId
              ? {...post, sharedByMe: res.sharedByMe, shares: res.shares}
              : post
          )
        );
        showToast(res.sharedByMe ? 'Post reposted' : 'Repost removed');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to update repost'
        );
        void hydrateLivePosts();
      }
      return;
    }

    showToast(nextShared ? 'Post reposted' : 'Repost removed');
  };

  const handleEditPost = async (
    postId: string,
    updates: {tag: FeedPost['tag']; body: string}
  ) => {
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    const isAuthor = target.authorId
      ? target.authorId === activeActorId
      : target.authorName.trim().toLowerCase() ===
        profile.fullName.trim().toLowerCase();
    if (!isAuthor) {
      throw new Error('Only the post author can edit this post.');
    }

    if (isSupabaseConfigured) {
      const updated = await updateFeedPost(postId, updates);
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                tag: updated.tag,
                body: updated.body,
                isAnswerCount: updated.isAnswerCount,
              }
            : post
        )
      );
      showToast('Post updated');
      return;
    }

    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              tag: updates.tag,
              body: updates.body,
              isAnswerCount: updates.tag === 'Question',
            }
          : post
      )
    );
    showToast('Post updated');
  };

  const handleReportPost = async (
    postId: string,
    payload: {reason: string; details: string}
  ) => {
    if (isSupabaseConfigured) {
      await reportFeedPost(postId, payload);
    }
    showToast('Report submitted. Thank you for keeping KEVORD safe.');
  };

  const handleAddComment = async (postId: string, text: string) => {
    if (isSupabaseConfigured) {
      try {
        const created = await addPostComment(postId, text);
        setPosts((prev) =>
          prev.map((post) =>
            post.id === postId
              ? {
                  ...post,
                  commentsCount: post.commentsCount + 1,
                  comments: [...post.comments, created],
                }
              : post
          )
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to post comment'
        );
      }
      return;
    }

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          commentsCount: post.commentsCount + 1,
          comments: [
            ...post.comments,
            {
              id: `c-${Date.now()}`,
              authorId: activeActorId,
              authorName: profile.fullName,
              authorInitials: profile.initials,
              text,
              timeAgo: 'Just now',
              likes: 0,
              replies: [],
            },
          ],
        };
      })
    );
  };

  const handleToggleCommentLike = async (
    postId: string,
    commentId: string,
    replyId?: string
  ) => {
    const applyLocalToggle = (likedByMe?: boolean, likesCount?: number) => {
      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId) return post;
          return {
            ...post,
            comments: post.comments.map((comment) => {
              if (comment.id !== commentId) return comment;
              if (replyId) {
                return {
                  ...comment,
                  replies: (comment.replies ?? []).map((reply) => {
                    if (reply.id !== replyId) return reply;
                    const nextLiked = likedByMe ?? !reply.likedByMe;
                    return {
                      ...reply,
                      likedByMe: nextLiked,
                      likes:
                        likesCount ??
                        Math.max(0, reply.likes + (nextLiked ? 1 : -1)),
                    };
                  }),
                };
              }
              const nextLiked = likedByMe ?? !comment.likedByMe;
              return {
                ...comment,
                likedByMe: nextLiked,
                likes:
                  likesCount ??
                  Math.max(0, comment.likes + (nextLiked ? 1 : -1)),
              };
            }),
          };
        })
      );
    };

    applyLocalToggle();
    if (!isSupabaseConfigured) return;

    try {
      const res = await toggleCommentOrReplyLike(postId, commentId, replyId);
      applyLocalToggle(res.likedByMe, res.likes);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to update like'
      );
      void hydrateLivePosts();
    }
  };

  const handleAddCommentReply = async (
    postId: string,
    commentId: string,
    text: string,
    replyToAuthorId?: string
  ) => {
    if (isSupabaseConfigured) {
      try {
        const created = await addCommentReply(
          postId,
          commentId,
          text,
          replyToAuthorId
        );
        setPosts((prev) =>
          prev.map((post) => {
            if (post.id !== postId) return post;
            return {
              ...post,
              commentsCount: post.commentsCount + 1,
              comments: post.comments.map((comment) =>
                comment.id === commentId
                  ? {...comment, replies: [...(comment.replies ?? []), created]}
                  : comment
              ),
            };
          })
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to post reply'
        );
      }
      return;
    }

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          commentsCount: post.commentsCount + 1,
          comments: post.comments.map((comment) => {
            if (comment.id !== commentId) return comment;
            return {
              ...comment,
              replies: [
                ...(comment.replies ?? []),
                {
                  id: `r-${Date.now()}`,
                  authorId: activeActorId,
                  authorName: profile.fullName,
                  authorInitials: profile.initials,
                  replyToAuthorId,
                  text,
                  timeAgo: 'Just now',
                  likes: 0,
                },
              ],
            };
          }),
        };
      })
    );
  };

  const handlePublishPost = async (
    tag: FeedPost['tag'],
    body: string,
    media?: FeedPost['media'],
    scheduledFor?: string
  ) => {
    if (isSupabaseConfigured) {
      try {
        const res = await createPost(tag, body, media, scheduledFor);
        if (res.scheduledPost) {
          setScheduledPosts((prev) =>
            [...prev, res.scheduledPost!].sort(
              (a, b) => Date.parse(a.scheduledFor) - Date.parse(b.scheduledFor)
            )
          );
          const formatted = formatPkDateTime(res.scheduledPost.scheduledFor, {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
          });
          showToast(`Post scheduled for ${formatted}`);
        } else if (res.post) {
          setPosts((prev) => [res.post!, ...prev]);
          showToast('Post published to feed');
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to publish post'
        );
      }
      return;
    }

    if (scheduledFor) {
      const sched: ScheduledPostItem = {
        id: `sched-${Date.now()}`,
        authorId: activeActorId,
        tag,
        body,
        media,
        scheduledFor,
        createdAt: new Date().toISOString(),
      };
      setScheduledPosts((prev) =>
        [...prev, sched].sort(
          (a, b) => Date.parse(a.scheduledFor) - Date.parse(b.scheduledFor)
        )
      );
      showToast('Post scheduled');
      return;
    }

    const rawRole = profile.headline.split('|')[0].trim();
    const cleanedRole =
      rawRole.toLowerCase() === 'kevord member' ||
      rawRole.toLowerCase() === 'axion member'
        ? ''
        : rawRole;
    const newPost: FeedPost = {
      id: `post-${Date.now()}`,
      authorId: activeActorId,
      authorName: profile.fullName,
      authorInitials: profile.initials,
      authorRole: cleanedRole,
      tag,
      body,
      media,
      likes: 0,
      commentsCount: 0,
      shares: 0,
      comments: [],
      isFollowing: true,
      isTopThisWeek: false,
      createdAtOrder: Date.now(),
      dateLabel: 'Just now',
    };
    setPosts((prev) => [newPost, ...prev]);
    showToast('Post published to feed');
  };

  const handleCancelScheduledPost = async (id: string) => {
    if (isSupabaseConfigured) {
      try {
        await cancelScheduledPostById(id);
        setScheduledPosts((prev) => prev.filter((item) => item.id !== id));
        showToast('Scheduled post cancelled');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to cancel scheduled post'
        );
      }
      return;
    }
    setScheduledPosts((prev) => prev.filter((item) => item.id !== id));
    showToast('Scheduled post cancelled');
  };

  useEffect(() => {
    if (isSupabaseConfigured || scheduledPosts.length === 0) return;
    const timer = window.setInterval(() => {
      const nowMs = Date.now();
      const due = scheduledPosts.filter((item) => Date.parse(item.scheduledFor) <= nowMs);
      if (due.length === 0) return;
      const dueIds = new Set(due.map((item) => item.id));
      const rawRole = profile.headline.split('|')[0].trim();
      const cleanedRole =
        rawRole.toLowerCase() === 'kevord member' ||
        rawRole.toLowerCase() === 'axion member'
          ? ''
          : rawRole;
      const published: FeedPost[] = due.map((item) => ({
        id: `post-${item.id}`,
        authorId: activeActorId,
        authorName: profile.fullName,
        authorInitials: profile.initials,
        authorRole: cleanedRole,
        tag: item.tag,
        body: item.body,
        media: item.media,
        likes: 0,
        commentsCount: 0,
        shares: 0,
        comments: [],
        isFollowing: true,
        isTopThisWeek: false,
        createdAtOrder: Date.now(),
        dateLabel: 'Just now',
      }));
      setPosts((prev) => [...published, ...prev]);
      setScheduledPosts((prev) => prev.filter((item) => !dueIds.has(item.id)));
      showToast(
        published.length === 1
          ? 'Scheduled post published to feed'
          : `${published.length} scheduled posts published to feed`
      );
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [scheduledPosts, profile.fullName, profile.initials, profile.headline, activeActorId]);

  const requestConfirm = (config: {
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void | Promise<void>;
  }) => {
    setPendingConfirm(config);
  };

  const executeDeleteComment = async (postId: string, commentId: string) => {
    if (isSupabaseConfigured) {
      try {
        await deletePostComment(postId, commentId);
        setPosts((prev) =>
          prev.map((post) => {
            if (post.id !== postId) return post;
            const target = post.comments.find((c) => c.id === commentId);
            if (!target) return post;
            const removedCount = 1 + (target.replies?.length ?? 0);
            return {
              ...post,
              commentsCount: Math.max(0, post.commentsCount - removedCount),
              comments: post.comments.filter((c) => c.id !== commentId),
            };
          })
        );
        showToast('Comment deleted');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to delete comment'
        );
      }
      return;
    }

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const target = post.comments.find((c) => c.id === commentId);
        if (!target) return post;
        const removedCount = 1 + (target.replies?.length ?? 0);
        return {
          ...post,
          commentsCount: Math.max(0, post.commentsCount - removedCount),
          comments: post.comments.filter((c) => c.id !== commentId),
        };
      })
    );
    showToast('Comment deleted');
  };

  const handleDeleteComment = (postId: string, commentId: string) => {
    requestConfirm({
      title: 'Delete comment?',
      message: 'This comment and any replies under it will be permanently removed.',
      confirmLabel: 'Delete comment',
      onConfirm: () => executeDeleteComment(postId, commentId),
    });
  };

  const executeDeleteCommentReply = async (
    postId: string,
    commentId: string,
    replyId: string
  ) => {
    if (isSupabaseConfigured) {
      try {
        await deleteCommentReply(postId, commentId, replyId);
        setPosts((prev) =>
          prev.map((post) => {
            if (post.id !== postId) return post;
            return {
              ...post,
              commentsCount: Math.max(0, post.commentsCount - 1),
              comments: post.comments.map((comment) =>
                comment.id === commentId
                  ? {
                      ...comment,
                      replies: (comment.replies ?? []).filter(
                        (r) => r.id !== replyId
                      ),
                    }
                  : comment
              ),
            };
          })
        );
        showToast('Reply deleted');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to delete reply'
        );
      }
      return;
    }

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          commentsCount: Math.max(0, post.commentsCount - 1),
          comments: post.comments.map((comment) =>
            comment.id === commentId
              ? {
                  ...comment,
                  replies: (comment.replies ?? []).filter(
                    (r) => r.id !== replyId
                  ),
                }
              : comment
          ),
        };
      })
    );
    showToast('Reply deleted');
  };

  const handleDeleteCommentReply = (
    postId: string,
    commentId: string,
    replyId: string
  ) => {
    requestConfirm({
      title: 'Delete reply?',
      message: 'This reply will be permanently removed.',
      confirmLabel: 'Delete reply',
      onConfirm: () => executeDeleteCommentReply(postId, commentId, replyId),
    });
  };

  const executeDeletePost = async (postId: string) => {
    if (isSupabaseConfigured) {
      try {
        await deletePostById(postId);
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        setPreviewPostId((current) => (current === postId ? null : current));
        showToast('Post deleted');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to delete post'
        );
      }
      return;
    }

    setPosts((prev) => {
      const target = prev.find((p) => p.id === postId);
      if (!target) return prev;
      const isOwner = target.authorId
        ? target.authorId === activeActorId
        : target.authorName.trim().toLowerCase() ===
          profile.fullName.trim().toLowerCase();
      if (
        !isOwner &&
        !profile.isOwner &&
        !profile.isOfficialOwner &&
        !profile.isManager &&
        !(profile.isAdmin && !target.authorIsOwner)
      ) {
        return prev;
      }
      return prev.filter((p) => p.id !== postId);
    });
    setPreviewPostId((current) => (current === postId ? null : current));
    showToast('Post deleted');
  };

  const handleDeletePost = (postId: string) => {
    requestConfirm({
      title: 'Delete post?',
      message: 'This post and its attached image will be permanently deleted.',
      confirmLabel: 'Delete post',
      onConfirm: () => executeDeletePost(postId),
    });
  };

  const handleCreateCourse = async (data: {
    title: string;
    instructor: string;
    category: Exclude<CourseCategory, 'All' | 'Enrolled'> | string;
    level: CourseItem['level'];
    totalSeats: number | null;
    price: number;
    description?: string;
    benefits?: string;
    duration?: string;
    startDate?: string;
    endDate?: string;
    dailyTime?: string;
    imageUrl?: string;
    meetingLink?: string;
    bannerUrl?: string;
  }) => {
    const meetingCheck = normalizeGoogleMeetLink(data.meetingLink ?? '');
    if (!meetingCheck.valid) {
      showToast(meetingCheck.error || 'Enter a valid Google Meet link');
      return;
    }
    const payload = {
      ...data,
      meetingLink: meetingCheck.value ?? undefined,
      meetingUpdatedAt: meetingCheck.value ? new Date().toISOString() : undefined,
      bannerUrl: data.bannerUrl || undefined,
      imageUrl: data.imageUrl || undefined,
    };
    if (isSupabaseConfigured) {
      try {
        const created = await createCourse(payload);
        setCourses((prev) => [created, ...prev]);
        showToast(`Published "${created.title}"`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to create course'
        );
      }
      return;
    }

    const created: CourseItem = {
      id: `course-${Date.now()}`,
      creatorId: activeActorId,
      creatorAvatarUrl: profile.avatarUrl,
      creatorInitials: profile.initials,
      ownerName: profile.fullName,
      title: payload.title,
      instructor: payload.instructor,
      category: payload.category,
      level: payload.level,
      seatsLeft: payload.totalSeats,
      price: payload.price,
      description: payload.description,
      benefits: payload.benefits,
      duration: payload.duration,
      startDate: payload.startDate,
      endDate: payload.endDate,
      dailyTime: payload.dailyTime,
      imageUrl: payload.imageUrl,
      meetingLink: payload.meetingLink,
      meetingUpdatedAt: payload.meetingUpdatedAt,
      bannerUrl: payload.bannerUrl,
      shadeVariant: (courses.length % 3) as 0 | 1 | 2,
      enrolled: false,
      enrolledUsers: [],
    };
    setCourses((prev) => [created, ...prev]);
    showToast(`Published "${created.title}"`, 'success');
  };

  const handleUpdateCourse = async (
    courseId: string,
    updates: Partial<CourseItem> & {totalSeats?: number | null}
  ) => {
    const target = courses.find((c) => c.id === courseId);
    if (!target) return;
    const isCourseCreator = Boolean(
      activeActorId && target.creatorId === activeActorId
    );
    if (!isCourseCreator && !profile.isOwner && !profile.isOfficialOwner && !profile.isManager && !profile.isAdmin) {
      showToast('Only the course creator or an admin can edit this course');
      return;
    }

    const meetingCheck =
      updates.meetingLink !== undefined
        ? normalizeGoogleMeetLink(updates.meetingLink ?? '')
        : {valid: true, value: target.meetingLink ?? null};
    if (!meetingCheck.valid) {
      showToast(meetingCheck.error || 'Enter a valid Google Meet link');
      return;
    }

    const nextMeetingLink =
      updates.meetingLink !== undefined
        ? meetingCheck.value ?? undefined
        : target.meetingLink;

    if (isSupabaseConfigured) {
      try {
        const updated = await updateCourseDetails(courseId, {
          title: updates.title,
          instructor: updates.instructor,
          category: updates.category,
          level: updates.level,
          seatsLeft: updates.seatsLeft,
          totalSeats: updates.totalSeats,
          price: updates.price,
          description: updates.description,
          benefits: updates.benefits,
          duration: updates.duration,
          startDate: updates.startDate,
          endDate: updates.endDate,
          dailyTime: updates.dailyTime,
          imageUrl: updates.imageUrl,
          bannerUrl: updates.bannerUrl,
          meetingLink: updates.meetingLink !== undefined ? meetingCheck.value ?? '' : undefined,
        });
        setCourses((prev) => prev.map((c) => (c.id === courseId ? updated : c)));
        showToast('Course updated', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update course');
      }
      return;
    }

    setCourses((prev) =>
      prev.map((c) =>
        c.id === courseId
          ? {
              ...c,
              ...updates,
              meetingLink: nextMeetingLink,
              meetingUpdatedAt:
                updates.meetingLink !== undefined && updates.meetingLink !== target.meetingLink
                  ? new Date().toISOString()
                  : c.meetingUpdatedAt,
            }
          : c
      )
    );
    showToast('Course updated', 'success');
  };

  const handleUpdateCourseMeetingLink = async (
    courseId: string,
    meetingLink: string
  ) => {
    const target = courses.find((c) => c.id === courseId);
    if (!target) return;
    const isCourseCreator = Boolean(
      activeActorId && target.creatorId === activeActorId
    );
    if (!profile.isOwner && !profile.isOfficialOwner && !profile.isManager && !isCourseCreator) {
      throw new Error('Only the course creator, an Owner, or a Manager can edit the Google Meet link.');
    }
    const validation = normalizeGoogleMeetLink(meetingLink);
    if (!validation.valid) {
      throw new Error(validation.error || 'Enter a valid Google Meet link.');
    }

    if (isSupabaseConfigured) {
      const updated = await updateCourseMeetingLink(
        courseId,
        validation.value ?? ''
      );
      setCourses((prev) =>
        prev.map((c) => (c.id === courseId ? updated : c))
      );
      showToast(
        validation.value
          ? 'Google Meet link saved'
          : 'Google Meet link removed'
      );
      return;
    }

    setCourses((prev) =>
      prev.map((c) =>
        c.id === courseId
          ? {
              ...c,
              meetingLink: validation.value ?? undefined,
              meetingUpdatedAt: validation.value ? new Date().toISOString() : undefined,
            }
          : c
      )
    );
    showToast(
      validation.value ? 'Google Meet link saved' : 'Google Meet link removed'
    );
  };

  const handleUpdateCourseBanner = async (
    courseId: string,
    bannerUrl: string
  ) => {
    const target = courses.find((c) => c.id === courseId);
    if (!target) return;
    const isCourseCreator = Boolean(
      activeActorId && target.creatorId === activeActorId
    );
    if (!profile.isOwner && !profile.isOfficialOwner && !profile.isManager && !isCourseCreator) {
      throw new Error(
        'Only the course creator, an Owner, or a Manager can update the course banner.'
      );
    }

    if (isSupabaseConfigured) {
      const updated = await updateCourseBanner(courseId, bannerUrl);
      setCourses((prev) =>
        prev.map((c) => (c.id === courseId ? updated : c))
      );
      showToast(bannerUrl ? 'Course banner updated' : 'Course banner removed');
      return;
    }

    setCourses((prev) =>
      prev.map((c) =>
        c.id === courseId
          ? {...c, bannerUrl: bannerUrl || undefined}
          : c
      )
    );
    showToast(bannerUrl ? 'Course banner updated' : 'Course banner removed');
  };

  const executeDeleteCourse = async (courseId: string) => {
    if (isSupabaseConfigured) {
      try {
        await deleteCourseById(courseId);
        setCourses((prev) => prev.filter((c) => c.id !== courseId));
        showToast('Course deleted');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to delete course'
        );
      }
      return;
    }

    setCourses((prev) => prev.filter((c) => c.id !== courseId));
    showToast('Course deleted');
  };

  const handleDeleteCourse = (courseId: string) => {
    const target = courses.find((c) => c.id === courseId);
    const isCourseCreator = Boolean(
      target && activeActorId && target.creatorId === activeActorId
    );
    if (!isCourseCreator && !profile.isOwner && !profile.isOfficialOwner && !profile.isManager && !profile.isAdmin) {
      showToast('Only the course creator, owners, managers, or admins can delete courses');
      return;
    }
    requestConfirm({
      title: 'Delete course?',
      message: target
        ? `"${target.title}" and its images will be permanently deleted.`
        : 'This course and its images will be permanently deleted.',
      confirmLabel: 'Delete course',
      onConfirm: () => executeDeleteCourse(courseId),
    });
  };

  const purgeDeletedUserFromState = useCallback((targetUserId: string) => {
    setDirectoryProfiles((prev) => prev.filter((p) => p.id !== targetUserId));
    setSupporters((prev) => prev.filter((s) => s.id !== targetUserId));
    setPosts((prev) =>
      prev
        .filter((p) => p.authorId !== targetUserId)
        .map((post) => {
          const nextComments = (post.comments ?? [])
            .filter((c) => c.authorId !== targetUserId)
            .map((c) => ({
              ...c,
              replies: (c.replies ?? []).filter(
                (r) => r.authorId !== targetUserId
              ),
            }));
          const nextCount = nextComments.reduce(
            (sum, c) => sum + 1 + (c.replies?.length ?? 0),
            0
          );
          return {
            ...post,
            comments: nextComments,
            commentsCount: nextCount,
          };
        })
    );
    setCommunities((prev) =>
      prev
        .filter((g) => g.ownerId !== targetUserId)
        .map((group) => {
          const nextMembers = (group.members ?? []).filter(
            (m) => m.id !== targetUserId
          );
          return {
            ...group,
            members: nextMembers,
            membersCount: `${nextMembers.length} ${
              nextMembers.length === 1 ? 'member' : 'members'
            }`,
            messages: (group.messages ?? []).filter(
              (m) => m.senderId !== targetUserId
            ),
          };
        })
    );
    setCourses((prev) =>
      prev
        .filter((c) => c.creatorId !== targetUserId)
        .map((course) => {
          const currentEnrolled = course.enrolledUsers ?? [];
          const removedCount = currentEnrolled.filter(
            (u) => u.id === targetUserId
          ).length;
          if (removedCount === 0) return course;
          return {
            ...course,
            seatsLeft:
              course.seatsLeft === null
                ? null
                : course.seatsLeft + removedCount,
            enrolledUsers: currentEnrolled.filter(
              (u) => u.id !== targetUserId
            ),
          };
        })
    );
    setJobs((prev) => prev.filter((j) => j.postedById !== targetUserId));
  }, []);

  const handleDeleteUserByAdmin = async (targetUserId: string) => {
    if (
      (!profile.isOwner && !profile.isOfficialOwner && !profile.isManager) ||
      !targetUserId ||
      targetUserId === profile.id
    ) {
      return;
    }
    setDeletingUserByAdmin(true);
    try {
      if (isSupabaseConfigured) {
        await deleteUserByAdmin(targetUserId);
      }
      purgeDeletedUserFromState(targetUserId);
      setViewedProfileName(null);
      setActiveTab(returnTab);
      showToast('User account and all related content deleted');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to delete user account'
      );
    } finally {
      setDeletingUserByAdmin(false);
    }
  };

  const handleAdminUpdateBadges = async (
    targetUserId: string,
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
  ) => {
    if (!targetUserId) return;
    const callerHasActualOwner = Boolean(profile.isOwner || profile.isOfficialOwner);
    if (!callerHasActualOwner && !profile.isManager && !profile.isAdmin) return;
    if (typeof badges.isOwner === 'boolean' && !callerHasActualOwner) {
      showToast('Only Owners can grant or remove the Owner badge');
      return;
    }
    if (
      targetUserId === profile.id &&
      profile.isOwner &&
      badges.isOwner === false
    ) {
      showToast('Owners cannot remove their own Owner badge');
      return;
    }
    if (
      targetUserId === profile.id &&
      badges.isManager === false &&
      !callerHasActualOwner
    ) {
      showToast('Managers cannot remove their own Manager badge');
      return;
    }
    if (
      (typeof badges.isManager === 'boolean' ||
        typeof badges.isAdmin === 'boolean' ||
        typeof badges.isInstructor === 'boolean') &&
      !callerHasActualOwner &&
      !profile.isManager &&
      !profile.isAdmin
    ) {
      showToast('Only Owners, Managers, or Admins can manage Manager, Admin, or Instructor badges');
      return;
    }
    if (
      targetUserId === profile.id &&
      !callerHasActualOwner &&
      !profile.isManager &&
      !profile.isAdmin
    ) {
      return;
    }
    setUpdatingUserBadges(true);
    try {
      if (isSupabaseConfigured) {
        const updated = await updateUserBadgesByAdmin(targetUserId, badges);
        const nextSilver = hasSilverPassport(updated);
        const nextGolden = hasGoldenPassport(updated);
        const nextVerified = nextSilver || nextGolden;
        const nextPassportType: UserPassportType | undefined =
          nextSilver && nextGolden
            ? 'both'
            : nextGolden
              ? 'employer'
              : nextSilver
                ? 'talent'
                : undefined;
        const nextOwner = Boolean(updated.isOwner);
        const nextManager = Boolean(updated.isManager);
        const nextAdmin = Boolean(updated.isAdmin);
        const nextInstructor = Boolean(updated.isInstructor);
        if (targetUserId === profile.id) {
          setProfile(updated);
          saveCachedProfile(updated);
        }
        setDirectoryProfiles((prev) =>
          prev.map((p) => (p.id === targetUserId ? updated : p))
        );
        setSupporters((prev) =>
          prev.map((s) =>
            s.id === targetUserId
              ? {
                  ...s,
                  isOwner: nextOwner,
                  isManager: nextManager,
                  isAdmin: nextAdmin,
                  isInstructor: nextInstructor,
                  isVerified: nextVerified,
                  passportType: nextPassportType,
                  hasSilverPassport: nextSilver,
                  hasGoldenPassport: nextGolden,
                }
              : s
          )
        );
        setPosts((prev) =>
          prev.map((post) => {
            const matchPost = post.authorId === targetUserId;
            const nextComments = (post.comments ?? []).map((comment) => {
              const matchComment = comment.authorId === targetUserId;
              const nextReplies = (comment.replies ?? []).map((reply) =>
                reply.authorId === targetUserId
                  ? {
                      ...reply,
                      authorIsOwner: nextOwner,
                      authorIsManager: nextManager,
                      authorIsAdmin: nextAdmin,
                      authorIsInstructor: nextInstructor,
                      authorIsVerified: nextVerified,
                    }
                  : reply
              );
              return matchComment
                ? {
                    ...comment,
                    authorIsOwner: nextOwner,
                    authorIsManager: nextManager,
                    authorIsAdmin: nextAdmin,
                    authorIsInstructor: nextInstructor,
                    authorIsVerified: nextVerified,
                    replies: nextReplies,
                  }
                : {...comment, replies: nextReplies};
            });
            return matchPost
              ? {
                  ...post,
                  authorIsOwner: nextOwner,
                  authorIsManager: nextManager,
                  authorIsAdmin: nextAdmin,
                  authorIsInstructor: nextInstructor,
                  authorIsVerified: nextVerified,
                  comments: nextComments,
                }
              : {...post, comments: nextComments};
          })
        );
        if (typeof badges.isOwner === 'boolean') {
          showToast(
            nextOwner
              ? `Granted Owner badge to ${updated.fullName}`
              : `Removed Owner badge from ${updated.fullName}`
          );
          void hydratePassportRequests();
        } else if (typeof badges.isManager === 'boolean') {
          showToast(
            nextManager
              ? `Granted Manager badge to ${updated.fullName}`
              : `Removed Manager badge from ${updated.fullName}`
          );
          void hydratePassportRequests();
        } else if (typeof badges.isInstructor === 'boolean') {
          showToast(
            nextInstructor
              ? `Granted Instructor badge to ${updated.fullName}`
              : `Removed Instructor badge from ${updated.fullName}`
          );
        } else if (typeof badges.hasGoldenPassport === 'boolean') {
          showToast(
            nextGolden
              ? `Assigned Golden E-Passport to ${updated.fullName}`
              : `Removed Golden E-Passport from ${updated.fullName}`
          );
        } else if (typeof badges.hasSilverPassport === 'boolean') {
          showToast(
            nextSilver
              ? `Assigned Silver E-Passport to ${updated.fullName}`
              : `Removed Silver E-Passport from ${updated.fullName}`
          );
        } else if ('passportType' in badges) {
          showToast(
            nextPassportType === 'both'
              ? `Assigned Silver & Golden E-Passports to ${updated.fullName}`
              : nextPassportType === 'employer'
                ? `Assigned Golden E-Passport to ${updated.fullName}`
                : nextPassportType === 'talent'
                  ? `Assigned Silver E-Passport to ${updated.fullName}`
                  : `Removed E-Passport from ${updated.fullName}`
          );
        } else {
          showToast(
            nextVerified
              ? `Granted E-Passport badge to ${updated.fullName}`
              : `Removed E-Passport badge from ${updated.fullName}`
          );
        }
        return;
      }

      const isSelfTarget = targetUserId === activeActorId;
      const targetSupporter = supporters.find((s) => s.id === targetUserId);
      const targetName = isSelfTarget
        ? profile.fullName
        : targetSupporter?.name ?? 'user';

      const nextOwner =
        typeof badges.isOwner === 'boolean'
          ? badges.isOwner
          : isSelfTarget
            ? Boolean(profile.isOwner)
            : Boolean(targetSupporter?.isOwner);
      const nextManager =
        typeof badges.isManager === 'boolean'
          ? badges.isManager
          : isSelfTarget
            ? Boolean(profile.isManager)
            : Boolean(targetSupporter?.isManager);
      const nextAdmin =
        typeof badges.isAdmin === 'boolean'
          ? badges.isAdmin
          : isSelfTarget
            ? Boolean(profile.isAdmin)
            : Boolean(targetSupporter?.isAdmin);
      const nextInstructor =
        typeof badges.isInstructor === 'boolean'
          ? badges.isInstructor
          : isSelfTarget
            ? Boolean(profile.isInstructor)
            : Boolean(targetSupporter?.isInstructor);
      const targetSupporterPassportLike = targetSupporter
        ? {
            hasPassport: Boolean(targetSupporter.isVerified),
            isVerified: Boolean(targetSupporter.isVerified),
            passportId: '',
            passportType: targetSupporter.passportType,
            hasSilverPassport: targetSupporter.hasSilverPassport,
            hasGoldenPassport: targetSupporter.hasGoldenPassport,
          }
        : null;
      const existingSilver = isSelfTarget
        ? hasSilverPassport(profile)
        : targetSupporterPassportLike
          ? hasSilverPassport(targetSupporterPassportLike)
          : false;
      const existingGolden = isSelfTarget
        ? hasGoldenPassport(profile)
        : targetSupporterPassportLike
          ? hasGoldenPassport(targetSupporterPassportLike)
          : false;
      let nextHasSilver = existingSilver;
      let nextHasGolden = existingGolden;
      if (typeof badges.hasSilverPassport === 'boolean') {
        nextHasSilver = badges.hasSilverPassport;
      }
      if (typeof badges.hasGoldenPassport === 'boolean') {
        nextHasGolden = badges.hasGoldenPassport;
      }
      if (
        typeof badges.hasSilverPassport !== 'boolean' &&
        typeof badges.hasGoldenPassport !== 'boolean'
      ) {
        if ('passportType' in badges) {
          if (badges.passportType === 'both') {
            nextHasSilver = true;
            nextHasGolden = true;
          } else if (badges.passportType === 'employer') {
            nextHasSilver = false;
            nextHasGolden = true;
          } else if (badges.passportType === 'talent') {
            nextHasSilver = true;
            nextHasGolden = false;
          } else {
            nextHasSilver = false;
            nextHasGolden = false;
          }
        } else if (typeof badges.isVerified === 'boolean') {
          if (badges.isVerified && !existingSilver && !existingGolden) {
            nextHasSilver = true;
          } else if (!badges.isVerified) {
            nextHasSilver = false;
            nextHasGolden = false;
          }
        }
      }
      const nextVerified = nextHasSilver || nextHasGolden;
      const nextPassportType: UserPassportType | undefined =
        nextHasSilver && nextHasGolden
          ? 'both'
          : nextHasGolden
            ? 'employer'
            : nextHasSilver
              ? 'talent'
              : undefined;

      if (isSelfTarget) {
        const nextPassportId = nextVerified
          ? profile.passportId ||
            `AXIO-${String(Math.floor(100000 + Math.random() * 900000))}`
          : '';
        setProfile((prev) => ({
          ...prev,
          isOwner: nextOwner,
          isManager: nextManager,
          isAdmin: nextAdmin,
          isInstructor: nextInstructor,
          hasPassport: nextVerified,
          isVerified: nextVerified,
          hasSilverPassport: nextHasSilver,
          hasGoldenPassport: nextHasGolden,
          passportType: nextPassportType,
          passportId: nextPassportId,
        }));
      } else {
        setSupporters((prev) =>
          prev.map((s) =>
            s.id === targetUserId
              ? {
                  ...s,
                  isOwner: nextOwner,
                  isManager: nextManager,
                  isAdmin: nextAdmin,
                  isInstructor: nextInstructor,
                  isVerified: nextVerified,
                  hasSilverPassport: nextHasSilver,
                  hasGoldenPassport: nextHasGolden,
                  passportType: nextPassportType,
                }
              : s
          )
        );
      }

      const normalizedTargetName = targetName.trim().toLowerCase();
      setPosts((prev) =>
        prev.map((post) => {
          const matchPost =
            post.authorId === targetUserId ||
            post.authorName.trim().toLowerCase() === normalizedTargetName;
          const nextComments = (post.comments ?? []).map((comment) => {
            const matchComment =
              comment.authorId === targetUserId ||
              comment.authorName.trim().toLowerCase() === normalizedTargetName;
            const nextReplies = (comment.replies ?? []).map((reply) =>
              reply.authorId === targetUserId ||
              reply.authorName.trim().toLowerCase() === normalizedTargetName
                ? {
                    ...reply,
                    authorIsOwner: nextOwner,
                    authorIsManager: nextManager,
                    authorIsAdmin: nextAdmin,
                    authorIsInstructor: nextInstructor,
                    authorIsVerified: nextVerified,
                  }
                : reply
            );
            return matchComment
              ? {
                  ...comment,
                  authorIsOwner: nextOwner,
                  authorIsManager: nextManager,
                  authorIsAdmin: nextAdmin,
                  authorIsInstructor: nextInstructor,
                  authorIsVerified: nextVerified,
                  replies: nextReplies,
                }
              : {...comment, replies: nextReplies};
          });
          return matchPost
            ? {
                ...post,
                authorIsOwner: nextOwner,
                authorIsManager: nextManager,
                authorIsAdmin: nextAdmin,
                authorIsInstructor: nextInstructor,
                authorIsVerified: nextVerified,
                comments: nextComments,
              }
            : {...post, comments: nextComments};
        })
      );

      if (typeof badges.isOwner === 'boolean') {
        showToast(
          nextOwner
            ? `Granted Owner badge to ${targetName}`
            : `Removed Owner badge from ${targetName}`
        );
      } else if (typeof badges.isManager === 'boolean') {
        showToast(
          nextManager
            ? `Granted Manager badge to ${targetName}`
            : `Removed Manager badge from ${targetName}`
        );
      } else if (typeof badges.isInstructor === 'boolean') {
        showToast(
          nextInstructor
            ? `Granted Instructor badge to ${targetName}`
            : `Removed Instructor badge from ${targetName}`
        );
      } else if (typeof badges.hasGoldenPassport === 'boolean') {
        showToast(
          nextHasGolden
            ? `Assigned Golden E-Passport to ${targetName}`
            : `Removed Golden E-Passport from ${targetName}`
        );
      } else if (typeof badges.hasSilverPassport === 'boolean') {
        showToast(
          nextHasSilver
            ? `Assigned Silver E-Passport to ${targetName}`
            : `Removed Silver E-Passport from ${targetName}`
        );
      } else if ('passportType' in badges) {
        showToast(
          nextPassportType === 'both'
            ? `Assigned Silver & Golden E-Passports to ${targetName}`
            : nextPassportType === 'employer'
              ? `Assigned Golden E-Passport to ${targetName}`
              : nextPassportType === 'talent'
                ? `Assigned Silver E-Passport to ${targetName}`
                : `Removed E-Passport from ${targetName}`
        );
      } else {
        showToast(
          nextVerified
            ? `Granted E-Passport badge to ${targetName}`
            : `Removed E-Passport badge from ${targetName}`
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to update user badges'
      );
    } finally {
      setUpdatingUserBadges(false);
    }
  };

  const handleAdminUpdateCourseOwner = async (
    courseId: string,
    creatorId: string,
    syncInstructor: boolean
  ) => {
    if (!profile.isOwner && !profile.isOfficialOwner && !profile.isManager && !profile.isAdmin) return;
    if (isSupabaseConfigured) {
      try {
        const updated = await updateCourseOwner(
          courseId,
          creatorId,
          syncInstructor
        );
        setCourses((prev) =>
          prev.map((c) => (c.id === courseId ? updated : c))
        );
        showToast(`Updated owner for "${updated.title}"`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to update course owner'
        );
      }
      return;
    }

    const memberSource: AdminDirectoryPerson[] = [
      {
        id: activeActorId,
        name: profile.fullName,
        initials: profile.initials,
      },
      ...supporters.map((s) => ({
        id: s.id,
        name: s.name,
        initials: s.initials,
      })),
    ];
    const nextOwner = memberSource.find((m) => m.id === creatorId);
    setCourses((prev) =>
      prev.map((c) =>
        c.id === courseId
          ? {
              ...c,
              creatorId,
              ownerName: nextOwner?.name ?? c.ownerName,
              instructor:
                syncInstructor && nextOwner ? nextOwner.name : c.instructor,
            }
          : c
      )
    );
    showToast(`Course owner updated to ${nextOwner?.name ?? 'selected member'}`);
  };

  const handleAdminAddCourseUser = async (courseId: string, userId: string) => {
    const targetCourse = courses.find((c) => c.id === courseId);
    const isCourseCreator = Boolean(
      targetCourse?.creatorId && targetCourse.creatorId === activeActorId
    );
    if (
      !profile.isOwner &&
      !profile.isOfficialOwner &&
      !profile.isManager &&
      !profile.isAdmin &&
      !(profile.isInstructor && isCourseCreator)
    ) {
      return;
    }
    if (targetCourse?.creatorId && targetCourse.creatorId === userId) {
      showToast('Course creators cannot be enrolled in their own course');
      return;
    }
    if (isSupabaseConfigured) {
      try {
        const updated = await adminAddCourseUser(courseId, userId);
        setCourses((prev) =>
          prev.map((c) => (c.id === courseId ? updated : c))
        );
        showToast(`Added learner to "${updated.title}"`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to add learner to course'
        );
      }
      return;
    }

    const memberSource: AdminDirectoryPerson[] = [
      {
        id: activeActorId,
        name: profile.fullName,
        initials: profile.initials,
      },
      ...supporters.map((s) => ({
        id: s.id,
        name: s.name,
        initials: s.initials,
      })),
    ];
    const target = memberSource.find((m) => m.id === userId);
    if (!target) return;
    setCourses((prev) =>
      prev.map((c) => {
        if (c.id !== courseId) return c;
        const currentUsers = c.enrolledUsers ?? [];
        if (currentUsers.some((u) => u.id === userId)) return c;
        return {
          ...c,
          enrolled: userId === activeActorId ? true : c.enrolled,
          seatsLeft:
            c.seatsLeft === null ? null : Math.max(0, c.seatsLeft - 1),
          enrolledUsers: [
            ...currentUsers,
            {id: target.id, name: target.name, initials: target.initials},
          ],
        };
      })
    );
    showToast(`Added ${target.name} to course`);
  };

  const handleAdminRemoveCourseUser = async (
    courseId: string,
    userId: string
  ) => {
    const targetCourse = courses.find((c) => c.id === courseId);
    const isCourseCreator = Boolean(
      targetCourse?.creatorId && targetCourse.creatorId === activeActorId
    );
    if (
      !profile.isOwner &&
      !profile.isOfficialOwner &&
      !profile.isManager &&
      !profile.isAdmin &&
      !(profile.isInstructor && isCourseCreator)
    ) {
      return;
    }
    if (isSupabaseConfigured) {
      try {
        const updated = await adminRemoveCourseUser(courseId, userId);
        setCourses((prev) =>
          prev.map((c) => (c.id === courseId ? updated : c))
        );
        showToast(`Removed learner from "${updated.title}"`);
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Unable to remove learner from course'
        );
      }
      return;
    }

    setCourses((prev) =>
      prev.map((c) => {
        if (c.id !== courseId) return c;
        const currentUsers = c.enrolledUsers ?? [];
        if (!currentUsers.some((u) => u.id === userId)) return c;
        return {
          ...c,
          enrolled: userId === activeActorId ? false : c.enrolled,
          seatsLeft: c.seatsLeft === null ? null : c.seatsLeft + 1,
          enrolledUsers: currentUsers.filter((u) => u.id !== userId),
        };
      })
    );
    showToast('Removed learner from course');
  };

  const handleOpenAdminManageSupporters = async (
    target: AdminDirectoryPerson
  ) => {
    if ((!profile.isOwner && !profile.isOfficialOwner && !profile.isManager && !profile.isAdmin) || !target.id) return;
    setAdminSupportersTarget(target);
    if (isSupabaseConfigured) {
      setLoadingAdminSupporters(true);
      setAdminTargetSupporterIds([]);
      try {
        const ids = await fetchUserSupportersByAdmin(target.id);
        setAdminTargetSupporterIds(ids);
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Unable to load supporter connections'
        );
      } finally {
        setLoadingAdminSupporters(false);
      }
      return;
    }

    const existing = demoSupportersGraph[target.id];
    if (existing) {
      setAdminTargetSupporterIds(existing);
    } else {
      const matched = supporters.find((s) => s.id === target.id);
      const initialIds =
        matched && (matched.relationshipStatus === 'accepted' || matched.isSupporter)
          ? [activeActorId]
          : target.id === activeActorId
            ? supporters.filter((s) => s.isSupporter).map((s) => s.id)
            : [];
      setDemoSupportersGraph((prev) =>
        prev[target.id] ? prev : {...prev, [target.id]: initialIds}
      );
      setAdminTargetSupporterIds(initialIds);
    }
  };

  const handleAdminAddUserSupporter = async (
    userId: string,
    targetUserId: string
  ) => {
    if (!profile.isOwner && !profile.isOfficialOwner && !profile.isManager && !profile.isAdmin) return;
    const formatSupporterText = (count: number) =>
      `${formatCompactCount(count)} ${count === 1 ? 'supporter' : 'supporters'}`;

    if (isSupabaseConfigured) {
      try {
        const wasConnected = adminTargetSupporterIds.includes(targetUserId);
        const ids = await adminAddUserSupporter(userId, targetUserId);
        setAdminTargetSupporterIds(ids);

        setDirectoryProfiles((prev) =>
          prev.map((p) => {
            if (p.id === userId) {
              return {
                ...p,
                supportersCount: ids.length,
                connectionsLabel: formatSupporterText(ids.length),
              };
            }
            if (p.id === targetUserId && !wasConnected) {
              const nextCount = (p.supportersCount ?? 0) + 1;
              return {
                ...p,
                supportersCount: nextCount,
                connectionsLabel: formatSupporterText(nextCount),
              };
            }
            return p;
          })
        );

        await Promise.all([hydrateLiveSupporters(), hydrateLiveProfiles()]);
        showToast('Supporter connection added');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to add supporter'
        );
      }
      return;
    }

    setDemoSupportersGraph((prev) => {
      const nextA = Array.from(new Set([...(prev[userId] ?? []), targetUserId]));
      const nextB = Array.from(new Set([...(prev[targetUserId] ?? []), userId]));
      return {...prev, [userId]: nextA, [targetUserId]: nextB};
    });
    setAdminTargetSupporterIds((prev) =>
      prev.includes(targetUserId) ? prev : [...prev, targetUserId]
    );
    if (userId === activeActorId || targetUserId === activeActorId) {
      const peerId = userId === activeActorId ? targetUserId : userId;
      setSupporters((prev) =>
        prev.map((s) =>
          s.id === peerId
            ? {...s, isSupporter: true, relationshipStatus: 'accepted'}
            : s
        )
      );
    }
    showToast('Supporter connection added');
  };

  const handleAdminRemoveUserSupporter = async (
    userId: string,
    targetUserId: string
  ) => {
    if (!profile.isOwner && !profile.isOfficialOwner && !profile.isManager && !profile.isAdmin) return;
    const formatSupporterText = (count: number) =>
      `${formatCompactCount(count)} ${count === 1 ? 'supporter' : 'supporters'}`;

    if (isSupabaseConfigured) {
      try {
        const wasConnected = adminTargetSupporterIds.includes(targetUserId);
        const ids = await adminRemoveUserSupporter(userId, targetUserId);
        setAdminTargetSupporterIds(ids);

        setDirectoryProfiles((prev) =>
          prev.map((p) => {
            if (p.id === userId) {
              return {
                ...p,
                supportersCount: ids.length,
                connectionsLabel: formatSupporterText(ids.length),
              };
            }
            if (p.id === targetUserId && wasConnected) {
              const nextCount = Math.max(0, (p.supportersCount ?? 1) - 1);
              return {
                ...p,
                supportersCount: nextCount,
                connectionsLabel: formatSupporterText(nextCount),
              };
            }
            return p;
          })
        );

        await Promise.all([hydrateLiveSupporters(), hydrateLiveProfiles()]);
        showToast('Supporter connection removed');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to remove supporter'
        );
      }
      return;
    }

    setDemoSupportersGraph((prev) => {
      const nextA = (prev[userId] ?? []).filter((id) => id !== targetUserId);
      const nextB = (prev[targetUserId] ?? []).filter((id) => id !== userId);
      return {...prev, [userId]: nextA, [targetUserId]: nextB};
    });
    setAdminTargetSupporterIds((prev) =>
      prev.filter((id) => id !== targetUserId)
    );
    if (userId === activeActorId || targetUserId === activeActorId) {
      const peerId = userId === activeActorId ? targetUserId : userId;
      setSupporters((prev) =>
        prev.map((s) =>
          s.id === peerId
            ? {...s, isSupporter: false, relationshipStatus: 'none'}
            : s
        )
      );
    }
    showToast('Supporter connection removed');
  };

  const handleToggleEnroll = async (courseId: string) => {
    const existingCourse = courses.find((c) => c.id === courseId);
    if (!existingCourse) return;
    if (
      existingCourse.creatorId &&
      existingCourse.creatorId === activeActorId
    ) {
      showToast('Course creators cannot enroll in their own course');
      return;
    }
    if (existingCourse.enrolled) {
      showToast('You are already enrolled in this course');
      return;
    }
    if (existingCourse.seatsLeft === 0) {
      showToast('No seats remaining in this course');
      return;
    }

    const coursePrice = Math.max(
      0,
      Math.round((Number(existingCourse.price) || 0) * 100) / 100
    );

    if (isSupabaseConfigured) {
      try {
        const res = await toggleCourseEnrollment(courseId);
        setCourses((prev) =>
          prev.map((course) => (course.id === courseId ? res.course : course))
        );
        if (typeof res.availableBalance === 'number') {
          setBilling((prev) => ({
            ...prev,
            availableBalance: res.availableBalance!,
          }));
        }
        if ((res.paidAmount ?? coursePrice) > 0) {
          void fetchBillingOverview()
            .then((overview) => {
              if (overview) {
                setBilling(overview.billing);
                setPendingWorkItems(overview.pendingWork);
                setPassportPrice(overview.passportPrice);
              }
            })
            .catch(() => {});
          showToast(
            `Enrolled in ${res.course.title} (PKR ${(res.paidAmount ?? coursePrice).toLocaleString()} paid)`
          );
        } else {
          showToast(`Enrolled in ${res.course.title}`);
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to enroll in course'
        );
      }
      return;
    }

    if (coursePrice > 0 && billing.availableBalance < coursePrice) {
      const needed = Math.max(
        0,
        Math.ceil((coursePrice - billing.availableBalance) * 100) / 100
      );
      showToast(
        `Insufficient balance (PKR ${billing.availableBalance.toLocaleString()}). Deposit PKR ${needed.toLocaleString()} in Finance to enroll.`
      );
      return;
    }

    if (coursePrice > 0) {
      const dateLabel = formatPkDate(new Date());
      setBilling((prev) => ({
        ...prev,
        availableBalance: Math.round((prev.availableBalance - coursePrice) * 100) / 100,
        transactions: [
          {
            id: `tx-course-${Date.now()}`,
            description: `Course enrollment: ${existingCourse.title}`,
            date: dateLabel,
            amount: -coursePrice,
          },
          ...prev.transactions,
        ],
      }));
    }

    setCourses((prev) =>
      prev.map((course) =>
        course.id === courseId
          ? {
              ...course,
              enrolled: true,
              seatsLeft:
                course.seatsLeft === null
                  ? null
                  : Math.max(0, course.seatsLeft - 1),
            }
          : course
      )
    );
    showToast(
      coursePrice > 0
        ? `Enrolled in ${existingCourse.title} (PKR ${coursePrice.toLocaleString()} paid)`
        : `Enrolled in ${existingCourse.title}`
    );
  };

  const hasActualOwner = Boolean(profile.isOwner || profile.isOfficialOwner);
  const isManagerUser = Boolean(profile.isManager);
  const isOwnerUser = Boolean(hasActualOwner || profile.isManager || profile.isAdmin);
  const canManageRequests = isOwnerUser;
  const isAdminUser = isOwnerUser;
  const isInstructorUser = Boolean(profile.isInstructor);
  const isPassportVerified = hasActivePassport(profile);
  const hasTalentPass = hasTalentPassport(profile);
  const hasEmployerPass = hasEmployerPassport(profile);
  const hasCourseCreatorRole = Boolean(isOwnerUser || profile.isInstructor);
  const canCreateCourse = true;
  const needsVerificationToCreateCourse = false;
  const pendingSupportersCount = supporters.filter(
    (s) =>
      (s.relationshipStatus ?? (s.isSupporter ? 'accepted' : 'none')) ===
      'pending_received'
  ).length;
  const pendingPassportRequestsCount = passportRequests.filter(
    (r) => r.status === 'requested' || r.status === 'payment_submitted'
  ).length;

  // Keep E-Passport requests live-synced while viewing Requests tab even without Realtime RLS
  useEffect(() => {
    if (!isSupabaseConfigured || !canManageRequests || activeTab !== 'owner_requests') {
      return;
    }
    const timer = window.setInterval(() => {
      void hydratePassportRequests();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [activeTab, canManageRequests, hydratePassportRequests]);
  const handleMarkCommunityRead = useCallback(
    (groupId: string) => {
      if (!activeActorId || !groupId) return;
      const target = communitiesRef.current.find((g) => g.id === groupId);
      if (!target) return;
      setCommunityReadState((prev) => {
        const currentUnread = countUnreadCommunityMessages(
          target.messages,
          activeActorId,
          prev[groupId]
        );
        if (currentUnread === 0 && prev[groupId]) {
          return prev;
        }
        return markCommunityMessagesRead(
          activeActorId,
          groupId,
          target.messages,
          prev
        );
      });
    },
    [activeActorId]
  );

  const unreadCountsByCommunity = useMemo(() => {
    const map: Record<string, number> = {};
    for (const group of communities) {
      map[group.id] = countUnreadCommunityMessages(
        group.messages,
        activeActorId,
        communityReadState[group.id]
      );
    }
    return map;
  }, [communities, activeActorId, communityReadState]);

  const communityMessagesCount = communities.reduce((sum, group) => {
    const isMemberOrOwner =
      group.ownerId === activeActorId ||
      group.members.some((m) => m.id === activeActorId);
    if (!isMemberOrOwner && !isAdminUser) return sum;
    return sum + (unreadCountsByCommunity[group.id] ?? 0);
  }, 0);

  // Listen for server-side single-session eviction (API 401 + window focus/visibility heartbeat)
  useEffect(() => {
    return onSessionReplaced((message) => {
      if (actorIdRef.current) {
        clearUserCommunityMessages(actorIdRef.current);
      }
      setCommunities((prev) => prev.map((g) => ({...g, messages: []})));
      clearClientSessionId();
      clearVerifiedTwoFactorSession();
      setPendingOAuthTwoFactorEmail(null);
      setSessionNotice(message);
      setShowOwnerLogin(true);
      setIsLoggedOut(true);
      void signOutAccount('local');
    });
  }, []);

  // Listen for cross-tab / cross-device session claim broadcasts immediately
  useEffect(() => {
    if (isLoggedOut) return;
    return subscribeToSessionReplacedBroadcast((evt) => {
      const mySid = getClientSessionId();
      if (
        evt.userId &&
        actorIdRef.current &&
        evt.userId === actorIdRef.current &&
        evt.sessionId &&
        mySid &&
        evt.sessionId !== mySid
      ) {
        clearUserCommunityMessages(actorIdRef.current);
        setCommunities((prev) => prev.map((g) => ({...g, messages: []})));
        clearClientSessionId();
        clearVerifiedTwoFactorSession();
        setPendingOAuthTwoFactorEmail(null);
        setSessionNotice(
          'Someone else logged in to your account from another browser or device.'
        );
        setShowOwnerLogin(true);
        setIsLoggedOut(true);
        void signOutAccount('local');
      }
    });
  }, [isLoggedOut]);

  useEffect(() => {
    if (!isSupabaseConfigured || isLoggedOut) return;
    const verifySession = () => {
      if (!getClientSessionId()) return;
      void apiRequest('/api/auth/session/verify').catch(() => {});
    };
    const onFocus = () => verifySession();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') verifySession();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(verifySession, 15_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, [isLoggedOut]);
  // Load user's saved message retention preference and prune expired local messages on login/switch
  useEffect(() => {
    if (!activeActorId || isLoggedOut) return;
    const savedRetention = loadUserMessageRetention(activeActorId);
    setCommunityReadState(loadUserCommunityReadState(activeActorId));
    setSettings((prev) =>
      prev.messageRetention === savedRetention
        ? prev
        : {...prev, messageRetention: savedRetention}
    );
    const localMap = loadUserCommunityMessages(activeActorId, savedRetention);
    setCommunities((prev) =>
      prev.map((g) => {
        const isMember =
          Boolean(profile.isOwner || profile.isOfficialOwner || profile.isManager || profile.isAdmin) ||
          g.ownerId === activeActorId ||
          g.members.some((m) => m.id === activeActorId);
        if (!isMember) return g;
        const stored = localMap[g.id];
        if (!stored || stored.length === 0) return g;
        return {...g, messages: stored};
      })
    );
  }, [activeActorId, isLoggedOut, profile.isOwner, profile.isOfficialOwner, profile.isManager, profile.isAdmin]);

  // Listen for ephemeral live community chat broadcasts & save them ONLY on this user's device for joined communities
  useEffect(() => {
    if (isLoggedOut) return;
    const unsub = subscribeToCommunityBroadcast(
      ({communityId, message}) => {
        const uid = actorIdRef.current;
        if (!uid) return;
        if (isCommunityMessageDeleted(communityId, message.id)) return;
        const retention = retentionRef.current;
        const roles = profileRolesRef.current;
        setCommunities((prev) =>
          prev.map((group) => {
            if (group.id !== communityId) return group;
            const isMember =
              roles.isOwner ||
              roles.isAdmin ||
              group.ownerId === uid ||
              group.members.some((m) => m.id === uid);
            if (!isMember) return group;
            const nextMessages = appendUserCommunityMessage(
              uid,
              communityId,
              message,
              retention
            );
            return {...group, messages: nextMessages};
          })
        );
      },
      ({communityId, messageId}) => {
        recordDeletedCommunityMessageId(communityId, messageId);
        const uid = actorIdRef.current;
        if (uid) {
          deleteUserCommunityMessage(
            uid,
            communityId,
            messageId,
            retentionRef.current
          );
        }
        setCommunities((prev) =>
          prev.map((group) =>
            group.id === communityId
              ? {
                  ...group,
                  messages: group.messages.filter((m) => m.id !== messageId),
                }
              : group
          )
        );
      },
      ({communityId, messageId, text, editedAt}) => {
        const uid = actorIdRef.current;
        if (uid) {
          editUserCommunityMessage(
            uid,
            communityId,
            messageId,
            text,
            editedAt,
            retentionRef.current
          );
        }
        setCommunities((prev) =>
          prev.map((group) =>
            group.id === communityId
              ? {
                  ...group,
                  messages: group.messages.map((m) =>
                    m.id === messageId ? {...m, text, editedAt} : m
                  ),
                }
              : group
          )
        );
      }
    );
    return unsub;
  }, [isLoggedOut]);

  // Listen for metadata-only Vent realtime broadcasts for instant cross-device/tab delivery
  useEffect(() => {
    if (isLoggedOut || !isSupabaseConfigured) return;
    const unsub = subscribeToVentBroadcast((evt) => {
      const uid = actorIdRef.current;
      if (!uid || (evt.senderId !== uid && evt.recipientId !== uid)) return;
      const peerId = evt.senderId === uid ? evt.recipientId : evt.senderId;
      if (!peerId) return;
      const isIncoming =
        evt.type === 'vent_message' && evt.senderId !== uid;
      let shouldIncrementUnread = isIncoming;
      if (isIncoming && evt.messageId) {
        if (handledVentEventIdsRef.current.has(evt.messageId)) {
          shouldIncrementUnread = false;
        } else {
          handledVentEventIdsRef.current.add(evt.messageId);
          if (handledVentEventIdsRef.current.size > 200) {
            handledVentEventIdsRef.current.clear();
            handledVentEventIdsRef.current.add(evt.messageId);
          }
        }
      }
      if (isIncoming) {
        setVentOpenPeerIds((prev) =>
          prev.includes(peerId) ? prev : [peerId, ...prev]
        );
      }
      if (evt.type === 'vent_message_edited' && evt.messageId) {
        markVentMessageEdited(evt.messageId, new Date().toISOString());
      }
      void fetchVentMessages(peerId)
        .then((msgs) => {
          setVentMessagesByPeer((prev) => ({
            ...prev,
            [peerId]: mergeVentMessagesWithEdited(
              prev[peerId],
              msgs,
              evt.type === 'vent_message_edited' ? evt.messageId : undefined
            ),
          }));
          const isActivelyViewing =
            activeTabRef.current === 'vent' &&
            ventActivePeerRef.current === peerId;
          if (isIncoming) {
            if (isActivelyViewing) {
              const latest = msgs[msgs.length - 1]?.createdAt;
              markVentPeerRead(peerId, latest);
            } else if (shouldIncrementUnread) {
              setVentUnreadByPeer((prev) => ({
                ...prev,
                [peerId]: (prev[peerId] ?? 0) + 1,
              }));
            }
          }
        })
        .catch(() => {});
    });
    return unsub;
  }, [isLoggedOut, markVentPeerRead]);

  const effectiveOwnerDirectory: OwnerDirectoryEntry[] = isSupabaseConfigured
    ? ownerDirectory
    : [
        ...(profile.isOwner || profile.isOfficialOwner || profile.isManager
          ? [
              {
                id: profile.isOfficialOwner ? 'kevord-official' : activeActorId,
                fullName: profile.isOfficialOwner ? 'KEVORD Official' : profile.fullName,
                initials: profile.isOfficialOwner ? 'KV' : profile.initials,
                avatarUrl: profile.isOfficialOwner ? undefined : profile.avatarUrl,
                headline: profile.isOfficialOwner
                  ? 'Official Kevord Platform'
                  : profile.headline || (profile.isOwner ? 'Owner' : 'Manager'),
                isOnline: isAutoOnline,
                isOwner: false,
                isManager: Boolean(profile.isManager),
                isInstructor: Boolean(profile.isInstructor),
                isVerified: isPassportVerified,
                passportType: getPassportType(profile),
                hasSilverPassport: hasSilverPassport(profile),
                hasGoldenPassport: hasGoldenPassport(profile),
              },
            ]
          : []),
        ...supporters
          .filter((s) => s.isOwner || s.isManager)
          .map((s) => ({
            id: s.id,
            fullName: s.name,
            initials: s.initials,
            avatarUrl: s.avatarUrl,
            headline: s.role || (s.isOwner ? 'Owner' : 'Manager'),
            isOnline: Boolean(s.isOnline),
            isOwner: Boolean(s.isOwner),
            isManager: Boolean(s.isManager),
            isInstructor: Boolean(s.isInstructor),
            isVerified: Boolean(s.isVerified),
            passportType: s.passportType,
            hasSilverPassport: s.hasSilverPassport,
            hasGoldenPassport: s.hasGoldenPassport,
          })),
      ];
  const currentBadge = resolveProfileBadge(profile.badge, isPassportVerified);
  const canApplyToJobs = Boolean(isOwnerUser || hasTalentPass);

  const handleRequestPassport = async (passportType: PassportType) => {
    setSubmittingPassportType(passportType);
    try {
      if (isSupabaseConfigured) {
        const created = await submitPassportRequest(passportType);
        setPassportRequests((prev) => [
          created,
          ...prev.filter((r) => r.id !== created.id),
        ]);
        showToast(
          `Requested ${
            passportType === 'employer' ? 'Golden' : 'Silver'
          } E-Passport. An Owner will send Raast details shortly.`
        );
        void hydrateLiveNotifications();
        return;
      }
      const now = new Date().toISOString();
      const plan = passportPlans[passportType] ?? DEFAULT_PASSPORT_PLANS[passportType];
      const previewReq: PassportRequestRecord = {
        id: `req-${Date.now()}`,
        requesterId: activeActorId,
        requesterName: profile.fullName,
        requesterInitials: profile.initials,
        passportType,
        amountPkr: plan.pricePkr,
        status: 'requested',
        history: [
          {
            event: 'requested',
            actorName: profile.fullName,
            note: `Applied for ${plan.label} (PKR ${plan.pricePkr.toLocaleString()})`,
            at: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      setPassportRequests((prev) => [previewReq, ...prev]);
      showToast(`Requested ${plan.label}. Owners can review it in Request.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to submit E-Passport request'
      );
    } finally {
      setSubmittingPassportType(null);
    }
  };

  const handleOwnerAcceptPassportRequest = async (
    requestId: string,
    payload: {raastNumber: string; raastQrUrl?: string}
  ) => {
    setBusyPassportRequestId(requestId);
    try {
      if (isSupabaseConfigured) {
        const updated = await acceptPassportRequest(requestId, payload);
        setPassportRequests((prev) =>
          prev.map((r) => (r.id === updated.id ? updated : r))
        );
        setSavedRaastNumber(payload.raastNumber);
        setAcceptingPassportRequest(null);
        showToast(`Raast details sent to ${updated.requesterName}`);
        void hydrateLiveNotifications();
        return;
      }
      const now = new Date().toISOString();
      setPassportRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: 'pending',
                acceptedByOwnerId: activeActorId,
                acceptedByOwnerName: profile.fullName,
                acceptedAt: now,
                raastNumber: payload.raastNumber,
                raastQrUrl: payload.raastQrUrl,
                history: [
                  ...r.history,
                  {
                    event: 'accepted',
                    actorName: profile.fullName,
                    note: `Accepted request and sent Raast details (${payload.raastNumber})`,
                    at: now,
                  },
                ],
                updatedAt: now,
              }
            : r
        )
      );
      setNotifications((prev) => [
        {
          id: `notif-ep-${Date.now()}`,
          title: `${profile.fullName} accepted your E-Passport request. Tap to view Raast QR & pay.`,
          timeAgo: 'Just now',
          unread: true,
          targetTab: `epassport_payment:${requestId}`,
        },
        ...prev,
      ]);
      setSavedRaastNumber(payload.raastNumber);
      setAcceptingPassportRequest(null);
      showToast('Raast payment details sent to requester');
    } finally {
      setBusyPassportRequestId(null);
    }
  };

  const handleSubmitPassportPayment = async (
    requestId: string,
    payload: {payerAccountName: string; payerAccountNumber: string}
  ) => {
    setBusyPassportRequestId(requestId);
    try {
      if (isSupabaseConfigured) {
        const updated = await submitPassportPaymentProof(requestId, payload);
        setPassportRequests((prev) =>
          prev.map((r) => (r.id === updated.id ? updated : r))
        );
        setPaymentModalRequest(updated);
        showToast('Payment details sent. Waiting for Owner confirmation.');
        void hydrateLiveNotifications();
        return;
      }
      const now = new Date().toISOString();
      let nextRecord: PassportRequestRecord | null = null;
      setPassportRequests((prev) =>
        prev.map((r) => {
          if (r.id !== requestId) return r;
          nextRecord = {
            ...r,
            status: 'payment_submitted',
            payerAccountName: payload.payerAccountName,
            payerAccountNumber: payload.payerAccountNumber,
            paymentSubmittedAt: now,
            history: [
              ...r.history,
              {
                event: 'payment_submitted',
                actorName: r.requesterName,
                note: `Submitted payment from ${payload.payerAccountName} (${payload.payerAccountNumber})`,
                at: now,
              },
            ],
            updatedAt: now,
          };
          return nextRecord;
        })
      );
      if (nextRecord) setPaymentModalRequest(nextRecord);
      showToast('Payment details sent. Waiting for Owner confirmation.');
    } finally {
      setBusyPassportRequestId(null);
    }
  };

  const handleOwnerConfirmPassportRequest = async (
    request: PassportRequestRecord
  ) => {
    setBusyPassportRequestId(request.id);
    try {
      if (isSupabaseConfigured) {
        const res = await confirmPassportRequest(request.id);
        setPassportRequests((prev) =>
          prev.map((r) => (r.id === res.request.id ? res.request : r))
        );
        if (res.profile && res.profile.id === profile.id) {
          setProfile(res.profile);
        }
        showToast(
          `Confirmed & issued ${
            request.passportType === 'employer'
              ? 'Golden E-Passport'
              : 'Silver E-Passport'
          } to ${request.requesterName}`
        );
        void hydrateLiveProfiles();
        void hydrateLiveSupporters();
        void hydrateLiveNotifications();
        return;
      }
      const now = new Date().toISOString();
      const issuedPassportId = `AXIO-${String(
        Math.floor(100000 + Math.random() * 900000)
      )}`;
      setPassportRequests((prev) =>
        prev.map((r) =>
          r.id === request.id
            ? {
                ...r,
                status: 'confirmed',
                confirmedByOwnerId: activeActorId,
                confirmedByOwnerName: profile.fullName,
                confirmedAt: now,
                issuedPassportId,
                history: [
                  ...r.history,
                  {
                    event: 'confirmed',
                    actorName: profile.fullName,
                    note: `Confirmed payment and issued ${
                      r.passportType === 'employer'
                        ? 'Golden E-Passport'
                        : 'Silver E-Passport'
                    } (${issuedPassportId})`,
                    at: now,
                  },
                ],
                updatedAt: now,
              }
            : r
        )
      );
      if (request.requesterId === activeActorId) {
        setProfile((prev) => {
          const prevSilver = hasSilverPassport(prev);
          const prevGolden = hasGoldenPassport(prev);
          const nextSilver = prevSilver || request.passportType === 'talent';
          const nextGolden = prevGolden || request.passportType === 'employer';
          return {
            ...prev,
            hasPassport: true,
            isVerified: true,
            hasSilverPassport: nextSilver,
            hasGoldenPassport: nextGolden,
            passportType:
              nextSilver && nextGolden
                ? 'both'
                : nextGolden
                  ? 'employer'
                  : 'talent',
            passportId: prev.passportId || issuedPassportId,
            badge: prev.badge,
          };
        });
      }
      showToast(
        `Confirmed & issued ${
          request.passportType === 'employer'
            ? 'Golden E-Passport'
            : 'Silver E-Passport'
        } (${issuedPassportId})`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to confirm E-Passport request'
      );
    } finally {
      setBusyPassportRequestId(null);
    }
  };

  const handleOwnerCancelPassportRequest = async (
    request: PassportRequestRecord
  ) => {
    setBusyPassportRequestId(request.id);
    try {
      if (isSupabaseConfigured) {
        const updated = await cancelPassportRequest(request.id);
        setPassportRequests((prev) =>
          prev.map((r) => (r.id === updated.id ? updated : r))
        );
        showToast(`Cancelled ${request.requesterName}'s E-Passport request`);
        void hydrateLiveNotifications();
        return;
      }
      const now = new Date().toISOString();
      setPassportRequests((prev) =>
        prev.map((r) =>
          r.id === request.id
            ? {
                ...r,
                status: 'cancelled',
                history: [
                  ...r.history,
                  {
                    event: 'cancelled',
                    actorName: profile.fullName,
                    note: `Request cancelled by ${profile.fullName}.`,
                    at: now,
                  },
                ],
                updatedAt: now,
              }
            : r
        )
      );
      showToast(`Cancelled ${request.requesterName}'s E-Passport request`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to cancel E-Passport request'
      );
    } finally {
      setBusyPassportRequestId(null);
    }
  };

  const handleOpenApplyJob = (job: JobItem) => {
    if (job.postedById && job.postedById === activeActorId) {
      showToast('Locked — you cannot apply to an opportunity you posted');
      return;
    }
    if (job.applied) {
      showToast(`Already applied to ${job.title}`);
      return;
    }
    if (hasEmployerPass && !hasTalentPass && !isOwnerUser) {
      showToast(
        'Golden E-Passport holders can only post jobs and hire talent. Add a Silver E-Passport to apply.'
      );
      return;
    }
    if (!canApplyToJobs) {
      showToast('Get the Silver E-Passport in the E-Passport tab to apply');
      return;
    }
    setApplyingJob(job);
  };

  const handleAddJob = async (newJobData: Omit<JobItem, 'id' | 'postedAgo'>) => {
    if (isSupabaseConfigured) {
      try {
        const created = await createOpportunity(newJobData);
        setJobs((prev) => [created, ...prev]);
        showToast(`Posted "${created.title}"`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to post opportunity'
        );
      }
      return;
    }

    const created: JobItem = {
      ...newJobData,
      id: `job-${Date.now()}`,
      postedById: activeActorId,
      postedByName: profile.fullName,
      postedAgo: 'Just now',
    };
    setJobs((prev) => [created, ...prev]);
    showToast(`Posted "${created.title}"`);
  };

  const executeDeleteJob = async (jobId: string) => {
    if (isSupabaseConfigured) {
      try {
        await deleteOpportunity(jobId);
        setJobs((prev) => prev.filter((j) => j.id !== jobId));
        setDetailsJob((current) => (current?.id === jobId ? null : current));
        setApplicantsJob((current) => (current?.id === jobId ? null : current));
        showToast('Opportunity deleted');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to delete opportunity'
        );
      }
      return;
    }

    try {
      const raw = localStorage.getItem('kevord_job_applications_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, JobApplicationItem[]>;
        if (parsed && jobId in parsed) {
          delete parsed[jobId];
          localStorage.setItem(
            'kevord_job_applications_v1',
            JSON.stringify(parsed)
          );
        }
      }
    } catch {
      // Ignore storage errors
    }

    setJobs((prev) => {
      const target = prev.find((j) => j.id === jobId);
      if (
        !target ||
        (target.postedById !== activeActorId &&
          !profile.isOwner &&
          !profile.isOfficialOwner &&
          !profile.isManager &&
          !profile.isAdmin)
      ) {
        return prev;
      }
      return prev.filter((j) => j.id !== jobId);
    });
    setDetailsJob((current) => (current?.id === jobId ? null : current));
    setApplicantsJob((current) => (current?.id === jobId ? null : current));
    showToast('Opportunity deleted');
  };

  const handleDeleteJob = (jobId: string) => {
    const target = jobs.find((j) => j.id === jobId);
    requestConfirm({
      title: 'Delete opportunity?',
      message: target
        ? `"${target.title}" and all associated applications/CVs will be permanently deleted.`
        : 'This opportunity and its applications/CVs will be permanently deleted.',
      confirmLabel: 'Delete opportunity',
      onConfirm: () => executeDeleteJob(jobId),
    });
  };

  const loadLocalJobApplications = (jobId: string): JobApplicationItem[] => {
    try {
      const raw = localStorage.getItem('kevord_job_applications_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw) as Record<string, JobApplicationItem[]>;
      return Array.isArray(parsed?.[jobId]) ? parsed[jobId] : [];
    } catch {
      return [];
    }
  };

  const saveLocalJobApplications = (
    jobId: string,
    apps: JobApplicationItem[]
  ) => {
    try {
      const raw = localStorage.getItem('kevord_job_applications_v1');
      const parsed = raw
        ? (JSON.parse(raw) as Record<string, JobApplicationItem[]>)
        : {};
      parsed[jobId] = apps;
      localStorage.setItem(
        'kevord_job_applications_v1',
        JSON.stringify(parsed)
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleSubmitJobApplication = async (
    jobId: string,
    payload: {
      note: string;
      cvUrl?: string;
      cvName?: string;
      portfolioUrl?: string;
    }
  ) => {
    const targetJob = jobs.find((j) => j.id === jobId);
    if (targetJob?.postedById && targetJob.postedById === activeActorId) {
      showToast('Locked — you cannot apply to an opportunity you posted');
      return;
    }
    if (hasEmployerPass && !hasTalentPass && !isOwnerUser) {
      showToast(
        'Golden E-Passport holders can only post jobs and hire talent. Add a Silver E-Passport to apply.'
      );
      return;
    }
    if (!canApplyToJobs) {
      showToast('Get the Silver E-Passport in the E-Passport tab to apply');
      return;
    }
    if (isSupabaseConfigured) {
      try {
        await applyToOpportunity(jobId, payload);
        setJobs((prev) =>
          prev.map((job) => {
            if (job.id !== jobId) return job;
            showToast(`Application submitted to ${job.company}`);
            return {
              ...job,
              applied: true,
              myApplicationStatus: 'submitted',
            };
          })
        );
        void hydrateLiveBilling();
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to submit application'
        );
      }
      return;
    }

    const existingApps = loadLocalJobApplications(jobId);
    if (!existingApps.some((a) => a.applicantId === activeActorId)) {
      const nextApps: JobApplicationItem[] = [
        {
          id: `app-${Date.now()}`,
          opportunityId: jobId,
          applicantId: activeActorId,
          applicantName: profile.fullName,
          applicantInitials: profile.initials,
          applicantAvatarUrl: profile.avatarUrl,
          applicantHeadline: profile.headline,
          applicantCode:
            profile.passportId ||
            `AX-${activeActorId.replace(/-/g, '').slice(0, 5).toUpperCase()}`,
          coverNote: payload.note || undefined,
          cvUrl: payload.cvUrl,
          cvName: payload.cvName,
          portfolioUrl: payload.portfolioUrl,
          status: 'submitted',
          appliedAgo: 'Just now',
          createdAt: new Date().toISOString(),
        },
        ...existingApps,
      ];
      saveLocalJobApplications(jobId, nextApps);
    }

    setJobs((prev) =>
      prev.map((job) => {
        if (job.id !== jobId) return job;
        showToast(`Application submitted to ${job.company}`);
        return {
          ...job,
          applied: true,
          myApplicationStatus: 'submitted',
        };
      })
    );
  };

  const handleOpenJobApplicants = async (job: JobItem) => {
    const canView =
      Boolean(job.postedById) &&
      job.postedById === activeActorId &&
      !job.applied;
    if (!canView) {
      showToast('Only the person who posted this job can view its applicants');
      return;
    }
    setApplicantsJob(job);
    if (isSupabaseConfigured) {
      setLoadingJobApplications(true);
      try {
        const apps = await fetchOpportunityApplications(job.id);
        setJobApplications(apps);
        setJobs((prev) =>
          prev.map((j) =>
            j.id === job.id ? {...j, applicantsCount: apps.length} : j
          )
        );
      } catch (err) {
        setJobApplications([]);
        showToast(
          err instanceof Error ? err.message : 'Unable to load applicants'
        );
      } finally {
        setLoadingJobApplications(false);
      }
      return;
    }

    setLoadingJobApplications(false);
    setJobApplications(loadLocalJobApplications(job.id));
  };

  const handleUpdateJobApplicationStatus = async (
    jobId: string,
    applicationId: string,
    status: 'hired' | 'rejected'
  ) => {
    setUpdatingApplicationId(applicationId);
    if (isSupabaseConfigured) {
      try {
        await updateOpportunityApplicationStatus(jobId, applicationId, status);
        setJobApplications((prev) =>
          prev.map((a) => (a.id === applicationId ? {...a, status} : a))
        );
        showToast(
          status === 'hired' ? 'Applicant hired' : 'Applicant rejected'
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to update applicant'
        );
      } finally {
        setUpdatingApplicationId(null);
      }
      return;
    }

    const updated = loadLocalJobApplications(jobId).map((a) =>
      a.id === applicationId ? {...a, status} : a
    );
    saveLocalJobApplications(jobId, updated);
    setJobApplications(updated);
    const targetApp = updated.find((a) => a.id === applicationId);
    if (targetApp && targetApp.applicantId === activeActorId) {
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId ? {...j, myApplicationStatus: status} : j
        )
      );
    }
    setUpdatingApplicationId(null);
    showToast(status === 'hired' ? 'Applicant hired' : 'Applicant rejected');
  };

  const handleBillingConfirm = async (
    mode: 'deposit' | 'withdraw' | 'passport_qr',
    amount: number,
    details?: BillingActionConfirmPayload
  ) => {
    if (mode === 'passport_qr') {
      if (isSupabaseConfigured) {
        setPurchasingPassport(true);
        try {
          const res = await purchaseVerifiedPassport({
            paymentSource: 'jazzcash_qr',
            jazzcashMobile: details?.jazzcashMobile,
            externalTid: details?.externalTid,
            referenceId: details?.referenceId,
          });
          if (res.profile) setProfile(res.profile);
          setBilling(res.billing);
          setPendingWorkItems(res.pendingWork);
          setPassportPrice(res.passportPrice);
          void hydrateLiveNotifications();
          void hydrateLiveProfiles();
          showToast(
            `Payment received. E-Passport ${res.passportId} activated`
          );
        } finally {
          setPurchasingPassport(false);
        }
        return;
      }

      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const prefix = Array.from(
        {length: 4},
        () => alphabet[Math.floor(Math.random() * alphabet.length)]
      ).join('');
      const demoPassportId = `${prefix}-${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`;
      const dateLabel = formatPkDate(new Date());

      setBilling((prev) => ({
        ...prev,
        transactions: [
          {
            id: `tx-${Date.now()}`,
            description: `Verified E-Passport (${demoPassportId})`,
            date: dateLabel,
            amount: -passportPrice,
          },
          ...prev.transactions,
        ],
      }));
      setProfile((prev) => ({
        ...prev,
        hasPassport: true,
        isVerified: true,
        passportId: demoPassportId,
      }));
      showToast(
        `Payment recorded. E-Passport ${demoPassportId} activated`
      );
      return;
    }

    if (isSupabaseConfigured) {
      const overview =
        mode === 'deposit'
          ? await depositBillingFunds(amount, {
              jazzcashMobile: details?.jazzcashMobile,
              externalTid: details?.externalTid,
              referenceId: details?.referenceId,
            })
          : await withdrawBillingFunds(amount, billing.selectedPayoutMethod, {
              jazzcashMobile: details?.jazzcashMobile,
              accountTitle: details?.accountTitle,
              referenceId: details?.referenceId,
            });
      setBilling(overview.billing);
      setPendingWorkItems(overview.pendingWork);
      setPassportPrice(overview.passportPrice);
      showToast(
        mode === 'deposit'
          ? `Deposited PKR ${amount.toLocaleString()}`
          : `Withdrew PKR ${amount.toLocaleString()} to ${billing.selectedPayoutMethod}`
      );
      return;
    }

    const dateLabel = formatPkDate(new Date());

    setBilling((prev) => ({
      ...prev,
      totalEarnings:
        mode === 'deposit' ? prev.totalEarnings + amount : prev.totalEarnings,
      availableBalance:
        mode === 'deposit'
          ? prev.availableBalance + amount
          : prev.availableBalance - amount,
      transactions: [
        {
          id: `tx-${Date.now()}`,
          description:
            mode === 'deposit'
              ? `Deposit${details?.jazzcashMobile ? ` (${details.jazzcashMobile})` : ''}`
              : `Withdrawal to ${prev.selectedPayoutMethod}${details?.jazzcashMobile ? ` (${details.jazzcashMobile})` : ''}`,
          date: dateLabel,
          amount: mode === 'deposit' ? amount : -amount,
        },
        ...prev.transactions,
      ],
    }));

    showToast(
      mode === 'deposit'
        ? `Deposited PKR ${amount.toLocaleString()}`
        : `Withdrew PKR ${amount.toLocaleString()}`
    );
  };

  const handleSelectPayoutMethod = async (method: string) => {
    setBilling((prev) => ({...prev, selectedPayoutMethod: method}));
    if (isSupabaseConfigured) {
      try {
        await updateSelectedPayoutMethod(method);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to save payout method'
        );
      }
    }
    showToast(`Payout method set to ${method}`);
  };

  const handlePurchasePassport = async () => {
    if (hasActivePassport(profile)) {
      showToast('Your E-Passport is already verified');
      return;
    }

    if (billing.availableBalance < passportPrice) {
      const needed = Math.max(
        1,
        Math.ceil(passportPrice - billing.availableBalance)
      );
      showToast(
        `Deposit PKR ${needed.toLocaleString()} more in Finance to buy your verified E-Passport`
      );
      return;
    }

    if (isSupabaseConfigured) {
      setPurchasingPassport(true);
      try {
        const res = await purchaseVerifiedPassport();
        if (res.profile) {
          setProfile(res.profile);
        }
        setBilling(res.billing);
        setPendingWorkItems(res.pendingWork);
        setPassportPrice(res.passportPrice);
        void hydrateLiveNotifications();
        void hydrateLiveProfiles();
        showToast(`Verified E-Passport ${res.passportId} activated`);
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Unable to complete E-Passport purchase'
        );
      } finally {
        setPurchasingPassport(false);
      }
      return;
    }

    if (billing.availableBalance < passportPrice) {
      showToast(`Deposit at least PKR ${passportPrice.toLocaleString()} to buy your E-Passport`);
      return;
    }

    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const prefix = Array.from(
      {length: 4},
      () => alphabet[Math.floor(Math.random() * alphabet.length)]
    ).join('');
    const demoPassportId = `${prefix}-${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`;
    const dateLabel = formatPkDate(new Date());

    setBilling((prev) => ({
      ...prev,
      availableBalance: prev.availableBalance - passportPrice,
      transactions: [
        {
          id: `tx-${Date.now()}`,
          description: `Verified E-Passport activation (${demoPassportId})`,
          date: dateLabel,
          amount: -passportPrice,
        },
        ...prev.transactions,
      ],
    }));
    setProfile((prev) => ({
      ...prev,
      hasPassport: true,
      isVerified: true,
      passportId: demoPassportId,
    }));
    showToast(`Verified E-Passport ${demoPassportId} activated`);
  };

  const handleToggleSupporter = async (supporterId: string) => {
    const target = supporters.find((s) => s.id === supporterId);
    if (!target) return;

    if (isSupabaseConfigured) {
      const currentStatus =
        target.relationshipStatus ??
        (target.isSupporter ? 'accepted' : 'none');
      try {
        if (currentStatus === 'accepted' || currentStatus === 'pending_sent') {
          const nextStatus = await removeOrCancelSupporter(supporterId);
          setSupporters((prev) =>
            prev.map((person) =>
              person.id === supporterId
                ? {
                    ...person,
                    relationshipStatus: nextStatus,
                    isSupporter: false,
                  }
                : person
            )
          );
          showToast(
            currentStatus === 'pending_sent'
              ? `Cancelled request to ${target.name}`
              : `Removed ${target.name} from supporters`
          );
          void hydrateLiveProfiles();
        } else {
          const nextStatus = await sendSupporterRequest(supporterId);
          setSupporters((prev) =>
            prev.map((person) =>
              person.id === supporterId
                ? {
                    ...person,
                    relationshipStatus: nextStatus,
                    isSupporter: nextStatus === 'accepted',
                  }
                : person
            )
          );
          showToast(
            nextStatus === 'accepted'
              ? `You and ${target.name} are now supporters`
              : `Sent supporter request to ${target.name}`
          );
          void hydrateLiveProfiles();
        }
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Unable to update supporter request'
        );
      }
      return;
    }

    setSupporters((prev) =>
      prev.map((person) => {
        if (person.id !== supporterId) return person;
        const nextAdded = !person.isSupporter;
        showToast(
          nextAdded
            ? `Added ${person.name} to your supporters`
            : `Removed ${person.name} from supporters`
        );
        return {
          ...person,
          isSupporter: nextAdded,
          relationshipStatus: nextAdded ? 'accepted' : 'none',
        };
      })
    );
  };

  const handleRespondSupporter = async (
    senderId: string,
    action: 'accept' | 'decline'
  ) => {
    const sender = supporters.find((s) => s.id === senderId);
    if (!sender) return;

    if (isSupabaseConfigured) {
      try {
        const nextStatus = await respondToSupporterRequest(senderId, action);
        setSupporters((prev) =>
          prev.map((person) =>
            person.id === senderId
              ? {
                  ...person,
                  relationshipStatus: nextStatus,
                  isSupporter: nextStatus === 'accepted',
                }
              : person
          )
        );
        showToast(
          action === 'accept'
            ? `Accepted ${sender.name} as a supporter`
            : `Declined request from ${sender.name}`
        );
        void hydrateLiveProfiles();
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to respond to request'
        );
      }
      return;
    }

    setSupporters((prev) =>
      prev.map((person) =>
        person.id === senderId
          ? {
              ...person,
              isSupporter: action === 'accept',
              relationshipStatus: action === 'accept' ? 'accepted' : 'none',
            }
          : person
      )
    );
  };

  const handleCreateCommunity = async (data: {
    name: string;
    category: CommunityCategory | string;
    description: string;
    avatarUrl?: string;
    bannerUrl?: string;
    inviteOnly: boolean;
    initialMembers: CommunityMember[];
  }) => {
    if (isSupabaseConfigured) {
      try {
        const created = await createCommunity({
          name: data.name,
          category: data.category,
          description: data.description,
          avatarUrl: data.avatarUrl,
          bannerUrl: data.bannerUrl,
          inviteOnly: data.inviteOnly,
          initialMemberIds: data.initialMembers.map((m) => m.id),
        });
        setCommunities((prev) => [created, ...prev]);
        showToast(`Created "${created.name}"`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to create community'
        );
      }
      return;
    }

    const initials =
      data.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('') || 'CM';
    const ownerMember: CommunityMember = {
      id: activeActorId,
      name: profile.fullName,
      initials: profile.initials,
      role: profile.headline.split('|')[0].trim(),
    };
    const members = [
      ownerMember,
      ...data.initialMembers.filter((m) => m.id !== activeActorId),
    ];
    const newCommunity: CommunityGroup = {
      id: `comm-${Date.now()}`,
      initials,
      name: data.name,
      category: data.category,
      ownerId: activeActorId,
      ownerName: profile.fullName,
      avatarUrl: data.avatarUrl,
      bannerUrl: data.bannerUrl,
      shadeVariant: (communities.length % 3) as 0 | 1 | 2,
      inviteOnly: data.inviteOnly,
      membersCount: `${members.length} ${members.length === 1 ? 'member' : 'members'}`,
      creatorLabel: data.category,
      description: data.description,
      members,
      messages: [],
    };
    setCommunities((prev) => [newCommunity, ...prev]);
    showToast(`Created "${newCommunity.name}"`);
  };

  const handleJoinCommunity = async (groupId: string) => {
    if (isSupabaseConfigured) {
      try {
        const updated = await joinCommunity(groupId);
        setCommunities((prev) =>
          prev.map((group) => (group.id === groupId ? updated : group))
        );
        showToast(`Joined ${updated.name}`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to join community'
        );
      }
      return;
    }

    let joinedName = '';
    let blockedInviteOnly = false;
    setCommunities((prev) =>
      prev.map((group) => {
        if (group.id !== groupId) return group;
        if (
          group.inviteOnly &&
          group.ownerId !== activeActorId &&
          !profile.isOwner &&
          !profile.isOfficialOwner &&
          !profile.isManager &&
          !profile.isAdmin
        ) {
          blockedInviteOnly = true;
          return group;
        }
        if (group.members.some((m) => m.id === activeActorId)) {
          return group;
        }
        const nextMembers: CommunityMember[] = [
          ...group.members,
          {
            id: activeActorId,
            name: profile.fullName,
            initials: profile.initials,
            role: profile.headline.split('|')[0].trim(),
          },
        ];
        joinedName = group.name;
        return {
          ...group,
          members: nextMembers,
          membersCount: `${nextMembers.length} ${nextMembers.length === 1 ? 'member' : 'members'}`,
        };
      })
    );
    if (blockedInviteOnly) {
      showToast('This community is invite-only');
    } else if (joinedName) {
      showToast(`Joined ${joinedName}`);
    }
  };

  const handleLeaveCommunity = async (groupId: string) => {
    if (isSupabaseConfigured) {
      try {
        const updated = await leaveCommunity(groupId);
        removeCommunityLocalMessages(activeActorId, groupId);
        setCommunityReadState((prev) =>
          removeCommunityReadState(activeActorId, groupId, prev)
        );
        if (updated) {
          setCommunities((prev) =>
            prev.map((group) =>
              group.id === groupId ? {...updated, messages: []} : group
            )
          );
        } else {
          void hydrateLiveCommunities();
        }
        showToast('Left community and cleared your messages');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to leave community'
        );
      }
      return;
    }

    removeCommunityLocalMessages(activeActorId, groupId);
    setCommunityReadState((prev) =>
      removeCommunityReadState(activeActorId, groupId, prev)
    );
    setCommunities((prev) =>
      prev.map((group) => {
        if (group.id !== groupId || group.ownerId === activeActorId) {
          return group;
        }
        const nextMembers = group.members.filter((m) => m.id !== activeActorId);
        return {
          ...group,
          members: nextMembers,
          messages: [],
          membersCount: `${nextMembers.length} ${nextMembers.length === 1 ? 'member' : 'members'}`,
        };
      })
    );
    showToast('Left community and cleared your messages');
  };

  const handleSendCommunityMessage = async (groupId: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const retention = settings.messageRetention ?? DEFAULT_MESSAGE_RETENTION;
    const targetGroup = communities.find((g) => g.id === groupId);
    if (!targetGroup) return;
    const isMember =
      Boolean(profile.isOwner || profile.isOfficialOwner || profile.isManager || profile.isAdmin) ||
      targetGroup.ownerId === activeActorId ||
      targetGroup.members.some((m) => m.id === activeActorId);
    if (!isMember) return;

    const nowIso = new Date().toISOString();
    const tempId = `${isSupabaseConfigured ? 'tmp-' : ''}cm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg = {
      id: tempId,
      senderId: activeActorId,
      senderName: profile.fullName,
      senderInitials: profile.initials,
      text: clean,
      timeAgo: 'Just now',
      sentAt: nowIso,
    };

    if (isSupabaseConfigured) {
      setCommunities((prev) =>
        prev.map((group) =>
          group.id === groupId
            ? {...group, messages: [...group.messages, optimisticMsg]}
            : group
        )
      );
      try {
        const sent = await sendCommunityMessage(groupId, clean);
        const withSentAt = {
          ...sent,
          sentAt: sent.sentAt || nowIso,
        };
        appendUserCommunityMessage(
          activeActorId,
          groupId,
          withSentAt,
          retention
        );
        setCommunities((prev) =>
          prev.map((group) => {
            if (group.id !== groupId) return group;
            const hasSaved = group.messages.some((m) => m.id === withSentAt.id);
            const nextMessages = hasSaved
              ? group.messages.filter((m) => m.id !== tempId)
              : group.messages.map((m) => (m.id === tempId ? withSentAt : m));
            return {...group, messages: nextMessages};
          })
        );
        broadcastCommunityMessage(groupId, withSentAt);
      } catch (err) {
        setCommunities((prev) =>
          prev.map((group) =>
            group.id === groupId
              ? {
                  ...group,
                  messages: group.messages.filter((m) => m.id !== tempId),
                }
              : group
          )
        );
        showToast(
          err instanceof Error ? err.message : 'Unable to send message'
        );
      }
      return;
    }

    const nextMessages = appendUserCommunityMessage(
      activeActorId,
      groupId,
      optimisticMsg,
      retention
    );
    setCommunities((prev) =>
      prev.map((group) =>
        group.id === groupId ? {...group, messages: nextMessages} : group
      )
    );
    broadcastCommunityMessage(groupId, optimisticMsg);
  };

  const handleEditCommunityMessage = async (
    groupId: string,
    messageId: string,
    text: string
  ) => {
    const clean = text.trim();
    if (!clean) return;
    const retention = settings.messageRetention ?? DEFAULT_MESSAGE_RETENTION;
    const targetGroup = communities.find((g) => g.id === groupId);
    const previousMsg = targetGroup?.messages.find((m) => m.id === messageId);
    if (!previousMsg) return;
    const editedAt = new Date().toISOString();

    setCommunities((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? {
              ...group,
              messages: group.messages.map((m) =>
                m.id === messageId ? {...m, text: clean, editedAt} : m
              ),
            }
          : group
      )
    );
    if (!messageId.startsWith('tmp-')) {
      editUserCommunityMessage(
        activeActorId,
        groupId,
        messageId,
        clean,
        editedAt,
        retention
      );
    }

    if (isSupabaseConfigured && !messageId.startsWith('tmp-')) {
      try {
        const updated = await editCommunityMessage(groupId, messageId, clean);
        const finalEditedAt = updated.editedAt || editedAt;
        editUserCommunityMessage(
          activeActorId,
          groupId,
          messageId,
          updated.text,
          finalEditedAt,
          retention
        );
        setCommunities((prev) =>
          prev.map((group) =>
            group.id === groupId
              ? {
                  ...group,
                  messages: group.messages.map((m) =>
                    m.id === messageId
                      ? {...m, text: updated.text, editedAt: finalEditedAt}
                      : m
                  ),
                }
              : group
          )
        );
        broadcastCommunityMessageEdit(
          groupId,
          messageId,
          updated.text,
          finalEditedAt
        );
      } catch (err) {
        setCommunities((prev) =>
          prev.map((group) =>
            group.id === groupId
              ? {
                  ...group,
                  messages: group.messages.map((m) =>
                    m.id === messageId ? previousMsg : m
                  ),
                }
              : group
          )
        );
        editUserCommunityMessage(
          activeActorId,
          groupId,
          messageId,
          previousMsg.text,
          previousMsg.editedAt || '',
          retention
        );
        showToast(
          err instanceof Error ? err.message : 'Unable to edit message'
        );
      }
      return;
    }

    if (!messageId.startsWith('tmp-')) {
      broadcastCommunityMessageEdit(groupId, messageId, clean, editedAt);
    }
  };

  // Right-click message deletion removes immediately WITHOUT confirmation dialog
  const handleDeleteCommunityMessage = async (
    groupId: string,
    messageId: string
  ) => {
    const targetGroup = communities.find((g) => g.id === groupId);
    if (targetGroup && targetGroup.allowMessageDeletion === false) {
      showToast('Message deletion is disabled in this community');
      return;
    }
    const retention = settings.messageRetention ?? DEFAULT_MESSAGE_RETENTION;
    if (isSupabaseConfigured) {
      try {
        await deleteCommunityMessage(groupId, messageId);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to delete message'
        );
        return;
      }
    }
    recordDeletedCommunityMessageId(groupId, messageId);
    deleteUserCommunityMessage(activeActorId, groupId, messageId, retention);
    setCommunities((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? {
              ...group,
              messages: group.messages.filter((m) => m.id !== messageId),
            }
          : group
      )
    );
    broadcastCommunityMessageDelete(groupId, messageId);
    showToast('Message deleted for everyone');
  };

  const handleAddCommunityMember = async (
    groupId: string,
    member: CommunityMember
  ) => {
    if (isSupabaseConfigured) {
      try {
        const updated = await addCommunityMember(groupId, member.id);
        setCommunities((prev) =>
          prev.map((group) =>
            group.id === groupId
              ? {...updated, messages: group.messages}
              : group
          )
        );
        showToast(`Added ${member.name} to community`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to add member');
      }
      return;
    }

    setCommunities((prev) =>
      prev.map((group) => {
        if (
          group.id !== groupId ||
          (group.ownerId !== activeActorId &&
            !profile.isOwner &&
            !profile.isOfficialOwner &&
            !profile.isManager &&
            !profile.isAdmin)
        ) {
          return group;
        }
        if (group.members.some((m) => m.id === member.id)) return group;
        const nextMembers = [...group.members, member];
        return {
          ...group,
          members: nextMembers,
          membersCount: `${nextMembers.length} ${nextMembers.length === 1 ? 'member' : 'members'}`,
        };
      })
    );
    showToast(`Added ${member.name} to community`);
  };

  const handleRemoveCommunityMember = async (
    groupId: string,
    memberId: string
  ) => {
    if (isSupabaseConfigured) {
      try {
        const updated = await removeCommunityMember(groupId, memberId);
        setCommunities((prev) =>
          prev.map((group) =>
            group.id === groupId
              ? {...updated, messages: group.messages}
              : group
          )
        );
        showToast('Removed member from community');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to remove member'
        );
      }
      return;
    }

    setCommunities((prev) =>
      prev.map((group) => {
        if (
          group.id !== groupId ||
          (group.ownerId !== activeActorId &&
            !profile.isOwner &&
            !profile.isOfficialOwner &&
            !profile.isManager &&
            !profile.isAdmin) ||
          memberId === group.ownerId
        ) {
          return group;
        }
        const nextMembers = group.members.filter((m) => m.id !== memberId);
        const nextMessages = group.messages.filter(
          (msg) => msg.senderId !== memberId
        );
        return {
          ...group,
          members: nextMembers,
          messages: nextMessages,
          membersCount: `${nextMembers.length} ${nextMembers.length === 1 ? 'member' : 'members'}`,
        };
      })
    );
    showToast('Removed member from community');
  };

  const handleUpdateCommunity = async (
    groupId: string,
    updates: Partial<
      Pick<
        CommunityGroup,
        | 'name'
        | 'category'
        | 'description'
        | 'avatarUrl'
        | 'bannerUrl'
        | 'inviteOnly'
        | 'allowMessageDeletion'
        | 'ownerId'
      >
    >
  ) => {
    if (isSupabaseConfigured) {
      try {
        const updated = await updateCommunity(groupId, updates);
        setCommunities((prev) =>
          prev.map((group) =>
            group.id === groupId
              ? {...updated, messages: group.messages}
              : group
          )
        );
        showToast('Community settings updated');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to update community'
        );
      }
      return;
    }

    setCommunities((prev) =>
      prev.map((group) => {
        if (
          group.id !== groupId ||
          (group.ownerId !== activeActorId &&
            !profile.isOwner &&
            !profile.isOfficialOwner &&
            !profile.isManager &&
            !profile.isAdmin)
        ) {
          return group;
        }
        const nextName = updates.name ?? group.name;
        const nextInitials =
          nextName
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? '')
            .join('') || group.initials;
        let nextOwnerId = group.ownerId;
        let nextOwnerName = group.ownerName;
        let nextMembers = group.members;
        if (
          updates.ownerId &&
          (profile.isOwner || profile.isOfficialOwner || profile.isManager) &&
          updates.ownerId !== group.ownerId
        ) {
          nextOwnerId = updates.ownerId;
          const candidate =
            updates.ownerId === activeActorId
              ? {
                  id: activeActorId,
                  name: profile.fullName,
                  initials: profile.initials,
                  role: profile.headline.split('|')[0].trim(),
                }
              : supporters.find((s) => s.id === updates.ownerId);
          if (candidate) {
            nextOwnerName = candidate.name;
            if (!nextMembers.some((m) => m.id === candidate.id)) {
              nextMembers = [
                ...nextMembers,
                {
                  id: candidate.id,
                  name: candidate.name,
                  initials: candidate.initials,
                  role: candidate.role,
                },
              ];
            }
          }
        }
        return {
          ...group,
          ...updates,
          ownerId: nextOwnerId,
          ownerName: nextOwnerName,
          members: nextMembers,
          membersCount: `${nextMembers.length} ${nextMembers.length === 1 ? 'member' : 'members'}`,
          initials: nextInitials,
          creatorLabel: updates.category ?? group.category,
        };
      })
    );
    showToast('Community settings updated');
  };

  const executeDeleteCommunity = async (groupId: string) => {
    if (isSupabaseConfigured) {
      try {
        await deleteCommunity(groupId);
        removeCommunityLocalMessages(activeActorId, groupId);
        setCommunityReadState((prev) =>
          removeCommunityReadState(activeActorId, groupId, prev)
        );
        setCommunities((prev) => prev.filter((g) => g.id !== groupId));
        setActiveCommunityModal(null);
        showToast('Community deleted');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to delete community'
        );
      }
      return;
    }

    removeCommunityLocalMessages(activeActorId, groupId);
    setCommunityReadState((prev) =>
      removeCommunityReadState(activeActorId, groupId, prev)
    );
    setCommunities((prev) =>
      prev.filter(
        (g) =>
          !(
            g.id === groupId &&
            (g.ownerId === activeActorId ||
              Boolean(profile.isOwner || profile.isOfficialOwner || profile.isManager) ||
              Boolean(profile.isAdmin))
          )
      )
    );
    setActiveCommunityModal(null);
    showToast('Community deleted');
  };

  const handleDeleteCommunity = (groupId: string) => {
    const target = communities.find((g) => g.id === groupId);
    requestConfirm({
      title: 'Delete community?',
      message: target
        ? `"${target.name}" along with its profile image and banner will be permanently deleted.`
        : 'This community and its images will be permanently deleted.',
      confirmLabel: 'Delete community',
      onConfirm: () => executeDeleteCommunity(groupId),
    });
  };

  const handleReportCommunity = async (
    groupId: string,
    reason: string,
    details: string
  ) => {
    const target = communities.find((g) => g.id === groupId);
    if (isSupabaseConfigured) {
      try {
        await reportCommunity(groupId, reason, details);
        showToast(
          target
            ? `Report submitted for "${target.name}"`
            : 'Community report submitted',
          'success'
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not submit report'
        );
      }
      return;
    }
    showToast(
      target
        ? `Report submitted for "${target.name}"`
        : 'Community report submitted',
      'success'
    );
  };

  const handleReportCourse = async (
    courseId: string,
    reason: string,
    details: string
  ) => {
    const target = courses.find((c) => c.id === courseId);
    if (isSupabaseConfigured) {
      try {
        await reportCourse(courseId, reason, details);
        showToast(
          target ? `Report submitted for "${target.title}"` : 'Course report submitted',
          'success'
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not submit report');
      }
      return;
    }
    showToast(
      target ? `Report submitted for "${target.title}"` : 'Course report submitted',
      'success'
    );
  };

  const handleUpdateJob = async (
    jobId: string,
    updates: Omit<JobItem, 'id' | 'postedAgo'>
  ) => {
    if (isSupabaseConfigured) {
      try {
        const updated = await updateOpportunity(jobId, updates);
        setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
        setDetailsJob((cur) => (cur?.id === jobId ? updated : cur));
        showToast(`Updated "${updated.title}"`, 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update opportunity');
      }
      return;
    }
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? {...j, ...updates} : j))
    );
    setDetailsJob((cur) => (cur?.id === jobId ? {...cur, ...updates} : cur));
    showToast(`Updated "${updates.title}"`, 'success');
  };

  const handleReportJob = async (
    jobId: string,
    reason: string,
    details: string
  ) => {
    const target = jobs.find((j) => j.id === jobId);
    if (isSupabaseConfigured) {
      try {
        await reportOpportunity(jobId, reason, details);
        showToast(
          target ? `Report submitted for "${target.title}"` : 'Opportunity report submitted',
          'success'
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not submit report');
      }
      return;
    }
    showToast(
      target ? `Report submitted for "${target.title}"` : 'Opportunity report submitted',
      'success'
    );
  };

  const handleOpenUserProfile = (name: string) => {
    const isSelf =
      name.trim().toLowerCase() === profile.fullName.trim().toLowerCase();
    if (activeTab !== 'profile') {
      setReturnTab(activeTab);
    }
    const targetProfile = isSelf
      ? profile
      : buildUserProfileByName(
          name,
          profile,
          supporters,
          directoryProfiles,
          demoSupportersGraph
        );
    setViewedProfileName(isSelf ? null : targetProfile.fullName);
    setActiveTab('profile');
    pushAppPath(buildProfilePath(targetProfile.passportId, targetProfile.id));
  };

  const liveProfile: UserProfile = {
    ...profile,
    isOnline: isAutoOnline,
  };

  const liveDirectoryProfiles: UserProfile[] =
    isSupabaseConfigured && presenceReady
      ? directoryProfiles.map((p) => ({
          ...p,
          isOnline: Boolean(p.id && onlineUserIds.has(p.id)),
        }))
      : directoryProfiles;

  const liveSupporters: SupporterItem[] = useMemo(() => {
    const dirById = new Map(
      liveDirectoryProfiles.filter((p) => p.id).map((p) => [p.id!, p])
    );
    const dirByName = new Map(
      liveDirectoryProfiles.map((p) => [p.fullName.trim().toLowerCase(), p])
    );
    return supporters.map((s) => {
      const dir = dirById.get(s.id) ?? dirByName.get(s.name.trim().toLowerCase());
      return {
        ...s,
        avatarUrl: dir?.avatarUrl || s.avatarUrl,
        bannerUrl: dir?.bannerUrl || s.bannerUrl,
        isOnline:
          isSupabaseConfigured && presenceReady
            ? onlineUserIds.has(s.id)
            : s.isOnline,
      };
    });
  }, [supporters, liveDirectoryProfiles, presenceReady, onlineUserIds]);

  const liveCourses: CourseItem[] = useMemo(() => {
    const dirById = new Map(
      liveDirectoryProfiles.filter((p) => p.id).map((p) => [p.id!, p])
    );
    const dirByName = new Map(
      liveDirectoryProfiles.map((p) => [p.fullName.trim().toLowerCase(), p])
    );
    return courses.map((c) => {
      const ownerProfile =
        (c.creatorId ? dirById.get(c.creatorId) : undefined) ??
        (c.creatorId && c.creatorId === liveProfile.id ? liveProfile : undefined) ??
        dirByName.get((c.instructor || '').trim().toLowerCase()) ??
        (c.instructor?.trim().toLowerCase() ===
        liveProfile.fullName.trim().toLowerCase()
          ? liveProfile
          : undefined);
      return {
        ...c,
        creatorAvatarUrl: ownerProfile?.avatarUrl || c.creatorAvatarUrl,
        creatorInitials: ownerProfile?.initials || c.creatorInitials,
      };
    });
  }, [courses, liveDirectoryProfiles, liveProfile]);

  // Restore saved open Vent chat peer IDs and last-read timestamps for the signed-in user
  useEffect(() => {
    if (!activeActorId || isLoggedOut) {
      setVentOpenPeerIds([]);
      setVentActivePeerId(null);
      ventLastReadRef.current = {};
      return;
    }
    ventLastReadRef.current = readVentLastReadMap(activeActorId);
    setVentOpenPeerIds(readOpenVentPeerIds(activeActorId));
  }, [activeActorId, isLoggedOut]);

  useEffect(() => {
    if (!activeActorId || isLoggedOut) return;
    saveOpenVentPeerIds(activeActorId, ventOpenPeerIds);
  }, [activeActorId, isLoggedOut, ventOpenPeerIds]);

  // Persist lightweight workspace snapshot so repeat loads render instantly from browser cache
  useEffect(() => {
    if (!isSupabaseConfigured || isLoggedOut || !profile.id) return;
    const timer = window.setTimeout(() => {
      saveCachedWorkspace({
        posts,
        communities,
        courses,
        jobs,
        supporters,
        directoryProfiles,
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [isLoggedOut, profile.id, posts, communities, courses, jobs, supporters, directoryProfiles]);

  // Enrich accepted supporters with passportId for Vent search & @passport-no placeholder
  const acceptedVentSupporters = useMemo(() => {
    const dirById = new Map(
      liveDirectoryProfiles.filter((p) => p.id).map((p) => [p.id!, p])
    );
    return liveSupporters
      .filter((s) => s.isSupporter)
      .map((s) => {
        const dir = dirById.get(s.id);
        return {
          ...s,
          passportId: s.passportId || dir?.passportId || undefined,
          role: s.role || dir?.passportRole || dir?.headline || '',
          avatarUrl: s.avatarUrl || dir?.avatarUrl,
          badge: s.badge !== 'none' ? s.badge : (dir?.badge ?? 'none'),
        };
      });
  }, [liveSupporters, liveDirectoryProfiles]);

  // Show open accepted supporters in Vent with their passportId, specialty, avatar & status attached
  const ventOpenPeers = useMemo(() => {
    const byId = new Map(acceptedVentSupporters.map((s) => [s.id, s]));
    const result: SupporterItem[] = [];
    for (const id of ventOpenPeerIds) {
      const s = byId.get(id);
      if (s) result.push(s);
    }
    return result;
  }, [acceptedVentSupporters, ventOpenPeerIds]);

  const loadVentThread = useCallback(
    async (peerId: string) => {
      if (!peerId) return;
      setVentLoadingPeerId(peerId);
      try {
        if (isSupabaseConfigured) {
          const msgs = await fetchVentMessages(peerId);
          setVentMessagesByPeer((prev) => ({
            ...prev,
            [peerId]: mergeVentMessagesWithEdited(prev[peerId], msgs),
          }));
          const latest = msgs[msgs.length - 1]?.createdAt;
          if (activeTabRef.current === 'vent' && ventActivePeerRef.current === peerId) {
            markVentPeerRead(peerId, latest);
          }
        } else if (activeActorId) {
          const demoMsgs = readDemoVentMessages(activeActorId, peerId);
          setVentMessagesByPeer((prev) => ({...prev, [peerId]: demoMsgs}));
          markVentPeerRead(peerId, demoMsgs[demoMsgs.length - 1]?.createdAt);
        }
      } catch {
        // Keep existing messages on transient error
      } finally {
        setVentLoadingPeerId((prev) => (prev === peerId ? null : prev));
      }
    },
    [activeActorId, markVentPeerRead]
  );

  const handleOpenVentChat = useCallback(
    (person: SupporterItem) => {
      if (!person?.id || !person.isSupporter) return;
      setVentOpenPeerIds((prev) =>
        prev.includes(person.id) ? prev : [person.id, ...prev]
      );
      setVentActivePeerId(person.id);
      markVentPeerRead(person.id);
      navigateToTab('vent');
      scrollToTop();
      void loadVentThread(person.id);
    },
    [loadVentThread, markVentPeerRead, navigateToTab]
  );

  const handleStartSharePostToVent = useCallback(
    (post: FeedPost) => {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : '';
      const url = `${origin}/?post=${encodeURIComponent(post.id)}`;
      const preview = post.body
        ? post.body.length > 120
          ? `${post.body.slice(0, 120)}…`
          : post.body
        : '';
      setVentPendingShare({
        postId: post.id,
        authorName: post.authorName,
        preview,
        url,
      });
      setVentActivePeerId(null);
      setPreviewPostId(null);
      navigateToTab('vent');
      scrollToTop();
    },
    [navigateToTab]
  );

  const handleCloseVentPeerChat = useCallback((peerId: string) => {
    setVentOpenPeerIds((prev) => prev.filter((id) => id !== peerId));
    setVentActivePeerId((prev) => (prev === peerId ? null : prev));
    setVentUnreadByPeer((prev) => {
      if (!(peerId in prev)) return prev;
      const next = {...prev};
      delete next[peerId];
      return next;
    });
  }, []);

  const handleSendVentMessage = useCallback(
    async (peerId: string, text: string) => {
      const clean = text.trim();
      if (!clean || !activeActorId) return;
      if (!acceptedVentSupporters.some((s) => s.id === peerId)) {
        showToast('You can only send messages to people who are added in your supporters.');
        return;
      }
      const now = new Date().toISOString();
      const tempId = `${isSupabaseConfigured ? 'tmp-' : ''}vent-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticMsg: VentMessage = {
        id: tempId,
        senderId: activeActorId,
        recipientId: peerId,
        text: clean,
        createdAt: now,
        timeLabel: formatVentTimePk(now),
      };

      // Instant 0ms optimistic render
      setVentMessagesByPeer((prev) => {
        const nextList = [...(prev[peerId] ?? []), optimisticMsg];
        if (!isSupabaseConfigured) {
          saveDemoVentMessages(activeActorId, peerId, nextList);
        }
        return {...prev, [peerId]: nextList};
      });

      if (!isSupabaseConfigured) return;

      try {
        const saved = await sendVentMessage(peerId, clean);
        setVentMessagesByPeer((prev) => {
          const list = prev[peerId] ?? [];
          const hasSaved = list.some((m) => m.id === saved.id);
          const nextList = hasSaved
            ? list.filter((m) => m.id !== tempId)
            : list.map((m) => (m.id === tempId ? saved : m));
          return {...prev, [peerId]: nextList};
        });
        broadcastVentEvent({
          type: 'vent_message',
          senderId: activeActorId,
          recipientId: peerId,
          messageId: saved.id,
        });
      } catch (err) {
        setVentMessagesByPeer((prev) => ({
          ...prev,
          [peerId]: (prev[peerId] ?? []).filter((m) => m.id !== tempId),
        }));
        showToast(err instanceof Error ? err.message : 'Could not send message');
      }
    },
    [activeActorId, acceptedVentSupporters]
  );

  const handleEditVentMessage = useCallback(
    async (peerId: string, messageId: string, text: string) => {
      const clean = text.trim();
      if (!clean || !activeActorId) return;
      const editedAt = new Date().toISOString();
      let previousMsg: VentMessage | undefined;

      setVentMessagesByPeer((prev) => {
        const list = prev[peerId] ?? [];
        previousMsg = list.find((m) => m.id === messageId);
        const nextList = list.map((m) =>
          m.id === messageId ? {...m, text: clean, editedAt} : m
        );
        if (!isSupabaseConfigured) {
          saveDemoVentMessages(activeActorId, peerId, nextList);
        }
        return {...prev, [peerId]: nextList};
      });

      if (!isSupabaseConfigured || messageId.startsWith('tmp-')) return;

      try {
        const updated = await editVentMessage(messageId, clean);
        const finalEditedAt = updated.editedAt || editedAt;
        markVentMessageEdited(messageId, finalEditedAt);
        setVentMessagesByPeer((prev) => ({
          ...prev,
          [peerId]: (prev[peerId] ?? []).map((m) =>
            m.id === messageId
              ? {...m, text: updated.text, editedAt: finalEditedAt}
              : m
          ),
        }));
        broadcastVentEvent({
          type: 'vent_message_edited',
          senderId: activeActorId,
          recipientId: peerId,
          messageId,
        });
      } catch (err) {
        if (previousMsg) {
          const rollback = previousMsg;
          setVentMessagesByPeer((prev) => ({
            ...prev,
            [peerId]: (prev[peerId] ?? []).map((m) =>
              m.id === messageId ? rollback : m
            ),
          }));
        }
        showToast(err instanceof Error ? err.message : 'Could not edit message');
      }
    },
    [activeActorId]
  );

  const handleDeleteVentMessage = useCallback(
    async (peerId: string, messageId: string) => {
      let previousMsg: VentMessage | undefined;
      setVentMessagesByPeer((prev) => {
        const list = prev[peerId] ?? [];
        previousMsg = list.find((m) => m.id === messageId);
        const nextList = list.map((m) =>
          m.id === messageId
            ? {...m, text: '', deletedForEveryone: true}
            : m
        );
        if (!isSupabaseConfigured && activeActorId) {
          saveDemoVentMessages(activeActorId, peerId, nextList);
        }
        return {...prev, [peerId]: nextList};
      });

      if (!isSupabaseConfigured || messageId.startsWith('tmp-')) return;

      try {
        await deleteVentMessage(messageId);
        if (activeActorId) {
          broadcastVentEvent({
            type: 'vent_message_deleted',
            senderId: activeActorId,
            recipientId: peerId,
            messageId,
          });
        }
      } catch (err) {
        if (previousMsg) {
          const rollback = previousMsg;
          setVentMessagesByPeer((prev) => ({
            ...prev,
            [peerId]: (prev[peerId] ?? []).map((m) =>
              m.id === messageId ? rollback : m
            ),
          }));
        }
        showToast(err instanceof Error ? err.message : 'Could not delete message');
      }
    },
    [activeActorId]
  );

  const activeDisplayedProfile = viewedProfileName
    ? buildUserProfileByName(
        viewedProfileName,
        liveProfile,
        liveSupporters,
        liveDirectoryProfiles,
        demoSupportersGraph
      )
    : liveProfile;

  const viewedSupporterRecord = viewedProfileName
    ? liveSupporters.find(
        (s) => s.name.trim().toLowerCase() === viewedProfileName.trim().toLowerCase()
      )
    : undefined;

  if (verifyPassportId) {
    const verifyPosts = (() => {
      if (!verifiedPassportProfile) return [];
      const merged = new Map<string, FeedPost>();
      for (const p of verifiedPassportPosts) {
        if (p?.id) merged.set(p.id, p);
      }
      for (const p of posts) {
        const matchesAuthor =
          verifiedPassportProfile.id && p.authorId
            ? p.authorId === verifiedPassportProfile.id
            : p.authorName.trim().toLowerCase() ===
              verifiedPassportProfile.fullName.trim().toLowerCase();
        if (matchesAuthor && p?.id && !merged.has(p.id)) {
          merged.set(p.id, p);
        }
      }
      return Array.from(merged.values()).sort(
        (a, b) => (b.createdAtOrder ?? 0) - (a.createdAtOrder ?? 0)
      );
    })();

    return (
      <div
        data-theme="dark"
        className="min-h-screen bg-[#09090B] text-[#F5F3FF]"
      >
        <div className="mx-auto max-w-[960px] px-4 py-6 sm:px-8 sm:py-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#2C253D] bg-[#121218] px-5 py-3.5 shadow-lg">
            <button
              type="button"
              onClick={closePassportVerificationView}
              className="inline-flex h-[36px] items-center gap-2 rounded-[10px] border border-[#3E3357] bg-[#1D1829] px-3.5 text-[13px] font-semibold text-[#DDD6FE] transition-colors hover:border-[#A78BFA] hover:bg-[#2A1F47] cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>{isLoggedOut ? 'Go to sign in' : 'Back to workspace'}</span>
            </button>

            <div className="inline-flex items-center gap-2 rounded-full border border-[#3E3357] bg-[#1D1829] px-3.5 py-1.5 text-[12px] font-semibold text-[#C4B5FD]">
              <ShieldCheck size={15} className="text-[#4ADE80]" />
              <span>Verified Kevord E-Passport · {verifyPassportId}</span>
            </div>
          </div>

          {verifyLookupLoading ? (
            <div className="rounded-[18px] border border-[#2C253D] bg-[#121218] p-12 text-center text-[13.5px] font-medium text-[#A69CC2]">
              Verifying E-Passport {verifyPassportId}...
            </div>
          ) : verifiedPassportProfile ? (
            <ProfileView
              profile={verifiedPassportProfile}
              isOwnProfile={false}
              onEditProfile={() => {}}
              onVerifyPassport={() => setVerifyModalOpen(true)}
              recentPosts={verifyPosts}
              allPosts={posts.length > 0 ? posts : verifyPosts}
            />
          ) : (
            <div className="rounded-[18px] border border-[#2C253D] bg-[#121218] p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#3E3357] bg-[#2A1F47] text-[#C4B5FD]">
                <ShieldAlert size={22} />
              </div>
              <h1 className="mt-3 font-display text-[18px] font-semibold text-[#F5F3FF]">
                Unverified or invalid E-Passport
              </h1>
              <p className="mx-auto mt-1.5 max-w-md text-[13px] text-[#A69CC2]">
                No active, verified Kevord E-Passport matched ID{' '}
                <span className="font-semibold text-[#DDD6FE]">
                  {verifyPassportId}
                </span>
                .
              </p>
              <button
                type="button"
                onClick={closePassportVerificationView}
                className="mt-5 h-[38px] rounded-[10px] bg-[#A78BFA] px-5 text-[13px] font-semibold text-[#09090B] transition-colors hover:bg-[#C4B5FD] cursor-pointer"
              >
                Return to Kevord
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const handleAuthComplete = async (payload: AuthCompletionPayload) => {
    setPendingOAuthTwoFactorEmail(null);
    setSessionNotice(null);
    claimingSessionRef.current = true;
    const freshSessionId = rotateClientSessionId();
    try {
      if (isSupabaseConfigured) {
        const supabase = getSupabaseClient();
        let claimedUserId = '';
        if (supabase) {
          const {data} = await supabase.auth.getUser();
          if (data.user) {
            claimedUserId = data.user.id;
            setVerifiedTwoFactorSession(data.user.id);
          }
        }
        await apiRequest('/api/auth/session/claim', {
          method: 'POST',
          body: JSON.stringify({sessionId: freshSessionId}),
        }).catch(() => {});
        if (claimedUserId) {
          broadcastSessionClaimed(claimedUserId, freshSessionId);
        }
      }
    } finally {
      claimingSessionRef.current = false;
    }

    if (payload.mode === 'signup' && payload.fullName) {
      const parts = payload.fullName.trim().split(/\s+/).filter(Boolean);
      const firstName = parts[0] ?? payload.fullName;
      const initials =
        parts.length >= 2
          ? `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
          : payload.fullName.slice(0, 2).toUpperCase();

      setProfile((prev) => ({
        ...prev,
        firstName,
        fullName: payload.fullName!,
        initials,
        headline: '',
        passportRole: '',
        location: payload.location ?? '',
        avatarUrl: undefined,
      }));
      setSettings((prev) => ({
        ...prev,
        accountEmail: payload.email,
        accountPassword: payload.password,
        twoFactorEnabled: payload.twoFactorEnabled,
      }));
      setIsLoggedOut(false);
      setActiveTab('home');
      if (isSupabaseConfigured) {
        void hydrateLiveWorkspace();
      }
      showToast(`Welcome to Kevord, ${firstName}`);
      return;
    }

    setSettings((prev) => ({
      ...prev,
      accountEmail: payload.email,
      accountPassword: prev.accountPassword ?? payload.password,
      twoFactorEnabled: payload.twoFactorEnabled,
    }));
    setIsLoggedOut(false);
    setShowOwnerLogin(false);
    setActiveTab('home');
    if (isSupabaseConfigured) {
      void hydrateLiveWorkspace();
    }
    showToast(
      isSupabaseConfigured
        ? `Signed in (${payload.email})`
        : `Signed in as ${profile.fullName}`
    );
  };

  const activeCustomHtml =
    siteLiveState?.config.customHtml?.enabled && siteLiveState.config.customHtml.pageId
      ? siteLiveState.config.customHtml
      : null;

  const handleQuickSignOut = () => {
    clearUserCommunityMessages(activeActorId);
    setCommunities((prev) => prev.map((g) => ({...g, messages: []})));
    clearVerifiedTwoFactorSession();
    setPendingOAuthTwoFactorEmail(null);
    setSessionNotice(null);
    const releasePromise = isSupabaseConfigured
      ? apiRequest('/api/auth/session/release', {method: 'POST'}).catch(() => {})
      : Promise.resolve();
    void Promise.allSettled([releasePromise, sendPresenceOffline()]).finally(() => {
      clearClientSessionId();
      void signOutAccount();
    });
    clearCachedProfile();
    setProfile(EMPTY_LIVE_PROFILE);
    setShowOwnerLogin(true);
    setIsLoggedOut(true);
  };

  const savedTargetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of ecoSavedItems) {
      const targetId = String(s.payload?.targetId ?? '');
      if (targetId) ids.add(targetId);
    }
    return ids;
  }, [ecoSavedItems]);

  const pendingInvitationsCount = useMemo(
    () => ecoCollabInvitations.filter((inv) => inv.status === 'pending').length,
    [ecoCollabInvitations]
  );

  const allEcosystemProjects = useMemo(
    () => [...ecoFreelanceProjects, ...ecoCollabProjects],
    [ecoFreelanceProjects, ecoCollabProjects]
  );

  if (isLoggedOut) {
    if (activeCustomHtml) {
      return <CustomHtmlOverrideView config={activeCustomHtml} />;
    }
    return (
      <AuthScreen
        defaultEmail={settings.accountEmail ?? ''}
        registeredEmail={settings.accountEmail}
        registeredPassword={settings.accountPassword}
        pendingTwoFactorEmail={pendingOAuthTwoFactorEmail}
        sessionNotice={sessionNotice}
        onAuthenticated={handleAuthComplete}
        onPasswordResetComplete={(resetEmail, nextPassword) => {
          if (
            !isSupabaseConfigured &&
            (!settings.accountEmail ||
              settings.accountEmail.trim().toLowerCase() ===
                resetEmail.trim().toLowerCase())
          ) {
            setSettings((prev) => ({
              ...prev,
              accountEmail: prev.accountEmail ?? resetEmail,
              accountPassword: nextPassword,
            }));
          }
        }}
      />
    );
  }

  // Users without Owner/Official Owner/Manager access see ONLY the uploaded custom .html file full-screen
  if (activeCustomHtml && !profile.isOwner && !profile.isOfficialOwner && !profile.isManager && profile.id) {
    return <CustomHtmlOverrideView config={activeCustomHtml} />;
  }

  const handleToggleSaveItem = async (
    item: {
      targetId: string;
      targetType: string;
      title: string;
      subtitle: string;
      routeTab: NavTab;
    },
    options?: {savedMessage?: string; savedTone?: 'default' | 'success'}
  ) => {
    const existing = ecoSavedItems.find(
      (s) => String(s.payload?.targetId ?? '') === item.targetId
    );
    if (existing) {
      if (!isSupabaseConfigured) {
        setEcoSavedItems((prev) => prev.filter((s) => s.id !== existing.id));
        showToast('Removed from Saved Items');
        return;
      }
      try {
        await deleteEcosystemRecord('saved_item', existing.id);
        setEcoSavedItems((prev) => prev.filter((s) => s.id !== existing.id));
        showToast('Removed from Saved Items');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not remove bookmark');
      }
      return;
    }

    if (!isSupabaseConfigured) {
      const now = new Date().toISOString();
      const localRecord: EcosystemRecord = {
        id: `saved-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'saved_item',
        ownerId: activeActorId || 'local',
        status: 'saved',
        title: item.title,
        payload: {
          targetId: item.targetId,
          targetType: item.targetType,
          subtitle: item.subtitle,
          routeTab: item.routeTab,
        },
        createdAt: now,
        updatedAt: now,
      };
      setEcoSavedItems((prev) => [localRecord, ...prev]);
      showToast(
        options?.savedMessage ?? 'Added to Saved Items',
        options?.savedTone ?? 'default'
      );
      return;
    }

    try {
      const created = await createEcosystemRecord('saved_item', {
        title: item.title,
        status: 'saved',
        payload: {
          targetId: item.targetId,
          targetType: item.targetType,
          subtitle: item.subtitle,
          routeTab: item.routeTab,
        },
      });
      setEcoSavedItems((prev) => [created, ...prev]);
      showToast(
        options?.savedMessage ?? 'Added to Saved Items',
        options?.savedTone ?? 'default'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save item');
    }
  };

  const handleToggleSavePost = (post: FeedPost) => {
    void handleToggleSaveItem(
      {
        targetId: post.id,
        targetType: 'Post',
        title: post.authorName,
        subtitle: post.body
          ? post.body.slice(0, 90)
          : post.media
            ? `${post.tag} · ${post.media.type}`
            : post.tag,
        routeTab: 'home',
      },
      {
        savedMessage: 'Your post saved successfully',
        savedTone: 'success',
      }
    );
  };

  const handleRemoveSavedItem = async (recordId: string) => {
    if (!isSupabaseConfigured) {
      setEcoSavedItems((prev) => prev.filter((s) => s.id !== recordId));
      showToast('Removed from Saved Items');
      return;
    }
    try {
      await deleteEcosystemRecord('saved_item', recordId);
      setEcoSavedItems((prev) => prev.filter((s) => s.id !== recordId));
      showToast('Removed from Saved Items');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove bookmark');
    }
  };

  const totalVentUnread = Object.values(ventUnreadByPeer).reduce((sum, n) => sum + n, 0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'vent') {
            setVentActivePeerId(null);
          }
          if (tab === 'official') {
            setOfficialInitialTab(null);
          }
          if (tab === 'profile') {
            setProfileInitialSection('overview');
          }
          if (tab === 'owner_requests' && canManageRequests) {
            void hydratePassportRequests({notifyOnError: true});
          }
          navigateToTab(tab);
          scrollToTop();
        }}
        profile={liveProfile}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        onAdminUpdateBadges={handleAdminUpdateBadges}
        updatingBadges={updatingUserBadges}
        pendingSupportersCount={pendingSupportersCount}
        pendingPassportRequestsCount={pendingPassportRequestsCount}
        communityMessagesCount={communityMessagesCount}
        ventUnreadCount={totalVentUnread}
        pendingInvitationsCount={pendingInvitationsCount}
      />

      {/* Main Content Area: offset by left sidebar and white right sidebar (Home feed only) */}
      <main
        className={`min-h-screen transition-[padding] duration-200 ${
          sidebarCollapsed ? 'min-[701px]:pl-[72px]' : 'min-[701px]:pl-[244px]'
        } ${activeTab === 'home' && !(previewPostId && posts.some((p) => p.id === previewPostId)) ? 'lg:pr-[290px] xl:pr-[300px]' : ''}`}
      >
        <TopBar
          activeTab={activeTab}
          profile={liveProfile}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchSubmit={() => navigateToTab('search', {searchQuery})}
          searchScope={searchScope}
          onSearchScopeChange={setSearchScope}
          postFilter={postFilter}
          onPostFilterChange={setPostFilter}
          courseCategory={courseCategory}
          onCourseCategoryChange={setCourseCategory}
          jobFilter={jobFilter}
          onJobFilterChange={setJobFilter}
          supporterFilter={supporterFilter}
          onSupporterFilterChange={setSupporterFilter}
          communityFilter={communityFilter}
          onCommunityFilterChange={setCommunityFilter}
          updatesFilter={updatesFilter}
          onUpdatesFilterChange={setUpdatesFilter}
          isOwnerOrManager={isOwnerUser}
          currentUserId={activeActorId}
          onResetFilters={() => {
            setSearchScope('All');
            setPostFilter('Latest');
            setCourseCategory('All');
            setJobFilter('All');
            setSupporterFilter('All');
            setCommunityFilter('All');
            setUpdatesFilter('All');
          }}
          posts={posts}
          courses={courses}
          jobs={jobs}
          communities={communities}
          supporters={liveSupporters}
          services={ecoServices}
          projects={allEcosystemProjects}
          organizations={ecoOrganizations}
          ventUnreadCount={totalVentUnread}
          onNavigate={(tab) => {
            if (tab === 'official') setOfficialInitialTab(null);
            if (tab === 'profile') setProfileInitialSection('overview');
            navigateToTab(tab);
            scrollToTop();
          }}
          onOpenPortfolio={() => {
            setViewedProfileName(null);
            setProfileInitialSection('portfolio');
            navigateToTab('profile');
            scrollToTop();
          }}
          onOpenHelpCenter={() => {
            setOfficialInitialTab('support');
            navigateToTab('official');
            scrollToTop();
          }}
          onSignOut={handleQuickSignOut}
          onOpenUserProfile={handleOpenUserProfile}
          onShowJobDetails={(job) => {
            setDetailsJob(job);
            pushAppPath(buildOpportunityPath(job.id, job.title));
          }}
          onOpenPostModal={(post) => setPreviewPostId(post.id)}
          notifications={notifications}
          onMarkAllRead={() => {
            setNotifications((prev) => prev.map((n) => ({...n, unread: false})));
            void markAllNotificationsRead();
          }}
          onDeleteAllNotifications={() => {
            requestConfirm({
              title: 'Clear all notifications?',
              message: 'This will permanently delete all of your notifications.',
              confirmLabel: 'Confirm delete',
              onConfirm: () => {
                setNotifications([]);
                void deleteAllNotifications().catch(() => {
                  void hydrateLiveNotifications();
                });
              },
            });
          }}
          onDeleteNotification={(item) => {
            requestConfirm({
              title: 'Delete notification?',
              message: `Remove "${item.title}" from your notifications?`,
              confirmLabel: 'Confirm delete',
              onConfirm: () => {
                setNotifications((prev) => prev.filter((n) => n.id !== item.id));
                void deleteNotification(item.id).catch(() => {
                  void hydrateLiveNotifications();
                });
              },
            });
          }}
          onNotificationClick={(item) => {
            setNotifications((prev) =>
              prev.map((n) => (n.id === item.id ? {...n, unread: false} : n))
            );
            void markNotificationRead(item.id);
            const target = String(item.targetTab ?? 'home');
            if (target.startsWith('epassport_payment:')) {
              const reqId = target.slice('epassport_payment:'.length).trim();
              const existing = passportRequests.find((r) => r.id === reqId);
              if (existing) {
                setPaymentModalRequest(existing);
              } else if (isSupabaseConfigured && reqId) {
                void fetchPassportRequestById(reqId)
                  .then((loaded) => {
                    setPaymentModalRequest(loaded);
                    setPassportRequests((prev) => [
                      loaded,
                      ...prev.filter((r) => r.id !== loaded.id),
                    ]);
                  })
                  .catch(() => {
                    showToast('Could not load Raast payment details.');
                  });
              } else {
                setActiveTab('billing');
              }
              return;
            }
            if (target === 'owner_requests') {
              if (canManageRequests) {
                void hydratePassportRequests();
                setActiveTab('owner_requests');
              }
              return;
            }
            if (target === 'owner_updates') {
              if (isOwnerUser) {
                setActiveTab('owner_updates');
              }
              return;
            }
            const validTabs: NavTab[] = [
              'profile',
              'home',
              'search',
              'community',
              'vent',
              'courses',
              'jobs',
              'marketplace_freelance',
              'marketplace_services',
              'marketplace_listings',
              'marketplace_orders',
              'collab_my_projects',
              'collab_explore',
              'collab_my_collabs',
              'collab_workspace',
              'collab_invitations',
              'official',
              'events',
              'skill_exchange',
              'organizations',
              'credentials',
              'saved',
              'supporters',
              'notifications',
              'billing',
              'owner_requests',
              'owner_updates',
              'settings',
            ];
            if (validTabs.includes(target as NavTab)) {
              setActiveTab(target as NavTab);
            } else {
              setActiveTab('home');
            }
          }}
          onMarkNotificationUnread={(item) => {
            setNotifications((prev) =>
              prev.map((n) => (n.id === item.id ? {...n, unread: true} : n))
            );
            void markNotificationUnread(item.id).catch(() => {});
          }}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <div className="mx-auto max-w-[1200px] p-4 sm:p-6 lg:p-8 [@media(max-height:780px)]:py-4">
          {siteLiveState?.config.liveBannerEnabled &&
            siteLiveState.config.liveBannerText && (
              <div
                className={`mb-4 flex items-center justify-between gap-3 rounded-[12px] border px-4 py-2.5 text-[12.5px] font-medium ${
                  siteLiveState.config.liveBannerTone === 'green'
                    ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]'
                    : siteLiveState.config.liveBannerTone === 'amber'
                      ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
                      : siteLiveState.config.liveBannerTone === 'info'
                        ? 'border-[#BFDBFE] bg-[#DBEAFE] text-[#1E40AF]'
                        : 'border-[#DDD6FE] bg-[#EDE9FE] text-[#4C1D95]'
                }`}
              >
                <span>{siteLiveState.config.liveBannerText}</span>
                <span className="shrink-0 rounded-full bg-white/70 px-2 py-0.5 font-mono text-[10.5px] font-semibold">
                  {siteLiveState.versionLabel}
                </span>
              </div>
            )}

          {siteLiveState?.config.readOnlyMode && (
            <div className="mb-4 rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[12.5px] font-medium text-[#92400E]">
              {siteLiveState.config.maintenanceNote ||
                'This site is currently in read-only maintenance mode. All user data is safely preserved.'}
            </div>
          )}

          {siteLiveState &&
            ((activeTab === 'home' && !siteLiveState.config.features.homeFeed) ||
              (activeTab === 'community' && !siteLiveState.config.features.communities) ||
              (activeTab === 'courses' && !siteLiveState.config.features.courses) ||
              (activeTab === 'jobs' && !siteLiveState.config.features.opportunities) ||
              (activeTab === 'supporters' && !siteLiveState.config.features.supporters) ||
              (activeTab === 'billing' && !siteLiveState.config.features.passportRequests)) && (
              <div className="mb-4 rounded-[12px] border border-[#DDD6FE] bg-[#F8F7FC] px-4 py-2.5 text-[12.5px] font-medium text-[#4C1D95]">
                This section is currently paused by live release{' '}
                <span className="font-mono font-semibold">{siteLiveState.versionLabel}</span>.
                All user data remains safely preserved.
              </div>
            )}

          {/* Top navigation bar is now rendered persistently above */}

          {previewPostId && posts.some((p) => p.id === previewPostId) ? (
            (() => {
              const fullPost = posts.find((p) => p.id === previewPostId)!;
              const isOwnFullPost =
                (fullPost.authorId &&
                  (fullPost.authorId === liveProfile.id ||
                    fullPost.authorId === liveProfile.passportId)) ||
                fullPost.authorName.trim().toLowerCase() ===
                  liveProfile.fullName.trim().toLowerCase();
              const fullPostAuthorAvatarUrl = isOwnFullPost
                ? liveProfile.avatarUrl
                : liveDirectoryProfiles.find((dp) =>
                    fullPost.authorId && dp.id
                      ? dp.id === fullPost.authorId
                      : dp.fullName.trim().toLowerCase() ===
                        fullPost.authorName.trim().toLowerCase()
                  )?.avatarUrl;
              return (
                <section className="mx-auto w-full max-w-[780px] space-y-4 pb-10">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleClosePostPage}
                      className="inline-flex h-[36px] items-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 text-[13px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      <ArrowLeft size={15} />
                      <span>Back to {activeTab === 'search' ? 'search' : activeTab === 'profile' ? 'profile' : 'feed'}</span>
                    </button>
                    <span className="rounded-full bg-[#F1F5F9] px-3 py-1 text-[12px] font-semibold text-[#0F172A]">
                      {fullPost.tag}
                    </span>
                  </div>
                  <PostCard
                    key={fullPost.id}
                    post={fullPost}
                    authorAvatarUrl={fullPostAuthorAvatarUrl}
                    isFullPage
                    currentUserId={activeActorId}
                    currentUserName={profile.fullName}
                    currentUserIsOwner={isOwnerUser}
                    currentUserIsAdmin={isAdminUser}
                    saved={savedTargetIds.has(fullPost.id)}
                    onToggleLike={handleToggleLike}
                    onToggleRepost={handleToggleRepost}
                    onEditPost={handleEditPost}
                    onToggleSavePost={handleToggleSavePost}
                    onReportPost={handleReportPost}
                    onNotify={showToast}
                    onAddComment={handleAddComment}
                    onDeleteComment={handleDeleteComment}
                    onToggleCommentLike={handleToggleCommentLike}
                    onAddCommentReply={handleAddCommentReply}
                    onDeleteCommentReply={handleDeleteCommentReply}
                    onAuthorClick={(name) => {
                      handleClosePostPage();
                      handleOpenUserProfile(name);
                    }}
                    onDeletePost={handleDeletePost}
                    onShareToVent={handleStartSharePostToVent}
                  />
                </section>
              );
            })()
          ) : (
          <>
          {activeTab === 'home' && (
            <HomeView
              profile={liveProfile}
              posts={posts}
              activeFilter={postFilter}
              onFilterChange={setPostFilter}
              onToggleLike={handleToggleLike}
              onAddComment={handleAddComment}
              onDeleteComment={handleDeleteComment}
              onToggleCommentLike={handleToggleCommentLike}
              onAddCommentReply={handleAddCommentReply}
              onDeleteCommentReply={handleDeleteCommentReply}
              onAuthorClick={handleOpenUserProfile}
              onDeletePost={handleDeletePost}
              onOpenNewPost={(mode) => {
                setNewPostMode(mode ?? 'post');
                setNewPostOpen(true);
              }}
              scheduledPosts={scheduledPosts}
              onCancelScheduledPost={handleCancelScheduledPost}
              savedPostIds={savedTargetIds}
              onToggleRepost={handleToggleRepost}
              onEditPost={handleEditPost}
              onToggleSavePost={handleToggleSavePost}
              onReportPost={handleReportPost}
              onNotify={showToast}
              onOpenPost={handleOpenPostPage}
              onShareToVent={handleStartSharePostToVent}
            />
          )}

          <Suspense fallback={null}>
          {activeTab === 'profile' && (
            <ProfileView
              profile={activeDisplayedProfile}
              isOwnProfile={!viewedProfileName}
              currentUserIsOwner={isOwnerUser}
              currentUserIsActualOwner={hasActualOwner}
              currentUserIsAdmin={isAdminUser}
              onBack={() => {
                navigateToTab(returnTab);
              }}
              isSupporter={viewedSupporterRecord?.isSupporter ?? false}
              supporterStatus={viewedSupporterRecord?.relationshipStatus}
              onToggleSupporter={
                viewedSupporterRecord
                  ? () => handleToggleSupporter(viewedSupporterRecord.id)
                  : undefined
              }
              onRespondSupporter={
                viewedSupporterRecord
                  ? (action) =>
                      handleRespondSupporter(viewedSupporterRecord.id, action)
                  : undefined
              }
              onOpenVentChat={
                viewedSupporterRecord &&
                viewedSupporterRecord.relationshipStatus === 'accepted'
                  ? () => handleOpenVentChat(viewedSupporterRecord)
                  : undefined
              }
              onEditProfile={() => {
                setEditProfileSection('basic');
                setEditProfileAutoAddExp(false);
                setEditProfileOpen(true);
              }}
              onEditIntro={() => setEditIntroOpen(true)}
              onUpdateBanner={async (nextBannerUrl) => {
                const payload = {bannerUrl: nextBannerUrl || undefined};
                if (isSupabaseConfigured) {
                  const saved = await updateMyProfile({
                    bannerUrl: nextBannerUrl || (null as unknown as string),
                  });
                  setProfile(saved);
                  saveCachedProfile(saved);
                } else {
                  setProfile((prev) => {
                    const next = {...prev, ...payload};
                    saveCachedProfile(next);
                    return next;
                  });
                }
                showToast(nextBannerUrl ? 'Banner updated' : 'Banner removed');
              }}
              onUpdateAvatar={async (nextAvatarUrl) => {
                const payload = {avatarUrl: nextAvatarUrl || undefined};
                if (isSupabaseConfigured) {
                  const saved = await updateMyProfile({
                    avatarUrl: nextAvatarUrl || (null as unknown as string),
                  });
                  setProfile(saved);
                  saveCachedProfile(saved);
                } else {
                  setProfile((prev) => {
                    const next = {...prev, ...payload};
                    saveCachedProfile(next);
                    return next;
                  });
                }
                showToast(
                  nextAvatarUrl ? 'Profile photo updated' : 'Profile photo removed'
                );
              }}
              onUpdateAbout={async (nextAbout) => {
                if (isSupabaseConfigured) {
                  const saved = await updateMyProfile({about: nextAbout});
                  setProfile(saved);
                  saveCachedProfile(saved);
                } else {
                  setProfile((prev) => {
                    const next = {...prev, about: nextAbout};
                    saveCachedProfile(next);
                    return next;
                  });
                }
                showToast('Introduction updated');
              }}
              onUpdateBadge={async (nextBadge) => {
                const label =
                  nextBadge === 'available'
                    ? 'Open to work (Blue)'
                    : nextBadge === 'hiring'
                      ? 'Hiring (Golden)'
                      : 'Online (Green)';
                if (isSupabaseConfigured) {
                  const saved = await updateMyProfile({badge: nextBadge});
                  setProfile(saved);
                  saveCachedProfile(saved);
                } else {
                  setProfile((prev) => {
                    const next = {...prev, badge: nextBadge};
                    saveCachedProfile(next);
                    return next;
                  });
                }
                showToast(`Status set to ${label}`);
              }}
              onSaveExperienceList={async (nextExperience, toastMessage) => {
                const expSkillNames = nextExperience.flatMap((exp) =>
                  (exp.skills ?? []).map((s) => s.trim()).filter(Boolean)
                );
                const mergeSkills = (currentSkills: UserProfile['skills']) => {
                  const existing = new Set(
                    currentSkills.map((s) => s.name.trim().toLowerCase())
                  );
                  const extras: UserProfile['skills'] = [];
                  for (const name of expSkillNames) {
                    const key = name.toLowerCase();
                    if (!existing.has(key)) {
                      existing.add(key);
                      extras.push({name, score: 25});
                    }
                  }
                  return extras.length > 0
                    ? [...currentSkills, ...extras]
                    : currentSkills;
                };

                const nextSkills = mergeSkills(liveProfile.skills ?? []);
                if (isSupabaseConfigured) {
                  const saved = await updateMyProfile({
                    experience: nextExperience,
                    skills: nextSkills,
                  });
                  setProfile(saved);
                  saveCachedProfile(saved);
                } else {
                  setProfile((prev) => {
                    const next = {
                      ...prev,
                      experience: nextExperience,
                      skills: mergeSkills(prev.skills ?? []),
                    };
                    saveCachedProfile(next);
                    return next;
                  });
                }
                showToast(toastMessage);
              }}
              onSaveCertificateList={async (
                nextCertificates,
                addedSkillNames,
                toastMessage
              ) => {
                const mergeSkills = (currentSkills: UserProfile['skills']) => {
                  const existing = new Set(
                    currentSkills.map((s) => s.name.trim().toLowerCase())
                  );
                  const extras: UserProfile['skills'] = [];
                  for (const raw of addedSkillNames) {
                    const name = raw.trim();
                    const key = name.toLowerCase();
                    if (name && !existing.has(key)) {
                      existing.add(key);
                      extras.push({name, score: 25});
                    }
                  }
                  return extras.length > 0
                    ? [...currentSkills, ...extras]
                    : currentSkills;
                };

                const nextSkills = mergeSkills(liveProfile.skills ?? []);
                if (isSupabaseConfigured) {
                  const saved = await updateMyProfile({
                    certificates: nextCertificates,
                    skills: nextSkills,
                  });
                  setProfile(saved);
                  saveCachedProfile(saved);
                } else {
                  setProfile((prev) => {
                    const next = {
                      ...prev,
                      certificates: nextCertificates,
                      skills: mergeSkills(prev.skills ?? []),
                    };
                    saveCachedProfile(next);
                    return next;
                  });
                }
                showToast(toastMessage);
              }}
              onSaveProjectList={async (
                nextProjects,
                addedSkillNames,
                toastMessage
              ) => {
                const mergeSkills = (currentSkills: UserProfile['skills']) => {
                  const existing = new Set(
                    currentSkills.map((s) => s.name.trim().toLowerCase())
                  );
                  const extras: UserProfile['skills'] = [];
                  for (const raw of addedSkillNames) {
                    const name = raw.trim();
                    const key = name.toLowerCase();
                    if (name && !existing.has(key)) {
                      existing.add(key);
                      extras.push({name, score: 25});
                    }
                  }
                  return extras.length > 0
                    ? [...currentSkills, ...extras]
                    : currentSkills;
                };

                const nextSkills = mergeSkills(liveProfile.skills ?? []);
                if (isSupabaseConfigured) {
                  const saved = await updateMyProfile({
                    projects: nextProjects,
                    skills: nextSkills,
                  });
                  setProfile(saved);
                  saveCachedProfile(saved);
                } else {
                  setProfile((prev) => {
                    const next = {
                      ...prev,
                      projects: nextProjects,
                      skills: mergeSkills(prev.skills ?? []),
                    };
                    saveCachedProfile(next);
                    return next;
                  });
                }
                showToast(toastMessage);
              }}
              onSaveSkillsList={async (nextSkills, toastMessage) => {
                if (isSupabaseConfigured) {
                  const saved = await updateMyProfile({skills: nextSkills});
                  setProfile(saved);
                  saveCachedProfile(saved);
                } else {
                  setProfile((prev) => {
                    const next = {...prev, skills: nextSkills};
                    saveCachedProfile(next);
                    return next;
                  });
                }
                showToast(toastMessage);
              }}
              onSaveEducationList={async (nextEducation, toastMessage) => {
                if (isSupabaseConfigured) {
                  const saved = await updateMyProfile({education: nextEducation});
                  setProfile(saved);
                  saveCachedProfile(saved);
                } else {
                  setProfile((prev) => {
                    const next = {...prev, education: nextEducation};
                    saveCachedProfile(next);
                    return next;
                  });
                }
                showToast(toastMessage);
              }}
              onSavePortfolioList={async (nextLinks, toastMessage) => {
                if (isSupabaseConfigured) {
                  const saved = await updateMyProfile({
                    portfolioLinks: nextLinks,
                  });
                  setProfile(saved);
                  saveCachedProfile(saved);
                } else {
                  setProfile((prev) => {
                    const next = {...prev, portfolioLinks: nextLinks};
                    saveCachedProfile(next);
                    return next;
                  });
                }
                showToast(toastMessage);
              }}
              onVerifyPassport={() => setVerifyModalOpen(true)}
              onDeleteUser={handleDeleteUserByAdmin}
              deletingUser={deletingUserByAdmin}
              onAdminUpdateBadges={handleAdminUpdateBadges}
              updatingBadges={updatingUserBadges}
              onAdminManageSupporters={(target) =>
                void handleOpenAdminManageSupporters(target)
              }
              initialSection={profileInitialSection}
              recentPosts={posts.filter((p) => {
                if (activeDisplayedProfile.id && p.authorId) {
                  return p.authorId === activeDisplayedProfile.id;
                }
                return (
                  p.authorName.trim().toLowerCase() ===
                  activeDisplayedProfile.fullName.trim().toLowerCase()
                );
              })}
              allPosts={posts}
              onAddExperience={() => {
                setEditProfileSection('experience');
                setEditProfileAutoAddExp(true);
                setEditProfileOpen(true);
              }}
              onEditExperience={() => {
                setEditProfileSection('experience');
                setEditProfileAutoAddExp(false);
                setEditProfileOpen(true);
              }}
              onCreatePost={() => {
                setNewPostMode('post');
                setNewPostOpen(true);
              }}
              onOpenPost={handleOpenPostPage}
              onToggleLike={handleToggleLike}
              onToggleRepost={handleToggleRepost}
              onShareToVent={handleStartSharePostToVent}
            />
          )}

          {activeTab === 'search' && (
            <SearchView
              query={searchQuery}
              onQueryChange={setSearchQuery}
              scope={searchScope}
              onScopeChange={setSearchScope}
              postFilter={postFilter}
              courseCategory={courseCategory}
              jobFilter={jobFilter}
              supporterFilter={supporterFilter}
              communityFilter={communityFilter}
              posts={posts}
              currentUserId={activeActorId}
              currentUserName={profile.fullName}
              currentUserIsOwner={isOwnerUser}
              currentUserIsActualOwner={hasActualOwner}
              currentUserIsAdmin={isAdminUser}
              currentUserIsInstructor={isInstructorUser}
              courses={courses}
              jobs={jobs}
              canApplyJobs={canApplyToJobs}
              applyBlockedReason={
                hasEmployerPass && !hasTalentPass && !isOwnerUser
                  ? 'Golden E-Passport holders can only post jobs and hire talent. Add a Silver E-Passport to apply.'
                  : 'Get the Silver E-Passport in the E-Passport tab to apply'
              }
              communities={communities}
              supporters={liveSupporters}
              services={ecoServices}
              projects={allEcosystemProjects}
              organizations={ecoOrganizations}
              onNavigate={setActiveTab}
              onToggleEnroll={handleToggleEnroll}
              onDeleteCourse={handleDeleteCourse}
              onManageCourse={(course) => setManagingCourseId(course.id)}
              onApplyJob={handleOpenApplyJob}
              onToggleSupporter={handleToggleSupporter}
              onRespondSupporter={handleRespondSupporter}
              onOpenUserProfile={handleOpenUserProfile}
              onOpenVentChat={handleOpenVentChat}
              onAdminUpdateBadges={handleAdminUpdateBadges}
              updatingBadges={updatingUserBadges}
              onToggleLike={handleToggleLike}
              onAddComment={handleAddComment}
              onDeleteComment={handleDeleteComment}
              onToggleCommentLike={handleToggleCommentLike}
              onAddCommentReply={handleAddCommentReply}
              onDeleteCommentReply={handleDeleteCommentReply}
              onDeletePost={handleDeletePost}
              savedPostIds={savedTargetIds}
              onToggleRepost={handleToggleRepost}
              onEditPost={handleEditPost}
              onToggleSavePost={handleToggleSavePost}
              onReportPost={handleReportPost}
              onNotify={showToast}
              onOpenPost={handleOpenPostPage}
              onShareToVent={handleStartSharePostToVent}
            />
          )}

          {activeTab === 'community' && (
            <CommunityView
              communities={communities}
              currentUserId={activeActorId}
              isAdmin={isAdminUser}
              filter={communityFilter}
              unreadCountsByCommunity={unreadCountsByCommunity}
              onFilterChange={setCommunityFilter}
              onOpenCommunity={(group, initialTab = 'chat') => {
                setActiveCommunityModal({groupId: group.id, initialTab});
                pushAppPath(buildCommunityPath(group.id, group.name));
              }}
              onJoinCommunity={handleJoinCommunity}
              onOpenCreateCommunity={() => {
                setEditingCommunity(null);
                setCreateCommunityOpen(true);
              }}
              onEditCommunity={(group) => {
                setEditingCommunity(group);
                setCreateCommunityOpen(true);
              }}
              onDeleteCommunity={handleDeleteCommunity}
              onReportCommunity={(groupId, reason, details) => {
                void handleReportCommunity(groupId, reason, details);
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === 'vent' && (
            <VentPanel
              currentUserId={activeActorId}
              supporters={acceptedVentSupporters}
              openPeers={ventOpenPeers}
              activePeerId={ventActivePeerId}
              messagesByPeer={ventMessagesByPeer}
              unreadByPeer={ventUnreadByPeer}
              loadingPeerId={ventLoadingPeerId}
              sending={ventSending}
              onSelectPeer={(peerId) => {
                setVentActivePeerId(peerId);
                if (peerId) {
                  setVentOpenPeerIds((prev) =>
                    prev.includes(peerId) ? prev : [peerId, ...prev]
                  );
                  markVentPeerRead(peerId);
                  void loadVentThread(peerId);
                }
              }}
              onClosePeerChat={handleCloseVentPeerChat}
              onSendMessage={handleSendVentMessage}
              onEditMessage={handleEditVentMessage}
              onDeleteMessage={handleDeleteVentMessage}
              onOpenUserProfile={handleOpenUserProfile}
              onNotify={showToast}
              pendingSharePost={ventPendingShare}
              onCancelPendingShare={() => setVentPendingShare(null)}
              onSharePostToPeer={(peerId, share) => {
                setVentOpenPeerIds((prev) =>
                  prev.includes(peerId) ? prev : [peerId, ...prev]
                );
                setVentActivePeerId(peerId);
                markVentPeerRead(peerId);
                void loadVentThread(peerId);
                const msgText = share.preview
                  ? `Shared a post by ${share.authorName}:\n"${share.preview}"\n${share.url}`
                  : `Shared a post by ${share.authorName}:\n${share.url}`;
                void handleSendVentMessage(peerId, msgText);
                setVentPendingShare(null);
                showToast('Post link shared in chat', 'success');
              }}
              onOpenPost={handleOpenPostPage}
            />
          )}

          {activeTab === 'courses' && (
            <CoursesView
              courses={liveCourses}
              selectedCategory={courseCategory}
              isAdmin={isAdminUser}
              isOwner={isOwnerUser}
              isInstructor={isInstructorUser}
              canCreateCourse={canCreateCourse}
              needsVerificationToCreate={needsVerificationToCreateCourse}
              currentUserId={activeActorId}
              onCategoryChange={setCourseCategory}
              onToggleEnroll={handleToggleEnroll}
              onOpenCreateCourse={() => {
                setEditingCourse(null);
                setCreateCourseOpen(true);
              }}
              onEditCourse={(course) => {
                setEditingCourse(course);
                setCreateCourseOpen(true);
              }}
              onGoToBilling={() => navigateToTab('billing')}
              onDeleteCourse={handleDeleteCourse}
              onManageCourse={(course) => setManagingCourseId(course.id)}
              onUpdateMeetingLink={handleUpdateCourseMeetingLink}
              onUpdateBanner={handleUpdateCourseBanner}
              onOpenCourseDetail={(course) => {
                setActiveCourseDetail(course);
                pushAppPath(buildCoursePath(course.id, course.title));
              }}
              onReportCourse={(courseId, reason, details) => {
                void handleReportCourse(courseId, reason, details);
              }}
              onNotify={(message, tone) => showToast(message, tone)}
            />
          )}

          {activeTab === 'jobs' && (
            <JobsView
              jobs={jobs}
              profile={liveProfile}
              activeFilter={jobFilter}
              onFilterChange={setJobFilter}
              onApplyJob={handleOpenApplyJob}
              onShowDetails={(job) => {
                setDetailsJob(job);
                pushAppPath(buildOpportunityPath(job.id, job.title));
              }}
              onOpenAddJob={() => {
                setEditingJob(null);
                setAddJobOpen(true);
              }}
              onEditJob={(job) => {
                setEditingJob(job);
                setAddJobOpen(true);
              }}
              onDeleteJob={handleDeleteJob}
              onReportJob={(jobId, reason, details) => {
                void handleReportJob(jobId, reason, details);
              }}
              onViewApplicants={(job) => void handleOpenJobApplicants(job)}
              onGoToBilling={() => navigateToTab('billing')}
              onNotify={(message, tone) => showToast(message, tone)}
            />
          )}

          {activeTab === 'billing' && (
            <BillingView
              billing={billing}
              profile={liveProfile}
              passportPrice={passportPrice}
              purchasingPassport={purchasingPassport}
              passportPlans={passportPlans}
              passportRequests={passportRequests}
              submittingPassportType={submittingPassportType}
              pendingWorkItems={isSupabaseConfigured ? pendingWorkItems : undefined}
              activeJobs={liveProfile.activeJobsSummary}
              appliedJobs={jobs.filter((j) => j.applied)}
              onOpenDeposit={() => setBillingModalMode('deposit')}
              onOpenWithdraw={() => setBillingModalMode('withdraw')}
              onSelectPayoutMethod={handleSelectPayoutMethod}
              onPurchasePassport={handlePurchasePassport}
              onRequestPassport={handleRequestPassport}
              onOpenPassportPayment={(req) => setPaymentModalRequest(req)}
              onOpenPassportQr={() => setBillingModalMode('passport_qr')}
              onOpenPassportVerify={() => setVerifyModalOpen(true)}
              onBrowseOpportunities={() => navigateToTab('jobs')}
              onOpenRequests={
                canManageRequests
                  ? () => {
                      void hydratePassportRequests();
                      navigateToTab('owner_requests');
                    }
                  : undefined
              }
            />
          )}

          {activeTab === 'my_passport' && (
            <BillingView
              billing={billing}
              profile={liveProfile}
              passportPrice={passportPrice}
              purchasingPassport={purchasingPassport}
              passportPlans={passportPlans}
              passportRequests={passportRequests}
              submittingPassportType={submittingPassportType}
              pendingWorkItems={isSupabaseConfigured ? pendingWorkItems : undefined}
              activeJobs={liveProfile.activeJobsSummary}
              appliedJobs={jobs.filter((j) => j.applied)}
              verifiedOnly
              onOpenDeposit={() => setBillingModalMode('deposit')}
              onOpenWithdraw={() => setBillingModalMode('withdraw')}
              onSelectPayoutMethod={handleSelectPayoutMethod}
              onPurchasePassport={handlePurchasePassport}
              onRequestPassport={handleRequestPassport}
              onOpenPassportPayment={(req) => setPaymentModalRequest(req)}
              onOpenPassportQr={() => setBillingModalMode('passport_qr')}
              onOpenPassportVerify={() => setVerifyModalOpen(true)}
              onBrowseOpportunities={() => navigateToTab('jobs')}
              onOpenPlans={() => navigateToTab('billing')}
            />
          )}

          {activeTab === 'official' && (
            <OfficialView
              profile={liveProfile}
              initialTab={officialInitialTab}
              directoryProfiles={liveDirectoryProfiles}
              pendingPassportRequestsCount={pendingPassportRequestsCount}
              updatingBadges={updatingUserBadges}
              onAdminUpdateBadges={handleAdminUpdateBadges}
              onOpenUserProfile={handleOpenUserProfile}
              onNavigate={(tab) => {
                if (tab === 'owner_requests') {
                  void hydratePassportRequests({notifyOnError: true});
                }
                navigateToTab(tab);
              }}
              onNotify={showToast}
            />
          )}

          {(activeTab === 'marketplace_freelance' ||
            activeTab === 'marketplace_services' ||
            activeTab === 'marketplace_listings' ||
            activeTab === 'marketplace_orders') && (
            <MarketplaceView
              mode={activeTab}
              profile={liveProfile}
              services={ecoServices}
              freelanceProjects={ecoFreelanceProjects}
              orders={ecoOrders}
              savedIds={savedTargetIds}
              loading={ecosystemLoading}
              onNavigate={navigateToTab}
              onServicesChange={setEcoServices}
              onFreelanceChange={setEcoFreelanceProjects}
              onOrdersChange={setEcoOrders}
              onToggleSave={handleToggleSaveItem}
              onNotify={showToast}
            />
          )}

          {(activeTab === 'collab_my_projects' ||
            activeTab === 'collab_explore' ||
            activeTab === 'collab_my_collabs' ||
            activeTab === 'collab_workspace' ||
            activeTab === 'collab_invitations') && (
            <CollaborationView
              mode={activeTab}
              profile={liveProfile}
              projects={ecoCollabProjects}
              invitations={ecoCollabInvitations}
              tasks={ecoCollabTasks}
              savedIds={savedTargetIds}
              loading={ecosystemLoading}
              onNavigate={navigateToTab}
              onProjectsChange={setEcoCollabProjects}
              onInvitationsChange={setEcoCollabInvitations}
              onTasksChange={setEcoCollabTasks}
              onToggleSave={handleToggleSaveItem}
              onContactLeader={(project) => {
                const leadName = String(
                  project.payload?.leadName ?? 'Project Leader'
                ).trim();
                const normalizedLead = leadName.toLowerCase();
                const supporterMatch = acceptedVentSupporters.find(
                  (s) =>
                    s.id === project.ownerId ||
                    s.name.trim().toLowerCase() === normalizedLead
                );
                if (supporterMatch) {
                  handleOpenVentChat(supporterMatch);
                  return;
                }
                const anyMatch = liveSupporters.find(
                  (s) =>
                    s.id === project.ownerId ||
                    s.name.trim().toLowerCase() === normalizedLead
                );
                if (anyMatch) {
                  handleOpenUserProfile(anyMatch.name);
                  showToast(
                    `Add ${anyMatch.name} as a supporter to message them in Vent.`
                  );
                  return;
                }
                if (leadName) {
                  showToast(
                    `Leader: ${leadName}. Add them as a supporter to message them in Vent.`
                  );
                }
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === 'events' && (
            <EventsView
              profile={liveProfile}
              events={ecoEvents}
              savedIds={savedTargetIds}
              loading={ecosystemLoading}
              onEventsChange={setEcoEvents}
              onToggleSave={handleToggleSaveItem}
              onNotify={showToast}
            />
          )}

          {activeTab === 'skill_exchange' && (
            <SkillExchangeView
              profile={liveProfile}
              exchanges={ecoSkillExchanges}
              loading={ecosystemLoading}
              onExchangesChange={setEcoSkillExchanges}
              onVerifiedSkillEarned={(skillName, verifiedBy) => {
                const cleanSkill = skillName.trim();
                if (!cleanSkill) return;
                const currentSkills = Array.isArray(liveProfile.skills)
                  ? liveProfile.skills
                  : [];
                const lower = cleanSkill.toLowerCase();
                const existsIdx = currentSkills.findIndex(
                  (s) => s.name.trim().toLowerCase() === lower
                );
                const nowIso = new Date().toISOString();
                const nextSkills =
                  existsIdx >= 0
                    ? currentSkills.map((s, idx) =>
                        idx === existsIdx
                          ? {
                              ...s,
                              learnedVerified: true,
                              verifiedBy,
                              verifiedAt: nowIso,
                              score: Math.max(s.score ?? 80, 90),
                            }
                          : s
                      )
                    : [
                        ...currentSkills,
                        {
                          name: cleanSkill,
                          score: 90,
                          learnedVerified: true,
                          verifiedBy,
                          verifiedAt: nowIso,
                        },
                      ];
                setProfile((prev) => {
                  const next = {...prev, skills: nextSkills};
                  if (isSupabaseConfigured) {
                    saveCachedProfile(next);
                  }
                  return next;
                });
                if (isSupabaseConfigured) {
                  void updateMyProfile({skills: nextSkills})
                    .then((saved) => {
                      setProfile(saved);
                      saveCachedProfile(saved);
                    })
                    .catch(() => {});
                }
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === 'organizations' && (
            <OrganizationsView
              profile={liveProfile}
              organizations={ecoOrganizations}
              savedIds={savedTargetIds}
              loading={ecosystemLoading}
              onOrganizationsChange={setEcoOrganizations}
              onToggleSave={handleToggleSaveItem}
              onNotify={showToast}
            />
          )}

          {activeTab === 'credentials' && (
            <CredentialsView
              profile={liveProfile}
              completedCoursesCount={courses.filter((c) => c.enrolled).length}
              onNavigate={navigateToTab}
            />
          )}

          {activeTab === 'saved' && (
            <SavedItemsView
              savedItems={ecoSavedItems}
              loading={ecosystemLoading}
              onRemove={handleRemoveSavedItem}
              onNavigate={navigateToTab}
              onOpenPost={handleOpenPostPage}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onMarkAllRead={() => {
                setNotifications((prev) => prev.map((n) => ({...n, unread: false})));
                void markAllNotificationsRead();
              }}
              onNotificationClick={(item) => {
                setNotifications((prev) =>
                  prev.map((n) => (n.id === item.id ? {...n, unread: false} : n))
                );
                void markNotificationRead(item.id);
                const target = String(item.targetTab ?? 'home');
                if (target.startsWith('epassport_payment:')) {
                  const reqId = target.slice('epassport_payment:'.length).trim();
                  const existing = passportRequests.find((r) => r.id === reqId);
                  if (existing) {
                    setPaymentModalRequest(existing);
                  } else if (isSupabaseConfigured && reqId) {
                    void fetchPassportRequestById(reqId)
                      .then((loaded) => {
                        setPaymentModalRequest(loaded);
                        setPassportRequests((prev) => [
                          loaded,
                          ...prev.filter((r) => r.id !== loaded.id),
                        ]);
                      })
                      .catch(() => {
                        showToast('Could not load Raast payment details.');
                      });
                  } else {
                    setActiveTab('billing');
                  }
                  return;
                }
                if (target === 'owner_requests') {
                  if (canManageRequests) {
                    void hydratePassportRequests();
                    setActiveTab('owner_requests');
                  }
                  return;
                }
                if (target === 'owner_updates') {
                  if (isOwnerUser) {
                    setActiveTab('owner_updates');
                  }
                  return;
                }
                const validTabs: NavTab[] = [
                  'profile',
                  'home',
                  'search',
                  'community',
                  'vent',
                  'courses',
                  'jobs',
                  'marketplace_freelance',
                  'marketplace_services',
                  'marketplace_listings',
                  'marketplace_orders',
                  'collab_my_projects',
                  'collab_explore',
                  'collab_my_collabs',
                  'collab_workspace',
                  'collab_invitations',
                  'official',
                  'events',
                  'skill_exchange',
                  'organizations',
                  'credentials',
                  'saved',
                  'supporters',
                  'notifications',
                  'billing',
                  'my_passport',
                  'owner_requests',
                  'owner_updates',
                  'settings',
                ];
                if (validTabs.includes(target as NavTab)) {
                  setActiveTab(target as NavTab);
                } else {
                  setActiveTab('home');
                }
              }}
            />
          )}

          {activeTab === 'owner_requests' && canManageRequests && (
            <OwnerPassportRequestsPanel
              requests={passportRequests}
              owners={effectiveOwnerDirectory}
              loading={loadingPassportRequests}
              busyRequestId={busyPassportRequestId}
              onAcceptClick={(req) => setAcceptingPassportRequest(req)}
              onConfirmClick={handleOwnerConfirmPassportRequest}
              onCancelClick={handleOwnerCancelPassportRequest}
              onRefresh={() => hydratePassportRequests({notifyOnError: true})}
            />
          )}

          {activeTab === 'owner_updates' && isOwnerUser && (
            <OwnerUpdatesPanel
              searchQuery={searchQuery}
              filter={updatesFilter}
              onResetFilters={() => setUpdatesFilter('All')}
              onLiveStateChange={setSiteLiveState}
            />
          )}

          {activeTab === 'supporters' && (
            <SupportersView
              supporters={liveSupporters}
              filter={supporterFilter}
              isOwner={isOwnerUser}
              isActualOwner={hasActualOwner}
              isAdmin={isAdminUser}
              currentUserId={profile.id}
              onFilterChange={setSupporterFilter}
              onToggleSupporter={handleToggleSupporter}
              onRespondSupporter={handleRespondSupporter}
              onOpenUserProfile={handleOpenUserProfile}
              onOpenVentChat={handleOpenVentChat}
              onAdminUpdateBadges={handleAdminUpdateBadges}
              updatingBadges={updatingUserBadges}
              onAdminManageSupporters={(person) =>
                void handleOpenAdminManageSupporters({
                  id: person.id,
                  name: person.name,
                  initials: person.initials,
                  role: person.role,
                })
              }
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              profile={liveProfile}
              settings={settings}
              theme={theme}
              onChangeTheme={(nextTheme) => {
                setTheme(nextTheme);
                applyAppTheme(nextTheme);
                showToast(
                  nextTheme === 'dark'
                    ? 'Dark theme enabled'
                    : 'Light theme enabled'
                );
              }}
              onToggleSetting={(key) => {
                const nextValue = !settings[key];
                setSettings((prev) => ({...prev, [key]: nextValue}));
                if (isSupabaseConfigured) {
                  void updateUserSettings({[key]: nextValue}).catch(() => {});
                }
              }}
              onChangeMessageRetention={(period) => {
                setSettings((prev) => ({...prev, messageRetention: period}));
                if (activeActorId) {
                  saveUserMessageRetention(activeActorId, period);
                  const prunedMap = pruneUserCommunityMessages(
                    activeActorId,
                    period
                  );
                  setCommunities((prev) =>
                    prev.map((g) => ({
                      ...g,
                      messages: prunedMap[g.id] ?? [],
                    }))
                  );
                }
                showToast(
                  `Community messages auto-delete: ${getMessageRetentionLabel(period)}`
                );
              }}
              onUpdateEmail={async (nextEmail) => {
                await updateAccountEmail(nextEmail);
                setSettings((prev) => ({...prev, accountEmail: nextEmail}));
                showToast(`Email updated to ${nextEmail}`);
              }}
              onChangePassword={async (nextPassword) => {
                await updateAccountPassword(nextPassword);
                setSettings((prev) => ({
                  ...prev,
                  accountPassword: nextPassword,
                }));
                showToast('Password updated');
              }}
              onToggleTwoFactor={(enabled) => {
                if (enabled && profile.id) {
                  setVerifiedTwoFactorSession(profile.id);
                }
                setSettings((prev) => ({...prev, twoFactorEnabled: enabled}));
                showToast(
                  enabled
                    ? 'Two-factor authentication enabled'
                    : 'Two-factor authentication disabled'
                );
              }}
              onLogout={() => {
                // Delete ONLY this user's locally stored community messages on logout
                clearUserCommunityMessages(activeActorId);
                setCommunities((prev) =>
                  prev.map((g) => ({...g, messages: []}))
                );
                clearVerifiedTwoFactorSession();
                setPendingOAuthTwoFactorEmail(null);
                void sendPresenceOffline().finally(() => {
                  void signOutAccount();
                });
                clearCachedProfile();
                setProfile(EMPTY_LIVE_PROFILE);
                setIsLoggedOut(true);
              }}
              onDeleteAccount={async ({email, password, totpCode}) => {
                const deletedId = activeActorId;
                await deleteAccount({
                  email,
                  password,
                  totpCode,
                  expectedEmail: settings.accountEmail,
                  expectedPassword: settings.accountPassword,
                });
                clearUserCommunityMessages(deletedId);
                clearCachedProfile();
                clearVerifiedTwoFactorSession();
                setPendingOAuthTwoFactorEmail(null);
                if (deletedId) {
                  purgeDeletedUserFromState(deletedId);
                }
                if (!isSupabaseConfigured) {
                  try {
                    localStorage.removeItem(STORAGE_KEY);
                  } catch {
                    // Ignore storage errors
                  }
                  setProfile(INITIAL_PROFILE);
                  setSettings(INITIAL_SETTINGS);
                  setBilling(INITIAL_BILLING);
                  setNotifications(INITIAL_NOTIFICATIONS);
                  setPendingWorkItems([]);
                } else {
                  setProfile(EMPTY_LIVE_PROFILE);
                  setSettings(DEFAULT_LIVE_SETTINGS);
                  setBilling(EMPTY_LIVE_BILLING);
                  setNotifications([]);
                  setPendingWorkItems([]);
                }
                setActiveTab('home');
                setIsLoggedOut(true);
                showToast('Account and all related data deleted');
              }}
            />
          )}
          </Suspense>
          </>
          )}
        </div>
      </main>

      {/* Fixed White Right Sidebar (Home feed only on desktop) */}
      {!(previewPostId && posts.some((p) => p.id === previewPostId)) && (
        <RightSidebar
          activeTab={activeTab}
          profile={liveProfile}
          onVerifyPassport={() => setVerifyModalOpen(true)}
          onAdminUpdateBadges={handleAdminUpdateBadges}
          updatingBadges={updatingUserBadges}
        />
      )}

      {/* Modals */}

      <NewPostModal
        open={newPostOpen}
        initialMode={newPostMode}
        onClose={() => setNewPostOpen(false)}
        onPublish={handlePublishPost}
      />

      <EditProfileModal
        open={editProfileOpen}
        profile={liveProfile}
        initialSection={editProfileSection}
        autoAddExperience={editProfileAutoAddExp}
        onClose={() => {
          setEditProfileOpen(false);
          setEditProfileAutoAddExp(false);
        }}
        onSave={async (updates) => {
          if (isSupabaseConfigured) {
            const saved = await updateMyProfile(updates);
            setProfile(saved);
            saveCachedProfile(saved);
          } else {
            setProfile((prev) => ({...prev, ...updates}));
          }
          showToast('Profile updated');
        }}
        onGoToBilling={() => {
          setViewedProfileName(null);
          setActiveTab('billing');
        }}
      />

      <ProfileIntroModal
        open={editIntroOpen}
        profile={liveProfile}
        onClose={() => setEditIntroOpen(false)}
        onSave={async (updates) => {
          if (isSupabaseConfigured) {
            const saved = await updateMyProfile(updates);
            const merged: UserProfile = {
              ...saved,
              lastName: updates.lastName ?? saved.lastName,
              additionalName: updates.additionalName ?? saved.additionalName,
              country: updates.country ?? saved.country,
              city: updates.city ?? saved.city,
            };
            setProfile(merged);
            saveCachedProfile(merged);
          } else {
            setProfile((prev) => {
              const next = {...prev, ...updates};
              saveCachedProfile(next);
              return next;
            });
          }
          showToast('Intro updated');
        }}
      />

      <BillingActionModal
        mode={billingModalMode}
        availableBalance={billing.availableBalance}
        pendingBalance={billing.pendingBalance}
        totalEarnings={billing.totalEarnings}
        selectedPayoutMethod={billing.selectedPayoutMethod}
        passportPrice={passportPrice}
        onClose={() => setBillingModalMode(null)}
        onConfirm={handleBillingConfirm}
      />

      <OwnerAcceptPassportModal
        request={acceptingPassportRequest}
        defaultRaastNumber={savedRaastNumber}
        submitting={Boolean(
          acceptingPassportRequest &&
            busyPassportRequestId === acceptingPassportRequest.id
        )}
        onClose={() => setAcceptingPassportRequest(null)}
        onSubmit={handleOwnerAcceptPassportRequest}
      />

      <PassportPaymentModal
        request={paymentModalRequest}
        submitting={Boolean(
          paymentModalRequest && busyPassportRequestId === paymentModalRequest.id
        )}
        onClose={() => setPaymentModalRequest(null)}
        onSubmitPayment={handleSubmitPassportPayment}
      />

      <JobApplyModal
        job={applyingJob}
        profile={liveProfile}
        onClose={() => setApplyingJob(null)}
        onSubmitApplication={(jobId, payload) =>
          void handleSubmitJobApplication(jobId, payload)
        }
      />

      <JobApplicantsModal
        job={applicantsJob}
        applications={jobApplications}
        loading={loadingJobApplications}
        updatingId={updatingApplicationId}
        onClose={() => setApplicantsJob(null)}
        onOpenProfile={(applicantId) => {
          const matchedApp = jobApplications.find(
            (a) => a.applicantId === applicantId
          );
          const matchedDir = directoryProfiles.find(
            (p) => (p.id || p.passportId) === applicantId
          );
          const matchedSup = supporters.find((s) => s.id === applicantId);
          const resolvedName =
            applicantId === activeActorId
              ? profile.fullName
              : matchedApp?.applicantName ||
                matchedDir?.fullName ||
                matchedSup?.name;
          if (resolvedName) {
            handleOpenUserProfile(resolvedName);
          }
        }}
        onUpdateStatus={(jobId, applicationId, status) =>
          void handleUpdateJobApplicationStatus(jobId, applicationId, status)
        }
      />

      <JobDetailsModal
        job={
          detailsJob
            ? jobs.find((j) => j.id === detailsJob.id) ?? detailsJob
            : null
        }
        canApply={canApplyToJobs}
        isOwnJob={Boolean(
          detailsJob?.postedById && detailsJob.postedById === activeActorId
        )}
        isVerified={isPassportVerified}
        isEmployerPassport={hasEmployerPass && !hasTalentPass}
        isHiring={currentBadge === 'hiring'}
        onClose={() => {
          setDetailsJob(null);
          pushAppPath(tabToPath(activeTab), true);
        }}
        onApply={handleOpenApplyJob}
      />

      <CourseDetailModal
        course={
          activeCourseDetail
            ? courses.find((c) => c.id === activeCourseDetail.id) ?? activeCourseDetail
            : null
        }
        currentUserId={activeActorId}
        isOwner={isOwnerUser}
        onClose={() => {
          setActiveCourseDetail(null);
          pushAppPath(tabToPath(activeTab), true);
        }}
        onToggleEnroll={handleToggleEnroll}
        onEditCourse={(course) => {
          setEditingCourse(course);
          setCreateCourseOpen(true);
        }}
        onUpdateMeetingLink={handleUpdateCourseMeetingLink}
      />

      <AddJobModal
        open={addJobOpen}
        defaultCompany={profile.experience[0]?.company ?? ''}
        editingJob={editingJob}
        onClose={() => {
          setAddJobOpen(false);
          setEditingJob(null);
        }}
        onAddJob={handleAddJob}
        onUpdateJob={(jobId, updates) => {
          void handleUpdateJob(jobId, updates);
        }}
      />

      <CreateCourseModal
        open={createCourseOpen}
        defaultInstructor={profile.fullName}
        editingCourse={editingCourse}
        onClose={() => {
          setCreateCourseOpen(false);
          setEditingCourse(null);
        }}
        onCreate={handleCreateCourse}
        onUpdate={(courseId, updates) => {
          void handleUpdateCourse(courseId, updates);
        }}
      />

      <PassportVerifyModal
        open={verifyModalOpen}
        profile={activeTab === 'profile' ? activeDisplayedProfile : liveProfile}
        onClose={() => setVerifyModalOpen(false)}
        onCopied={() => showToast('Verification link copied to clipboard')}
        onGoToBilling={() => {
          setViewedProfileName(null);
          setActiveTab('billing');
        }}
        onPreviewVerification={(passportId) => {
          openPassportVerificationView(passportId);
        }}
      />

      {(() => {
        const communityAvailablePeople: SupporterItem[] = isSupabaseConfigured
          ? liveDirectoryProfiles
              .filter((p) => (p.id || p.passportId) !== activeActorId)
              .map((p) => ({
                id: p.id || p.passportId,
                name: p.fullName,
                initials: p.initials,
                role: p.headline.split('|')[0]?.trim() || '',
                location: p.location || 'Remote',
                guild: p.passportRole || '',
                badge: p.badge ?? 'none',
                isOnline: p.isOnline,
                isVerified: hasActivePassport(p),
                isAdmin: Boolean(p.isAdmin),
                isOwner: Boolean(p.isOwner),
                skills: p.skills.map((s) => s.name),
                mutualCount: 0,
                isSupporter: false,
              }))
          : supporters;

        const seenPeople = new Set<string>();
        const allAdminPeople: AdminDirectoryPerson[] = [];
        const pushPerson = (person: AdminDirectoryPerson) => {
          if (!person.id || seenPeople.has(person.id)) return;
          seenPeople.add(person.id);
          allAdminPeople.push(person);
        };
        pushPerson({
          id: activeActorId,
          name: profile.fullName,
          initials: profile.initials,
          role: profile.headline.split('|')[0]?.trim() || '',
        });
        if (isSupabaseConfigured) {
          directoryProfiles.forEach((p) =>
            pushPerson({
              id: p.id || p.passportId,
              name: p.fullName,
              initials: p.initials,
              role: p.headline.split('|')[0]?.trim() || '',
            })
          );
        } else {
          supporters.forEach((s) =>
            pushPerson({
              id: s.id,
              name: s.name,
              initials: s.initials,
              role: s.role,
            })
          );
        }

        const managingCourse = managingCourseId
          ? courses.find((c) => c.id === managingCourseId) ?? null
          : null;

        return (
          <>
            <CreateCommunityModal
              open={createCommunityOpen}
              currentUser={liveProfile}
              availablePeople={communityAvailablePeople}
              editingCommunity={editingCommunity}
              onClose={() => {
                setCreateCommunityOpen(false);
                setEditingCommunity(null);
              }}
              onCreate={handleCreateCommunity}
              onUpdate={(groupId, updates) => {
                void handleUpdateCommunity(groupId, updates);
              }}
            />

            <CommunityDetailModal
              group={
                activeCommunityModal
                  ? communities.find(
                      (c) => c.id === activeCommunityModal.groupId
                    ) ?? null
                  : null
              }
              initialTab={activeCommunityModal?.initialTab ?? 'chat'}
              currentUser={liveProfile}
              availablePeople={
                isAdminUser
                  ? [
                      {
                        id: activeActorId,
                        name: profile.fullName,
                        initials: profile.initials,
                        role: profile.headline.split('|')[0]?.trim() || '',
                        location: profile.location || 'Remote',
                        guild: profile.passportRole || '',
                        badge: profile.badge ?? 'none',
                        isOnline: isAutoOnline,
                        isVerified: isPassportVerified,
                        isAdmin: Boolean(profile.isAdmin),
                        isOwner: isOwnerUser,
                        skills: profile.skills.map((s) => s.name),
                        mutualCount: 0,
                        isSupporter: false,
                      },
                      ...communityAvailablePeople,
                    ]
                  : communityAvailablePeople
              }
              onClose={() => {
                setActiveCommunityModal(null);
                pushAppPath(tabToPath(activeTab), true);
              }}
              onJoinCommunity={handleJoinCommunity}
              onLeaveCommunity={handleLeaveCommunity}
              onSendMessage={handleSendCommunityMessage}
              onEditMessage={(groupId, messageId, text) =>
                void handleEditCommunityMessage(groupId, messageId, text)
              }
              onDeleteMessage={(groupId, messageId) =>
                void handleDeleteCommunityMessage(groupId, messageId)
              }
              onAddMember={handleAddCommunityMember}
              onRemoveMember={handleRemoveCommunityMember}
              onUpdateCommunity={handleUpdateCommunity}
              onDeleteCommunity={handleDeleteCommunity}
              onChatViewed={handleMarkCommunityRead}
            />

            <ManageCourseAdminModal
              course={managingCourse}
              people={allAdminPeople}
              canChangeOwner={isAdminUser}
              onClose={() => setManagingCourseId(null)}
              onUpdateOwner={handleAdminUpdateCourseOwner}
              onAddUser={handleAdminAddCourseUser}
              onRemoveUser={handleAdminRemoveCourseUser}
            />

            <AdminManageSupportersModal
              targetUser={adminSupportersTarget}
              people={allAdminPeople}
              supporterIds={adminTargetSupporterIds}
              loading={loadingAdminSupporters}
              onClose={() => setAdminSupportersTarget(null)}
              onAddSupporter={handleAdminAddUserSupporter}
              onRemoveSupporter={handleAdminRemoveUserSupporter}
            />
          </>
        );
      })()}

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? 'Confirm delete'}
        message={pendingConfirm?.message ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel ?? 'Delete'}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={() => {
          const action = pendingConfirm?.onConfirm;
          if (!action) {
            setPendingConfirm(null);
            return;
          }
          setConfirmBusy(true);
          Promise.resolve(action()).finally(() => {
            setConfirmBusy(false);
            setPendingConfirm(null);
          });
        }}
      />

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#0F172A] px-5 py-2.5 text-[13px] font-semibold text-white whitespace-nowrap"
          style={{boxShadow: 'var(--shadow-passport)'}}
        >
          {toastTone === 'success' && (
            <CheckCircle2 size={17} className="shrink-0 text-[#22C55E]" />
          )}
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
