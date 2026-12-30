export const MAX_MEETING_LINK_LENGTH = 300;

export interface MeetingLinkValidationResult {
  valid: boolean;
  value: string | null;
  error?: string;
}

/**
 * Validates and normalizes an optional Google Meet URL.
 * Allows empty strings (clears the link), auto-prefixes https:// for bare
 * meet.google.com hosts, and rejects non-HTTPS or non-Google-Meet URLs.
 */
export function normalizeGoogleMeetLink(raw: string): MeetingLinkValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {valid: true, value: null};
  }
  if (trimmed.length > MAX_MEETING_LINK_LENGTH) {
    return {
      valid: false,
      value: null,
      error: `Google Meet link must be ${MAX_MEETING_LINK_LENGTH} characters or fewer.`,
    };
  }

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      value: null,
      error: 'Enter a valid Google Meet link (e.g. https://meet.google.com/abc-defg-hij).',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    parsed.protocol !== 'https:' ||
    (hostname !== 'meet.google.com' && !hostname.endsWith('.meet.google.com'))
  ) {
    return {
      valid: false,
      value: null,
      error: 'Only HTTPS Google Meet links (https://meet.google.com/...) are allowed.',
    };
  }

  return {valid: true, value: parsed.toString()};
}
