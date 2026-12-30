import crypto from 'node:crypto';
import {Router, type Request, type Response} from 'express';
import {
  DEFAULT_SITE_LIVE_CONFIG,
  collectWorkspaceManifest,
  diffConfigChanges,
  diffManifests,
  formatInTimeZone,
  sanitizeSiteConfig,
  zonedDateTimeToUtc,
  type SiteAuditEntry,
  type SiteFileChangeEntry,
  type SiteFileManifestEntry,
  type SiteGitHubMeta,
  type SiteLiveConfig,
  type SiteMergedFromEntry,
  type SiteScheduleMeta,
} from '../lib/siteSnapshot.ts';
import {
  canOwnerManageUpdates,
  isOfficialOwnerEmail,
  listOwnersWithUpdatesAccess,
  setOwnerUpdatesAccess,
} from '../lib/ownerAccess.ts';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';
import {executeGitHubRepoCombine} from './github.ts';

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

export interface SiteUpdateRecord {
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
  filesChanged: SiteFileChangeEntry[];
  fileManifest: SiteFileManifestEntry[];
  mergedFrom: SiteMergedFromEntry[];
  githubMeta?: SiteGitHubMeta;
  scheduleMeta?: SiteScheduleMeta;
  auditLog: SiteAuditEntry[];
  scheduledForUtc?: string;
  executedAt?: string;
  cancelledAt?: string;
  cancelledByOwnerId?: string;
  cancelledByOwnerName?: string;
  cancelReason?: string;
  createdAt: string;
  updatedAt: string;
}

interface LiveStateRecord {
  activeHistoryId: string;
  versionLabel: string;
  config: SiteLiveConfig;
  activatedByOwnerId: string;
  activatedByOwnerName: string;
  activatedAt: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface StoredCustomHtmlPage {
  id: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  htmlContent: string;
  uploadedByOwnerId: string;
  uploadedByOwnerName: string;
  createdAt: string;
}

const MAX_CUSTOM_HTML_BYTES = 2 * 1024 * 1024; // 2 MB

const globalStore = globalThis as typeof globalThis & {
  __siteUpdatesMemory?: SiteUpdateRecord[];
  __siteLiveStateMemory?: LiveStateRecord | null;
  __siteLiveStateCache?: {value: LiveStateRecord; expiresAt: number} | null;
  __siteCustomHtmlMemory?: Map<string, StoredCustomHtmlPage>;
  __siteUpdateSchedulerStarted?: boolean;
};

const LIVE_STATE_CACHE_TTL_MS = 5_000;
const HISTORY_LIST_COLUMNS =
  'id, version_label, title, summary, event_type, status, is_live, owner_id, owner_name, owner_avatar_url, config_snapshot, files_changed, merged_from, github_meta, schedule_meta, audit_log, scheduled_for_utc, executed_at, cancelled_at, cancelled_by_owner_id, cancelled_by_owner_name, cancel_reason, created_at, updated_at';

function invalidateLiveStateCache(): void {
  globalStore.__siteLiveStateCache = null;
}

export async function isCustomHtmlOverrideLive(): Promise<boolean> {
  try {
    const live = await getCurrentLiveState();
    return Boolean(live.config.customHtml?.enabled && live.config.customHtml?.pageId);
  } catch {
    return false;
  }
}

const memoryHistory: SiteUpdateRecord[] = (globalStore.__siteUpdatesMemory ??= []);
const memoryCustomHtml: Map<string, StoredCustomHtmlPage> = (globalStore.__siteCustomHtmlMemory ??=
  new Map<string, StoredCustomHtmlPage>());

function isMissingUpdatesTableError(error: {message?: string; code?: string} | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /site_update_history|site_live_state|site_custom_html_pages|schema cache|does not exist/i.test(
      error.message ?? ''
    )
  );
}

function sanitizeHtmlFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/[^\w.\- ]+/g, '_').trim().slice(0, 140);
  if (!cleaned) return '';
  return /\.html$/i.test(cleaned) ? cleaned : `${cleaned}.html`;
}

async function saveCustomHtmlPage(input: {
  fileName: string;
  htmlContent: string;
  ownerId: string;
  ownerName: string;
}): Promise<StoredCustomHtmlPage> {
  const sizeBytes = Buffer.byteLength(input.htmlContent, 'utf8');
  const sha256 = crypto.createHash('sha256').update(input.htmlContent, 'utf8').digest('hex');
  const nowIso = new Date().toISOString();
  const id = crypto.randomUUID();
  const record: StoredCustomHtmlPage = {
    id,
    fileName: input.fileName,
    sizeBytes,
    sha256,
    htmlContent: input.htmlContent,
    uploadedByOwnerId: input.ownerId,
    uploadedByOwnerName: input.ownerName,
    createdAt: nowIso,
  };

  const admin = getSupabaseAdmin();
  if (!admin) {
    memoryCustomHtml.set(id, record);
    return record;
  }

  const {data, error} = await admin
    .from('site_custom_html_pages')
    .insert({
      id,
      file_name: input.fileName,
      size_bytes: sizeBytes,
      sha256,
      html_content: input.htmlContent,
      uploaded_by_owner_id: UUID_REGEX.test(input.ownerId) ? input.ownerId : null,
      uploaded_by_owner_name: input.ownerName,
      created_at: nowIso,
    })
    .select('id, file_name, size_bytes, sha256, html_content, uploaded_by_owner_id, uploaded_by_owner_name, created_at')
    .single();

  if (error || !data) {
    if (isMissingUpdatesTableError(error)) {
      throw new Error(
        'Database table site_custom_html_pages is missing. Run supabase/migrations/006_site_custom_html.sql in your Supabase SQL Editor first.'
      );
    }
    throw new Error('Failed to store uploaded HTML file.');
  }

  return {
    id: String(data.id),
    fileName: String(data.file_name),
    sizeBytes: Number(data.size_bytes),
    sha256: String(data.sha256),
    htmlContent: String(data.html_content),
    uploadedByOwnerId: String(data.uploaded_by_owner_id ?? ''),
    uploadedByOwnerName: String(data.uploaded_by_owner_name ?? 'Owner'),
    createdAt: String(data.created_at ?? nowIso),
  };
}

async function getCustomHtmlPageById(pageId: string): Promise<StoredCustomHtmlPage | null> {
  if (!UUID_REGEX.test(pageId)) return null;
  const mem = memoryCustomHtml.get(pageId);
  const admin = getSupabaseAdmin();
  if (!admin) return mem ?? null;

  const {data, error} = await admin
    .from('site_custom_html_pages')
    .select('id, file_name, size_bytes, sha256, html_content, uploaded_by_owner_id, uploaded_by_owner_name, created_at')
    .eq('id', pageId)
    .maybeSingle();

  if (error) {
    if (isMissingUpdatesTableError(error)) return mem ?? null;
    throw new Error('Failed to load custom HTML page.');
  }
  if (!data) return mem ?? null;

  return {
    id: String(data.id),
    fileName: String(data.file_name),
    sizeBytes: Number(data.size_bytes),
    sha256: String(data.sha256),
    htmlContent: String(data.html_content),
    uploadedByOwnerId: String(data.uploaded_by_owner_id ?? ''),
    uploadedByOwnerName: String(data.uploaded_by_owner_name ?? 'Owner'),
    createdAt: String(data.created_at ?? new Date().toISOString()),
  };
}

function mapDbRow(row: Record<string, unknown>): SiteUpdateRecord {
  const versionLabel = String(row.version_label ?? 'v1.0.0');
  return {
    id: String(row.id),
    versionLabel,
    title: String(row.title ?? 'Website Update'),
    summary: String(row.summary ?? ''),
    eventType: (row.event_type as SiteUpdateEventType) ?? 'snapshot',
    status: (row.status as SiteUpdateStatus) ?? 'archived',
    isLive: Boolean(row.is_live),
    ownerId: String(row.owner_id ?? ''),
    ownerName: String(row.owner_name ?? 'Owner'),
    ownerAvatarUrl: row.owner_avatar_url ? String(row.owner_avatar_url) : undefined,
    configSnapshot: sanitizeSiteConfig(row.config_snapshot, versionLabel),
    filesChanged: Array.isArray(row.files_changed)
      ? (row.files_changed as SiteFileChangeEntry[])
      : [],
    fileManifest: Array.isArray(row.file_manifest)
      ? (row.file_manifest as SiteFileManifestEntry[])
      : [],
    mergedFrom: Array.isArray(row.merged_from)
      ? (row.merged_from as SiteMergedFromEntry[])
      : [],
    githubMeta:
      row.github_meta && typeof row.github_meta === 'object'
        ? (row.github_meta as SiteGitHubMeta)
        : undefined,
    scheduleMeta:
      row.schedule_meta && typeof row.schedule_meta === 'object'
        ? (row.schedule_meta as SiteScheduleMeta)
        : undefined,
    auditLog: Array.isArray(row.audit_log) ? (row.audit_log as SiteAuditEntry[]) : [],
    scheduledForUtc: row.scheduled_for_utc ? String(row.scheduled_for_utc) : undefined,
    executedAt: row.executed_at ? String(row.executed_at) : undefined,
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : undefined,
    cancelledByOwnerId: row.cancelled_by_owner_id
      ? String(row.cancelled_by_owner_id)
      : undefined,
    cancelledByOwnerName: row.cancelled_by_owner_name
      ? String(row.cancelled_by_owner_name)
      : undefined,
    cancelReason: row.cancel_reason ? String(row.cancel_reason) : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function nextVersionLabel(existing: SiteUpdateRecord[]): string {
  let maxPatch = -1;
  for (const r of existing) {
    const m = /^v1\.0\.(\d+)$/i.exec(r.versionLabel.trim());
    if (m) {
      maxPatch = Math.max(maxPatch, Number(m[1]));
    }
  }
  return `v1.0.${maxPatch + 1}`;
}

function resolveVersionLabel(raw: unknown, existing: SiteUpdateRecord[]): string {
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 40);
    if (cleaned) return cleaned;
  }
  return nextVersionLabel(existing);
}

