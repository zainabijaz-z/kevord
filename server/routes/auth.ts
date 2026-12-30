import crypto from 'crypto';
import {Router, type Request, type Response} from 'express';
import {
  getSupabaseAdmin,
  verifyBearerUser,
  verifyUserPassword,
} from '../lib/supabaseAdmin.ts';
import {
  decryptSecret,
  encryptSecret,
  generateTotpEnrollment,
  verifyTotpCode,
} from '../lib/totp.ts';
import {cascadeDeleteUserAndData} from '../lib/accountCleanup.ts';
import {
  getMissingSmtpEnv,
  isSmtpConfigured,
  sendVerificationEmail,
  SIGNUP_CODE_EXPIRY_MINUTES,
} from '../lib/smtp.ts';
import {generateCountdownGif} from '../lib/countdownGif.ts';
import {
  claimActiveSession,
  isSessionActive,
  releaseActiveSession,
} from '../lib/activeSessions.ts';

interface PreviewTotpEntry {
  encryptedSecret: string;
  confirmed: boolean;
  lastVerifiedStep: number | null;
}

interface PasswordResetTokenEntry {
  userId: string;
  email: string;
  expiresAt: number;
}

const GMAIL_ADDRESS_REGEX =
  /^[a-z0-9](?:[a-z0-9.+_-]*[a-z0-9])?@gmail\.com$/i;
const EMAIL_COOLDOWN_MS = 60_000;
const IP_WINDOW_MS = 10 * 60_000;
const IP_MAX_REQUESTS = 15;
const RESET_TOKEN_TTL_MS = 10 * 60_000;
const RESET_TOTP_WINDOW_MS = 10 * 60_000;
const RESET_TOTP_MAX_FAILURES = 5;
const SIGNUP_CODE_TTL_MS = SIGNUP_CODE_EXPIRY_MINUTES * 60_000;
const SIGNUP_VERIFY_WINDOW_MS = 5 * 60_000;
const SIGNUP_VERIFY_MAX_FAILURES = 5;
const UNIFORM_2FA_RESET_MESSAGE =
  'Password reset is only available for accounts with 2FA enabled. Double-check your email and make sure two-factor authentication is turned on.';

// Ephemeral server-only stores for rate limiting, reset tokens, and pre-Supabase preview mode
const previewTotpStore = new Map<string, PreviewTotpEntry>();
const smtpEmailCooldowns = new Map<string, number>();
const smtpIpBuckets = new Map<string, {count: number; resetAt: number}>();
const passwordResetTokens = new Map<string, PasswordResetTokenEntry>();
const resetTotpFailures = new Map<string, {count: number; resetAt: number}>();
const signupVerifyFailures = new Map<string, {count: number; resetAt: number}>();
const EPHEMERAL_SIGNUP_TOKEN_SECRET = crypto.randomBytes(32).toString('hex');

interface SignupVerificationTokenPayload {
  uid: string;
  email: string;
  nonce: string;
  codeHash: string;
  exp: number;
}

function getSignupTokenSecret(): Buffer {
  const base =
    (process.env.TOTP_ENCRYPTION_KEY ?? '').trim() ||
    (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim() ||
    (process.env.SMTP_PASS ?? '').trim() ||
    EPHEMERAL_SIGNUP_TOKEN_SECRET;
  return crypto
    .createHash('sha256')
    .update(`kevord-signup-otp-v1:${base}`)
    .digest();
}

function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function hashSignupCode(nonce: string, code: string): string {
  return crypto
    .createHash('sha256')
    .update(`${nonce}:${code}`)
    .digest('hex');
}

function createSignupVerificationToken(params: {
  uid: string;
  email: string;
  nonce: string;
  code: string;
  expiresAt: number;
}): string {
  const payload: SignupVerificationTokenPayload = {
    uid: params.uid,
    email: params.email.trim().toLowerCase(),
    nonce: params.nonce,
    codeHash: hashSignupCode(params.nonce, params.code),
    exp: params.expiresAt,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSignupTokenSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifySignupVerificationToken(
  token: string
): SignupVerificationTokenPayload | null {
  const trimmed = String(token ?? '').trim();
  const parts = trimmed.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSignupTokenSecret())
    .update(payloadB64)
    .digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<SignupVerificationTokenPayload>;
    if (
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.email !== 'string' ||
      !parsed.email ||
      typeof parsed.nonce !== 'string' ||
      !parsed.nonce ||
      typeof parsed.codeHash !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(parsed.codeHash) ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp)
    ) {
      return null;
    }
    return parsed as SignupVerificationTokenPayload;
  } catch {
    return null;
  }
}

function isSignupVerifyLocked(email: string): boolean {
  const now = Date.now();
  if (signupVerifyFailures.size > 500) {
    for (const [key, bucket] of signupVerifyFailures.entries()) {
      if (now >= bucket.resetAt) signupVerifyFailures.delete(key);
    }
  }
  const bucket = signupVerifyFailures.get(email);
  if (!bucket || now >= bucket.resetAt) return false;
  return bucket.count >= SIGNUP_VERIFY_MAX_FAILURES;
}

function recordSignupVerifyFailure(email: string): void {
  const now = Date.now();
  const bucket = signupVerifyFailures.get(email);
  if (!bucket || now >= bucket.resetAt) {
    signupVerifyFailures.set(email, {
      count: 1,
      resetAt: now + SIGNUP_VERIFY_WINDOW_MS,
    });
    return;
  }
  bucket.count += 1;
}

