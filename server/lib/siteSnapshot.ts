import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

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
  scheduleMeta?: SiteScheduleMeta | null;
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

export interface SiteFileManifestEntry {
  path: string;
  sha: string;
  sizeBytes: number;
}

export interface SiteFileChangeEntry {
  path: string;
  changeType: 'added' | 'modified' | 'deleted' | 'unchanged';
  action: 'add' | 'replace' | 'keep' | 'remove' | 'skip';
  sourceOrigin?: string;
  sourceSha?: string;
  targetSha?: string;
  sizeBytes?: number;
  diffPreview?: string;
}

export interface SiteAuditEntry {
  at: string;
  actorName: string;
  action: string;
  note: string;
}

export interface SiteMergedFromEntry {
  id: string;
  versionLabel: string;
  title: string;
}

export interface SiteGitHubMeta {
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

export interface SiteScheduleMeta {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  timezone: string;
  scheduledForUtc: string;
  formattedTarget: string;
}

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

export function sanitizeSiteConfig(raw: unknown, fallbackVersion = 'v1.0.0'): SiteLiveConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const featuresRaw =
    input.features && typeof input.features === 'object'
      ? (input.features as Record<string, unknown>)
      : {};
  const toneRaw = String(input.liveBannerTone ?? 'violet');
  const liveBannerTone: SiteLiveConfig['liveBannerTone'] =
    toneRaw === 'info' || toneRaw === 'amber' || toneRaw === 'green' ? toneRaw : 'violet';

  const rawHtml =
    input.customHtml && typeof input.customHtml === 'object'
      ? (input.customHtml as Record<string, unknown>)
      : null;
  const parsedPageId = rawHtml ? String(rawHtml.pageId ?? '').trim() : '';
  const rawSched =
    rawHtml?.scheduleMeta && typeof rawHtml.scheduleMeta === 'object'
      ? (rawHtml.scheduleMeta as SiteScheduleMeta)
      : null;
  const customHtml: SiteCustomHtmlConfig | null =
    rawHtml && parsedPageId
      ? {
          enabled: Boolean(rawHtml.enabled),
          staged: rawHtml.enabled ? false : Boolean(rawHtml.staged ?? true),
          pageId: parsedPageId.slice(0, 80),
          fileName: String(rawHtml.fileName ?? 'page.html').trim().slice(0, 140),
          displayName:
            typeof rawHtml.displayName === 'string' && rawHtml.displayName.trim()
              ? rawHtml.displayName.trim().slice(0, 120)
              : undefined,
          description:
            typeof rawHtml.description === 'string' && rawHtml.description.trim()
              ? rawHtml.description.trim().slice(0, 600)
              : undefined,
          sizeBytes: Math.max(0, Math.min(2 * 1024 * 1024, Number(rawHtml.sizeBytes) || 0)),
          sha256: String(rawHtml.sha256 ?? '').trim().slice(0, 64),
          uploadedAt: String(rawHtml.uploadedAt ?? new Date().toISOString()).slice(0, 40),
          updatedAt:
            typeof rawHtml.updatedAt === 'string' && rawHtml.updatedAt.trim()
              ? rawHtml.updatedAt.trim().slice(0, 40)
              : undefined,
          scheduledForUtc:
            typeof rawHtml.scheduledForUtc === 'string' && rawHtml.scheduledForUtc.trim()
              ? rawHtml.scheduledForUtc.trim().slice(0, 40)
              : rawSched?.scheduledForUtc,
          scheduleMeta: rawSched,
        }
      : null;