interface OwnerViewer {
  id: string;
  fullName: string;
  email: string;
  avatarUrl?: string;
  isPrimaryOwner: boolean;
  canManageUpdates: boolean;
}

async function resolveOwnerViewer(
  req: Request,
  res: Response
): Promise<OwnerViewer | null> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return {
      id: 'preview-owner',
      fullName: 'Preview Owner',
      email: 'owner@kevord.app',
      isPrimaryOwner: false,
      canManageUpdates: await canOwnerManageUpdates(null, 'preview-owner'),
    };
  }
  const user = await verifyBearerUser(req.headers.authorization);
  if (!user) {
    res.status(401).json({error: 'Valid authentication session required.'});
    return null;
  }
  const {data: profile} = await admin
    .from('profiles')
    .select('id, email, full_name, avatar_url, is_owner, is_manager, is_admin')
    .eq('id', user.id)
    .maybeSingle();

  const email = String(profile?.email || user.email || '').trim().toLowerCase();

  if (
    !profile ||
    (!profile.is_owner &&
      !profile.is_manager &&
      !profile.is_admin &&
      !isOfficialOwnerEmail(email))
  ) {
    res.status(403).json({error: 'Only Owners, Managers, or Admins can access website Updates.'});
    return null;
  }

  const canManage = await canOwnerManageUpdates(admin, String(profile.id), email);
  const isOfficialOwner = isOfficialOwnerEmail(email);

  return {
    id: String(profile.id),
    fullName: isOfficialOwner
      ? 'KEVORD Official'
      : String(profile.full_name || email || 'Owner'),
    email,
    avatarUrl: isOfficialOwner
      ? undefined
      : profile.avatar_url
        ? String(profile.avatar_url)
        : undefined,
    isPrimaryOwner: false,
    canManageUpdates: canManage,
  };
}

async function resolveUpdatesManager(
  req: Request,
  res: Response
): Promise<OwnerViewer | null> {
  const viewer = await resolveOwnerViewer(req, res);
  if (!viewer) return null;
  if (!viewer.canManageUpdates) {
    res.status(403).json({
      error: 'You do not have Updates access. Ask an Owner or Manager with Updates access to enable it.',
    });
    return null;
  }
  return viewer;
}

async function fetchAllHistory(options?: {includeManifest?: boolean; limit?: number}): Promise<SiteUpdateRecord[]> {
  const includeManifest = options?.includeManifest !== false;
  const limit = options?.limit ?? (includeManifest ? 200 : 120);
  const admin = getSupabaseAdmin();
  if (!admin) {
    ensureBaselineInMemory();
    return [...memoryHistory].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  const {data, error} = await admin
    .from('site_update_history')
    .select(includeManifest ? '*' : HISTORY_LIST_COLUMNS)
    .order('created_at', {ascending: false})
    .limit(limit);

  if (error) {
    if (isMissingUpdatesTableError(error)) {
      ensureBaselineInMemory();
      return [...memoryHistory].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    throw new Error('Failed to fetch website update history.');
  }
  const rows = ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => mapDbRow(r));
  if (rows.length === 0) {
    const baseline = await createBaselineSnapshot();
    return [baseline];
  }
  return rows;
}

function ensureBaselineInMemory(): SiteUpdateRecord {
  if (memoryHistory.length > 0) {
    return memoryHistory.find((r) => r.isLive) ?? memoryHistory[0];
  }
  const nowIso = new Date().toISOString();
  const manifest = collectWorkspaceManifest();
  const baseline: SiteUpdateRecord = {
    id: crypto.randomUUID(),
    versionLabel: 'v1.0.0',
    title: 'Initial Live Baseline',
    summary:
      'Captured current live Kevord feature state and file manifest as the permanent baseline release.',
    eventType: 'baseline_snapshot',
    status: 'live',
    isLive: true,
    ownerId: 'system',
    ownerName: 'System Baseline',
    configSnapshot: {...DEFAULT_SITE_LIVE_CONFIG},
    filesChanged: manifest.slice(0, 40).map((f) => ({
      path: f.path,
      changeType: 'added',
      action: 'add',
      sourceOrigin: 'Baseline',
      sourceSha: f.sha,
      sizeBytes: f.sizeBytes,
    })),
    fileManifest: manifest,
    mergedFrom: [],
    auditLog: [
      {
        at: nowIso,
        actorName: 'System',
        action: 'baseline_captured',
        note: `Initial live baseline captured (${manifest.length} tracked files). Zero user data altered.`,
      },
    ],
    executedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  memoryHistory.unshift(baseline);
  globalStore.__siteLiveStateMemory = {
    activeHistoryId: baseline.id,
    versionLabel: baseline.versionLabel,
    config: baseline.configSnapshot,
    activatedByOwnerId: 'system',
    activatedByOwnerName: 'System Baseline',
    activatedAt: nowIso,
  };
  return baseline;
}

async function createBaselineSnapshot(): Promise<SiteUpdateRecord> {
  const admin = getSupabaseAdmin();
  if (!admin) return ensureBaselineInMemory();

  const nowIso = new Date().toISOString();
  const manifest = collectWorkspaceManifest();
  const payload = {
    version_label: 'v1.0.0',
    title: 'Initial Live Baseline',
    summary:
      'Captured current live Kevord feature state and file manifest as the permanent baseline release.',
    event_type: 'baseline_snapshot',
    status: 'live',
    is_live: true,
    owner_id: null,
    owner_name: 'System Baseline',
    config_snapshot: DEFAULT_SITE_LIVE_CONFIG,
    files_changed: manifest.slice(0, 40).map((f) => ({
      path: f.path,
      changeType: 'added',
      action: 'add',
      sourceOrigin: 'Baseline',
      sourceSha: f.sha,
      sizeBytes: f.sizeBytes,
    })),
    file_manifest: manifest,
    merged_from: [],
    audit_log: [
      {
        at: nowIso,
        actorName: 'System',
        action: 'baseline_captured',
        note: `Initial live baseline captured (${manifest.length} tracked files). Zero user data altered.`,
      },
    ],
    executed_at: nowIso,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const {data, error} = await admin
    .from('site_update_history')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    return ensureBaselineInMemory();
  }
  const created = mapDbRow(data as Record<string, unknown>);
  await admin.from('site_live_state').upsert({
    id: 'primary',
    active_history_id: created.id,
    version_label: created.versionLabel,
    config: created.configSnapshot,
    activated_by_owner_id: null,
    activated_by_owner_name: 'System Baseline',
    activated_at: nowIso,
    updated_at: nowIso,
  });
  return created;
}

async function insertHistoryRecord(record: SiteUpdateRecord): Promise<SiteUpdateRecord> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    memoryHistory.unshift(record);
    return record;
  }

  const {data, error} = await admin
    .from('site_update_history')
    .insert({
      id: UUID_REGEX.test(record.id) ? record.id : undefined,
      version_label: record.versionLabel,
      title: record.title,
      summary: record.summary,
      event_type: record.eventType,
      status: record.status,
      is_live: record.isLive,
      owner_id: UUID_REGEX.test(record.ownerId) ? record.ownerId : null,
      owner_name: record.ownerName,
      owner_avatar_url: record.ownerAvatarUrl || null,
      config_snapshot: record.configSnapshot,
      files_changed: record.filesChanged,
      file_manifest: record.fileManifest,
      merged_from: record.mergedFrom,
      github_meta: record.githubMeta ?? null,
      schedule_meta: record.scheduleMeta ?? null,
      audit_log: record.auditLog,
      scheduled_for_utc: record.scheduledForUtc ?? null,
      executed_at: record.executedAt ?? null,
      cancelled_at: record.cancelledAt ?? null,
      cancelled_by_owner_id:
        record.cancelledByOwnerId && UUID_REGEX.test(record.cancelledByOwnerId)
          ? record.cancelledByOwnerId
          : null,
      cancelled_by_owner_name: record.cancelledByOwnerName ?? null,
      cancel_reason: record.cancelReason ?? null,
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    })
    .select('*')
    .single();

  if (error || !data) {
    if (isMissingUpdatesTableError(error)) {
      memoryHistory.unshift(record);
      return record;
    }
    throw new Error('Failed to save update history entry.');
  }
  return mapDbRow(data as Record<string, unknown>);
}

