const ALLOWED_DATA_IMAGE_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
  'data:image/gif;base64,',
];

export const ALLOWED_BANNER_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
];

export const MAX_BANNER_FILE_BYTES = 3 * 1024 * 1024;

export function getSafeImageUrl(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  if (
    trimmed.startsWith('/') &&
    !trimmed.startsWith('//') &&
    !/[\s\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  if (ALLOWED_DATA_IMAGE_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return trimmed;
  }
  return undefined;
}
