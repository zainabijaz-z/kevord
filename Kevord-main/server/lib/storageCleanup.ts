import type {SupabaseClient} from '@supabase/supabase-js';

export const MEDIA_BUCKET = 'axion-media';

const STORAGE_URL_MARKERS = [
  `/storage/v1/object/public/${MEDIA_BUCKET}/`,
  `/storage/v1/object/sign/${MEDIA_BUCKET}/`,
  `/storage/v1/object/authenticated/${MEDIA_BUCKET}/`,
];

/**
 * Safely extracts the object path inside `axion-media` from a Supabase storage URL.
 * Returns null for external URLs, data URLs, or malformed/traversal paths.
 */
export function extractStoragePath(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:')) return null;

  let pathname = '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    pathname = parsed.pathname;
  } catch {
    return null;
  }

  for (const marker of STORAGE_URL_MARKERS) {
    const idx = pathname.indexOf(marker);
    if (idx !== -1) {
      const encodedPath = pathname.slice(idx + marker.length);
      let decoded = encodedPath;
      try {
        decoded = decodeURIComponent(encodedPath);
      } catch {
        return null;
      }
      const normalized = decoded.replace(/^\/+/, '');
      if (!normalized || normalized.includes('..') || normalized.includes('\\')) {
        return null;
      }
      return normalized;
    }
  }
  return null;
}

/**
 * Removes Supabase Storage objects referenced by the provided media URLs.
 * Best-effort so missing files or unconfigured buckets never block DB cleanup.
 */
export async function removeStorageFilesByUrls(
  admin: SupabaseClient,
  urls: Array<string | null | undefined>
): Promise<void> {
  const uniquePaths = Array.from(
    new Set(
      urls
        .map((url) => extractStoragePath(url))
        .filter((p): p is string => Boolean(p))
    )
  );
  if (uniquePaths.length === 0) return;

  // Supabase storage remove accepts arrays; batch by 100
  for (let i = 0; i < uniquePaths.length; i += 100) {
    const batch = uniquePaths.slice(i, i + 100);
    try {
      await admin.storage.from(MEDIA_BUCKET).remove(batch);
    } catch {
      // Best-effort cleanup
    }
  }
}

/**
 * Lists and removes all uploaded objects inside a user's folder (including nested subfolders).
 */
export async function removeUserStorageFolder(
  admin: SupabaseClient,
  userId: string
): Promise<void> {
  const folders = [
    userId,
    `${userId}/avatars`,
    `${userId}/banners`,
    `${userId}/posts`,
    `${userId}/communities`,
    `${userId}/courses`,
    `${userId}/cvs`,
  ];
  const pathsToRemove: string[] = [];

  for (const folder of folders) {
    try {
      const {data: items} = await admin.storage
        .from(MEDIA_BUCKET)
        .list(folder, {limit: 500});
      if (!items || items.length === 0) continue;
      for (const item of items) {
        if (!item.name || item.id === null) continue;
        pathsToRemove.push(`${folder}/${item.name}`);
      }
    } catch {
      // Continue scanning other subfolders
    }
  }

  if (pathsToRemove.length === 0) return;
  const uniquePaths = Array.from(new Set(pathsToRemove));
  for (let i = 0; i < uniquePaths.length; i += 100) {
    try {
      await admin.storage
        .from(MEDIA_BUCKET)
        .remove(uniquePaths.slice(i, i + 100));
    } catch {
      // Best-effort cleanup
    }
  }
}
