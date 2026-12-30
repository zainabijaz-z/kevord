export type NavTab =
  | 'profile'
  | 'home'
  | 'search'
  | 'community'
  | 'vent'
  | 'courses'
  | 'jobs'
  | 'marketplace_freelance'
  | 'marketplace_services'
  | 'marketplace_listings'
  | 'marketplace_orders'
  | 'collab_my_projects'
  | 'collab_explore'
  | 'collab_my_collabs'
  | 'collab_workspace'
  | 'collab_invitations'
  | 'official'
  | 'events'
  | 'skill_exchange'
  | 'organizations'
  | 'credentials'
  | 'saved'
  | 'supporters'
  | 'notifications'
  | 'billing'
  | 'my_passport'
  | 'owner_requests'
  | 'owner_updates'
  | 'settings';

export type SearchScope =
  | 'All'
  | 'Courses'
  | 'Opportunities'
  | 'Posts'
  | 'Communities'
  | 'Supporters'
  | 'Services'
  | 'Projects'
  | 'Organizations';

export type PostFilter = 'Latest' | 'Top this week' | 'Following';

export type SupporterFilter =
  | 'All'
  | 'My supporters'
  | 'Pending'
  | 'Sent';

export type SupporterRelationshipStatus =
  | 'none'
  | 'pending_received'
  | 'pending_sent'
  | 'accepted';

export type CommunityFilter = 'All' | 'My communities' | 'Discover' | 'Locked';

export interface CommentReply {
  id: string;
  authorId?: string;
  authorHandle?: string;
  authorName: string;
  authorInitials: string;
  authorIsOwner?: boolean;
  authorIsManager?: boolean;
  authorIsAdmin?: boolean;
  authorIsInstructor?: boolean;
  authorIsVerified?: boolean;
  replyToAuthorId?: string;
  replyToHandle?: string;
  text: string;
  timeAgo: string;
  likes: number;
  likedByMe?: boolean;
}

export interface PostComment {
  id: string;
  authorId?: string;
  authorHandle?: string;
  authorName: string;
  authorInitials: string;
  authorIsOwner?: boolean;
  authorIsManager?: boolean;
  authorIsAdmin?: boolean;
  authorIsInstructor?: boolean;
  authorIsVerified?: boolean;
  text: string;
  timeAgo: string;
  likes: number;
  likedByMe?: boolean;
  replies?: CommentReply[];
}

export interface FeedPost {
  id: string;
  authorId?: string;
  authorHandle?: string;
  authorName: string;
  authorInitials: string;
  authorRole: string;
  authorIsOwner?: boolean;
  authorIsManager?: boolean;
  authorIsAdmin?: boolean;
  authorIsInstructor?: boolean;
  authorIsVerified?: boolean;
  tag: 'News' | 'Tip' | 'Question' | 'Achievement' | 'Guide';
  body: string;
  media?: {
    type: 'image' | 'video';
    url: string;
    name?: string;
  };
  likes: number;
  likedByMe?: boolean;
  commentsCount: number;
  shares: number;
  sharedByMe?: boolean;
  isAnswerCount?: boolean;
  comments: PostComment[];
  isFollowing?: boolean;
  isTopThisWeek?: boolean;
  createdAtOrder: number;
  dateLabel?: string;
}

export interface ScheduledPostItem {
  id: string;
  authorId: string;
  tag: FeedPost['tag'];
  body: string;
  media?: FeedPost['media'];
  scheduledFor: string;
  createdAt: string;
}

export interface ExperienceItem {
  id: string;
  role: string;
  company: string;
  period: string;
  employmentType?: string;
  location?: string;
  locationType?: string;
  foundVia?: string;
  companyLogoUrl?: string;
  startMonth?: string;
  startYear?: string;
  endMonth?: string;
  endYear?: string;
  isCurrent?: boolean;
  description?: string;
  skills?: string[];
}

export interface SkillItem {
  name: string;
  score: number;
  learnedVerified?: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface CertificateMediaItem {
  id: string;
  title: string;
  url: string;
  type: 'image' | 'document' | 'link';
}

export interface CertificateItem {
  id: string;
  title: string;
  issuer: string;
  date: string;
  verified: boolean;
  issuerLogoUrl?: string;
  issueMonth?: string;
  issueYear?: string;
  expirationMonth?: string;
  expirationYear?: string;
  credentialId?: string;
  credentialUrl?: string;
  skills?: string[];
  media?: CertificateMediaItem[];
}

export interface ProjectItem {
  id: string;
  title: string;
  period: string;
  summary: string;
  stack: string[];
  media?: CertificateMediaItem[];
}

export type ProfileBadge = 'none' | 'available' | 'hiring';

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy?: string;
  schoolLogoUrl?: string;
  startMonth?: string;
  startYear?: string;
  endMonth?: string;
  endYear?: string;
  period: string;
}

