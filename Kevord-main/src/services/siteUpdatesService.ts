import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import type {
  GitHubBranchSummary,
  GitHubCompareResponse,
  GitHubDiffResponse,
  GitHubFileAction,
  GitHubRepoSummary,
  GitHubStatusResponse,
  OwnerUpdatesAccessEntry,
  SiteLiveConfig,
  SiteLiveState,
  SiteUpdateHistoryItem,
  SiteUpdateScheduleInput,
  SiteUpdatesCallerAccess,
} from '../types';

export const DEFAULT_SITE_LIVE_CONFIG: SiteLiveConfig = {
  versionLabel: 'v1.0.0',
  features: {
    homeFeed: true,
    communities: true,
    courses: true,
    opportunities: true,
    supporters: true,
    passportRequests: true,
  },
  liveBannerEnabled: false,
  liveBannerText: '',
  liveBannerTone: 'violet',
  readOnlyMode: false,
  maintenanceNote: '',
};

export interface SiteUpdatesOverview {
  live: SiteLiveState;
  history: SiteUpdateHistoryItem[];
  pendingLives: SiteUpdateHistoryItem[];
  owners: OwnerUpdatesAccessEntry[];
  callerAccess: SiteUpdatesCallerAccess;
}

export async function fetchPublicSiteLiveState(): Promise<SiteLiveState> {
  const res = await fetch('/api/site-updates/live');
  if (!res.ok) {
    throw new Error('Could not load live site state.');
  }
  const payload = (await res.json()) as {live: SiteLiveState};
  return payload.live;
}

export async function fetchSiteUpdatesOverview(): Promise<SiteUpdatesOverview> {
  const data = await apiRequest<SiteUpdatesOverview>('/api/site-updates/history');
  cachedOverview = data;
  return data;
}