async function updateHistoryRecord(
  id: string,
  patch: Partial<SiteUpdateRecord>
): Promise<SiteUpdateRecord | null> {
  const admin = getSupabaseAdmin();
  const memIdx = memoryHistory.findIndex((r) => r.id === id);
  if (memIdx !== -1) {
    memoryHistory[memIdx] = {...memoryHistory[memIdx], ...patch, updatedAt: new Date().toISOString()};
  }

  if (!admin || !UUID_REGEX.test(id)) {
    return memIdx !== -1 ? memoryHistory[memIdx] : null;
  }

  const dbPatch: Record<string, unknown> = {updated_at: new Date().toISOString()};
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.isLive !== undefined) dbPatch.is_live = patch.isLive;
  if (patch.executedAt !== undefined) dbPatch.executed_at = patch.executedAt;
  if (patch.cancelledAt !== undefined) dbPatch.cancelled_at = patch.cancelledAt;
  if (patch.cancelledByOwnerId !== undefined) {
    dbPatch.cancelled_by_owner_id = UUID_REGEX.test(patch.cancelledByOwnerId)
      ? patch.cancelledByOwnerId
      : null;
  }
  if (patch.cancelledByOwnerName !== undefined) {
    dbPatch.cancelled_by_owner_name = patch.cancelledByOwnerName;
  }
  if (patch.cancelReason !== undefined) dbPatch.cancel_reason = patch.cancelReason;
  if (patch.auditLog !== undefined) dbPatch.audit_log = patch.auditLog;
  if (patch.githubMeta !== undefined) dbPatch.github_meta = patch.githubMeta;
  if (patch.filesChanged !== undefined) dbPatch.files_changed = patch.filesChanged;

  const {data, error} = await admin
    .from('site_update_history')
    .update(dbPatch)
    .eq('id', id)
    .select('*')
    .maybeSingle();

  if (error) {
    if (isMissingUpdatesTableError(error) && memIdx !== -1) {
      return memoryHistory[memIdx];
    }
    throw new Error('Failed to update history record.');
  }
  return data ? mapDbRow(data as Record<string, unknown>) : memIdx !== -1 ? memoryHistory[memIdx] : null;
}

async function getCurrentLiveState(): Promise<LiveStateRecord> {
  const cached = globalStore.__siteLiveStateCache;
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  const admin = getSupabaseAdmin();
  if (!admin) {
    const baseline = ensureBaselineInMemory();
    const state =
      globalStore.__siteLiveStateMemory ?? {
        activeHistoryId: baseline.id,
        versionLabel: baseline.versionLabel,
        config: baseline.configSnapshot,
        activatedByOwnerId: baseline.ownerId,
        activatedByOwnerName: baseline.ownerName,
        activatedAt: baseline.createdAt,
      };
    globalStore.__siteLiveStateCache = {value: state, expiresAt: Date.now() + LIVE_STATE_CACHE_TTL_MS};
    return state;
  }

  const {data, error} = await admin
    .from('site_live_state')
    .select('*')
    .eq('id', 'primary')
    .maybeSingle();

  if (error || !data) {
    const baseline =
      isMissingUpdatesTableError(error)
        ? ensureBaselineInMemory()
        : (await fetchAllHistory({includeManifest: false, limit: 1}))[0];
    const fallbackState = {
      activeHistoryId: baseline.id,
      versionLabel: baseline.versionLabel,
      config: baseline.configSnapshot,
      activatedByOwnerId: baseline.ownerId,
      activatedByOwnerName: baseline.ownerName,
      activatedAt: baseline.executedAt || baseline.createdAt,
    };
    globalStore.__siteLiveStateCache = {value: fallbackState, expiresAt: Date.now() + LIVE_STATE_CACHE_TTL_MS};
    return fallbackState;
  }

  const versionLabel = String(data.version_label ?? 'v1.0.0');
  const resolved: LiveStateRecord = {
    activeHistoryId: String(data.active_history_id ?? ''),
    versionLabel,
    config: sanitizeSiteConfig(data.config, versionLabel),
    activatedByOwnerId: String(data.activated_by_owner_id ?? ''),
    activatedByOwnerName: String(data.activated_by_owner_name ?? 'Owner'),
    activatedAt: String(data.activated_at ?? new Date().toISOString()),
  };
  globalStore.__siteLiveStateCache = {value: resolved, expiresAt: Date.now() + LIVE_STATE_CACHE_TTL_MS};
  return resolved;
}

async function activateLiveConfig(input: {
  historyId: string;
  config: SiteLiveConfig;
  ownerId: string;
  ownerName: string;
}): Promise<LiveStateRecord> {
  const nowIso = new Date().toISOString();
  const nextLive: LiveStateRecord = {
    activeHistoryId: input.historyId,
    versionLabel: input.config.versionLabel,
    config: input.config,
    activatedByOwnerId: input.ownerId,
    activatedByOwnerName: input.ownerName,
    activatedAt: nowIso,
  };
  globalStore.__siteLiveStateMemory = nextLive;

  for (const r of memoryHistory) {
    if (r.id === input.historyId) {
      r.isLive = true;
      r.status = 'live';
      r.executedAt = r.executedAt || nowIso;
    } else if (r.isLive) {
      r.isLive = false;
      r.status = 'applied';
    }
  }

  const admin = getSupabaseAdmin();
  if (admin && UUID_REGEX.test(input.historyId)) {
    const {error: clearErr} = await admin
      .from('site_update_history')
      .update({is_live: false, status: 'applied', updated_at: nowIso})
      .eq('is_live', true)
      .neq('id', input.historyId);

    if (!clearErr) {
      await admin
        .from('site_update_history')
        .update({is_live: true, status: 'live', executed_at: nowIso, updated_at: nowIso})
        .eq('id', input.historyId);

      await admin.from('site_live_state').upsert({
        id: 'primary',
        active_history_id: input.historyId,
        version_label: input.config.versionLabel,
        config: input.config,
        activated_by_owner_id: UUID_REGEX.test(input.ownerId) ? input.ownerId : null,
        activated_by_owner_name: input.ownerName,
        activated_at: nowIso,
        updated_at: nowIso,
      });
    }
  }
  globalStore.__siteLiveStateMemory = nextLive;
  globalStore.__siteLiveStateCache = {value: nextLive, expiresAt: Date.now() + LIVE_STATE_CACHE_TTL_MS};
  broadcastLiveEvent('site_live');
  return nextLive;
}

async function executeScheduledEntry(entry: SiteUpdateRecord): Promise<void> {
  const nowIso = new Date().toISOString();
  const updatedAudit: SiteAuditEntry[] = [
    ...entry.auditLog,
    {
      at: nowIso,
      actorName: 'Scheduler',
      action: 'scheduled_executed',
      note: `Automatically went live on schedule (${entry.scheduleMeta?.formattedTarget || entry.scheduledForUtc}). Zero user data removed.`,
    },
  ];

  // If this scheduled entry carried pending GitHub combine instructions inside summary/audit, mark executed
  await updateHistoryRecord(entry.id, {
    status: 'live',
    isLive: true,
    executedAt: nowIso,
    auditLog: updatedAudit,
  });

  await activateLiveConfig({
    historyId: entry.id,
    config: entry.configSnapshot,
    ownerId: entry.ownerId,
    ownerName: `${entry.ownerName} (Scheduled)`,
  });
}

async function processDueSchedules(): Promise<boolean> {
  try {
    const admin = getSupabaseAdmin();
    const nowIso = new Date().toISOString();
    let due: SiteUpdateRecord[] = [];
    if (!admin) {
      const nowMs = Date.now();
      due = memoryHistory
        .filter(
          (r) =>
            r.status === 'scheduled' &&
            r.scheduledForUtc &&
            new Date(r.scheduledForUtc).getTime() <= nowMs
        )
        .sort((a, b) => (a.scheduledForUtc ?? '').localeCompare(b.scheduledForUtc ?? ''));
    } else {
      const {data, error} = await admin
        .from('site_update_history')
        .select(HISTORY_LIST_COLUMNS)
        .eq('status', 'scheduled')
        .lte('scheduled_for_utc', nowIso)
        .order('scheduled_for_utc', {ascending: true})
        .limit(10);
      if (error || !data || data.length === 0) return false;
      due = (data as unknown as Record<string, unknown>[]).map((r) => mapDbRow(r));
    }

    for (const entry of due) {
      await executeScheduledEntry(entry);
    }
    return due.length > 0;
  } catch {
    return false;
  }
}

export function startSiteUpdateScheduler(): void {
  if (globalStore.__siteUpdateSchedulerStarted) return;
  globalStore.__siteUpdateSchedulerStarted = true;
  setInterval(() => {
    void processDueSchedules();
  }, 15_000);
}

function buildScheduleMetaFromBody(raw: unknown): {
  meta: SiteScheduleMeta | null;
  error?: string;
} {
  if (!raw || typeof raw !== 'object') {
    return {meta: null, error: 'Schedule details are required.'};
  }
  const obj = raw as Record<string, unknown>;
  const year = Number(obj.year);
  const month = Number(obj.month);
  const day = Number(obj.day);
  const hour = Number(obj.hour);
  const minute = Number(obj.minute);
  const timezone = String(obj.timezone ?? 'Asia/Karachi').trim() || 'Asia/Karachi';

  const utcDate = zonedDateTimeToUtc({year, month, day, hour, minute, timezone});
  if (!utcDate) {
    return {meta: null, error: 'Invalid date, time, or timezone.'};
  }
  if (utcDate.getTime() <= Date.now() + 5_000) {
    return {meta: null, error: 'Scheduled time must be in the future.'};
  }

  return {
    meta: {
      year,
      month,
      day,
      hour,
      minute,
      timezone,
      scheduledForUtc: utcDate.toISOString(),
      formattedTarget: formatInTimeZone(utcDate, timezone),
    },
  };
}

