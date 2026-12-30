import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import {
  GMAIL_VALIDATION_MESSAGE,
  isValidGmailAddress,
} from '../utils/emailValidation';

export interface TotpEnrollmentData {
  qrDataUrl: string;
  manualSecret: string;
}

export async function checkCurrentUserTwoFactorStatus(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const status = await apiRequest<{enabled: boolean}>('/api/auth/2fa/status');
    return Boolean(status.enabled);
  } catch {
    return false;
  }
}

export async function signInWithGoogleAccount(): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || !isSupabaseConfigured) {
    throw new Error(
      'Connect your Supabase project with Google OAuth enabled to continue with Google.'
    );
  }
  const {error} = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw new Error(error.message || 'Unable to start Google sign in.');
  }
}

export async function signInAccount(
  email: string,
  password: string
): Promise<{requiresTwoFactor: boolean; email: string}> {
  const trimmedEmail = email.trim();
  if (!isValidGmailAddress(trimmedEmail)) {
    throw new Error(GMAIL_VALIDATION_MESSAGE);
  }

  const supabase = getSupabaseClient();
  if (supabase && isSupabaseConfigured) {
    const {error} = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });
    if (error) {
      throw new Error(error.message || 'Incorrect email or password.');
    }
    const status = await apiRequest<{enabled: boolean}>('/api/auth/2fa/status');
    return {requiresTwoFactor: status.enabled, email: trimmedEmail};
  }

  // Pre-Supabase preview fallback (still verifies real server TOTP if enrolled)
  const status = await apiRequest<{enabled: boolean}>(
    `/api/auth/2fa/preview-status?email=${encodeURIComponent(trimmedEmail)}`
  );
  return {requiresTwoFactor: status.enabled, email: trimmedEmail};
}

export interface SignupVerificationMeta {
  verificationToken?: string;
  expiresAt?: number;
  expiresInSeconds?: number;
}

export async function signUpAccount(params: {
  fullName: string;
  location: string;
  email: string;
  password: string;
}): Promise<
  SignupVerificationMeta & {
    emailConfirmationRequired: boolean;
    enrollment?: TotpEnrollmentData;
  }
> {
  const trimmedEmail = params.email.trim();
  if (!isValidGmailAddress(trimmedEmail)) {
    throw new Error(GMAIL_VALIDATION_MESSAGE);
  }

  if (isSupabaseConfigured) {
    const res = await apiRequest<
      SignupVerificationMeta & {
        ok: boolean;
        emailConfirmationRequired: boolean;
        provider?: string;
      }
    >('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        fullName: params.fullName.trim(),
        location: params.location.trim(),
        email: trimmedEmail,
        password: params.password,
      }),
    });

    return {
      emailConfirmationRequired: res.emailConfirmationRequired ?? true,
      verificationToken: res.verificationToken,
      expiresAt: res.expiresAt,
      expiresInSeconds: res.expiresInSeconds,
    };
  }

  // Pre-Supabase preview fallback generates a real RFC 6238 QR code on the server
  const enrollment = await apiRequest<TotpEnrollmentData>(
    '/api/auth/2fa/preview-setup',
    {
      method: 'POST',
      body: JSON.stringify({email: trimmedEmail}),
    }
  );
  return {emailConfirmationRequired: false, enrollment};
}

export async function verifySignupCode(params: {
  email: string;
  code: string;
  verificationToken: string;
}): Promise<{verified: boolean; email: string}> {
  const trimmedEmail = params.email.trim().toLowerCase();
  if (!isValidGmailAddress(trimmedEmail)) {
    throw new Error(GMAIL_VALIDATION_MESSAGE);
  }
  const digits = params.code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(digits)) {
    throw new Error('Enter the 6-digit verification code from your email.');
  }
  if (!params.verificationToken.trim()) {
    throw new Error('Verification session expired. Please request a new code.');
  }

  const res = await apiRequest<{
    ok: boolean;
    verified: boolean;
    email?: string;
  }>('/api/auth/verify-signup-code', {
    method: 'POST',
    body: JSON.stringify({
      email: trimmedEmail,
      code: digits,
      verificationToken: params.verificationToken,
    }),
  });

  return {verified: Boolean(res.verified), email: res.email ?? trimmedEmail};
}

export async function resendVerificationEmail(
  email: string
): Promise<SignupVerificationMeta & {message?: string}> {
  const trimmedEmail = email.trim();
  if (!isValidGmailAddress(trimmedEmail)) {
    throw new Error(GMAIL_VALIDATION_MESSAGE);
  }
  if (!isSupabaseConfigured) return {};

  const res = await apiRequest<
    SignupVerificationMeta & {ok: boolean; message?: string}
  >('/api/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({email: trimmedEmail}),
  });

  return {
    verificationToken: res.verificationToken,
    expiresAt: res.expiresAt,
    expiresInSeconds: res.expiresInSeconds,
    message: res.message,
  };
}

export async function checkForgotPasswordEligibility(
  email: string
): Promise<void> {
  const trimmedEmail = email.trim().toLowerCase();
  if (!isValidGmailAddress(trimmedEmail)) {
    throw new Error(GMAIL_VALIDATION_MESSAGE);
  }
  const endpoint = isSupabaseConfigured
    ? '/api/auth/forgot-password/check'
    : '/api/auth/forgot-password/preview-check';
  await apiRequest<{eligible: boolean}>(endpoint, {
    method: 'POST',
    body: JSON.stringify({email: trimmedEmail}),
  });
}

