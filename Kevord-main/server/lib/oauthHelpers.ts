import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;

export interface PendingOAuthStateEntry {
  nonceHash: string;
  ownerId: string;
  ownerName: string;
  expiresAt: number;
}

interface SessionEntry {
  ownerId: string;
  ownerName: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __githubOAuthPendingStates?: Map<string, PendingOAuthStateEntry>;
  __githubOAuthSessions?: Map<string, SessionEntry>;
  __githubTokenCipherKey?: Buffer;
};

const pendingStates = (globalStore.__githubOAuthPendingStates ??= new Map());
const sessions = (globalStore.__githubOAuthSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

function getTokenEncryptionKey(): Buffer {
  const raw = (process.env['TOTP_ENCRYPTION_KEY'] ?? '').trim();
  if (raw) {
    return crypto.createHash('sha256').update(`kevord-gh:${raw}`).digest();
  }
  const serviceKey = (process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? '').trim();
  if (serviceKey) {
    return crypto.createHash('sha256').update(`kevord-gh:${serviceKey}`).digest();
  }
  if (!globalStore.__githubTokenCipherKey) {
    globalStore.__githubTokenCipherKey = crypto.randomBytes(32);
  }
  return globalStore.__githubTokenCipherKey;
}

export function encryptGitHubToken(plainToken: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getTokenEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plainToken, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decryptGitHubToken(payload: string): string | null {
  try {
    const [ivHex, tagHex, dataHex] = payload.split('.');
    if (!ivHex || !tagHex || !dataHex) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getTokenEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function getAppUrl(): string {
  const raw = (process.env['APP_URL'] || 'http://localhost:3000').trim();
  if (!raw || raw === 'MY_APP_URL') {
    return 'http://localhost:3000';
  }
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  return originHeader === getExpectedOrigin();
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(meta: {
  ownerId: string;
  ownerName: string;
}): {state: string; nonce: string} {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    ownerId: meta.ownerId,
    ownerName: meta.ownerName,
    expiresAt: now + STATE_TTL_MS,
  });
  return {state, nonce};
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): PendingOAuthStateEntry | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return null;
  }
  return entry;
}

export function saveOAuthSession(
  sessionId: string,
  ownerId: string,
  ownerName: string
): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, {
    ownerId,
    ownerName,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getOAuthSession(
  sessionId: string | undefined
): {ownerId: string; ownerName: string} | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return {ownerId: entry.ownerId, ownerName: entry.ownerName};
}

export function deleteOAuthSession(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export function renderOAuthCallbackHtml(
  success: boolean,
  options?: {errorMessage?: string; accountLogin?: string; accountAvatarUrl?: string}
): string {
  const payload = success
    ? {
        type: 'OAUTH_AUTH_SUCCESS',
        account: {
          login: options?.accountLogin ?? '',
          avatarUrl: options?.accountAvatarUrl ?? '',
        },
      }
    : {
        type: 'OAUTH_AUTH_ERROR',
        error: options?.errorMessage || 'Authentication failed',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'GitHub account connected. This window will close automatically.'
    : 'GitHub connection failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>GitHub OAuth Callback</title></head>
  <body style="font-family:Inter,system-ui,sans-serif;padding:24px;color:#1F2937;background:#F6F5FA;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