export function createSiteUpdatesRouter(): Router {
  const router = Router();

  // Public read-only live config so all connected browsers reflect the active release immediately
  router.get('/live', async (_req, res) => {
    try {
      await processDueSchedules();
      const live = await getCurrentLiveState();
      res.json({live});
    } catch {
      res.json({
        live: {
          activeHistoryId: 'fallback',
          versionLabel: DEFAULT_SITE_LIVE_CONFIG.versionLabel,
          config: DEFAULT_SITE_LIVE_CONFIG,
          activatedByOwnerId: 'system',
          activatedByOwnerName: 'System',
          activatedAt: new Date().toISOString(),
        },
      });
    }
  });

  // GET /api/site-updates/history — Owner/Manager, fast metadata-only history + live state + pending lives + access list
  router.get('/history', async (req, res) => {
    const viewer = await resolveOwnerViewer(req, res);
    if (!viewer) return;

    try {
      const admin = getSupabaseAdmin();
      await processDueSchedules();
      const [history, live, owners] = await Promise.all([
        fetchAllHistory({includeManifest: false, limit: 100}),
        getCurrentLiveState(),
        listOwnersWithUpdatesAccess(admin),
      ]);
      const pendingLives = history
        .filter((r) => r.status === 'scheduled')
        .sort((a, b) => (a.scheduledForUtc ?? '').localeCompare(b.scheduledForUtc ?? ''));

      res.json({
        live,
        history,
        pendingLives,
        owners,
        callerAccess: {
          isPrimaryOwner: viewer.isPrimaryOwner,
          canManageUpdates: viewer.canManageUpdates,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load Updates history.',
      });
    }
  });

  // POST /api/site-updates/access — any Owner with Updates access can manage owner permissions
  router.post('/access', async (req, res) => {
    const viewer = await resolveOwnerViewer(req, res);
    if (!viewer) return;
    if (!viewer.canManageUpdates) {
      res.status(403).json({
        error: 'Only Owners with Updates access can change who has Updates access.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const targetOwnerId = String(body.targetOwnerId ?? '').trim();
    const allowed = Boolean(body.allowed);
    if (!targetOwnerId) {
      res.status(400).json({error: 'Target owner ID is required.'});
      return;
    }

    const admin = getSupabaseAdmin();
    const result = await setOwnerUpdatesAccess({
      admin,
      targetOwnerId,
      allowed,
      grantedByEmail: viewer.email,
    });
    if (!result.ok) {
      res.status(result.status ?? 400).json({
        error: result.error || 'Could not update owner access.',
      });
      return;
    }

    const owners = await listOwnersWithUpdatesAccess(admin);
    broadcastLiveEvent('site_live');
    res.json({owners});
  });

  // POST /api/site-updates/snapshots — capture a new website version snapshot (optionally Go Live now)
  router.post('/snapshots', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const title = String(body.title ?? '').trim().slice(0, 120);
    if (!title) {
      res.status(400).json({error: 'Enter a title for this website update.'});
      return;
    }

    const summary = String(body.summary ?? '').trim().slice(0, 600);
    const goLiveNow = body.goLiveNow !== false;

    try {
      const existing = await fetchAllHistory();
      const currentLive = await getCurrentLiveState();
      const versionLabel = resolveVersionLabel(body.versionLabel, existing);

      const nextConfig = sanitizeSiteConfig(
        {...currentLive.config, ...(body.config && typeof body.config === 'object' ? body.config : {}), versionLabel},
        versionLabel
      );

      const manifest = collectWorkspaceManifest();
      const prevRecord = existing.find((r) => r.id === currentLive.activeHistoryId) ?? existing[0];
      const fileDiffs = prevRecord ? diffManifests(prevRecord.fileManifest, manifest, 'Current Workspace') : [];
      const configDiffs = diffConfigChanges(currentLive.config, nextConfig);
      const filesChanged = [...configDiffs, ...fileDiffs];
      const nowIso = new Date().toISOString();

      const created = await insertHistoryRecord({
        id: crypto.randomUUID(),
        versionLabel,
        title,
        summary:
          summary ||
          `Captured snapshot ${versionLabel} with ${filesChanged.length} changed item(s).`,
        eventType: 'snapshot',
        status: goLiveNow ? 'live' : 'archived',
        isLive: goLiveNow,
        ownerId: owner.id,
        ownerName: owner.fullName,
        ownerAvatarUrl: owner.avatarUrl,
        configSnapshot: nextConfig,
        filesChanged,
        fileManifest: manifest,
        mergedFrom: [],
        auditLog: [
          {
            at: nowIso,
            actorName: owner.fullName,
            action: goLiveNow ? 'snapshot_live' : 'snapshot_saved',
            note: goLiveNow
              ? `Created ${versionLabel} and switched live immediately. All user data preserved.`
              : `Saved ${versionLabel} to immutable history.`,
          },
        ],
        executedAt: goLiveNow ? nowIso : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const live = goLiveNow
        ? await activateLiveConfig({
            historyId: created.id,
            config: nextConfig,
            ownerId: owner.id,
            ownerName: owner.fullName,
          })
        : currentLive;

      res.status(201).json({record: created, live});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to create snapshot.',
      });
    }
  });

  // POST /api/site-updates/go-live — make any historical release go live without deleting user data
  router.post('/go-live', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    const historyId = String((req.body as {historyId?: string})?.historyId ?? '').trim();
    const note = String((req.body as {note?: string})?.note ?? '').trim().slice(0, 300);
    const customVersionRaw = (req.body as {versionLabel?: string})?.versionLabel;
    if (!historyId) {
      res.status(400).json({error: 'Select a history entry to make live.'});
      return;
    }

    try {
      const history = await fetchAllHistory();
      const target = history.find((r) => r.id === historyId);
      if (!target) {
        res.status(404).json({error: 'Selected history entry was not found.'});
        return;
      }

      const currentLive = await getCurrentLiveState();
      const prevRecord = history.find((r) => r.id === currentLive.activeHistoryId);
      const nowIso = new Date().toISOString();
      const versionLabel = resolveVersionLabel(customVersionRaw, history);

      const restoredConfig = sanitizeSiteConfig(
        {...target.configSnapshot, versionLabel},
        versionLabel
      );
      const fileDiffs = prevRecord
        ? diffManifests(prevRecord.fileManifest, target.fileManifest, target.versionLabel)
        : [];
      const configDiffs = diffConfigChanges(currentLive.config, restoredConfig);

      const rollbackRecord = await insertHistoryRecord({
        id: crypto.randomUUID(),
        versionLabel,
        title: `Go Live: ${target.title}`,
        summary:
          note ||
          `Restored live website features from ${target.versionLabel} (${target.title}). All user data remained untouched.`,
        eventType: 'rollback',
        status: 'live',
        isLive: true,
        ownerId: owner.id,
        ownerName: owner.fullName,
        ownerAvatarUrl: owner.avatarUrl,
        configSnapshot: restoredConfig,
        filesChanged: [...configDiffs, ...fileDiffs],
        fileManifest: target.fileManifest,
        mergedFrom: [
          {
            id: target.id,
            versionLabel: target.versionLabel,
            title: target.title,
          },
        ],
        githubMeta: target.githubMeta,
        auditLog: [
          {
            at: nowIso,
            actorName: owner.fullName,
            action: 'go_live',
            note: `Switched live site from ${currentLive.versionLabel} to features of ${target.versionLabel} with zero user data loss.`,
          },
        ],
        executedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const live = await activateLiveConfig({
        historyId: rollbackRecord.id,
        config: restoredConfig,
        ownerId: owner.id,
        ownerName: owner.fullName,
      });

      res.status(201).json({record: rollbackRecord, live});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to switch live release.',
      });
    }
  });

  // POST /api/site-updates/merge — merge two immutable histories with customizable feature & file selections
  router.post('/merge', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const baseId = String(body.baseHistoryId ?? '').trim();
    const incomingId = String(body.incomingHistoryId ?? '').trim();
    const title = String(body.title ?? '').trim().slice(0, 120);
    const summary = String(body.summary ?? '').trim().slice(0, 600);
    const mode = body.mode === 'schedule' ? 'schedule' : body.mode === 'draft' ? 'draft' : 'live';
    const fileChoices =
      body.fileChoices && typeof body.fileChoices === 'object'
        ? (body.fileChoices as Record<string, 'base' | 'incoming' | 'skip'>)
        : {};
    const featureChoices =
      body.featureChoices && typeof body.featureChoices === 'object'
        ? (body.featureChoices as Record<string, 'base' | 'incoming'>)
        : {};

    if (!baseId || !incomingId || baseId === incomingId) {
      res.status(400).json({error: 'Select two different histories to merge.'});
      return;
    }

    let scheduleMeta: SiteScheduleMeta | undefined;
    if (mode === 'schedule') {
      const parsed = buildScheduleMetaFromBody(body.schedule);
      if (!parsed.meta) {
        res.status(400).json({error: parsed.error || 'Invalid schedule.'});
        return;
      }
      scheduleMeta = parsed.meta;
    }

    try {
      const history = await fetchAllHistory();
      const base = history.find((r) => r.id === baseId);
      const incoming = history.find((r) => r.id === incomingId);
      if (!base || !incoming) {
        res.status(404).json({error: 'One or both selected histories were not found.'});
        return;
      }

      const versionLabel = resolveVersionLabel(body.versionLabel, history);
      const mergedFeatures = {...base.configSnapshot.features};
      for (const key of Object.keys(mergedFeatures) as (keyof SiteLiveConfig['features'])[]) {
        const pick = featureChoices[key];
        if (pick === 'incoming') {
          mergedFeatures[key] = incoming.configSnapshot.features[key];
        } else if (pick === 'base') {
          mergedFeatures[key] = base.configSnapshot.features[key];
        }
      }

      const mergedConfig = sanitizeSiteConfig(
        {
          ...base.configSnapshot,
          ...(body.overrideConfig && typeof body.overrideConfig === 'object'
            ? body.overrideConfig
            : {}),
          versionLabel,
          features: mergedFeatures,
        },
        versionLabel
      );

      // Merge file manifests per owner selection
      const baseFiles = new Map(base.fileManifest.map((f) => [f.path, f]));
      const incFiles = new Map(incoming.fileManifest.map((f) => [f.path, f]));
      const allPaths = Array.from(new Set([...baseFiles.keys(), ...incFiles.keys()])).sort();

      const mergedManifest: SiteFileManifestEntry[] = [];
      const filesChanged: SiteFileChangeEntry[] = diffConfigChanges(
        base.configSnapshot,
        mergedConfig
      );

      for (const filePath of allPaths) {
        const b = baseFiles.get(filePath);
        const inc = incFiles.get(filePath);
        const pick = fileChoices[filePath] ?? (inc && (!b || b.sha !== inc.sha) ? 'incoming' : 'base');

        if (pick === 'skip') continue;

        if (pick === 'incoming' && inc) {
          mergedManifest.push(inc);
          if (!b) {
            filesChanged.push({
              path: filePath,
              changeType: 'added',
              action: 'add',
              sourceOrigin: incoming.versionLabel,
              sourceSha: inc.sha,
              sizeBytes: inc.sizeBytes,
            });
          } else if (b.sha !== inc.sha) {
            filesChanged.push({
              path: filePath,
              changeType: 'modified',
              action: 'replace',
              sourceOrigin: incoming.versionLabel,
              sourceSha: inc.sha,
              targetSha: b.sha,
              sizeBytes: inc.sizeBytes,
            });
          }
        } else if (b) {
          mergedManifest.push(b);
          if (inc && b.sha !== inc.sha) {
            filesChanged.push({
              path: filePath,
              changeType: 'modified',
              action: 'keep',
              sourceOrigin: base.versionLabel,
              sourceSha: b.sha,
              targetSha: inc.sha,
              sizeBytes: b.sizeBytes,
            });
          }
        }
      }

      const nowIso = new Date().toISOString();
      const status: SiteUpdateStatus =
        mode === 'live' ? 'live' : mode === 'schedule' ? 'scheduled' : 'archived';

      const created = await insertHistoryRecord({
        id: crypto.randomUUID(),
        versionLabel,
        title: title || `Merged ${base.versionLabel} + ${incoming.versionLabel}`,
        summary:
          summary ||
          `Combined ${base.versionLabel} (${base.title}) and ${incoming.versionLabel} (${incoming.title}) preserving all user data.`,
        eventType: 'merge',
        status,
        isLive: mode === 'live',
        ownerId: owner.id,
        ownerName: owner.fullName,
        ownerAvatarUrl: owner.avatarUrl,
        configSnapshot: mergedConfig,
        filesChanged,
        fileManifest: mergedManifest,
        mergedFrom: [
          {id: base.id, versionLabel: base.versionLabel, title: base.title},
          {id: incoming.id, versionLabel: incoming.versionLabel, title: incoming.title},
        ],
        scheduleMeta,
        scheduledForUtc: scheduleMeta?.scheduledForUtc,
        executedAt: mode === 'live' ? nowIso : undefined,
        auditLog: [
          {
            at: nowIso,
            actorName: owner.fullName,
            action: mode === 'schedule' ? 'merge_scheduled' : mode === 'live' ? 'merge_live' : 'merge_saved',
            note:
              mode === 'schedule'
                ? `Merge scheduled for ${scheduleMeta?.formattedTarget}. Both source histories remain permanently archived.`
                : `Merged ${base.versionLabel} and ${incoming.versionLabel} (${filesChanged.length} items tracked). Zero user data removed.`,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const live =
        mode === 'live'
          ? await activateLiveConfig({
              historyId: created.id,
              config: mergedConfig,
              ownerId: owner.id,
              ownerName: owner.fullName,
            })
          : await getCurrentLiveState();

      res.status(201).json({record: created, live});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to merge histories.',
      });
    }
  });

  // POST /api/site-updates/schedule — schedule an existing history entry to Go Live at exact date/time/timezone
  router.post('/schedule', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const historyId = String(body.historyId ?? '').trim();
    const note = String(body.note ?? '').trim().slice(0, 300);
    if (!historyId) {
      res.status(400).json({error: 'Select a history entry to schedule.'});
      return;
    }

    const parsedSchedule = buildScheduleMetaFromBody(body.schedule);
    if (!parsedSchedule.meta) {
      res.status(400).json({error: parsedSchedule.error || 'Invalid schedule.'});
      return;
    }

    try {
      const history = await fetchAllHistory();
      const target = history.find((r) => r.id === historyId);
      if (!target) {
        res.status(404).json({error: 'Target history entry not found.'});
        return;
      }

      const nowIso = new Date().toISOString();
      const versionLabel = resolveVersionLabel(body.versionLabel, history);
      const created = await insertHistoryRecord({
        id: crypto.randomUUID(),
        versionLabel,
        title: `Scheduled: ${target.title}`,
        summary:
          note ||
          `Scheduled Go Live of ${target.versionLabel} (${target.title}) for ${parsedSchedule.meta.formattedTarget}.`,
        eventType: 'scheduled_live',
        status: 'scheduled',
        isLive: false,
        ownerId: owner.id,
        ownerName: owner.fullName,
        ownerAvatarUrl: owner.avatarUrl,
        configSnapshot: sanitizeSiteConfig({...target.configSnapshot, versionLabel}, versionLabel),
        filesChanged: target.filesChanged,
        fileManifest: target.fileManifest,
        mergedFrom: [
          {id: target.id, versionLabel: target.versionLabel, title: target.title},
        ],
        githubMeta: target.githubMeta,
        scheduleMeta: parsedSchedule.meta,
        scheduledForUtc: parsedSchedule.meta.scheduledForUtc,
        auditLog: [
          {
            at: nowIso,
            actorName: owner.fullName,
            action: 'scheduled',
            note: `Scheduled for ${parsedSchedule.meta.formattedTarget} (${parsedSchedule.meta.timezone}). User data will remain intact.`,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      res.status(201).json({record: created});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to schedule update.',
      });
    }
  });

  // POST /api/site-updates/schedules/:id/cancel — cancels pending live WITHOUT deleting history!
  router.post('/schedules/:id/cancel', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    const id = String(req.params.id ?? '').trim();
    const reason = String((req.body as {reason?: string})?.reason ?? '').trim().slice(0, 300);

    try {
      const history = await fetchAllHistory();
      const target = history.find((r) => r.id === id);
      if (!target) {
        res.status(404).json({error: 'Scheduled live entry not found.'});
        return;
      }
      if (target.status !== 'scheduled') {
        res.status(400).json({error: 'Only pending scheduled lives can be cancelled.'});
        return;
      }

      const nowIso = new Date().toISOString();
      const nextAudit: SiteAuditEntry[] = [
        ...target.auditLog,
        {
          at: nowIso,
          actorName: owner.fullName,
          action: 'schedule_cancelled',
          note: reason
            ? `Pending live cancelled by ${owner.fullName}: ${reason}. History entry permanently retained.`
            : `Pending live cancelled by ${owner.fullName}. History entry permanently retained.`,
        },
      ];

      const updated = await updateHistoryRecord(id, {
        status: 'cancelled',
        isLive: false,
        cancelledAt: nowIso,
        cancelledByOwnerId: owner.id,
        cancelledByOwnerName: owner.fullName,
        cancelReason: reason || 'Cancelled by owner',
        auditLog: nextAudit,
      });

      res.json({record: updated});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to cancel pending live.',
      });
    }
  });

  // POST /api/site-updates/github-combine — executes customizable file replace across GitHub accounts & logs permanent history
  router.post('/github-combine', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const sourceAccountId = String(body.sourceAccountId ?? '');
    const sourceRepo = String(body.sourceRepo ?? '');
    const sourceBranch = String(body.sourceBranch ?? 'main');
    const targetAccountId = String(body.targetAccountId ?? '');
    const targetRepo = String(body.targetRepo ?? '');
    const targetBranch = String(body.targetBranch ?? 'main');
    const commitMessage = String(body.commitMessage ?? '').trim().slice(0, 240);
    const title = String(body.title ?? '').trim().slice(0, 120);
    const goLiveAfter = body.goLiveAfter !== false;
    const rawOps = Array.isArray(body.operations) ? body.operations : [];

    const operations = rawOps
      .filter((o): o is {path: string; action: 'add' | 'replace' | 'keep' | 'remove' | 'skip'} =>
        Boolean(o && typeof o === 'object' && typeof (o as {path?: unknown}).path === 'string')
      )
      .map((o) => ({
        path: String(o.path),
        action:
          o.action === 'add' || o.action === 'replace' || o.action === 'remove' || o.action === 'keep'
            ? o.action
            : ('skip' as const),
      }));

    try {
      const result = await executeGitHubRepoCombine({
        ownerId: owner.id,
        sourceAccountId,
        sourceRepo,
        sourceBranch,
        targetAccountId,
        targetRepo,
        targetBranch,
        commitMessage,
        operations,
      });

      const history = await fetchAllHistory();
      const currentLive = await getCurrentLiveState();
      const versionLabel = resolveVersionLabel(body.versionLabel, history);
      const nowIso = new Date().toISOString();

      const nextConfig = sanitizeSiteConfig(
        {...currentLive.config, versionLabel},
        versionLabel
      );

      const created = await insertHistoryRecord({
        id: crypto.randomUUID(),
        versionLabel,
        title:
          title ||
          `GitHub Combine: ${result.githubMeta.sourceRepo} → ${result.githubMeta.targetRepo}`,
        summary: `Combined ${result.filesChanged.length} selected file(s) from ${result.githubMeta.sourceAccountLogin}/${result.githubMeta.sourceRepo}@${result.githubMeta.sourceBranch} into ${result.githubMeta.targetAccountLogin}/${result.githubMeta.targetRepo}@${result.githubMeta.targetBranch}.`,
        eventType: 'github_combine',
        status: goLiveAfter ? 'live' : 'applied',
        isLive: goLiveAfter,
        ownerId: owner.id,
        ownerName: owner.fullName,
        ownerAvatarUrl: owner.avatarUrl,
        configSnapshot: nextConfig,
        filesChanged: result.filesChanged,
        fileManifest: collectWorkspaceManifest(),
        mergedFrom: [],
        githubMeta: result.githubMeta,
        auditLog: [
          {
            at: nowIso,
            actorName: owner.fullName,
            action: 'github_combine',
            note: `Committed ${result.filesChanged.length} file change(s) to ${result.githubMeta.targetAccountLogin}/${result.githubMeta.targetRepo}@${result.githubMeta.targetBranch} (commit ${result.githubMeta.resultCommitSha}).`,
          },
        ],
        executedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const live = goLiveAfter
        ? await activateLiveConfig({
            historyId: created.id,
            config: nextConfig,
            ownerId: owner.id,
            ownerName: owner.fullName,
          })
        : currentLive;

      res.status(201).json({record: created, live, githubMeta: result.githubMeta});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to combine GitHub repositories.',
      });
    }
  });

  // GET /api/site-updates/custom-html/:pageId — serves active live HTML publicly (for non-owner takeover)
  // or historical HTML strictly to authenticated Owners for preview.
  router.get('/custom-html/:pageId', async (req, res) => {
    const pageId = String(req.params.pageId ?? '').trim();
    if (!UUID_REGEX.test(pageId)) {
      res.status(400).json({error: 'Invalid HTML page identifier.'});
      return;
    }

    try {
      await processDueSchedules();
      const live = await getCurrentLiveState();
      const isCurrentlyActive =
        Boolean(live.config.customHtml?.enabled) && live.config.customHtml?.pageId === pageId;

      if (!isCurrentlyActive) {
        const admin = getSupabaseAdmin();
        if (admin) {
          const user = await verifyBearerUser(req.headers.authorization);
          if (!user) {
            res.status(403).json({error: 'This HTML page is not currently live.'});
            return;
          }
          const {data: profile} = await admin
            .from('profiles')
            .select('is_owner, is_manager, is_admin')
            .eq('id', user.id)
            .maybeSingle();
          if (
            !profile?.is_owner &&
            !profile?.is_manager &&
            !profile?.is_admin &&
            !isOfficialOwnerEmail(user.email)
          ) {
            res.status(403).json({error: 'Only Owners, Managers, or Admins can preview staged or archived HTML pages.'});
            return;
          }
        }
      }

      const page = await getCustomHtmlPageById(pageId);
      if (!page) {
        res.status(404).json({error: 'Uploaded HTML page was not found.'});
        return;
      }

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Cache-Control',
        isCurrentlyActive ? 'public, max-age=60, stale-while-revalidate=300' : 'private, no-store'
      );
      res.json({
        id: page.id,
        fileName: page.fileName,
        sizeBytes: page.sizeBytes,
        sha256: page.sha256,
        htmlContent: page.htmlContent,
        uploadedAt: page.createdAt,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load custom HTML page.',
      });
    }
  });

  // POST /api/site-updates/custom-html — upload a local .html file override for non-owner users only
  router.post('/custom-html', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawFileName = String(body.fileName ?? '').trim();
    const safeFileName = sanitizeHtmlFileName(rawFileName);
    if (!safeFileName || !/\.html$/i.test(safeFileName)) {
      res.status(400).json({error: 'Only .html files are allowed.'});
      return;
    }

    const htmlContent = typeof body.htmlContent === 'string' ? body.htmlContent : '';
    if (!htmlContent.trim()) {
      res.status(400).json({error: 'The uploaded .html file is empty.'});
      return;
    }
    if (htmlContent.includes('\0')) {
      res.status(400).json({error: 'Binary or invalid HTML file rejected.'});
      return;
    }

    const byteLength = Buffer.byteLength(htmlContent, 'utf8');
    if (byteLength > MAX_CUSTOM_HTML_BYTES) {
      res.status(400).json({error: 'HTML file exceeds the 2 MB maximum size.'});
      return;
    }

    const title = String(body.displayName ?? body.title ?? '').trim().slice(0, 120);
    const summary = String(body.description ?? body.summary ?? '').trim().slice(0, 600);
    const mode =
      body.mode === 'schedule'
        ? 'schedule'
        : body.mode === 'draft'
          ? 'draft'
          : body.mode === 'live'
            ? 'live'
            : 'stage';

    let scheduleMeta: SiteScheduleMeta | undefined;
    if (mode === 'schedule') {
      const parsed = buildScheduleMetaFromBody(body.schedule);
      if (!parsed.meta) {
        res.status(400).json({error: parsed.error || 'Invalid schedule.'});
        return;
      }
      scheduleMeta = parsed.meta;
    }

    try {
      const stored = await saveCustomHtmlPage({
        fileName: safeFileName,
        htmlContent,
        ownerId: owner.id,
        ownerName: owner.fullName,
      });

      const [existing, currentLive] = await Promise.all([
        fetchAllHistory({includeManifest: false, limit: 20}),
        getCurrentLiveState(),
      ]);
      const versionLabel = resolveVersionLabel(body.versionLabel, existing);
      const nowIso = new Date().toISOString();

      const isEnabledLive = mode === 'live';
      const isStaged = mode === 'stage' || mode === 'schedule';

      const prevItems = Array.isArray(currentLive.config.customHtmlItems)
        ? currentLive.config.customHtmlItems
        : currentLive.config.customHtml
          ? [currentLive.config.customHtml]
          : [];

      const newEntry = {
        enabled: isEnabledLive,
        staged: isStaged,
        pageId: stored.id,
        fileName: stored.fileName,
        displayName: title || stored.fileName.replace(/\.html$/i, ''),
        description: summary || undefined,
        sizeBytes: stored.sizeBytes,
        sha256: stored.sha256,
        uploadedAt: stored.createdAt,
        updatedAt: nowIso,
        scheduledForUtc: scheduleMeta?.scheduledForUtc,
        scheduleMeta: scheduleMeta ?? null,
      };

      const nextItems = [
        newEntry,
        ...prevItems
          .filter((it) => it.pageId !== stored.id)
          .map((it) =>
            isEnabledLive ? {...it, enabled: false, staged: true} : it
          ),
      ];

      const nextActiveLive = isEnabledLive
        ? newEntry
        : currentLive.config.customHtml?.enabled
          ? currentLive.config.customHtml
          : null;

      const nextConfig = sanitizeSiteConfig(
        {
          ...currentLive.config,
          versionLabel,
          customHtml: nextActiveLive,
          customHtmlItems: nextItems,
        },
        versionLabel
      );

      const status: SiteUpdateStatus =
        mode === 'live'
          ? 'live'
          : mode === 'schedule'
            ? 'scheduled'
            : 'archived';

      const scheduledLiveConfig =
        mode === 'schedule'
          ? sanitizeSiteConfig(
              {
                ...nextConfig,
                customHtml: {
                  ...newEntry,
                  enabled: true,
                  staged: false,
                },
                customHtmlItems: nextItems.map((it) =>
                  it.pageId === stored.id
                    ? {...it, enabled: true, staged: false}
                    : {...it, enabled: false, staged: true}
                ),
              },
              versionLabel
            )
          : nextConfig;

      const created = await insertHistoryRecord({
        id: crypto.randomUUID(),
        versionLabel,
        title: title || stored.fileName,
        summary:
          summary ||
          (isStaged
            ? `Uploaded ${stored.fileName} (${Math.max(1, Math.round(stored.sizeBytes / 1024))} KB). Hidden from users until you press Go Live.`
            : `Uploaded ${stored.fileName} (${Math.max(1, Math.round(stored.sizeBytes / 1024))} KB). Live for all users without Owner/Manager access.`),
        eventType: 'custom_html',
        status,
        isLive: isEnabledLive,
        ownerId: owner.id,
        ownerName: owner.fullName,
        ownerAvatarUrl: owner.avatarUrl,
        configSnapshot: scheduledLiveConfig,
        filesChanged: [
          {
            path: `custom-html/${stored.fileName}`,
            changeType: 'added',
            action: 'replace',
            sourceOrigin: 'Local .html Upload',
            sourceSha: stored.sha256.slice(0, 12),
            sizeBytes: stored.sizeBytes,
          },
        ],
        fileManifest: [],
        mergedFrom: [],
        scheduleMeta,
        scheduledForUtc: scheduleMeta?.scheduledForUtc,
        executedAt: isEnabledLive ? nowIso : undefined,
        auditLog: [
          {
            at: nowIso,
            actorName: owner.fullName,
            action:
              mode === 'live'
                ? 'custom_html_live'
                : mode === 'stage'
                  ? 'custom_html_staged'
                  : mode === 'schedule'
                    ? 'custom_html_scheduled'
                    : 'custom_html_uploaded',
            note:
              mode === 'live'
                ? `Uploaded ${stored.fileName} and switched live immediately.`
                : mode === 'stage'
                  ? `Uploaded and staged ${stored.fileName}. Waiting for Go Live.`
                  : mode === 'schedule'
                    ? `Scheduled ${stored.fileName} to go live at ${scheduleMeta?.formattedTarget}.`
                    : `Saved ${stored.fileName} to history.`,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const live =
        isEnabledLive || isStaged
          ? await activateLiveConfig({
              historyId: created.id,
              config: nextConfig,
              ownerId: owner.id,
              ownerName: owner.fullName,
            })
          : currentLive;

      invalidateLiveStateCache();
      res.status(201).json({record: created, live});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to upload custom HTML file.',
      });
    }
  });

  // PATCH /api/site-updates/custom-html/:pageId — edit name, description, file name (.html), content, or schedule
  router.patch('/custom-html/:pageId', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    const pageId = String(req.params.pageId ?? '').trim();
    if (!UUID_REGEX.test(pageId)) {
      res.status(400).json({error: 'Invalid HTML page identifier.'});
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    try {
      const [existing, currentLive, stored] = await Promise.all([
        fetchAllHistory({includeManifest: false, limit: 20}),
        getCurrentLiveState(),
        getCustomHtmlPageById(pageId),
      ]);
      const prevItems = Array.isArray(currentLive.config.customHtmlItems)
        ? currentLive.config.customHtmlItems
        : currentLive.config.customHtml
          ? [currentLive.config.customHtml]
          : [];
      const targetCfg =
        prevItems.find((it) => it.pageId === pageId) ??
        (currentLive.config.customHtml?.pageId === pageId
          ? currentLive.config.customHtml
          : null);
      if (!targetCfg && !stored) {
        res.status(404).json({error: 'Uploaded HTML page was not found.'});
        return;
      }

      const rawFileName =
        typeof body.fileName === 'string' && body.fileName.trim()
          ? body.fileName.trim()
          : targetCfg?.fileName || stored?.fileName || 'page.html';
      const safeFileName = sanitizeHtmlFileName(rawFileName);
      if (!safeFileName || !/\.html$/i.test(safeFileName)) {
        res.status(400).json({error: 'File name must end with .html.'});
        return;
      }

      const displayName =
        typeof body.displayName === 'string'
          ? body.displayName.trim().slice(0, 120)
          : targetCfg?.displayName || safeFileName.replace(/\.html$/i, '');
      const description =
        typeof body.description === 'string'
          ? body.description.trim().slice(0, 600)
          : targetCfg?.description || '';

      let targetPageId = pageId;
      let sizeBytes = targetCfg?.sizeBytes ?? stored?.sizeBytes ?? 0;
      let sha256 = targetCfg?.sha256 ?? stored?.sha256 ?? '';
      let uploadedAt = targetCfg?.uploadedAt ?? stored?.createdAt ?? new Date().toISOString();

      if (typeof body.htmlContent === 'string' && body.htmlContent.trim()) {
        const htmlContent = body.htmlContent;
        if (htmlContent.includes('\0')) {
          res.status(400).json({error: 'Binary or invalid HTML file rejected.'});
          return;
        }
        const byteLength = Buffer.byteLength(htmlContent, 'utf8');
        if (byteLength > MAX_CUSTOM_HTML_BYTES) {
          res.status(400).json({error: 'HTML file exceeds the 2 MB maximum size.'});
          return;
        }
        const replaced = await saveCustomHtmlPage({
          fileName: safeFileName,
          htmlContent,
          ownerId: owner.id,
          ownerName: owner.fullName,
        });
        targetPageId = replaced.id;
        sizeBytes = replaced.sizeBytes;
        sha256 = replaced.sha256;
        uploadedAt = replaced.createdAt;
      }

      let scheduleMeta: SiteScheduleMeta | null = targetCfg?.scheduleMeta ?? null;
      if (body.clearSchedule === true) {
        scheduleMeta = null;
      } else if (body.schedule !== undefined && body.schedule !== null) {
        const parsed = buildScheduleMetaFromBody(body.schedule);
        if (!parsed.meta) {
          res.status(400).json({error: parsed.error || 'Invalid schedule.'});
          return;
        }
        scheduleMeta = parsed.meta;
      }

      const nowIso = new Date().toISOString();
      const versionLabel = resolveVersionLabel(body.versionLabel, existing);
      const isEnabled = Boolean(targetCfg?.enabled);

      const updatedEntry = {
        enabled: isEnabled,
        staged: !isEnabled,
        pageId: targetPageId,
        fileName: safeFileName,
        displayName: displayName || safeFileName.replace(/\.html$/i, ''),
        description: description || undefined,
        sizeBytes,
        sha256,
        uploadedAt,
        updatedAt: nowIso,
        scheduledForUtc: isEnabled ? undefined : scheduleMeta?.scheduledForUtc,
        scheduleMeta: isEnabled ? null : scheduleMeta,
      };

      const nextItems = prevItems.some((it) => it.pageId === pageId)
        ? prevItems.map((it) => (it.pageId === pageId ? updatedEntry : it))
        : [updatedEntry, ...prevItems];

      const nextActiveLive = isEnabled
        ? updatedEntry
        : currentLive.config.customHtml?.enabled
          ? currentLive.config.customHtml
          : null;

      const nextConfig = sanitizeSiteConfig(
        {
          ...currentLive.config,
          versionLabel,
          customHtml: nextActiveLive,
          customHtmlItems: nextItems,
        },
        versionLabel
      );

      const hasSchedule = !isEnabled && Boolean(scheduleMeta);
      const scheduledSnapshot = hasSchedule
        ? sanitizeSiteConfig(
            {
              ...nextConfig,
              customHtml: {
                ...updatedEntry,
                enabled: true,
                staged: false,
              },
              customHtmlItems: nextItems.map((it) =>
                it.pageId === targetPageId
                  ? {...it, enabled: true, staged: false}
                  : {...it, enabled: false, staged: true}
              ),
            },
            versionLabel
          )
        : nextConfig;

      // Cancel any previous pending scheduled custom HTML records if replacing/clearing schedule for this page
      if (body.clearSchedule === true || (body.schedule !== undefined && body.schedule !== null)) {
        const admin = getSupabaseAdmin();
        if (admin) {
          const {data: scheduledRows} = await admin
            .from('site_update_history')
            .select('id, config_snapshot')
            .eq('status', 'scheduled')
            .eq('event_type', 'custom_html');
          const idsToCancel = ((scheduledRows ?? []) as {id: string; config_snapshot?: {customHtml?: {pageId?: string}}}[])
            .filter(
              (row) =>
                row.config_snapshot?.customHtml?.pageId === pageId ||
                row.config_snapshot?.customHtml?.pageId === targetPageId
            )
            .map((row) => row.id);
          if (idsToCancel.length > 0) {
            await admin
              .from('site_update_history')
              .update({
                status: 'cancelled',
                is_live: false,
                cancelled_at: nowIso,
                cancelled_by_owner_id: UUID_REGEX.test(owner.id) ? owner.id : null,
                cancelled_by_owner_name: owner.fullName,
                cancel_reason: body.clearSchedule ? 'Schedule removed' : 'Schedule updated',
                updated_at: nowIso,
              })
              .in('id', idsToCancel);
          }
        } else {
          for (const rec of memoryHistory) {
            if (
              rec.status === 'scheduled' &&
              rec.eventType === 'custom_html' &&
              (rec.configSnapshot.customHtml?.pageId === pageId ||
                rec.configSnapshot.customHtml?.pageId === targetPageId)
            ) {
              rec.status = 'cancelled';
              rec.cancelledAt = nowIso;
              rec.cancelledByOwnerName = owner.fullName;
            }
          }
        }
      }

      const created = await insertHistoryRecord({
        id: crypto.randomUUID(),
        versionLabel,
        title: displayName || safeFileName,
        summary:
          description ||
          (hasSchedule
            ? `Updated ${safeFileName} and scheduled go-live for ${scheduleMeta?.formattedTarget}.`
            : `Updated metadata for ${safeFileName}.`),
        eventType: 'custom_html',
        status: isEnabled ? 'live' : hasSchedule ? 'scheduled' : 'archived',
        isLive: isEnabled,
        ownerId: owner.id,
        ownerName: owner.fullName,
        ownerAvatarUrl: owner.avatarUrl,
        configSnapshot: scheduledSnapshot,
        filesChanged: [
          {
            path: `custom-html/${safeFileName}`,
            changeType: 'modified',
            action: 'replace',
            sourceOrigin: hasSchedule ? 'Scheduled Edit' : 'Updated Metadata',
            sourceSha: sha256.slice(0, 12),
            sizeBytes,
          },
        ],
        fileManifest: [],
        mergedFrom: [],
        scheduleMeta: hasSchedule ? scheduleMeta ?? undefined : undefined,
        scheduledForUtc: hasSchedule ? scheduleMeta?.scheduledForUtc : undefined,
        auditLog: [
          {
            at: nowIso,
            actorName: owner.fullName,
            action: hasSchedule ? 'custom_html_scheduled' : 'custom_html_edited',
            note: hasSchedule
              ? `Edited ${safeFileName} and scheduled to go live at ${scheduleMeta?.formattedTarget}.`
              : `Edited details for ${safeFileName}.`,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const live = await activateLiveConfig({
        historyId: created.id,
        config: nextConfig,
        ownerId: owner.id,
        ownerName: owner.fullName,
      });

      invalidateLiveStateCache();
      res.json({record: created, live});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to update custom HTML page.',
      });
    }
  });

  // POST /api/site-updates/custom-html/go-live — activate the chosen .html file across all pages for non-owners/non-managers
  router.post('/custom-html/go-live', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    try {
      const [existing, currentLive] = await Promise.all([
        fetchAllHistory({includeManifest: false, limit: 20}),
        getCurrentLiveState(),
      ]);
      const prevItems = Array.isArray(currentLive.config.customHtmlItems)
        ? currentLive.config.customHtmlItems
        : currentLive.config.customHtml
          ? [currentLive.config.customHtml]
          : [];
      const body = (req.body ?? {}) as {pageId?: string; versionLabel?: string};
      const targetPageId = String(
        body.pageId ?? prevItems[0]?.pageId ?? currentLive.config.customHtml?.pageId ?? ''
      ).trim();

      if (!targetPageId) {
        res.status(400).json({error: 'No uploaded .html file is ready to go live.'});
        return;
      }

      const stored = await getCustomHtmlPageById(targetPageId);
      if (!stored) {
        res.status(404).json({error: 'Uploaded .html file was not found.'});
        return;
      }

      const targetCfg = prevItems.find((it) => it.pageId === stored.id) ?? null;
      const versionLabel = resolveVersionLabel(body.versionLabel, existing);
      const nowIso = new Date().toISOString();
      const fileName = targetCfg?.fileName || stored.fileName;
      const displayName = targetCfg?.displayName || fileName.replace(/\.html$/i, '');

      const liveEntry = {
        enabled: true,
        staged: false,
        pageId: stored.id,
        fileName,
        displayName,
        description: targetCfg?.description,
        sizeBytes: stored.sizeBytes,
        sha256: stored.sha256,
        uploadedAt: stored.createdAt,
        updatedAt: nowIso,
        scheduledForUtc: undefined,
        scheduleMeta: null,
      };

      const nextItems = prevItems.some((it) => it.pageId === stored.id)
        ? prevItems.map((it) =>
            it.pageId === stored.id
              ? liveEntry
              : {...it, enabled: false, staged: true}
          )
        : [liveEntry, ...prevItems.map((it) => ({...it, enabled: false, staged: true}))];

      const nextConfig = sanitizeSiteConfig(
        {
          ...currentLive.config,
          versionLabel,
          customHtml: liveEntry,
          customHtmlItems: nextItems,
        },
        versionLabel
      );

      const created = await insertHistoryRecord({
        id: crypto.randomUUID(),
        versionLabel,
        title: displayName || `Live: ${fileName}`,
        summary:
          targetCfg?.description ||
          `Switched ${fileName} live on every page for regular users and visitors. Owners and Managers keep full access.`,
        eventType: 'custom_html',
        status: 'live',
        isLive: true,
        ownerId: owner.id,
        ownerName: owner.fullName,
        ownerAvatarUrl: owner.avatarUrl,
        configSnapshot: nextConfig,
        filesChanged: [
          {
            path: `custom-html/${fileName}`,
            changeType: 'modified',
            action: 'replace',
            sourceOrigin: 'Go Live .html',
            sourceSha: stored.sha256.slice(0, 12),
            sizeBytes: stored.sizeBytes,
          },
        ],
        fileManifest: [],
        mergedFrom: [],
        auditLog: [
          {
            at: nowIso,
            actorName: owner.fullName,
            action: 'custom_html_live',
            note: `Activated ${fileName} across every page for non-owner/non-manager users.`,
          },
        ],
        executedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const live = await activateLiveConfig({
        historyId: created.id,
        config: nextConfig,
        ownerId: owner.id,
        ownerName: owner.fullName,
      });

      invalidateLiveStateCache();
      res.status(201).json({record: created, live});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to activate custom HTML override.',
      });
    }
  });

  // POST /api/site-updates/custom-html/stop — stop live page and keep it in library as ready/stopped
  router.post('/custom-html/stop', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    try {
      const [existing, currentLive] = await Promise.all([
        fetchAllHistory({includeManifest: false, limit: 20}),
        getCurrentLiveState(),
      ]);
      const prevItems = Array.isArray(currentLive.config.customHtmlItems)
        ? currentLive.config.customHtmlItems
        : currentLive.config.customHtml
          ? [currentLive.config.customHtml]
          : [];
      const body = (req.body ?? {}) as {pageId?: string; versionLabel?: string};
      const targetPageId = String(
        body.pageId ?? currentLive.config.customHtml?.pageId ?? ''
      ).trim();
      const targetCfg =
        prevItems.find((it) => it.pageId === targetPageId) ??
        currentLive.config.customHtml;
      if (!targetCfg?.pageId) {
        res.status(400).json({error: 'No live custom HTML page to stop.'});
        return;
      }

      const versionLabel = resolveVersionLabel(body.versionLabel, existing);
      const nowIso = new Date().toISOString();

      const nextItems = prevItems.map((it) =>
        it.pageId === targetCfg.pageId
          ? {
              ...it,
              enabled: false,
              staged: true,
              updatedAt: nowIso,
              scheduledForUtc: undefined,
              scheduleMeta: null,
            }
          : it
      );

      const nextActiveLive =
        currentLive.config.customHtml?.pageId === targetCfg.pageId
          ? null
          : currentLive.config.customHtml?.enabled
            ? currentLive.config.customHtml
            : null;

      const nextConfig = sanitizeSiteConfig(
        {
          ...currentLive.config,
          versionLabel,
          customHtml: nextActiveLive,
          customHtmlItems: nextItems,
        },
        versionLabel
      );

      const created = await insertHistoryRecord({
        id: crypto.randomUUID(),
        versionLabel,
        title: `Stopped: ${targetCfg.displayName || targetCfg.fileName}`,
        summary: `Stopped live display of ${targetCfg.fileName}. Normal Kevord site restored for all users; file kept ready to go live again.`,
        eventType: 'custom_html_disabled',
        status: 'applied',
        isLive: false,
        ownerId: owner.id,
        ownerName: owner.fullName,
        ownerAvatarUrl: owner.avatarUrl,
        configSnapshot: nextConfig,
        filesChanged: [
          {
            path: `custom-html/${targetCfg.fileName}`,
            changeType: 'modified',
            action: 'keep',
            sourceOrigin: 'Stopped Live',
          },
        ],
        fileManifest: [],
        mergedFrom: [],
        auditLog: [
          {
            at: nowIso,
            actorName: owner.fullName,
            action: 'custom_html_stopped',
            note: `Stopped ${targetCfg.fileName}; standard Kevord website restored for all users.`,
          },
        ],
        executedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const live = await activateLiveConfig({
        historyId: created.id,
        config: nextConfig,
        ownerId: owner.id,
        ownerName: owner.fullName,
      });

      invalidateLiveStateCache();
      res.status(200).json({record: created, live});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to stop live HTML page.',
      });
    }
  });

  // POST /api/site-updates/custom-html/disable — remove one custom HTML page from library (and disable live if it was live)
  router.post('/custom-html/disable', async (req, res) => {
    const owner = await resolveUpdatesManager(req, res);
    if (!owner) return;

    try {
      const [existing, currentLive] = await Promise.all([
        fetchAllHistory({includeManifest: false, limit: 20}),
        getCurrentLiveState(),
      ]);
      const prevItems = Array.isArray(currentLive.config.customHtmlItems)
        ? currentLive.config.customHtmlItems
        : currentLive.config.customHtml
          ? [currentLive.config.customHtml]
          : [];
      const body = (req.body ?? {}) as {pageId?: string; versionLabel?: string};
      const targetPageId = String(
        body.pageId ?? currentLive.config.customHtml?.pageId ?? ''
      ).trim();
      const targetCfg = prevItems.find((it) => it.pageId === targetPageId) ?? null;
      const previousFile =
        targetCfg?.fileName || currentLive.config.customHtml?.fileName || 'custom.html';
      const versionLabel = resolveVersionLabel(body.versionLabel, existing);
      const nowIso = new Date().toISOString();

      const nextItems = targetPageId
        ? prevItems.filter((it) => it.pageId !== targetPageId)
        : [];
      const nextActiveLive =
        targetPageId && currentLive.config.customHtml?.pageId !== targetPageId
          ? currentLive.config.customHtml?.enabled
            ? currentLive.config.customHtml
            : null
          : null;

      const nextConfig = sanitizeSiteConfig(
        {
          ...currentLive.config,
          versionLabel,
          customHtml: nextActiveLive,
          customHtmlItems: nextItems,
        },
        versionLabel
      );

      const created = await insertHistoryRecord({
        id: crypto.randomUUID(),
        versionLabel,
        title: `Removed: ${previousFile}`,
        summary: `Removed ${previousFile} from Updates library.`,
        eventType: 'custom_html_disabled',
        status: nextActiveLive ? 'applied' : 'live',
        isLive: !nextActiveLive,
        ownerId: owner.id,
        ownerName: owner.fullName,
        ownerAvatarUrl: owner.avatarUrl,
        configSnapshot: nextConfig,
        filesChanged: [
          {
            path: `custom-html/${previousFile}`,
            changeType: 'modified',
            action: 'remove',
            sourceOrigin: 'Removed Override',
          },
        ],
        fileManifest: [],
        mergedFrom: [],
        auditLog: [
          {
            at: nowIso,
            actorName: owner.fullName,
            action: 'custom_html_disabled',
            note: `Removed ${previousFile} from Updates.`,
          },
        ],
        executedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const live = await activateLiveConfig({
        historyId: created.id,
        config: nextConfig,
        ownerId: owner.id,
        ownerName: owner.fullName,
      });

      invalidateLiveStateCache();
      res.status(201).json({record: created, live});
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to remove custom HTML override.',
      });
    }
  });

  // Intentionally NO DELETE route — history is strictly immutable.

  return router;
}