export async function updateOwnerUpdatesAccess(input: {
  targetOwnerId: string;
  allowed: boolean;
}): Promise<{owners: OwnerUpdatesAccessEntry[]}> {
  return apiRequest('/api/site-updates/access', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function createSiteSnapshot(input: {
  title: string;
  summary?: string;
  versionLabel?: string;
  goLiveNow: boolean;
  config: Partial<SiteLiveConfig>;
}): Promise<{record: SiteUpdateHistoryItem; live: SiteLiveState}> {
  return apiRequest('/api/site-updates/snapshots', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function goLiveWithHistory(input: {
  historyId: string;
  versionLabel?: string;
  note?: string;
}): Promise<{record: SiteUpdateHistoryItem; live: SiteLiveState}> {
  return apiRequest('/api/site-updates/go-live', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function mergeSiteHistories(input: {
  baseHistoryId: string;
  incomingHistoryId: string;
  versionLabel?: string;
  title?: string;
  summary?: string;
  mode: 'live' | 'schedule' | 'draft';
  schedule?: SiteUpdateScheduleInput;
  fileChoices: Record<string, 'base' | 'incoming' | 'skip'>;
  featureChoices: Record<string, 'base' | 'incoming'>;
  overrideConfig?: Partial<SiteLiveConfig>;
}): Promise<{record: SiteUpdateHistoryItem; live: SiteLiveState}> {
  return apiRequest('/api/site-updates/merge', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function scheduleHistoryGoLive(input: {
  historyId: string;
  versionLabel?: string;
  note?: string;
  schedule: SiteUpdateScheduleInput;
}): Promise<{record: SiteUpdateHistoryItem}> {
  return apiRequest('/api/site-updates/schedule', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function cancelScheduledLive(input: {
  id: string;
  reason?: string;
}): Promise<{record: SiteUpdateHistoryItem}> {
  return apiRequest(`/api/site-updates/schedules/${encodeURIComponent(input.id)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({reason: input.reason ?? ''}),
  });
}

let cachedOverview: SiteUpdatesOverview | null = null;

export function getCachedSiteUpdatesOverview(): SiteUpdatesOverview | null {
  return cachedOverview;
}

export async function uploadCustomHtmlPage(input: {
  fileName: string;
  displayName?: string;
  description?: string;
  htmlContent: string;
  versionLabel?: string;
  title?: string;
  summary?: string;
  mode: 'stage' | 'live' | 'schedule' | 'draft';
  schedule?: SiteUpdateScheduleInput;
}): Promise<{record: SiteUpdateHistoryItem; live: SiteLiveState}> {
  const res = await apiRequest<{record: SiteUpdateHistoryItem; live: SiteLiveState}>('/api/site-updates/custom-html', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  cachedOverview = null;
  return res;
}

export async function updateCustomHtmlPage(
  pageId: string,
  input: {
    displayName?: string;
    description?: string;
    fileName?: string;
    htmlContent?: string;
    schedule?: SiteUpdateScheduleInput | null;
    clearSchedule?: boolean;
  }
): Promise<{record: SiteUpdateHistoryItem; live: SiteLiveState}> {
  const res = await apiRequest<{record: SiteUpdateHistoryItem; live: SiteLiveState}>(
    `/api/site-updates/custom-html/${encodeURIComponent(pageId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    }
  );
  cachedOverview = null;
  return res;
}

export async function goLiveCustomHtmlPage(input?: {
  pageId?: string;
  versionLabel?: string;
}): Promise<{record: SiteUpdateHistoryItem; live: SiteLiveState}> {
  const res = await apiRequest<{record: SiteUpdateHistoryItem; live: SiteLiveState}>('/api/site-updates/custom-html/go-live', {
    method: 'POST',
    body: JSON.stringify(input ?? {}),
  });
  cachedOverview = null;
  return res;
}

export async function stopCustomHtmlPage(pageId?: string): Promise<{
  record: SiteUpdateHistoryItem;
  live: SiteLiveState;
}> {
  const res = await apiRequest<{record: SiteUpdateHistoryItem; live: SiteLiveState}>('/api/site-updates/custom-html/stop', {
    method: 'POST',
    body: JSON.stringify(pageId ? {pageId} : {}),
  });
  cachedOverview = null;
  return res;
}

export async function disableCustomHtmlPage(pageId?: string): Promise<{
  record: SiteUpdateHistoryItem;
  live: SiteLiveState;
}> {
  const res = await apiRequest<{record: SiteUpdateHistoryItem; live: SiteLiveState}>('/api/site-updates/custom-html/disable', {
    method: 'POST',
    body: JSON.stringify(pageId ? {pageId} : {}),
  });
  cachedOverview = null;
  return res;
}

export function subscribeToSiteLiveState(onChange: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!isSupabaseConfigured || !supabase) return () => {};
  const channel = supabase
    .channel('kevord-site-live-state')
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'site_live_state'},
      () => onChange()
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export interface CustomHtmlPayload {
  id: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  htmlContent: string;
  uploadedAt: string;
}

export async function fetchCustomHtmlPage(
  pageId: string,
  options?: {authenticated?: boolean}
): Promise<CustomHtmlPayload> {
  const path = `/api/site-updates/custom-html/${encodeURIComponent(pageId)}`;
  if (options?.authenticated) {
    return apiRequest<CustomHtmlPayload>(path);
  }
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error('Could not load custom page.');
  }
  return (await res.json()) as CustomHtmlPayload;
}

// GitHub Multi-Account OAuth & Repo Combine APIs

export async function fetchGitHubStatus(): Promise<GitHubStatusResponse> {
  return apiRequest<GitHubStatusResponse>('/api/github/status', {
    credentials: 'include',
  });
}

export async function fetchGitHubAuthUrl(): Promise<{url: string}> {
  return apiRequest<{url: string}>('/api/github/auth/url', {
    credentials: 'include',
  });
}

export async function disconnectGitHubAccount(accountId: string): Promise<{ok: boolean}> {
  return apiRequest<{ok: boolean}>(
    `/api/github/accounts/${encodeURIComponent(accountId)}/disconnect`,
    {
      method: 'POST',
      credentials: 'include',
    }
  );
}

export async function fetchGitHubRepos(accountId: string): Promise<GitHubRepoSummary[]> {
  const data = await apiRequest<{repos: GitHubRepoSummary[]}>(
    `/api/github/accounts/${encodeURIComponent(accountId)}/repos`
  );
  return data.repos;
}

export async function fetchGitHubBranches(
  accountId: string,
  repoFullName: string
): Promise<GitHubBranchSummary[]> {
  const data = await apiRequest<{branches: GitHubBranchSummary[]}>(
    `/api/github/accounts/${encodeURIComponent(accountId)}/branches?repo=${encodeURIComponent(repoFullName)}`
  );
  return data.branches;
}

export async function compareGitHubRepos(input: {
  sourceAccountId: string;
  sourceRepo: string;
  sourceBranch: string;
  targetAccountId: string;
  targetRepo: string;
  targetBranch: string;
}): Promise<GitHubCompareResponse> {
  return apiRequest<GitHubCompareResponse>('/api/github/compare', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchGitHubFileDiff(input: {
  sourceAccountId: string;
  sourceRepo: string;
  sourceBranch: string;
  targetAccountId: string;
  targetRepo: string;
  targetBranch: string;
  path: string;
}): Promise<GitHubDiffResponse> {
  return apiRequest<GitHubDiffResponse>('/api/github/diff', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function applyGitHubCombine(input: {
  sourceAccountId: string;
  sourceRepo: string;
  sourceBranch: string;
  targetAccountId: string;
  targetRepo: string;
  targetBranch: string;
  commitMessage: string;
  versionLabel?: string;
  title?: string;
  goLiveAfter: boolean;
  operations: {path: string; action: GitHubFileAction}[];
}): Promise<{record: SiteUpdateHistoryItem; live: SiteLiveState}> {
  return apiRequest('/api/site-updates/github-combine', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