function clearSignupVerifyFailures(email: string): void {
  signupVerifyFailures.delete(email);
}

function resolveEmailLogoUrl(origin: string): string | undefined {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:') return undefined;
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    ) {
      return undefined;
    }
    return `${parsed.origin}/assets/branding/kevord-favicon.png`;
  } catch {
    return undefined;
  }
}

function resolveCountdownGifUrl(
  origin: string,
  expiresAtMs: number
): string | undefined {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:') return undefined;
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    ) {
      return undefined;
    }
    return `${parsed.origin}/api/auth/countdown.gif?exp=${encodeURIComponent(
      String(Math.floor(expiresAtMs))
    )}`;
  } catch {
    return undefined;
  }
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function createPasswordResetToken(userId: string, email: string): string {
  const now = Date.now();
  if (passwordResetTokens.size > 200) {
    for (const [key, entry] of passwordResetTokens.entries()) {
      if (now >= entry.expiresAt) passwordResetTokens.delete(key);
    }
  }
  const rawToken = crypto.randomBytes(32).toString('base64url');
  passwordResetTokens.set(hashResetToken(rawToken), {
    userId,
    email,
    expiresAt: now + RESET_TOKEN_TTL_MS,
  });
  return rawToken;
}

function consumePasswordResetToken(rawToken: string): PasswordResetTokenEntry | null {
  const tokenHash = hashResetToken(rawToken);
  const entry = passwordResetTokens.get(tokenHash);
  if (!entry) return null;
  passwordResetTokens.delete(tokenHash);
  if (Date.now() >= entry.expiresAt) return null;
  return entry;
}

function isResetTotpLocked(email: string): boolean {
  const now = Date.now();
  if (resetTotpFailures.size > 500) {
    for (const [key, bucket] of resetTotpFailures.entries()) {
      if (now >= bucket.resetAt) resetTotpFailures.delete(key);
    }
  }
  const bucket = resetTotpFailures.get(email);
  if (!bucket || now >= bucket.resetAt) return false;
  return bucket.count >= RESET_TOTP_MAX_FAILURES;
}

function recordResetTotpFailure(email: string): void {
  const now = Date.now();
  const bucket = resetTotpFailures.get(email);
  if (!bucket || now >= bucket.resetAt) {
    resetTotpFailures.set(email, {count: 1, resetAt: now + RESET_TOTP_WINDOW_MS});
    return;
  }
  bucket.count += 1;
}

function clearResetTotpFailures(email: string): void {
  resetTotpFailures.delete(email);
}

async function findAuthUserByEmail(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  email: string
): Promise<{
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, unknown>;
} | null> {
  for (let page = 1; page <= 10; page += 1) {
    const {data: listData, error: listError} = await admin.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (listError || !listData?.users?.length) break;
    const found = listData.users.find(
      (u) => (u.email ?? '').trim().toLowerCase() === email
    );
    if (found) return found;
    if (listData.users.length < 200) break;
  }
  return null;
}

function resolveSafeRedirectUrl(req: Request): string {
  const candidates = [
    process.env.APP_URL,
    process.env.URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '',
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  ];
  for (const raw of candidates) {
    const trimmed = String(raw ?? '').trim().replace(/\/+$/, '');
    if (!trimmed || trimmed === 'MY_APP_URL') continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Ignore invalid env URL
    }
  }

  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
  const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || '')
    .split(',')[0]
    .trim();
  if (rawHost && /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }
  return 'http://localhost:3000';
}

function getClientIp(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')[0]
    .trim();
  return forwarded || req.ip || 'unknown';
}

function isIpRateLimited(ip: string): boolean {
  const now = Date.now();
  if (smtpIpBuckets.size > 500) {
    for (const [key, bucket] of smtpIpBuckets.entries()) {
      if (now >= bucket.resetAt) smtpIpBuckets.delete(key);
    }
  }
  const existing = smtpIpBuckets.get(ip);
  if (!existing || now >= existing.resetAt) {
    smtpIpBuckets.set(ip, {count: 1, resetAt: now + IP_WINDOW_MS});
    return false;
  }
  if (existing.count >= IP_MAX_REQUESTS) {
    return true;
  }
  existing.count += 1;
  return false;
}

function getEmailCooldownRemainingSec(action: string, email: string): number {
  const now = Date.now();
  if (smtpEmailCooldowns.size > 500) {
    for (const [key, expiresAt] of smtpEmailCooldowns.entries()) {
      if (now >= expiresAt) smtpEmailCooldowns.delete(key);
    }
  }
  const key = `${action}:${email}`;
  const expiresAt = smtpEmailCooldowns.get(key) ?? 0;
  if (expiresAt > now) {
    return Math.ceil((expiresAt - now) / 1000);
  }
  return 0;
}

function setEmailCooldown(action: string, email: string): void {
  smtpEmailCooldowns.set(`${action}:${email}`, Date.now() + EMAIL_COOLDOWN_MS);
}