export interface PortfolioLinkItem {
  id: string;
  label: string;
  url: string;
  logoUrl?: string;
}

export type StaffRole = 'owner' | 'admin' | 'support_admin' | 'editor' | null;
export type OfficialSection =
  | 'feed'
  | 'updates'
  | 'news'
  | 'events'
  | 'guidelines'
  | 'rules';
export type OfficialTab = OfficialSection | 'support' | 'roles';
export type SupportStatus = 'new' | 'in_progress' | 'resolved' | 'archived';

export interface SupportAttachment {
  id: string;
  name: string;
  type: string;
  sizeBytes: number;
  url: string;
}

export interface OfficialComment {
  id: string;
  authorId: string;
  authorName: string;
  authorInitials: string;
  authorRole?: string;
  text: string;
  createdAt: string;
}

export interface OfficialPostRecord {
  id: string;
  section: OfficialSection;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  commentsEnabled: boolean;
  pinned: boolean;
  eventDate?: string;
  eventLocation?: string;
  reactions: string[];
  comments: OfficialComment[];
  createdAt: string;
}

export interface SupportMessageRecord {
  id: string;
  ticketId: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'owner' | 'admin' | 'support_admin';
  body: string;
  attachments: SupportAttachment[];
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  userName: string;
  userInitials: string;
  category: string;
  subject: string;
  status: SupportStatus;
  assignedToId?: string;
  assignedToName?: string;
  lastMessagePreview?: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export type EcosystemKind =
  | 'service'
  | 'freelance_project'
  | 'marketplace_order'
  | 'collab_project'
  | 'collab_invitation'
  | 'collab_task'
  | 'event'
  | 'skill_exchange'
  | 'organization'
  | 'saved_item';

export interface EcosystemRecord {
  id: string;
  kind: EcosystemKind;
  ownerId: string;
  status: string;
  title: string;
  payload: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  id?: string;
  firstName: string;
  lastName?: string;
  additionalName?: string;
  fullName: string;
  initials: string;
  headline: string;
  passportRole: string;
  location: string;
  country?: string;
  city?: string;
  supportersCount?: number;
  connectionsLabel: string;
  badge?: ProfileBadge;
  isOnline?: boolean;
  lastSeenAt?: string;
  openToWork?: boolean;
  avatarUrl?: string;
  bannerUrl?: string;
  about: string;
  hasPassport?: boolean;
  isVerified?: boolean;
  passportType?: UserPassportType;
  hasSilverPassport?: boolean;
  hasGoldenPassport?: boolean;
  isAdmin?: boolean;
  isInstructor?: boolean;
  isManager?: boolean;
  isOwner?: boolean;
  isOfficialOwner?: boolean;
  staffRole?: StaffRole;
  passportId: string;
  scores: {
    label: string;
    value: number;
  }[];
  profileStrength: number;
  learningStreakDays: number;
  experience: ExperienceItem[];
  education?: EducationItem[];
  skills: SkillItem[];
  certificates: CertificateItem[];
  projects?: ProjectItem[];
  portfolioLinks?: PortfolioLinkItem[];
  activeJobsSummary: {
    id: string;
    title: string;
    client: string;
    status: string;
  }[];
}

export type CommunityCategory =
  | 'Frontend'
  | 'Systems & Cloud'
  | 'Security'
  | 'Design'
  | 'AI & Data'
  | 'General';

export interface CommunityMember {
  id: string;
  name: string;
  initials: string;
  role?: string;
}

export interface CommunityMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderInitials: string;
  text: string;
  timeAgo: string;
  sentAt?: string;
  editedAt?: string;
}

export interface VentMessage {
  id: string;
  senderId: string;
  recipientId: string;
  text: string;
  deletedForEveryone?: boolean;
  editedAt?: string;
  createdAt: string;
  timeLabel: string;
}