  const sanitizeHtmlItem = (item: unknown): SiteCustomHtmlConfig | null => {
    if (!item || typeof item !== 'object') return null;
    const rawItem = item as Record<string, unknown>;
    const pid = String(rawItem.pageId ?? '').trim();
    if (!pid) return null;
    const sched =
      rawItem.scheduleMeta && typeof rawItem.scheduleMeta === 'object'
        ? (rawItem.scheduleMeta as SiteScheduleMeta)
        : null;
    return {
      enabled: Boolean(rawItem.enabled),
      staged: rawItem.enabled ? false : Boolean(rawItem.staged ?? true),
      pageId: pid.slice(0, 80),
      fileName: String(rawItem.fileName ?? 'page.html').trim().slice(0, 140),
      displayName:
        typeof rawItem.displayName === 'string' && rawItem.displayName.trim()
          ? rawItem.displayName.trim().slice(0, 120)
          : undefined,
      description:
        typeof rawItem.description === 'string' && rawItem.description.trim()
          ? rawItem.description.trim().slice(0, 600)
          : undefined,
      sizeBytes: Math.max(0, Math.min(2 * 1024 * 1024, Number(rawItem.sizeBytes) || 0)),
      sha256: String(rawItem.sha256 ?? '').trim().slice(0, 64),
      uploadedAt: String(rawItem.uploadedAt ?? new Date().toISOString()).slice(0, 40),
      updatedAt:
        typeof rawItem.updatedAt === 'string' && rawItem.updatedAt.trim()
          ? rawItem.updatedAt.trim().slice(0, 40)
          : undefined,
      scheduledForUtc:
        typeof rawItem.scheduledForUtc === 'string' && rawItem.scheduledForUtc.trim()
          ? rawItem.scheduledForUtc.trim().slice(0, 40)
          : sched?.scheduledForUtc,
      scheduleMeta: sched,
    };
  };

  const rawItems = Array.isArray(input.customHtmlItems)
    ? input.customHtmlItems
        .map((it) => sanitizeHtmlItem(it))
        .filter((it): it is SiteCustomHtmlConfig => Boolean(it))
    : [];

  const dedupedItems: SiteCustomHtmlConfig[] = [];
  const seenPageIds = new Set<string>();
  for (const it of rawItems) {
    if (seenPageIds.has(it.pageId)) continue;
    seenPageIds.add(it.pageId);
    dedupedItems.push(it);
  }
  if (customHtml && !seenPageIds.has(customHtml.pageId)) {
    dedupedItems.unshift(customHtml);
  }

  return {
    versionLabel:
      typeof input.versionLabel === 'string' && input.versionLabel.trim()
        ? input.versionLabel.trim().slice(0, 40)
        : fallbackVersion,
    features: {
      homeFeed: featuresRaw.homeFeed !== false,
      communities: featuresRaw.communities !== false,
      courses: featuresRaw.courses !== false,
      opportunities: featuresRaw.opportunities !== false,
      supporters: featuresRaw.supporters !== false,
      passportRequests: featuresRaw.passportRequests !== false,
    },
    liveBannerEnabled: Boolean(input.liveBannerEnabled),
    liveBannerText:
      typeof input.liveBannerText === 'string' ? input.liveBannerText.trim().slice(0, 280) : '',
    liveBannerTone,
    readOnlyMode: Boolean(input.readOnlyMode),
    maintenanceNote:
      typeof input.maintenanceNote === 'string' ? input.maintenanceNote.trim().slice(0, 280) : '',
    customHtml,
    customHtmlItems: dedupedItems,
  };
}

const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.aistudio',
  'public',
]);

const ALLOWED_EXTS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.css',
  '.html',
  '.json',
  '.sql',
  '.md',
]);

const MAX_MANIFEST_FILES = 350;

export function collectWorkspaceManifest(rootDir = process.cwd()): SiteFileManifestEntry[] {
  const baseDir = path.resolve(rootDir);
  const results: SiteFileManifestEntry[] = [];

  function walk(currentDir: string) {
    if (results.length >= MAX_MANIFEST_FILES) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentDir, {withFileTypes: true});
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= MAX_MANIFEST_FILES) return;
      if (entry.name.startsWith('.env')) continue; // Never inspect or record secret files
      if (IGNORED_DIRS.has(entry.name)) continue;

      const resolved = path.resolve(currentDir, entry.name);
      if (!resolved.startsWith(baseDir + path.sep)) continue;

      if (entry.isDirectory()) {
        walk(resolved);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!ALLOWED_EXTS.has(ext)) continue;
        try {
          const buf = fs.readFileSync(resolved);
          const relPath = path.relative(baseDir, resolved).replace(/\\/g, '/');
          results.push({
            path: relPath,
            sha: crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12),
            sizeBytes: buf.byteLength,
          });
        } catch {
          // Skip unreadable files
        }
      }
    }
  }

  walk(baseDir);
  results.sort((a, b) => a.path.localeCompare(b.path));
  return results;
}