export function createAuthRouter(): Router {
  const router = Router();

  const requireAuth = async (req: Request, res: Response) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return null;
    }
    return user;
  };

  // --- Single Active Session Endpoints ---

  router.post('/session/claim', async (req, res) => {
    const user = await verifyBearerUser(req.headers.authorization, {forceRefresh: true});
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return;
    }
    const admin = getSupabaseAdmin();
    const rawId =
      typeof req.body?.sessionId === 'string' && req.body.sessionId.trim()
        ? req.body.sessionId.trim()
        : String(req.headers['x-session-id'] ?? '').trim();
    const sessionId =
      rawId && rawId.length <= 128
        ? rawId
        : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    await claimActiveSession(
      user.id,
      sessionId,
      admin,
      (user.user_metadata as Record<string, unknown> | undefined) ?? null
    );
    res.json({ok: true, sessionId});
  });

  router.get('/session/verify', async (req, res) => {
    const user = await verifyBearerUser(req.headers.authorization, {forceRefresh: true});
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return;
    }
    const sessionId = String(req.headers['x-session-id'] ?? '').trim();
    const userMeta =
      (user.user_metadata as Record<string, unknown> | undefined) ?? null;
    if (!isSessionActive(user.id, sessionId, userMeta)) {
      res.status(401).json({
        error: 'Someone else logged in to your account from another browser or device.',
        code: 'SESSION_REPLACED',
      });
      return;
    }
    res.json({valid: true});
  });

  router.post('/session/release', async (req, res) => {
    const user = await verifyBearerUser(req.headers.authorization, {forceRefresh: true});
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return;
    }
    const admin = getSupabaseAdmin();
    const sessionId = String(req.headers['x-session-id'] ?? '').trim();
    await releaseActiveSession(user.id, sessionId || undefined, admin, {
      existingMetadata:
        (user.user_metadata as Record<string, unknown> | undefined) ?? null,
    });
    res.json({ok: true});
  });

  // --- SMTP-Backed Account Creation & Verification Endpoints ---

  router.get('/smtp-status', (_req, res) => {
    res.json({configured: isSmtpConfigured(), provider: 'mailjet'});
  });

  // Public animated GIF countdown timer for verification emails (no-cache so each open starts at live time left)
  router.get('/countdown.gif', (req, res) => {
    const rawExp = String(req.query.exp ?? '').trim();
    if (!/^\d{12,15}$/.test(rawExp)) {
      res.status(400).type('text/plain').send('Invalid expiry timestamp.');
      return;
    }
    const expMs = Number(rawExp);
    const now = Date.now();
    // Clamp absurd future values to the 5-minute signup TTL max
    const remainingSec = Math.max(
      0,
      Math.min(SIGNUP_CODE_EXPIRY_MINUTES * 60, Math.ceil((expMs - now) / 1000))
    );
    const gif = generateCountdownGif(remainingSec);

    res.setHeader('Content-Type', 'image/gif');
    res.setHeader('Content-Length', String(gif.length));
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0'
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(gif);
  });

  router.post('/signup', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    if (!isSmtpConfigured()) {
      const missing = getMissingSmtpEnv();
      res.status(503).json({
        error: `Mailjet SMTP is not configured yet. Add ${missing.join(', ')} to your server environment variables.`,
      });
      return;
    }

    const ip = getClientIp(req);
    if (isIpRateLimited(ip)) {
      res.status(429).json({
        error: 'Too many signup attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const fullName = String(req.body?.fullName ?? '').trim();
    const location = String(req.body?.location ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (fullName.length < 2 || fullName.length > 120) {
      res.status(400).json({error: 'Please enter your full name.'});
      return;
    }
    if (!GMAIL_ADDRESS_REGEX.test(email)) {
      res.status(400).json({
        error: 'Email address must follow the @gmail.com format (e.g. name@gmail.com).',
      });
      return;
    }
    if (!location || location.length > 120) {
      res.status(400).json({error: 'Please enter your city or country.'});
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({error: 'Password must be at least 8 characters.'});
      return;
    }

    const waitSec = getEmailCooldownRemainingSec('signup', email);
    if (waitSec > 0) {
      res.status(429).json({
        error: `Please wait ${waitSec} seconds before trying again.`,
      });
      return;
    }

    const redirectTo = resolveSafeRedirectUrl(req);
    const {data: linkData, error: linkError} = await admin.auth.admin.generateLink({
      type: 'signup',
      email,
      password,
      options: {
        redirectTo,
        data: {
          full_name: fullName,
          location,
          app_name: 'Kevord',
        },
      },
    });

    if (linkError) {
      if (
        /already|exists|registered/i.test(linkError.message) ||
        linkError.status === 422
      ) {
        res.status(409).json({
          error: 'An account with this email already exists. Try signing in instead.',
        });
        return;
      }
      res.status(400).json({
        error: 'Could not create account. Please verify your details and try again.',
      });
      return;
    }

    const createdUserId = linkData?.user?.id;
    const actionLink = linkData?.properties?.action_link;
    if (!createdUserId || !actionLink) {
      if (createdUserId) {
        await admin.auth.admin.deleteUser(createdUserId).catch(() => {});
      }
      res.status(500).json({
        error: 'Could not generate an email verification link. Please try again.',
      });
      return;
    }

    const verificationCode = generateSixDigitCode();
    const nonce = crypto.randomBytes(12).toString('hex');
    const expiresAt = Date.now() + SIGNUP_CODE_TTL_MS;
    const expiresAtIso = new Date(expiresAt).toISOString();

    const {error: metaError} = await admin.auth.admin.updateUserById(createdUserId, {
      user_metadata: {
        full_name: fullName,
        location,
        app_name: 'Kevord',
        signup_code_nonce: nonce,
        signup_code_expires_at: expiresAtIso,
      },
    });
    if (metaError) {
      await admin.auth.admin.deleteUser(createdUserId).catch(() => {});
      res.status(500).json({
        error: 'Could not prepare email verification. Please try again.',
      });
      return;
    }

    try {
      await sendVerificationEmail({
        to: email,
        fullName,
        verificationCode,
        expiresInMinutes: SIGNUP_CODE_EXPIRY_MINUTES,
        expiresAtIso,
        verificationUrl: actionLink,
        logoUrl: resolveEmailLogoUrl(redirectTo),
        countdownGifUrl: resolveCountdownGifUrl(redirectTo, expiresAt),
      });
    } catch (err) {
      // Remove the newly created unconfirmed user so the user can retry cleanly
      await admin.auth.admin.deleteUser(createdUserId).catch(() => {});
      const errMsg = err instanceof Error ? err.message : 'SMTP send error';
      console.error('[smtp/signup] failed to deliver verification email:', errMsg);
      res.status(502).json({
        error:
          'Could not send the verification email through the SMTP server. Double-check your SMTP credentials and try again.',
      });
      return;
    }

    const verificationToken = createSignupVerificationToken({
      uid: createdUserId,
      email,
      nonce,
      code: verificationCode,
      expiresAt,
    });

    clearSignupVerifyFailures(email);
    setEmailCooldown('signup', email);
    setEmailCooldown('resend', email);
    res.status(201).json({
      ok: true,
      emailConfirmationRequired: true,
      provider: 'smtp',
      verificationToken,
      expiresAt,
      expiresInSeconds: SIGNUP_CODE_EXPIRY_MINUTES * 60,
    });
  });

  router.post('/verify-signup-code', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }

    const ip = getClientIp(req);
    if (isIpRateLimited(ip)) {
      res.status(429).json({
        error: 'Too many verification attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const code = String(req.body?.code ?? '').replace(/\s+/g, '');
    const verificationToken = String(req.body?.verificationToken ?? '').trim();

    if (!GMAIL_ADDRESS_REGEX.test(email)) {
      res.status(400).json({
        error: 'Email address must follow the @gmail.com format (e.g. name@gmail.com).',
      });
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({
        error: 'Enter the 6-digit verification code from your email.',
      });
      return;
    }
    if (!verificationToken) {
      res.status(400).json({
        error: 'Verification session missing. Please request a new code.',
      });
      return;
    }
    if (isSignupVerifyLocked(email)) {
      res.status(429).json({
        error: 'Too many incorrect codes. Please wait 5 minutes or request a new code.',
      });
      return;
    }

    const payload = verifySignupVerificationToken(verificationToken);
    if (!payload || payload.email !== email) {
      res.status(400).json({
        error: 'Invalid verification session. Please request a new code.',
      });
      return;
    }

    if (Date.now() >= payload.exp) {
      res.status(410).json({
        error: `This verification code has expired (${SIGNUP_CODE_EXPIRY_MINUTES}-minute limit). Please request a new code.`,
        expired: true,
      });
      return;
    }

    const expectedHash = Buffer.from(payload.codeHash, 'hex');
    const actualHash = Buffer.from(hashSignupCode(payload.nonce, code), 'hex');
    if (
      expectedHash.length !== actualHash.length ||
      !crypto.timingSafeEqual(expectedHash, actualHash)
    ) {
      recordSignupVerifyFailure(email);
      res.status(400).json({
        error: 'Incorrect 6-digit code. Please check your Kevord email and try again.',
      });
      return;
    }

    const {data: userData, error: userError} = await admin.auth.admin.getUserById(
      payload.uid
    );
    const authUser = userData?.user;
    if (userError || !authUser) {
      res.status(404).json({
        error: 'Account not found. Please sign up again.',
      });
      return;
    }

    if (authUser.email_confirmed_at) {
      clearSignupVerifyFailures(email);
      res.json({ok: true, verified: true, alreadyVerified: true, email});
      return;
    }

    const meta =
      authUser.user_metadata && typeof authUser.user_metadata === 'object'
        ? (authUser.user_metadata as Record<string, unknown>)
        : {};
    const storedNonce = String(meta.signup_code_nonce ?? '');
    const storedExpiresAtIso = String(meta.signup_code_expires_at ?? '');
    const storedExpiresMs = storedExpiresAtIso ? Date.parse(storedExpiresAtIso) : 0;

    if (!storedNonce || storedNonce !== payload.nonce) {
      res.status(400).json({
        error: 'This code was replaced by a newer code. Please use the latest email.',
      });
      return;
    }
    if (!Number.isFinite(storedExpiresMs) || Date.now() >= storedExpiresMs) {
      res.status(410).json({
        error: `This verification code has expired (${SIGNUP_CODE_EXPIRY_MINUTES}-minute limit). Please request a new code.`,
        expired: true,
      });
      return;
    }

    const {error: confirmError} = await admin.auth.admin.updateUserById(
      payload.uid,
      {
        email_confirm: true,
        user_metadata: {
          ...meta,
          signup_code_nonce: null,
          signup_code_expires_at: null,
        },
      }
    );
    if (confirmError) {
      res.status(500).json({
        error: 'Could not activate your account. Please try again.',
      });
      return;
    }

    clearSignupVerifyFailures(email);
    res.json({ok: true, verified: true, email});
  });

  router.post('/resend-verification', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    if (!isSmtpConfigured()) {
      const missing = getMissingSmtpEnv();
      res.status(503).json({
        error: `Mailjet SMTP is not configured yet. Add ${missing.join(', ')} to your server environment variables.`,
      });
      return;
    }

    const ip = getClientIp(req);
    if (isIpRateLimited(ip)) {
      res.status(429).json({
        error: 'Too many requests. Please wait a few minutes and try again.',
      });
      return;
    }

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!GMAIL_ADDRESS_REGEX.test(email)) {
      res.status(400).json({
        error: 'Email address must follow the @gmail.com format (e.g. name@gmail.com).',
      });
      return;
    }

    const waitSec = getEmailCooldownRemainingSec('resend', email);
    if (waitSec > 0) {
      res.status(429).json({
        error: `Please wait ${waitSec} seconds before requesting another code.`,
      });
      return;
    }
    setEmailCooldown('resend', email);

    const genericSuccess = {
      ok: true,
      message:
        'If an unverified account exists for this email, a new 6-digit code has been sent (valid for 5 minutes).',
    };

    try {
      // Find user by email without leaking account existence
      const matchedUser = await findAuthUserByEmail(admin, email);

      if (!matchedUser || matchedUser.email_confirmed_at) {
        res.json(genericSuccess);
        return;
      }

      const redirectTo = resolveSafeRedirectUrl(req);
      const {data: linkData} = await admin.auth.admin.generateLink({
        type: 'magiclink',
        email,
        options: {redirectTo},
      });
      const actionLink = linkData?.properties?.action_link;

      const verificationCode = generateSixDigitCode();
      const nonce = crypto.randomBytes(12).toString('hex');
      const expiresAt = Date.now() + SIGNUP_CODE_TTL_MS;
      const expiresAtIso = new Date(expiresAt).toISOString();

      const existingMeta =
        matchedUser.user_metadata && typeof matchedUser.user_metadata === 'object'
          ? matchedUser.user_metadata
          : {};
      const {error: metaError} = await admin.auth.admin.updateUserById(
        matchedUser.id,
        {
          user_metadata: {
            ...existingMeta,
            signup_code_nonce: nonce,
            signup_code_expires_at: expiresAtIso,
          },
        }
      );
      if (metaError) {
        res.json(genericSuccess);
        return;
      }

      const fullName = String(existingMeta.full_name ?? '').trim();
      await sendVerificationEmail({
        to: email,
        fullName,
        verificationCode,
        expiresInMinutes: SIGNUP_CODE_EXPIRY_MINUTES,
        expiresAtIso,
        verificationUrl: actionLink,
        logoUrl: resolveEmailLogoUrl(redirectTo),
        countdownGifUrl: resolveCountdownGifUrl(redirectTo, expiresAt),
        isResend: true,
      });

      const verificationToken = createSignupVerificationToken({
        uid: matchedUser.id,
        email,
        nonce,
        code: verificationCode,
        expiresAt,
      });
      clearSignupVerifyFailures(email);

      res.json({
        ...genericSuccess,
        verificationToken,
        expiresAt,
        expiresInSeconds: SIGNUP_CODE_EXPIRY_MINUTES * 60,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'SMTP send error';
      console.error('[smtp/resend] failed to deliver verification email:', errMsg);
      res.status(502).json({
        error:
          'Could not send the verification email through the SMTP server. Please try again shortly.',
      });
    }
  });

  // --- Production Supabase-backed 2FA Endpoints ---

  router.get('/2fa/status', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const [{data: settingsRow}, {data: totpRow}] = await Promise.all([
      admin
        .from('user_settings')
        .select('two_factor_enabled')
        .eq('user_id', user.id)
        .maybeSingle(),
      admin
        .from('user_totp_secrets')
        .select('is_confirmed')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);

    const enabled = Boolean(
      settingsRow?.two_factor_enabled && totpRow?.is_confirmed
    );
    res.json({enabled, confirmed: Boolean(totpRow?.is_confirmed)});
  });

  router.post('/2fa/setup', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const label = user.email ?? user.id;
    const {base32Secret, qrDataUrl} = await generateTotpEnrollment(label);
    const encryptedSecret = encryptSecret(base32Secret);

    const {error} = await admin.from('user_totp_secrets').upsert(
      {
        user_id: user.id,
        encrypted_secret: encryptedSecret,
        is_confirmed: false,
        last_verified_step: null,
        updated_at: new Date().toISOString(),
      },
      {onConflict: 'user_id'}
    );

    if (error) {
      res.status(500).json({error: 'Could not initialize two-factor setup.'});
      return;
    }

    res.json({qrDataUrl, manualSecret: base32Secret});
  });

  router.post('/2fa/confirm', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const code = String(req.body?.code ?? '');
    const {data: totpRow, error} = await admin
      .from('user_totp_secrets')
      .select('encrypted_secret, last_verified_step')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error || !totpRow) {
      res.status(400).json({error: 'No pending two-factor setup found.'});
      return;
    }

    const secret = decryptSecret(totpRow.encrypted_secret);
    const {valid, matchedStep} = verifyTotpCode(
      secret,
      code,
      totpRow.last_verified_step
    );

    if (!valid || matchedStep === null) {
      res.status(400).json({
        error: 'Invalid or expired 6-digit code. Check Google Authenticator and try again.',
      });
      return;
    }

    const now = new Date().toISOString();
    await Promise.all([
      admin
        .from('user_totp_secrets')
        .update({
          is_confirmed: true,
          last_verified_step: matchedStep,
          updated_at: now,
        })
        .eq('user_id', user.id),
      admin
        .from('user_settings')
        .upsert(
          {user_id: user.id, two_factor_enabled: true, updated_at: now},
          {onConflict: 'user_id'}
        ),
    ]);

    res.json({ok: true, enabled: true});
  });

  router.post('/2fa/verify', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const code = String(req.body?.code ?? '');
    const {data: totpRow, error} = await admin
      .from('user_totp_secrets')
      .select('encrypted_secret, is_confirmed, last_verified_step')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error || !totpRow || !totpRow.is_confirmed) {
      res.status(400).json({error: 'Two-factor authentication is not active.'});
      return;
    }

    const secret = decryptSecret(totpRow.encrypted_secret);
    const {valid, matchedStep} = verifyTotpCode(
      secret,
      code,
      totpRow.last_verified_step
    );

    if (!valid || matchedStep === null) {
      res.status(400).json({
        error: 'Invalid or expired 6-digit code. Please enter the current code from Google Authenticator.',
      });
      return;
    }

    await admin
      .from('user_totp_secrets')
      .update({
        last_verified_step: matchedStep,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', user.id);

    res.json({ok: true, verified: true});
  });

  router.post('/2fa/disable', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    await Promise.all([
      admin.from('user_totp_secrets').delete().eq('user_id', user.id),
      admin
        .from('user_settings')
        .upsert(
          {
            user_id: user.id,
            two_factor_enabled: false,
            updated_at: new Date().toISOString(),
          },
          {onConflict: 'user_id'}
        ),
    ]);

    res.json({ok: true, enabled: false});
  });

  // --- 2FA-Only Forgot Password Endpoints ---

  router.post('/forgot-password/check', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    if (isIpRateLimited(getClientIp(req))) {
      res.status(429).json({
        error: 'Too many requests. Please wait a few minutes and try again.',
      });
      return;
    }

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!GMAIL_ADDRESS_REGEX.test(email)) {
      res.status(400).json({
        error: 'Email address must follow the @gmail.com format (e.g. name@gmail.com).',
      });
      return;
    }

    try {
      const matchedUser = await findAuthUserByEmail(admin, email);
      if (!matchedUser) {
        res.status(403).json({eligible: false, error: UNIFORM_2FA_RESET_MESSAGE});
        return;
      }

      const [{data: settingsRow}, {data: totpRow}] = await Promise.all([
        admin
          .from('user_settings')
          .select('two_factor_enabled')
          .eq('user_id', matchedUser.id)
          .maybeSingle(),
        admin
          .from('user_totp_secrets')
          .select('is_confirmed')
          .eq('user_id', matchedUser.id)
          .maybeSingle(),
      ]);

      const enabled = Boolean(
        settingsRow?.two_factor_enabled && totpRow?.is_confirmed
      );
      if (!enabled) {
        res.status(403).json({eligible: false, error: UNIFORM_2FA_RESET_MESSAGE});
        return;
      }

      res.json({eligible: true});
    } catch {
      res.status(500).json({error: 'Unable to check password reset eligibility.'});
    }
  });

  router.post('/forgot-password/verify-2fa', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    if (isIpRateLimited(getClientIp(req))) {
      res.status(429).json({
        error: 'Too many attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const code = String(req.body?.code ?? '').replace(/\s+/g, '');

    if (!GMAIL_ADDRESS_REGEX.test(email)) {
      res.status(400).json({
        error: 'Email address must follow the @gmail.com format (e.g. name@gmail.com).',
      });
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({
        error: 'Enter the 6-digit code from Google Authenticator.',
      });
      return;
    }
    if (isResetTotpLocked(email)) {
      res.status(429).json({
        error: 'Too many invalid codes. Please wait 10 minutes before trying again.',
      });
      return;
    }

    try {
      const matchedUser = await findAuthUserByEmail(admin, email);
      if (!matchedUser) {
        recordResetTotpFailure(email);
        res.status(401).json({error: 'Invalid or expired 6-digit code.'});
        return;
      }

      const [{data: settingsRow}, {data: totpRow}] = await Promise.all([
        admin
          .from('user_settings')
          .select('two_factor_enabled')
          .eq('user_id', matchedUser.id)
          .maybeSingle(),
        admin
          .from('user_totp_secrets')
          .select('encrypted_secret, is_confirmed, last_verified_step')
          .eq('user_id', matchedUser.id)
          .maybeSingle(),
      ]);

      if (!settingsRow?.two_factor_enabled || !totpRow?.is_confirmed) {
        res.status(403).json({error: UNIFORM_2FA_RESET_MESSAGE});
        return;
      }

      const secret = decryptSecret(totpRow.encrypted_secret);
      const {valid, matchedStep} = verifyTotpCode(
        secret,
        code,
        totpRow.last_verified_step
      );

      if (!valid || matchedStep === null) {
        recordResetTotpFailure(email);
        res.status(401).json({
          error: 'Invalid or expired 6-digit code. Enter the latest code from Google Authenticator.',
        });
        return;
      }

      clearResetTotpFailures(email);
      await admin
        .from('user_totp_secrets')
        .update({
          last_verified_step: matchedStep,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', matchedUser.id);

      const resetToken = createPasswordResetToken(matchedUser.id, email);
      res.json({ok: true, resetToken});
    } catch {
      res.status(500).json({error: 'Could not verify the authentication code.'});
    }
  });

  router.post('/forgot-password/reset', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    if (isIpRateLimited(getClientIp(req))) {
      res.status(429).json({
        error: 'Too many requests. Please wait a few minutes and try again.',
      });
      return;
    }

    const resetToken = String(req.body?.resetToken ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');

    if (!resetToken || resetToken.length > 200) {
      res.status(401).json({
        error: 'Your reset session is invalid or expired. Please verify your 2FA code again.',
      });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({error: 'Password must be between 8 and 128 characters.'});
      return;
    }

    const entry = consumePasswordResetToken(resetToken);
    if (!entry) {
      res.status(401).json({
        error: 'Your reset session has expired. Please verify your 2FA code again.',
      });
      return;
    }

    try {
      const {error} = await admin.auth.admin.updateUserById(entry.userId, {
        password: newPassword,
      });
      if (error) {
        res.status(400).json({
          error: error.message || 'Could not update your password.',
        });
        return;
      }
      await releaseActiveSession(entry.userId, undefined, admin, {
        broadcast: true,
      });
      res.json({ok: true});
    } catch {
      res.status(500).json({error: 'Could not update your password.'});
    }
  });

  router.post('/delete-account', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const totpCode = String(req.body?.totpCode ?? '').trim();

    if (!email || email !== (user.email ?? '').trim().toLowerCase()) {
      res.status(400).json({error: 'Entered email does not match your account email.'});
      return;
    }
    if (!password) {
      res.status(400).json({error: 'Please enter your current password.'});
      return;
    }

    const verifiedUser = await verifyUserPassword(email, password);
    if (!verifiedUser || verifiedUser.id !== user.id) {
      res.status(401).json({error: 'Incorrect email or password.'});
      return;
    }

    const [{data: settingsRow}, {data: totpRow}] = await Promise.all([
      admin
        .from('user_settings')
        .select('two_factor_enabled')
        .eq('user_id', user.id)
        .maybeSingle(),
      admin
        .from('user_totp_secrets')
        .select('encrypted_secret, is_confirmed, last_verified_step')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);

    const twoFactorEnabled = Boolean(
      settingsRow?.two_factor_enabled && totpRow?.is_confirmed
    );

    if (twoFactorEnabled && totpRow) {
      const digits = totpCode.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(digits)) {
        res.status(400).json({
          error: 'Enter the 6-digit 2FA code from Google Authenticator.',
        });
        return;
      }
      const secret = decryptSecret(totpRow.encrypted_secret);
      const {valid} = verifyTotpCode(
        secret,
        digits,
        totpRow.last_verified_step
      );
      if (!valid) {
        res.status(401).json({
          error:
            'Invalid or expired 6-digit 2FA code. Check Google Authenticator and try again.',
        });
        return;
      }
    }

    const {error: deleteErr} = await cascadeDeleteUserAndData(admin, user.id);
    if (deleteErr) {
      res.status(500).json({error: deleteErr});
      return;
    }

    res.json({deleted: true});
  });

  // --- Pre-Supabase Preview Endpoints (disabled automatically once Supabase keys exist) ---

  const ensurePreviewMode = (res: Response) => {
    if (getSupabaseAdmin()) {
      res.status(403).json({
        error: 'Preview TOTP routes are disabled while Supabase is configured.',
      });
      return false;
    }
    return true;
  };

  router.get('/2fa/preview-status', (req, res) => {
    if (!ensurePreviewMode(res)) return;
    const email = String(req.query.email ?? '').trim().toLowerCase();
    if (!email) {
      res.json({enabled: false});
      return;
    }
    const entry = previewTotpStore.get(email);
    res.json({enabled: Boolean(entry?.confirmed)});
  });

  router.post('/2fa/preview-setup', async (req, res) => {
    if (!ensurePreviewMode(res)) return;
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!email) {
      res.status(400).json({error: 'Email is required for 2FA setup.'});
      return;
    }
    const {base32Secret, qrDataUrl} = await generateTotpEnrollment(email);
    previewTotpStore.set(email, {
      encryptedSecret: encryptSecret(base32Secret),
      confirmed: false,
      lastVerifiedStep: null,
    });
    res.json({qrDataUrl, manualSecret: base32Secret});
  });

  router.post('/2fa/preview-confirm', (req, res) => {
    if (!ensurePreviewMode(res)) return;
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const code = String(req.body?.code ?? '');
    const entry = previewTotpStore.get(email);
    if (!entry) {
      res.status(400).json({error: 'No pending 2FA setup found.'});
      return;
    }
    const secret = decryptSecret(entry.encryptedSecret);
    const {valid, matchedStep} = verifyTotpCode(
      secret,
      code,
      entry.lastVerifiedStep
    );
    if (!valid || matchedStep === null) {
      res.status(400).json({
        error: 'Invalid or expired 6-digit code. Check Google Authenticator and try again.',
      });
      return;
    }
    entry.confirmed = true;
    entry.lastVerifiedStep = matchedStep;
    res.json({ok: true, enabled: true});
  });

  router.post('/2fa/preview-verify', (req, res) => {
    if (!ensurePreviewMode(res)) return;
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const code = String(req.body?.code ?? '');
    const entry = previewTotpStore.get(email);
    if (!entry || !entry.confirmed) {
      res.status(400).json({error: 'Two-factor authentication is not enabled for this email.'});
      return;
    }
    const secret = decryptSecret(entry.encryptedSecret);
    const {valid, matchedStep} = verifyTotpCode(
      secret,
      code,
      entry.lastVerifiedStep
    );
    if (!valid || matchedStep === null) {
      res.status(400).json({
        error: 'Invalid or expired 6-digit code. Enter the latest code from Google Authenticator.',
      });
      return;
    }
    entry.lastVerifiedStep = matchedStep;
    res.json({ok: true, verified: true});
  });

  router.post('/2fa/preview-disable', (req, res) => {
    if (!ensurePreviewMode(res)) return;
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (email) {
      previewTotpStore.delete(email);
    }
    res.json({ok: true, enabled: false});
  });

  router.post('/preview-delete-account', (req, res) => {
    if (!ensurePreviewMode(res)) return;
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const totpCode = String(req.body?.totpCode ?? '').trim();
    const entry = previewTotpStore.get(email);
    if (entry?.confirmed) {
      const digits = totpCode.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(digits)) {
        res.status(400).json({
          error: 'Enter the 6-digit 2FA code from Google Authenticator.',
        });
        return;
      }
      const secret = decryptSecret(entry.encryptedSecret);
      const {valid} = verifyTotpCode(secret, digits, entry.lastVerifiedStep);
      if (!valid) {
        res.status(401).json({
          error: 'Invalid or expired 6-digit 2FA code.',
        });
        return;
      }
    }
    if (email) {
      previewTotpStore.delete(email);
    }
    res.json({deleted: true});
  });

  // --- Pre-Supabase Preview 2FA-Only Forgot Password Endpoints ---

  router.post('/forgot-password/preview-check', (req, res) => {
    if (!ensurePreviewMode(res)) return;
    if (isIpRateLimited(getClientIp(req))) {
      res.status(429).json({
        error: 'Too many requests. Please wait a few minutes and try again.',
      });
      return;
    }
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!GMAIL_ADDRESS_REGEX.test(email)) {
      res.status(400).json({
        error: 'Email address must follow the @gmail.com format (e.g. name@gmail.com).',
      });
      return;
    }
    const entry = previewTotpStore.get(email);
    if (!entry?.confirmed) {
      res.status(403).json({eligible: false, error: UNIFORM_2FA_RESET_MESSAGE});
      return;
    }
    res.json({eligible: true});
  });

  router.post('/forgot-password/preview-verify-2fa', (req, res) => {
    if (!ensurePreviewMode(res)) return;
    if (isIpRateLimited(getClientIp(req))) {
      res.status(429).json({
        error: 'Too many attempts. Please wait a few minutes and try again.',
      });
      return;
    }
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const code = String(req.body?.code ?? '').replace(/\s+/g, '');
    if (!GMAIL_ADDRESS_REGEX.test(email)) {
      res.status(400).json({
        error: 'Email address must follow the @gmail.com format (e.g. name@gmail.com).',
      });
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({
        error: 'Enter the 6-digit code from Google Authenticator.',
      });
      return;
    }
    if (isResetTotpLocked(email)) {
      res.status(429).json({
        error: 'Too many invalid codes. Please wait 10 minutes before trying again.',
      });
      return;
    }
    const entry = previewTotpStore.get(email);
    if (!entry?.confirmed) {
      res.status(403).json({error: UNIFORM_2FA_RESET_MESSAGE});
      return;
    }
    const secret = decryptSecret(entry.encryptedSecret);
    const {valid, matchedStep} = verifyTotpCode(
      secret,
      code,
      entry.lastVerifiedStep
    );
    if (!valid || matchedStep === null) {
      recordResetTotpFailure(email);
      res.status(401).json({
        error: 'Invalid or expired 6-digit code. Enter the latest code from Google Authenticator.',
      });
      return;
    }
    clearResetTotpFailures(email);
    entry.lastVerifiedStep = matchedStep;
    const resetToken = createPasswordResetToken(`preview:${email}`, email);
    res.json({ok: true, resetToken});
  });

  router.post('/forgot-password/preview-reset', (req, res) => {
    if (!ensurePreviewMode(res)) return;
    if (isIpRateLimited(getClientIp(req))) {
      res.status(429).json({
        error: 'Too many requests. Please wait a few minutes and try again.',
      });
      return;
    }
    const resetToken = String(req.body?.resetToken ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');
    if (!resetToken || resetToken.length > 200) {
      res.status(401).json({
        error: 'Your reset session is invalid or expired. Please verify your 2FA code again.',
      });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({error: 'Password must be between 8 and 128 characters.'});
      return;
    }
    const entry = consumePasswordResetToken(resetToken);
    if (!entry) {
      res.status(401).json({
        error: 'Your reset session has expired. Please verify your 2FA code again.',
      });
      return;
    }
    res.json({ok: true, email: entry.email});
  });

  return router;
}
