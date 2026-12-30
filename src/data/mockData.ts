import type {
  BillingState,
  ChatMessage,
  CommunityGroup,
  CourseItem,
  FeedPost,
  JobItem,
  NotificationItem,
  SettingsState,
  SupporterItem,
  UserProfile,
} from '../types';

export const INITIAL_PROFILE: UserProfile = {
  id: 'kevord-official',
  firstName: 'Kevord',
  fullName: 'Kevord',
  initials: 'KV',
  headline: 'Official Kevord Platform',
  passportRole: 'Official Owner',
  location: 'Pakistan',
  connectionsLabel: '0 supporters',
  supportersCount: 0,
  badge: 'none',
  isOnline: true,
  isOwner: false,
  isOfficialOwner: true,
  isManager: false,
  isAdmin: true,
  isInstructor: false,
  hasPassport: true,
  isVerified: true,
  hasSilverPassport: true,
  hasGoldenPassport: true,
  passportType: 'both',
  openToWork: false,
  about:
    'Official Kevord page. Manage platform announcements, E-Passport verification requests, user badges, and community support from here.',
  passportId: 'KVRD-000001',
  scores: [
    {label: 'Frontend', value: 0},
    {label: 'Systems', value: 0},
    {label: 'Cloud', value: 0},
  ],
  profileStrength: 100,
  learningStreakDays: 0,
  experience: [],
  skills: [],
  certificates: [],
  projects: [],
  education: [],
  portfolioLinks: [],
  activeJobsSummary: [],
};

export const INITIAL_POSTS: FeedPost[] = [];

export const INITIAL_COMMUNITIES: CommunityGroup[] = [];

export const INITIAL_COURSES: CourseItem[] = [];

export const INITIAL_JOBS: JobItem[] = [];

export const INITIAL_BILLING: BillingState = {
  totalEarnings: 0,
  availableBalance: 0,
  pendingBalance: 0,
  monthlyEarnings: [],
  payoutMethods: ['Raast', 'JazzCash', 'Easypaisa', 'Bank Transfer (PK)'],
  selectedPayoutMethod: 'Raast',
  transactions: [],
};

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

export const INITIAL_CHAT_MESSAGES: ChatMessage[] = [];

export const AI_SUGGESTIONS: string[] = [];

export const INITIAL_SUPPORTERS: SupporterItem[] = [];

export const INITIAL_SETTINGS: SettingsState = {
  emailDigest: true,
  liveSessionReminders: true,
  jobMatchAlerts: true,
  publicPassport: true,
  openToRecruiters: false,
  accountEmail: 'zainabijaz6633@gmail.com',
  twoFactorEnabled: false,
};