export function diffManifests(
  base: SiteFileManifestEntry[],
  incoming: SiteFileManifestEntry[],
  originLabel = 'Snapshot'
): SiteFileChangeEntry[] {
  const baseMap = new Map(base.map((f) => [f.path, f]));
  const incomingMap = new Map(incoming.map((f) => [f.path, f]));
  const allPaths = Array.from(new Set([...baseMap.keys(), ...incomingMap.keys()])).sort();

  const changes: SiteFileChangeEntry[] = [];
  for (const filePath of allPaths) {
    const a = baseMap.get(filePath);
    const b = incomingMap.get(filePath);
    if (!a && b) {
      changes.push({
        path: filePath,
        changeType: 'added',
        action: 'add',
        sourceOrigin: originLabel,
        sourceSha: b.sha,
        sizeBytes: b.sizeBytes,
      });
    } else if (a && !b) {
      changes.push({
        path: filePath,
        changeType: 'deleted',
        action: 'keep',
        targetSha: a.sha,
        sizeBytes: a.sizeBytes,
      });
    } else if (a && b && a.sha !== b.sha) {
      changes.push({
        path: filePath,
        changeType: 'modified',
        action: 'replace',
        sourceOrigin: originLabel,
        sourceSha: b.sha,
        targetSha: a.sha,
        sizeBytes: b.sizeBytes,
      });
    }
  }
  return changes;
}

export function diffConfigChanges(
  base: SiteLiveConfig,
  incoming: SiteLiveConfig
): SiteFileChangeEntry[] {
  const changes: SiteFileChangeEntry[] = [];
  const featureKeys = Object.keys(base.features) as (keyof SiteLiveConfig['features'])[];
  for (const key of featureKeys) {
    if (base.features[key] !== incoming.features[key]) {
      changes.push({
        path: `config/features.${key}`,
        changeType: 'modified',
        action: 'replace',
        diffPreview: `- ${key}: ${base.features[key]}\n+ ${key}: ${incoming.features[key]}`,
      });
    }
  }
  if (
    base.liveBannerEnabled !== incoming.liveBannerEnabled ||
    base.liveBannerText !== incoming.liveBannerText ||
    base.liveBannerTone !== incoming.liveBannerTone
  ) {
    changes.push({
      path: 'config/liveBanner',
      changeType: 'modified',
      action: 'replace',
      diffPreview: `- enabled=${base.liveBannerEnabled}, tone=${base.liveBannerTone}, text="${base.liveBannerText}"\n+ enabled=${incoming.liveBannerEnabled}, tone=${incoming.liveBannerTone}, text="${incoming.liveBannerText}"`,
    });
  }
  if (
    base.readOnlyMode !== incoming.readOnlyMode ||
    base.maintenanceNote !== incoming.maintenanceNote
  ) {
    changes.push({
      path: 'config/readOnlyMode',
      changeType: 'modified',
      action: 'replace',
      diffPreview: `- readOnly=${base.readOnlyMode}, note="${base.maintenanceNote}"\n+ readOnly=${incoming.readOnlyMode}, note="${incoming.maintenanceNote}"`,
    });
  }
  const baseHtml = base.customHtml ?? null;
  const incHtml = incoming.customHtml ?? null;
  if (
    Boolean(baseHtml?.enabled) !== Boolean(incHtml?.enabled) ||
    (baseHtml?.pageId ?? '') !== (incHtml?.pageId ?? '')
  ) {
    changes.push({
      path: `custom-html/${incHtml?.fileName || baseHtml?.fileName || 'override.html'}`,
      changeType: incHtml?.enabled && !baseHtml?.enabled ? 'added' : 'modified',
      action: incHtml?.enabled ? 'replace' : 'remove',
      sourceSha: incHtml?.sha256 ? incHtml.sha256.slice(0, 12) : undefined,
      targetSha: baseHtml?.sha256 ? baseHtml.sha256.slice(0, 12) : undefined,
      sizeBytes: incHtml?.sizeBytes,
      diffPreview: `- enabled=${Boolean(baseHtml?.enabled)}, file="${baseHtml?.fileName ?? 'none'}"\n+ enabled=${Boolean(incHtml?.enabled)}, file="${incHtml?.fileName ?? 'none'}"`,
    });
  }
  return changes;
}