export interface CommunityGroup {
  id: string;
  initials: string;
  name: string;
  category: CommunityCategory | string;
  ownerId: string;
  ownerName: string;
  avatarUrl?: string;
  bannerUrl?: string;
  shadeVariant: 0 | 1 | 2;
  inviteOnly: boolean;
  allowMessageDeletion?: boolean;
  membersCount: string;
  creatorLabel: string;
  description: string;
  members: CommunityMember[];
  messages: CommunityMessage[];
  deletedMessageIds?: string[];
  discussions?: {
    id: string;
    title: string;
    author: string;
    replies: number;
    summary: string;
  }[];
  footnote?: string;
}

export type CourseCategory = 'All' | 'Enrolled' | 'My courses' | 'Frontend' | 'Cloud' | 'Security' | 'Systems';

export interface CourseItem {
  id: string;
  creatorId?: string;
  creatorAvatarUrl?: string;
  creatorInitials?: string;
  ownerName?: string;
  title: string;
  instructor: string;
  category: Exclude<CourseCategory, 'All' | 'Enrolled'> | string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  seatsLeft: number | null;
  price: number;
  description?: string;
  benefits?: string;
  duration?: string;
  startDate?: string;
  endDate?: string;
  dailyTime?: string;
  imageUrl?: string;
  meetingLink?: string;
  meetingUpdatedAt?: string;
  bannerUrl?: string;
  shadeVariant: 0 | 1 | 2;
  enrolled?: boolean;
  enrolledUsers?: {id: string; name: string; initials: string}[];
}

export type JobFilter = 'All' | 'My jobs' | 'Remote' | 'Fixed price' | 'Hourly';

export type JobApplicationStatus =
  | 'submitted'
  | 'in_progress'
  | 'completed'
  | 'hired'
  | 'rejected';

export interface JobApplicationItem {
  id: string;
  opportunityId: string;
  applicantId: string;
  applicantName: string;
  applicantInitials: string;
  applicantAvatarUrl?: string;
  applicantHeadline?: string;
  applicantCode: string;
  coverNote?: string;
  cvUrl?: string;
  cvName?: string;
  portfolioUrl?: string;
  status: JobApplicationStatus;
  appliedAgo: string;
  createdAt?: string;
}

export interface JobItem {
  id: string;
  postedById?: string;
  postedByName?: string;
  title: string;
  company: string;
  companyLogoUrl?: string;
  country: string;
  postedAgo: string;
  rateLabel: string;
  tags: string[];
  isRemote: boolean;
  pricingType: 'Fixed price' | 'Hourly';
  matchesSkills: boolean;
  applied?: boolean;
  applicantsCount?: number;
  myApplicationStatus?: JobApplicationStatus;
  duration?: string;
  experienceLevel?: string;
  positions?: number;
  description?: string;
  responsibilities?: string[];
  requirements?: string[];
}

export interface MonthlyEarning {
  month: string;
  amount: number;
}

export interface TransactionItem {
  id: string;
  description: string;
  date: string;
  amount: number;
}

export interface PendingWorkItem {
  id: string;
  title: string;
  client: string;
  status: string;
  rateLabel?: string;
  progressPercent: number;
}

export interface BillingState {
  totalEarnings: number;
  availableBalance: number;
  pendingBalance: number;
  monthlyEarnings: MonthlyEarning[];
  payoutMethods: string[];
  selectedPayoutMethod: string;
  transactions: TransactionItem[];
}

export interface TreasuryLedgerEntry {
  id: string;
  userId: string | null;
  kind: 'deposit' | 'withdrawal' | 'passport_purchase' | 'course_purchase';
  direction: 'inflow' | 'outflow';
  amountUsd: number;
  amountPkr: number;
  referenceId: string;
  counterpartyAccount: string;
  counterpartyName: string;
  externalTid: string;
  paymentMethod: string;
  description: string;
  createdAt: string;
}

export interface JazzCashTreasuryInfo {
  configured: boolean;
  merchantName: string;
  accountNumber: string;
  tillId: string;
  iban: string;
  usdToPkrRate: number;
  summary: {
    totalInflowUsd: number;
    totalOutflowUsd: number;
    netBalanceUsd: number;
    totalSalesUsd: number;
    totalInflowPkr: number;
    totalOutflowPkr: number;
    netBalancePkr: number;
    entries: TreasuryLedgerEntry[];
  };
}

export interface JazzCashQrResponse {
  qrDataUrl: string;
  referenceId: string;
  amountUsd: number;
  amountPkr: number;
  usdToPkrRate: number;
  merchantName: string;
  accountNumber: string;
  tillId: string;
  iban: string;
  configured: boolean;
  purpose?: 'deposit' | 'withdrawal' | 'passport_purchase' | 'course_purchase';
}