export async function verifyForgotPasswordTwoFactor(
  email: string,
  code: string
): Promise<{resetToken: string}> {
  const trimmedEmail = email.trim().toLowerCase();
  if (!isValidGmailAddress(trimmedEmail)) {
    throw new Error(GMAIL_VALIDATION_MESSAGE);
  }
  const digits = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(digits)) {
    throw new Error('Enter the 6-digit code from Google Authenticator.');
  }
  const endpoint = isSupabaseConfigured
    ? '/api/auth/forgot-password/verify-2fa'
    : '/api/auth/forgot-password/preview-verify-2fa';
  const res = await apiRequest<{ok: boolean; resetToken: string}>(endpoint, {
    method: 'POST',
    body: JSON.stringify({email: trimmedEmail, code: digits}),
  });
  if (!res.resetToken) {
    throw new Error('Could not start password reset session.');
  }
  return {resetToken: res.resetToken};
}

export async function completeForgotPasswordReset(
  resetToken: string,
  newPassword: string
): Promise<{email?: string}> {
  if (!resetToken.trim()) {
    throw new Error('Your reset session has expired. Please verify your 2FA code again.');
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    throw new Error('Password must be between 8 and 128 characters.');
  }
  const endpoint = isSupabaseConfigured
    ? '/api/auth/forgot-password/reset'
    : '/api/auth/forgot-password/preview-reset';
  const res = await apiRequest<{ok: boolean; email?: string}>(endpoint, {
    method: 'POST',
    body: JSON.stringify({resetToken, newPassword}),
  });
  return {email: res.email};
}

export async function setupTwoFactor(
  previewEmail?: string
): Promise<TotpEnrollmentData> {
  if (isSupabaseConfigured) {
    return apiRequest<TotpEnrollmentData>('/api/auth/2fa/setup', {
      method: 'POST',
    });
  }
  return apiRequest<TotpEnrollmentData>('/api/auth/2fa/preview-setup', {
    method: 'POST',
    body: JSON.stringify({email: previewEmail ?? 'user@gmail.com'}),
  });
}

export async function confirmTwoFactor(
  code: string,
  previewEmail?: string
): Promise<void> {
  if (isSupabaseConfigured) {
    await apiRequest('/api/auth/2fa/confirm', {
      method: 'POST',
      body: JSON.stringify({code}),
    });
    return;
  }
  await apiRequest('/api/auth/2fa/preview-confirm', {
    method: 'POST',
    body: JSON.stringify({email: previewEmail ?? 'user@gmail.com', code}),
  });
}

export async function verifyTwoFactorCode(
  code: string,
  previewEmail?: string
): Promise<void> {
  if (isSupabaseConfigured) {
    await apiRequest('/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({code}),
    });
    return;
  }
  await apiRequest('/api/auth/2fa/preview-verify', {
    method: 'POST',
    body: JSON.stringify({email: previewEmail ?? 'user@gmail.com', code}),
  });
}

export async function disableTwoFactor(previewEmail?: string): Promise<void> {
  if (isSupabaseConfigured) {
    await apiRequest('/api/auth/2fa/disable', {method: 'POST'});
    return;
  }
  await apiRequest('/api/auth/2fa/preview-disable', {
    method: 'POST',
    body: JSON.stringify({email: previewEmail ?? 'user@gmail.com'}),
  });
}

export async function updateAccountEmail(nextEmail: string): Promise<void> {
  const trimmedEmail = nextEmail.trim();
  if (!isValidGmailAddress(trimmedEmail)) {
    throw new Error(GMAIL_VALIDATION_MESSAGE);
  }
  const supabase = getSupabaseClient();
  if (supabase && isSupabaseConfigured) {
    const {error} = await supabase.auth.updateUser({email: trimmedEmail});
    if (error) {
      throw new Error(error.message || 'Could not update email address.');
    }
  }
}

export async function updateAccountPassword(
  nextPassword: string
): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase && isSupabaseConfigured) {
    const {error} = await supabase.auth.updateUser({password: nextPassword});
    if (error) {
      throw new Error(error.message || 'Could not update password.');
    }
  }
}

export async function signOutAccount(
  scope: 'local' | 'global' = 'local'
): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase && isSupabaseConfigured) {
    await supabase.auth.signOut({scope});
  }
}

export async function deleteAccount(params: {
  email: string;
  password: string;
  totpCode?: string;
  expectedEmail?: string;
  expectedPassword?: string;
}): Promise<void> {
  const trimmedEmail = params.email.trim();
  if (!isValidGmailAddress(trimmedEmail)) {
    throw new Error(GMAIL_VALIDATION_MESSAGE);
  }
  if (!params.password) {
    throw new Error('Please enter your password to confirm.');
  }

  const supabase = getSupabaseClient();
  if (supabase && isSupabaseConfigured) {
    await apiRequest<{deleted: boolean}>('/api/auth/delete-account', {
      method: 'POST',
      body: JSON.stringify({
        email: trimmedEmail,
        password: params.password,
        totpCode: params.totpCode?.trim() || undefined,
      }),
    });
    await supabase.auth.signOut().catch(() => {});
    return;
  }

  if (
    params.expectedEmail &&
    trimmedEmail.toLowerCase() !== params.expectedEmail.trim().toLowerCase()
  ) {
    throw new Error('Entered email does not match your account email.');
  }
  if (
    params.expectedPassword &&
    params.password !== params.expectedPassword
  ) {
    throw new Error('Incorrect email or password.');
  }

  await apiRequest<{deleted: boolean}>('/api/auth/preview-delete-account', {
    method: 'POST',
    body: JSON.stringify({
      email: trimmedEmail,
      totpCode: params.totpCode?.trim() || undefined,
    }),
  });
}