export function buildUnifiedDiff(
  beforeText: string,
  afterText: string,
  maxLines = 220
): {diffText: string; addedLines: number; removedLines: number; truncated: boolean} {
  const aLines = beforeText.replace(/\r\n/g, '\n').split('\n');
  const bLines = afterText.replace(/\r\n/g, '\n').split('\n');

  let prefix = 0;
  while (prefix < aLines.length && prefix < bLines.length && aLines[prefix] === bLines[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < aLines.length - prefix &&
    suffix < bLines.length - prefix &&
    aLines[aLines.length - 1 - suffix] === bLines[bLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const midA = aLines.slice(prefix, aLines.length - suffix);
  const midB = bLines.slice(prefix, bLines.length - suffix);

  const output: string[] = [];
  let addedLines = 0;
  let removedLines = 0;

  if (prefix > 0) {
    const contextStart = Math.max(0, prefix - 2);
    output.push(`@@ -${contextStart + 1},${midA.length + (prefix - contextStart)} +${contextStart + 1},${midB.length + (prefix - contextStart)} @@`);
    for (let i = contextStart; i < prefix; i++) {
      output.push(` ${aLines[i]}`);
    }
  } else if (midA.length > 0 || midB.length > 0) {
    output.push(`@@ -1,${midA.length} +1,${midB.length} @@`);
  }

  // Use concise LCS when chunk is reasonably sized, otherwise direct block diff
  if (midA.length * midB.length <= 45_000) {
    const m = midA.length;
    const n = midB.length;
    const dp: Uint16Array[] = Array.from({length: m + 1}, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] =
          midA[i] === midB[j]
            ? dp[i + 1][j + 1] + 1
            : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        output.push(` ${midA[i]}`);
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        output.push(`-${midA[i]}`);
        removedLines += 1;
        i += 1;
      } else {
        output.push(`+${midB[j]}`);
        addedLines += 1;
        j += 1;
      }
    }
    while (i < m) {
      output.push(`-${midA[i]}`);
      removedLines += 1;
      i += 1;
    }
    while (j < n) {
      output.push(`+${midB[j]}`);
      addedLines += 1;
      j += 1;
    }
  } else {
    for (const line of midA) {
      output.push(`-${line}`);
      removedLines += 1;
    }
    for (const line of midB) {
      output.push(`+${line}`);
      addedLines += 1;
    }
  }

  const tailCount = Math.min(2, suffix);
  for (let i = 0; i < tailCount; i++) {
    output.push(` ${aLines[aLines.length - suffix + i]}`);
  }

  const truncated = output.length > maxLines;
  const finalLines = truncated
    ? [...output.slice(0, maxLines), `... (${output.length - maxLines} more lines truncated)`]
    : output;

  return {
    diffText: finalLines.join('\n') || '(No text changes)',
    addedLines,
    removedLines,
    truncated,
  };
}

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, {timeZone: tz});
    return true;
  } catch {
    return false;
  }
}

/**
 * Converts a wall-clock date/time in an IANA timezone into a UTC Date.
 */
export function zonedDateTimeToUtc(input: {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  timezone: string;
}): Date | null {
  const {year, month, day, hour, minute, timezone} = input;
  if (!isValidTimeZone(timezone)) return null;
  if (
    !Number.isInteger(year) || year < 2024 || year > 2100 ||
    !Number.isInteger(month) || month < 1 || month > 12 ||
    !Number.isInteger(day) || day < 1 || day > 31 ||
    !Number.isInteger(hour) || hour < 0 || hour > 23 ||
    !Number.isInteger(minute) || minute < 0 || minute > 59
  ) {
    return null;
  }

  // Validate calendar day (e.g. reject Feb 30)
  const checkDate = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  // Initial guess assumes UTC, then adjust using Intl formatter offset twice (handles DST transitions)
  let utcMs = checkDate.getTime();
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  for (let pass = 0; pass < 2; pass++) {
    const parts = fmt.formatToParts(new Date(utcMs));
    const map: Record<string, number> = {};
    for (const part of parts) {
      if (part.type !== 'literal') {
        map[part.type] = Number(part.value);
      }
    }
    const tzHour = map.hour === 24 ? 0 : map.hour;
    const asUtcMs = Date.UTC(
      map.year,
      map.month - 1,
      map.day,
      tzHour,
      map.minute,
      map.second || 0
    );
    const offsetMs = asUtcMs - utcMs;
    utcMs = checkDate.getTime() - offsetMs;
  }

  return new Date(utcMs);
}

export function formatInTimeZone(date: Date, timezone: string): string {
  const safeTz = isValidTimeZone(timezone) ? timezone : 'Asia/Karachi';
  return new Intl.DateTimeFormat('en-PK', {
    timeZone: safeTz,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  }).format(date);
}