export type PassportType = 'talent' | 'employer';
export type UserPassportType = 'talent' | 'employer' | 'both';

export type PassportRequestStatus =
  | 'requested'
  | 'pending'
  | 'payment_submitted'
  | 'confirmed'
  | 'rejected'
  | 'cancelled';

export interface PassportHistoryEntry {
  event:
    | 'requested'
    | 'accepted'
    | 'payment_submitted'
    | 'confirmed'
    | 'rejected'
    | 'cancelled';
  actorName: string;
  note: string;
  at: string;
}

export interface PassportRequestRecord {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterInitials: string;
  requesterEmail?: string;
  passportType: PassportType;
  amountPkr: number;
  status: PassportRequestStatus;
  acceptedByOwnerId?: string;
  acceptedByOwnerName?: string;
  acceptedAt?: string;
  raastNumber?: string;
  raastQrUrl?: string;
  payerAccountName?: string;
  payerAccountNumber?: string;
  paymentSubmittedAt?: string;
  confirmedByOwnerId?: string;
  confirmedByOwnerName?: string;
  confirmedAt?: string;
  issuedPassportId?: string;
  history: PassportHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface OwnerDirectoryEntry {
  id: string;
  fullName: string;
  initials: string;
  avatarUrl?: string;
  headline: string;
  isOnline: boolean;
  isOwner?: boolean;
  isManager?: boolean;
  isAdmin?: boolean;
  isInstructor?: boolean;
  isVerified?: boolean;
  passportType?: UserPassportType;
  hasSilverPassport?: boolean;
  hasGoldenPassport?: boolean;
}

export interface PassportPlanInfo {
  type: PassportType;
  label: string;
  shortLabel: string;
  pricePkr: number;
  description: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  timeAgo: string;
  unread: boolean;
  targetTab: NavTab | string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
}

export interface SupporterItem {
  id: string;
  name: string;
  initials: string;
  role: string;
  location: string;
  guild: string;
  badge: ProfileBadge;
  passportId?: string;
  isOnline?: boolean;
  isVerified?: boolean;
  passportType?: UserPassportType;
  hasSilverPassport?: boolean;
  hasGoldenPassport?: boolean;
  isAdmin?: boolean;
  isInstructor?: boolean;
  isManager?: boolean;
  isOwner?: boolean;
  avatarUrl?: string;
  bannerUrl?: string;
  skills: string[];
  mutualCount: number;
  isSupporter: boolean;
  relationshipStatus?: SupporterRelationshipStatus;
}

export type MessageRetentionPeriod = '1_day' | '1_week' | '1_month' | '6_months' | '1_year';

export interface SettingsState {
  emailDigest: boolean;
  liveSessionReminders: boolean;
  jobMatchAlerts: boolean;
  publicPassport: boolean;
  openToRecruiters: boolean;
  messageRetention?: MessageRetentionPeriod;
  accountEmail?: string;
  accountPassword?: string;
  twoFactorEnabled?: boolean;
}

export interface SiteCustomHtmlConfig {
  enabled: boolean;
  staged?: boolean;
  pageId: string;
  fileName: string;
  displayName?: string;
  description?: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
  updatedAt?: string;
  scheduledForUtc?: string;
  scheduleMeta?: SiteUpdateScheduleMeta | null;
}

export interface SiteLiveConfig {
  versionLabel: string;
  features: {
    homeFeed: boolean;
    communities: boolean;
    courses: boolean;
    opportunities: boolean;
    supporters: boolean;
    passportRequests: boolean;
  };
  liveBannerEnabled: boolean;
  liveBannerText: string;
  liveBannerTone: 'violet' | 'info' | 'amber' | 'green';
  readOnlyMode: boolean;
  maintenanceNote: string;
  customHtml?: SiteCustomHtmlConfig | null;
  customHtmlItems?: SiteCustomHtmlConfig[];
}

export type UpdatesFilter =
  | 'All'
  | 'Live'
  | 'Scheduled'
  | 'Ready'
  | 'Stopped'
  | 'History';

export interface SiteLiveState {
  activeHistoryId: string;
  versionLabel: string;
  config: SiteLiveConfig;
  activatedByOwnerId: string;
  activatedByOwnerName: string;
  activatedAt: string;
}

export interface SiteUpdateFileChange {
  path: string;
  changeType: 'added' | 'modified' | 'deleted' | 'unchanged';
  action: 'add' | 'replace' | 'keep' | 'remove' | 'skip';
  sourceOrigin?: string;
  sourceSha?: string;
  targetSha?: string;
  sizeBytes?: number;
  diffPreview?: string;
}

export interface SiteUpdateFileManifestEntry {
  path: string;
  sha: string;
  sizeBytes: number;
}

export interface SiteUpdateAuditEntry {
  at: string;
  actorName: string;
  action: string;
  note: string;
}

export interface SiteUpdateMergedFrom {
  id: string;
  versionLabel: string;
  title: string;
}

export interface SiteUpdateGitHubMeta {
  sourceAccountId?: string;
  sourceAccountLogin?: string;
  sourceRepo?: string;
  sourceBranch?: string;
  sourceCommitSha?: string;
  targetAccountId?: string;
  targetAccountLogin?: string;
  targetRepo?: string;
  targetBranch?: string;
  resultCommitSha?: string;
  resultCommitUrl?: string;
  commitMessage?: string;
}

export interface SiteUpdateScheduleInput {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  timezone: string;
}

export interface SiteUpdateScheduleMeta extends SiteUpdateScheduleInput {
  scheduledForUtc: string;
  formattedTarget: string;
}

export type SiteUpdateEventType =
  | 'baseline_snapshot'
  | 'snapshot'
  | 'go_live'
  | 'rollback'
  | 'merge'
  | 'github_combine'
  | 'scheduled_live'
  | 'schedule_cancelled'
  | 'custom_html'
  | 'custom_html_disabled';

export type SiteUpdateStatus =
  | 'live'
  | 'scheduled'
  | 'applied'
  | 'cancelled'
  | 'archived';

export interface SiteUpdateHistoryItem {
  id: string;
  versionLabel: string;
  title: string;
  summary: string;
  eventType: SiteUpdateEventType;
  status: SiteUpdateStatus;
  isLive: boolean;
  ownerId: string;
  ownerName: string;
  ownerAvatarUrl?: string;
  configSnapshot: SiteLiveConfig;
  filesChanged: SiteUpdateFileChange[];
  fileManifest: SiteUpdateFileManifestEntry[];
  mergedFrom: SiteUpdateMergedFrom[];
  githubMeta?: SiteUpdateGitHubMeta;
  scheduleMeta?: SiteUpdateScheduleMeta;
  auditLog: SiteUpdateAuditEntry[];
  scheduledForUtc?: string;
  executedAt?: string;
  cancelledAt?: string;
  cancelledByOwnerId?: string;
  cancelledByOwnerName?: string;
  cancelReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerUpdatesAccessEntry {
  id: string;
  fullName: string;
  email: string;
  initials: string;
  avatarUrl?: string;
  isPrimaryOwner: boolean;
  canManageUpdates: boolean;
  locked: boolean;
}

export interface SiteUpdatesCallerAccess {
  isPrimaryOwner: boolean;
  canManageUpdates: boolean;
}

export interface GitHubAccountSummary {
  id: string;
  githubUserId: string;
  login: string;
  displayName: string;
  avatarUrl: string;
  htmlUrl: string;
  scope: string;
  connectedAt: string;
}

export interface GitHubStatusResponse {
  configured: boolean;
  callbackUrl: string;
  accounts: GitHubAccountSummary[];
}

export interface GitHubRepoSummary {
  id: number;
  name: string;
  fullName: string;
  ownerLogin: string;
  isPrivate: boolean;
  defaultBranch: string;
  updatedAt: string;
  htmlUrl: string;
}

export interface GitHubBranchSummary {
  name: string;
  sha: string;
}

export type GitHubFileAction = 'add' | 'replace' | 'keep' | 'remove' | 'skip';

export interface GitHubFileCompareItem {
  path: string;
  changeType: 'added' | 'modified' | 'deleted' | 'unchanged';
  defaultAction: GitHubFileAction;
  sourceSha?: string;
  targetSha?: string;
  sourceSize: number;
  targetSize: number;
}

export interface GitHubCompareResponse {
  sourceCommitSha: string;
  targetCommitSha: string;
  summary: {
    added: number;
    modified: number;
    targetOnly: number;
    unchanged: number;
    truncated: boolean;
  };
  files: GitHubFileCompareItem[];
}

export interface GitHubDiffResponse {
  path: string;
  diffText: string;
  addedLines: number;
  removedLines: number;
  truncated: boolean;
  sourceLength: number;
  targetLength: number;
}

