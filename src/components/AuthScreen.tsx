import React, {useEffect, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  IdCard,
  Lock,
  Mail,
  MapPin,
  MessagesSquare,
  ShieldCheck,
  User,
} from 'lucide-react';
import {isSupabaseConfigured} from '../lib/supabase';
import {
  checkForgotPasswordEligibility,
  completeForgotPasswordReset,
  confirmTwoFactor,
  resendVerificationEmail,
  signInAccount,
  signOutAccount,
  signUpAccount,
  verifyForgotPasswordTwoFactor,
  verifySignupCode,
  verifyTwoFactorCode,
  type TotpEnrollmentData,
} from '../services/authService';
import {
  GMAIL_VALIDATION_MESSAGE,
  isValidGmailAddress,
} from '../utils/emailValidation';

export interface AuthCompletionPayload {
  mode: 'signin' | 'signup';
  email: string;
  password: string;
  fullName?: string;
  location?: string;
  twoFactorEnabled: boolean;
}

interface AuthScreenProps {
  defaultEmail?: string;
  registeredEmail?: string;
  registeredPassword?: string;
  pendingTwoFactorEmail?: string | null;
  sessionNotice?: string | null;
  onAuthenticated: (payload: AuthCompletionPayload) => void;
  onPasswordResetComplete?: (email: string, newPassword: string) => void;
}

type AuthStep =
  | 'signin'
  | 'signin-2fa'
  | 'forgot-2fa'
  | 'forgot-reset'
  | 'signup'
  | 'signup-2fa';

const BRAND_HIGHLIGHTS = [
  {icon: Briefcase, title: 'Opportunities', subtitle: 'Apply & hire talent'},
  {icon: MessagesSquare, title: 'Communities', subtitle: 'Private live chats'},
  {icon: GraduationCap, title: 'Courses', subtitle: 'Learn from experts'},
  {icon: IdCard, title: 'E-Passports', subtitle: 'Silver & Golden'},
];

export const AuthScreen: React.FC<AuthScreenProps> = ({
  defaultEmail = '',
  registeredEmail,
  registeredPassword,
  pendingTwoFactorEmail,
  sessionNotice,
  onAuthenticated,
  onPasswordResetComplete,
}) => {
  const resolveInitialStep = (): AuthStep => {
    if (pendingTwoFactorEmail) return 'signin-2fa';
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
      if (p === '/signup' || p === '/register' || p === '/create-account') {
        return 'signup';
      }
    }
    return 'signin';
  };

  const [step, setStep] = useState<AuthStep>(resolveInitialStep);
  const [submitting, setSubmitting] = useState(false);

  // Sign-in fields
  const [signInEmail, setSignInEmail] = useState(
    pendingTwoFactorEmail ?? defaultEmail
  );
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPass, setShowSignInPass] = useState(false);
  const [signInError, setSignInError] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [sendingReset, setSendingReset] = useState(false);

  // Sign-up fields
  const [fullName, setFullName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [location, setLocation] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignUpPass, setShowSignUpPass] = useState(false);
  const [signUpError, setSignUpError] = useState('');
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [verificationToken, setVerificationToken] = useState('');
  const [verificationExpiresAt, setVerificationExpiresAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [resendStatus, setResendStatus] = useState('');

  // 2FA QR enrollment & verification state
  const [totpEnrollment, setTotpEnrollment] =
    useState<TotpEnrollmentData | null>(null);
  const [showManualKey, setShowManualKey] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [totpError, setTotpError] = useState('');

  // Forgot-password 2FA recovery state (held strictly in memory)
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetError, setResetError] = useState('');

  useEffect(() => {
    if (pendingTwoFactorEmail) {
      setSignInEmail(pendingTwoFactorEmail);
      setStep('signin-2fa');
      setTotpCode('');
      setTotpError('');
    }
  }, [pendingTwoFactorEmail]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isSignUpStep = step === 'signup' || step === 'signup-2fa';
    const targetPath = isSignUpStep ? '/signup' : '/signin';
    const currentPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const hasVerifyQuery = new URLSearchParams(window.location.search).has('verify');
    if (!hasVerifyQuery && currentPath !== targetPath) {
      window.history.replaceState({}, '', `${targetPath}${window.location.search}`);
    }
    document.title = isSignUpStep ? 'Create account | Kevord' : 'Sign in | Kevord';
  }, [step]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
      if (p === '/signup' || p === '/register' || p === '/create-account') {
        setStep('signup');
      } else {
        setStep('signin');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!confirmationSent || !verificationExpiresAt) {
      return;
    }
    const updateRemaining = () => {
      const remaining = Math.max(
        0,
        Math.ceil((verificationExpiresAt - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [confirmationSent, verificationExpiresAt]);

  const formatCountdown = (totalSeconds: number): string => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const activeTopTab: 'signin' | 'signup' =
    step === 'signup' || step === 'signup-2fa' ? 'signup' : 'signin';

  const switchMode = async (nextMode: 'signin' | 'signup') => {
    if (step === 'signin-2fa') {
      await signOutAccount();
    }
    setStep(nextMode);
    if (typeof window !== 'undefined') {
      const targetPath = nextMode === 'signup' ? '/signup' : '/signin';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
    setSignInError('');
    setResetNotice('');
    setSignUpError('');
    setTotpError('');
    setTotpCode('');
    setShowManualKey(false);
    setConfirmationSent(false);
    setVerificationToken('');
    setVerificationExpiresAt(null);
    setSecondsLeft(0);
    setVerifyCode('');
    setVerifyError('');
    setResendStatus('');
    setResetToken('');
    setNewPassword('');
    setConfirmNewPassword('');
    setShowNewPassword(false);
    setResetError('');
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = signInEmail.trim();
    if (!isValidGmailAddress(trimmedEmail)) {
      setSignInError(GMAIL_VALIDATION_MESSAGE);
      return;
    }
    if (!signInPassword.trim()) {
      setSignInError('Please enter your password.');
      return;
    }
    if (
      !isSupabaseConfigured &&
      registeredEmail &&
      registeredPassword &&
      (trimmedEmail.toLowerCase() !== registeredEmail.toLowerCase() ||
        signInPassword !== registeredPassword)
    ) {
      setSignInError('Incorrect email or password.');
      return;
    }

    setSubmitting(true);
    setSignInError('');
    try {
      const result = await signInAccount(trimmedEmail, signInPassword);
      if (result.requiresTwoFactor) {
        setTotpCode('');
        setTotpError('');
        setStep('signin-2fa');
      } else {
        onAuthenticated({
          mode: 'signin',
          email: trimmedEmail,
          password: signInPassword,
          twoFactorEnabled: false,
        });
      }
    } catch (err) {
      setSignInError(
        err instanceof Error ? err.message : 'Unable to sign in.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySignInTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = totpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(digits)) {
      setTotpError('Enter the 6-digit code from Google Authenticator.');
      return;
    }

    setSubmitting(true);
    setTotpError('');
    try {
      await verifyTwoFactorCode(digits, signInEmail.trim());
      onAuthenticated({
        mode: 'signin',
        email: signInEmail.trim(),
        password: signInPassword,
        twoFactorEnabled: true,
      });
    } catch (err) {
      setTotpError(
        err instanceof Error ? err.message : 'Invalid verification code.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedEmail = signUpEmail.trim();
    const trimmedLocation = location.trim();

    if (trimmedName.length < 2) {
      setSignUpError('Please enter your full name.');
      return;
    }
    if (!isValidGmailAddress(trimmedEmail)) {
      setSignUpError(GMAIL_VALIDATION_MESSAGE);
      return;
    }
    if (!trimmedLocation) {
      setSignUpError('Please enter your city or country.');
      return;
    }
    if (signUpPassword.length < 8) {
      setSignUpError('Password must be at least 8 characters.');
      return;
    }
    if (signUpPassword !== confirmPassword) {
      setSignUpError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    setSignUpError('');
    try {
      const res = await signUpAccount({
        fullName: trimmedName,
        location: trimmedLocation,
        email: trimmedEmail,
        password: signUpPassword,
      });
      if (res.emailConfirmationRequired) {
        const expAt =
          typeof res.expiresAt === 'number' && res.expiresAt > Date.now()
            ? res.expiresAt
            : Date.now() + (res.expiresInSeconds ?? 300) * 1000;
        setVerificationToken(res.verificationToken ?? '');
        setVerificationExpiresAt(expAt);
        setSecondsLeft(Math.max(0, Math.ceil((expAt - Date.now()) / 1000)));
        setVerifyCode('');
        setVerifyError('');
        setResendStatus('');
        setConfirmationSent(true);
        return;
      }
      if (res.enrollment) {
        setTotpEnrollment(res.enrollment);
        setTotpCode('');
        setTotpError('');
        setShowManualKey(false);
        setStep('signup-2fa');
      }
    } catch (err) {
      setSignUpError(
        err instanceof Error ? err.message : 'Could not create account.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSignUpTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = totpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(digits)) {
      setTotpError('Enter the 6-digit code shown in Google Authenticator.');
      return;
    }

    setSubmitting(true);
    setTotpError('');
    try {
      await confirmTwoFactor(digits, signUpEmail.trim());
      onAuthenticated({
        mode: 'signup',
        fullName: fullName.trim(),
        location: location.trim(),
        email: signUpEmail.trim(),
        password: signUpPassword,
        twoFactorEnabled: true,
      });
    } catch (err) {
      setTotpError(
        err instanceof Error ? err.message : 'Verification failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setSignInError('');
    setResetNotice('');
    setResetError('');
    const trimmedEmail = signInEmail.trim();
    if (!trimmedEmail || !isValidGmailAddress(trimmedEmail)) {
      setSignInError('Enter your @gmail.com email address first to reset your password.');
      return;
    }
    setSendingReset(true);
    try {
      await checkForgotPasswordEligibility(trimmedEmail);
      setResetEmail(trimmedEmail);
      setResetToken('');
      setTotpCode('');
      setTotpError('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowNewPassword(false);
      setStep('forgot-2fa');
    } catch (err) {
      setSignInError(
        err instanceof Error
          ? err.message
          : 'Password reset is only available for accounts with 2FA enabled.'
      );
    } finally {
      setSendingReset(false);
    }
  };

  const handleVerifyForgotTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = totpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(digits)) {
      setTotpError('Enter the 6-digit code from Google Authenticator.');
      return;
    }

    setSubmitting(true);
    setTotpError('');
    try {
      const {resetToken: issuedToken} = await verifyForgotPasswordTwoFactor(
        resetEmail,
        digits
      );
      setResetToken(issuedToken);
      setTotpCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowNewPassword(false);
      setResetError('');
      setStep('forgot-reset');
    } catch (err) {
      setTotpError(
        err instanceof Error ? err.message : 'Invalid verification code.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompletePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setResetError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setResetError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    setResetError('');
    try {
      const res = await completeForgotPasswordReset(resetToken, newPassword);
      const updatedEmail = res.email ?? resetEmail;
      onPasswordResetComplete?.(updatedEmail, newPassword);
      setSignInEmail(updatedEmail);
      setSignInPassword('');
      setResetToken('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowNewPassword(false);
      setResetNotice('Password updated! Sign in with your new password.');
      setStep('signin');
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : 'Could not update your password.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const headerCopy = {
    signin: {
      title: 'Welcome back',
      subtitle:
        'Sign in with your email address and password to enter your workspace.',
    },
    'signin-2fa': {
      title: 'Verify 2FA',
      subtitle: `Enter the rotating 6-digit code from Google Authenticator for ${signInEmail.trim()}.`,
    },
    'forgot-2fa': {
      title: 'Reset password',
      subtitle: `Enter the 6-digit code from Google Authenticator for ${resetEmail}.`,
    },
    'forgot-reset': {
      title: 'New password',
      subtitle: `Choose and confirm a new password for ${resetEmail}.`,
    },
    signup: {
      title: 'Create account',
      subtitle:
        'Use your email address and password to join communities, courses, and opportunities.',
    },
    'signup-2fa': {
      title: 'Set up 2FA',
      subtitle:
        'Scan this QR code with your authenticator app and enter the 6-digit code below.',
    },
  }[step];

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#0D0720] px-4 py-6 text-[#1F2937] sm:px-6 min-[701px]:h-screen min-[701px]:min-h-0 min-[701px]:px-8 min-[701px]:py-0">
      {/* Layered Aurora Mesh Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_#4C1D95_0%,_#1E1046_38%,_#0D0720_76%)]" />
        <div className="absolute -top-32 -left-24 h-[520px] w-[520px] rounded-full bg-[#7C3AED]/40 blur-[120px]" />
        <div className="absolute top-1/4 -right-28 h-[480px] w-[480px] rounded-full bg-[#4F46E5]/35 blur-[130px]" />
        <div className="absolute -bottom-36 left-1/3 h-[440px] w-[440px] rounded-full bg-[#06B6D4]/20 blur-[130px]" />
        <div className="absolute right-1/4 bottom-0 h-[320px] w-[320px] rounded-full bg-[#A855F7]/25 blur-[110px]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(221,214,254,0.22)_1px,transparent_1px)] [background-size:28px_28px]" />
      </div>

      {/* Joined Two-Column Card (equal 50/50 width, no gap, no scrollbar) */}
      <div className="relative z-10 grid w-full max-w-[960px] grid-cols-1 items-stretch gap-0 overflow-hidden rounded-[22px] border border-white/20 shadow-[0_28px_80px_rgba(7,3,24,0.55)] min-[701px]:h-[min(604px,calc(100vh-2.5rem))] min-[701px]:grid-cols-2">
        {/* Left Div: Website Name, Logo & Short Feature Highlights */}
        <section className="flex flex-col justify-between border-b border-white/15 bg-white/[0.08] p-6 text-white backdrop-blur-xl sm:p-8 min-[701px]:col-span-1 min-[701px]:border-r min-[701px]:border-b-0">
          <div>
            <h1 className="font-display text-[28px] leading-[1.16] font-semibold tracking-tight text-white sm:text-[32px]">
              Your workspace to learn, connect, and grow.
            </h1>

            <p className="mt-3 text-[13.5px] leading-[1.6] text-[#DDD6FE]/85">
              Everything you need in one place with Kevord.
            </p>

            <div className="mt-7 grid grid-cols-2 gap-3">
              {BRAND_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-[14px] border border-white/15 bg-white/[0.07] p-3.5 backdrop-blur-sm"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-white/15 bg-[#7C3AED]/45 text-[#EDE9FE]">
                      <Icon size={15} />
                    </span>
                    <h2 className="mt-2.5 font-display text-[13.5px] font-semibold text-white">
                      {item.title}
                    </h2>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-[#DDD6FE]/75">
                      {item.subtitle}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex items-center gap-2 text-[12px] font-medium text-[#EDE9FE]/85">
            <CheckCircle2 size={14} className="shrink-0" />
            <span>One account for everything on Kevord</span>
          </div>
        </section>

        {/* Right Div: Sign In & Sign Up Panel */}
        <section className="flex min-h-0 bg-white min-[701px]:col-span-1">
          <div className="flex w-full flex-col overflow-hidden bg-white">
            {/* Top Header */}
            <div className="shrink-0 border-b border-[#E7E6EB] bg-gradient-to-br from-[#F8F7FC] via-white to-[#EDE9FE]/55 px-6 pt-6 pb-4 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-[22px] font-semibold tracking-tight text-[#1F2937]">
                  {headerCopy.title}
                </h2>

                <div className="inline-flex shrink-0 rounded-[10px] border border-[#E7E6EB] bg-[#F6F5FA] p-1">
                  <button
                    type="button"
                    onClick={() => void switchMode('signin')}
                    className={`rounded-[8px] px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activeTopTab === 'signin'
                        ? 'bg-white text-[#4C1D95] shadow-xs'
                        : 'text-[#6B7280] hover:text-[#1F2937]'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => void switchMode('signup')}
                    className={`rounded-[8px] px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activeTopTab === 'signup'
                        ? 'bg-white text-[#4C1D95] shadow-xs'
                        : 'text-[#6B7280] hover:text-[#1F2937]'
                    }`}
                  >
                    Sign up
                  </button>
                </div>
              </div>

              <p className="mt-2 min-h-[36px] text-[13px] leading-[19px] text-[#6B7280]">
                {headerCopy.subtitle}
              </p>
            </div>

            {/* Form Body */}
            <div className="flex flex-1 flex-col px-6 py-5 sm:px-8">
              {step === 'signin' && (
                <form
                  onSubmit={handleSignInSubmit}
                  className="flex flex-1 flex-col justify-center gap-4"
                >
                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[#374151]">
                      Email address
                    </label>
                    <div className="relative">
                      <Mail
                        size={16}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6B7280]"
                      />
                      <input
                        type="email"
                        autoComplete="email"
                        value={signInEmail}
                        onChange={(e) => setSignInEmail(e.target.value)}
                        placeholder="example@gmail.com"
                        className="h-[46px] w-full rounded-[11px] border border-[#E7E6EB] bg-white pr-3.5 pl-10 text-[13.5px] text-[#1F2937] placeholder:text-[#9CA3AF] transition-colors focus:border-[#6D28D9] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[#374151]">
                      Password
                    </label>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6B7280]"
                      />
                      <input
                        type={showSignInPass ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={signInPassword}
                        onChange={(e) => setSignInPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="h-[46px] w-full rounded-[11px] border border-[#E7E6EB] bg-white pr-10 pl-10 text-[13.5px] text-[#1F2937] placeholder:text-[#9CA3AF] transition-colors focus:border-[#6D28D9] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignInPass((prev) => !prev)}
                        aria-label={
                          showSignInPass ? 'Hide password' : 'Show password'
                        }
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-[#6B7280] hover:text-[#4C1D95] cursor-pointer"
                      >
                        {showSignInPass ? (
                          <EyeOff size={16} />
                        ) : (
                          <Eye size={16} />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="-mt-1.5 flex justify-end">
                    <button
                      type="button"
                      disabled={sendingReset}
                      onClick={() => void handleForgotPassword()}
                      className="text-[12px] font-semibold text-[#6D28D9] hover:text-[#4C1D95] hover:underline disabled:opacity-60 cursor-pointer"
                    >
                      {sendingReset ? 'Checking 2FA...' : 'Forgot password?'}
                    </button>
                  </div>

                  {sessionNotice && (
                    <p className="rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] font-medium text-[#92400E]">
                      {sessionNotice}
                    </p>
                  )}

                  {resetNotice && (
                    <p className="rounded-[10px] border border-[#BBF7D0] bg-[#DCFCE7]/70 px-3 py-2 text-[12px] font-medium text-[#166534]">
                      {resetNotice}
                    </p>
                  )}

                  {signInError && (
                    <p className="rounded-[10px] border border-[#FECACA] bg-[#FEE2E2]/60 px-3 py-2 text-[12px] font-medium text-[#DC2626]">
                      {signInError}
                    </p>
                  )}

                  <div className="space-y-3.5 pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-[#6D28D9] to-[#4C1D95] px-5 text-[14px] font-semibold text-white shadow-[0_10px_24px_rgba(109,40,217,0.32)] transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      <span>{submitting ? 'Checking...' : 'Sign in'}</span>
                      <ArrowRight size={16} />
                    </button>

                    <p className="text-center text-[13px] text-[#6B7280]">
                      Don&apos;t have an account?{' '}
                      <button
                        type="button"
                        onClick={() => void switchMode('signup')}
                        className="font-semibold text-[#6D28D9] hover:text-[#4C1D95] hover:underline cursor-pointer"
                      >
                        Sign up
                      </button>
                    </p>
                  </div>
                </form>
              )}

              {step === 'signin-2fa' && (
                <form
                  onSubmit={handleVerifySignInTotp}
                  className="flex flex-1 flex-col gap-4"
                >
                  <div className="flex items-center gap-3 rounded-[12px] border border-[#DDD6FE] bg-[#F8F7FC] px-4 py-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EDE9FE] text-[#4C1D95]">
                      <ShieldCheck size={20} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#1F2937]">
                        Google Authenticator required
                      </div>
                      <div className="text-[12px] text-[#6B7280]">
                        Codes refresh automatically every 30 seconds.
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[#4B5563]">
                      6-digit authentication code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      autoFocus
                      value={totpCode}
                      onChange={(e) =>
                        setTotpCode(
                          e.target.value.replace(/\D/g, '').slice(0, 6)
                        )
                      }
                      placeholder="000000"
                      className="h-[46px] w-full rounded-[11px] border border-[#E7E6EB] bg-white px-4 text-center font-mono text-[18px] font-semibold tracking-[0.35em] text-[#1F2937] tabular-nums placeholder:tracking-[0.25em] placeholder:text-[#9CA3AF] focus:border-[#6D28D9] focus:outline-none"
                    />
                  </div>

                  {totpError && (
                    <p className="rounded-[10px] border border-[#FECACA] bg-[#FEE2E2]/60 px-3 py-2 text-[12px] font-medium text-[#DC2626]">
                      {totpError}
                    </p>
                  )}

                  <div className="mt-auto space-y-3 pt-4">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex h-[44px] w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-[#6D28D9] to-[#4C1D95] px-5 text-[14px] font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      <span>
                        {submitting ? 'Verifying...' : 'Verify & sign in'}
                      </span>
                      <ArrowRight size={16} />
                    </button>

                    <button
                      type="button"
                      onClick={() => void switchMode('signin')}
                      className="mx-auto flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#6B7280] hover:text-[#4C1D95] cursor-pointer"
                    >
                      <ArrowLeft size={14} />
                      <span>Back to sign in</span>
                    </button>
                  </div>
                </form>
              )}

              {step === 'forgot-2fa' && (
                <form
                  onSubmit={handleVerifyForgotTotp}
                  className="flex flex-1 flex-col justify-center gap-4"
                >
                  <div className="flex items-center gap-3 rounded-[12px] border border-[#DDD6FE] bg-[#F8F7FC] px-4 py-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EDE9FE] text-[#4C1D95]">
                      <ShieldCheck size={20} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#1F2937]">
                        2FA verification required
                      </div>
                      <div className="text-[12px] text-[#6B7280]">
                        Verify your identity with Google Authenticator to change your password.
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[#4B5563]">
                      6-digit authentication code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      autoFocus
                      value={totpCode}
                      onChange={(e) =>
                        setTotpCode(
                          e.target.value.replace(/\D/g, '').slice(0, 6)
                        )
                      }
                      placeholder="000000"
                      className="h-[46px] w-full rounded-[11px] border border-[#E7E6EB] bg-white px-4 text-center font-mono text-[18px] font-semibold tracking-[0.35em] text-[#1F2937] tabular-nums placeholder:tracking-[0.25em] placeholder:text-[#9CA3AF] focus:border-[#6D28D9] focus:outline-none"
                    />
                  </div>

                  {totpError && (
                    <p className="rounded-[10px] border border-[#FECACA] bg-[#FEE2E2]/60 px-3 py-2 text-[12px] font-medium text-[#DC2626]">
                      {totpError}
                    </p>
                  )}

                  <div className="space-y-3 pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-[#6D28D9] to-[#4C1D95] px-5 text-[14px] font-semibold text-white shadow-[0_10px_24px_rgba(109,40,217,0.32)] transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      <span>{submitting ? 'Verifying...' : 'Verify code'}</span>
                      <ArrowRight size={16} />
                    </button>

                    <button
                      type="button"
                      onClick={() => void switchMode('signin')}
                      className="mx-auto flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#6B7280] hover:text-[#4C1D95] cursor-pointer"
                    >
                      <ArrowLeft size={14} />
                      <span>Back to sign in</span>
                    </button>
                  </div>
                </form>
              )}

              {step === 'forgot-reset' && (
                <form
                  onSubmit={handleCompletePasswordReset}
                  className="flex flex-1 flex-col justify-center gap-4"
                >
                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[#374151]">
                      New password
                    </label>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6B7280]"
                      />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        autoFocus
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="h-[46px] w-full rounded-[11px] border border-[#E7E6EB] bg-white pr-10 pl-10 text-[13.5px] text-[#1F2937] placeholder:text-[#9CA3AF] transition-colors focus:border-[#6D28D9] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={
                          showNewPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-[#6B7280] hover:text-[#4C1D95] cursor-pointer"
                      >
                        {showNewPassword ? (
                          <EyeOff size={16} />
                        ) : (
                          <Eye size={16} />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[#374151]">
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6B7280]"
                      />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Confirm new password"
                        className="h-[46px] w-full rounded-[11px] border border-[#E7E6EB] bg-white pr-3.5 pl-10 text-[13.5px] text-[#1F2937] placeholder:text-[#9CA3AF] transition-colors focus:border-[#6D28D9] focus:outline-none"
                      />
                    </div>
                  </div>

                  {resetError && (
                    <p className="rounded-[10px] border border-[#FECACA] bg-[#FEE2E2]/60 px-3 py-2 text-[12px] font-medium text-[#DC2626]">
                      {resetError}
                    </p>
                  )}

                  <div className="space-y-3 pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-[#6D28D9] to-[#4C1D95] px-5 text-[14px] font-semibold text-white shadow-[0_10px_24px_rgba(109,40,217,0.32)] transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      <span>
                        {submitting ? 'Updating...' : 'Update password'}
                      </span>
                      <ArrowRight size={16} />
                    </button>

                    <button
                      type="button"
                      onClick={() => void switchMode('signin')}
                      className="mx-auto flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#6B7280] hover:text-[#4C1D95] cursor-pointer"
                    >
                      <ArrowLeft size={14} />
                      <span>Back to sign in</span>
                    </button>
                  </div>
                </form>
              )}

              {step === 'signup' && confirmationSent && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const digits = verifyCode.replace(/\D/g, '').slice(0, 6);
                    if (secondsLeft <= 0) {
                      setVerifyError(
                        'Your verification code has expired. Please request a new code.'
                      );
                      return;
                    }
                    if (digits.length !== 6) {
                      setVerifyError(
                        'Enter the 6-digit verification code sent to your email.'
                      );
                      return;
                    }
                    setVerifyingCode(true);
                    setVerifyError('');
                    setResendStatus('');
                    try {
                      await verifySignupCode({
                        email: signUpEmail.trim(),
                        code: digits,
                        verificationToken,
                      });
                      try {
                        const signInRes = await signInAccount(
                          signUpEmail.trim(),
                          signUpPassword
                        );
                        onAuthenticated({
                          mode: 'signup',
                          fullName: fullName.trim(),
                          location: location.trim(),
                          email: signUpEmail.trim(),
                          password: signUpPassword,
                          twoFactorEnabled: signInRes.requiresTwoFactor,
                        });
                      } catch {
                        await switchMode('signin');
                        setSignInEmail(signUpEmail.trim());
                        setResetNotice(
                          'Email verified! Sign in with your email and password.'
                        );
                      }
                    } catch (err) {
                      setVerifyError(
                        err instanceof Error
                          ? err.message
                          : 'Invalid or expired verification code.'
                      );
                    } finally {
                      setVerifyingCode(false);
                    }
                  }}
                  className="flex flex-1 flex-col justify-center gap-4 py-2 text-center"
                >
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EDE9FE] text-[#6D28D9]">
                    <Mail size={22} />
                  </div>
                  <div>
                    <h3 className="font-display text-[17px] font-semibold text-[#1F2937]">
                      Verify your Kevord email
                    </h3>
                    <p className="mt-1 text-[13px] text-[#6B7280]">
                      We sent a 6-digit code from <strong>Kevord</strong> to{' '}
                      <span className="font-semibold text-[#1F2937]">
                        {signUpEmail.trim()}
                      </span>
                      .
                    </p>
                  </div>

                  <div className="flex justify-center">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold tabular-nums ${
                        secondsLeft <= 0
                          ? 'border-[#FECACA] bg-[#FEE2E2] text-[#DC2626]'
                          : secondsLeft <= 60
                          ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
                          : 'border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6]'
                      }`}
                    >
                      <Clock size={13} />
                      {secondsLeft <= 0
                        ? 'Code expired — request a new one'
                        : `Code expires in ${formatCountdown(secondsLeft)}`}
                    </span>
                  </div>

                  <div className="text-left">
                    <label className="mb-1 block text-center text-[12px] font-semibold text-[#4B5563]">
                      Enter 6-digit verification code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      autoFocus
                      value={verifyCode}
                      disabled={verifyingCode || secondsLeft <= 0}
                      onChange={(e) => {
                        setVerifyCode(
                          e.target.value.replace(/\D/g, '').slice(0, 6)
                        );
                        if (verifyError) setVerifyError('');
                      }}
                      placeholder="000000"
                      className="h-[48px] w-full rounded-[11px] border border-[#E7E6EB] bg-white px-4 text-center font-mono text-[20px] font-bold tracking-[0.35em] text-[#4C1D95] tabular-nums placeholder:tracking-[0.28em] placeholder:text-[#9CA3AF] focus:border-[#6D28D9] focus:outline-none disabled:bg-[#F9FAFB] disabled:text-[#9CA3AF]"
                    />
                  </div>

                  {verifyError && (
                    <p className="rounded-[10px] border border-[#FECACA] bg-[#FEE2E2]/60 px-3 py-2 text-[12px] font-medium text-[#DC2626]">
                      {verifyError}
                    </p>
                  )}

                  {resendStatus && (
                    <p className="flex items-center justify-center gap-1.5 text-[12px] font-medium text-[#4C1D95]">
                      <CheckCircle2 size={14} className="shrink-0 text-[#16A34A]" />
                      <span>{resendStatus}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={
                      verifyingCode ||
                      secondsLeft <= 0 ||
                      verifyCode.replace(/\D/g, '').length !== 6
                    }
                    className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-[#6D28D9] to-[#4C1D95] px-5 text-[14px] font-semibold text-white shadow-[0_10px_24px_rgba(109,40,217,0.28)] transition-opacity hover:opacity-95 disabled:opacity-55 cursor-pointer"
                  >
                    <span>
                      {verifyingCode ? 'Verifying...' : 'Verify & activate account'}
                    </span>
                    <ArrowRight size={16} />
                  </button>

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={resendingEmail}
                      onClick={async () => {
                        setResendingEmail(true);
                        setResendStatus('');
                        setVerifyError('');
                        try {
                          const resent = await resendVerificationEmail(
                            signUpEmail.trim()
                          );
                          if (resent.verificationToken) {
                            setVerificationToken(resent.verificationToken);
                          }
                          const expAt =
                            typeof resent.expiresAt === 'number' &&
                            resent.expiresAt > Date.now()
                              ? resent.expiresAt
                              : Date.now() +
                                (resent.expiresInSeconds ?? 300) * 1000;
                          setVerificationExpiresAt(expAt);
                          setSecondsLeft(
                            Math.max(0, Math.ceil((expAt - Date.now()) / 1000))
                          );
                          setVerifyCode('');
                          setResendStatus(
                            'New 6-digit code sent from Kevord (valid for 5 minutes).'
                          );
                        } catch (err) {
                          setVerifyError(
                            err instanceof Error
                              ? err.message
                              : 'Unable to resend verification code.'
                          );
                        } finally {
                          setResendingEmail(false);
                        }
                      }}
                      className="h-[40px] rounded-[11px] border border-[#DDD6FE] bg-white px-4 text-[13px] font-semibold text-[#4C1D95] hover:bg-[#EDE9FE] disabled:opacity-60 cursor-pointer"
                    >
                      {resendingEmail ? 'Sending...' : 'Resend code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void switchMode('signin')}
                      className="h-[40px] rounded-[11px] px-4 text-[13px] font-semibold text-[#6B7280] hover:text-[#4C1D95] cursor-pointer"
                    >
                      Back to sign in
                    </button>
                  </div>
                </form>
              )}

              {step === 'signup' && !confirmationSent && (
                <form
                  onSubmit={handleSignUpSubmit}
                  className="flex flex-1 flex-col justify-center gap-3.5"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[12px] font-semibold text-[#374151]">
                        Full name
                      </label>
                      <div className="relative">
                        <User
                          size={15}
                          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6B7280]"
                        />
                        <input
                          type="text"
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Your Name"
                          className="h-[42px] w-full rounded-[11px] border border-[#E7E6EB] bg-white pr-3 pl-9 text-[13px] text-[#1F2937] placeholder:text-[#9CA3AF] focus:border-[#6D28D9] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[12px] font-semibold text-[#374151]">
                        Location
                      </label>
                      <div className="relative">
                        <MapPin
                          size={15}
                          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6B7280]"
                        />
                        <input
                          type="text"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder="City, Pakistan"
                          className="h-[42px] w-full rounded-[11px] border border-[#E7E6EB] bg-white pr-3 pl-9 text-[13px] text-[#1F2937] placeholder:text-[#9CA3AF] focus:border-[#6D28D9] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-[#374151]">
                      Email address
                    </label>
                    <div className="relative">
                      <Mail
                        size={16}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6B7280]"
                      />
                      <input
                        type="email"
                        autoComplete="email"
                        value={signUpEmail}
                        onChange={(e) => setSignUpEmail(e.target.value)}
                        placeholder="example@gmail.com"
                        className="h-[42px] w-full rounded-[11px] border border-[#E7E6EB] bg-white pr-3.5 pl-10 text-[13px] text-[#1F2937] placeholder:text-[#9CA3AF] focus:border-[#6D28D9] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-[#374151]">
                      Password
                    </label>
                    <div className="relative">
                      <Lock
                        size={15}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6B7280]"
                      />
                      <input
                        type={showSignUpPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={signUpPassword}
                        onChange={(e) => setSignUpPassword(e.target.value)}
                        placeholder="Enter the password"
                        className="h-[42px] w-full rounded-[11px] border border-[#E7E6EB] bg-white pr-10 pl-10 text-[13px] text-[#1F2937] placeholder:text-[#9CA3AF] focus:border-[#6D28D9] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignUpPass((prev) => !prev)}
                        aria-label={
                          showSignUpPass ? 'Hide password' : 'Show password'
                        }
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-[#6B7280] hover:text-[#4C1D95] cursor-pointer"
                      >
                        {showSignUpPass ? (
                          <EyeOff size={15} />
                        ) : (
                          <Eye size={15} />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-[#374151]">
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock
                        size={15}
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6B7280]"
                      />
                      <input
                        type={showSignUpPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm the password"
                        className="h-[42px] w-full rounded-[11px] border border-[#E7E6EB] bg-white pr-3.5 pl-10 text-[13px] text-[#1F2937] placeholder:text-[#9CA3AF] focus:border-[#6D28D9] focus:outline-none"
                      />
                    </div>
                  </div>

                  {signUpError && (
                    <p className="rounded-[10px] border border-[#FECACA] bg-[#FEE2E2]/60 px-3 py-1.5 text-[12px] font-medium text-[#DC2626]">
                      {signUpError}
                    </p>
                  )}

                  <div className="space-y-3 pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-[#6D28D9] to-[#4C1D95] px-5 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_rgba(109,40,217,0.32)] transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      <span>
                        {submitting
                          ? 'Creating account...'
                          : 'Create account & continue'}
                      </span>
                      <ArrowRight size={15} />
                    </button>

                    <p className="text-center text-[13px] text-[#6B7280]">
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => void switchMode('signin')}
                        className="font-semibold text-[#6D28D9] hover:text-[#4C1D95] hover:underline cursor-pointer"
                      >
                        Sign in
                      </button>
                    </p>
                  </div>
                </form>
              )}

              {step === 'signup-2fa' && totpEnrollment && (
                <form
                  onSubmit={handleConfirmSignUpTotp}
                  className="flex flex-1 flex-col gap-3"
                >
                  <div className="flex items-center gap-4 rounded-[12px] border border-[#E7E6EB] bg-[#F8F7FC] p-3">
                    <img
                      src={totpEnrollment.qrDataUrl}
                      alt="Google Authenticator QR code"
                      className="h-[104px] w-[104px] shrink-0 rounded-[8px] border border-[#E7E6EB] bg-white p-1"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="text-[13px] font-semibold text-[#1F2937]">
                        Scan in Google Authenticator
                      </div>
                      <p className="text-[12px] leading-snug text-[#6B7280]">
                        Open Google Authenticator, tap + then Scan a QR code,
                        and enter the 6-digit code below.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowManualKey((prev) => !prev)}
                        className="text-[11px] font-semibold text-[#6D28D9] hover:underline cursor-pointer"
                      >
                        {showManualKey
                          ? 'Hide setup key'
                          : "Can't scan? Show setup key"}
                      </button>
                      {showManualKey && (
                        <div className="truncate rounded-[6px] border border-[#DDD6FE] bg-white px-2 py-1 font-mono text-[11px] font-semibold text-[#4C1D95]">
                          {totpEnrollment.manualSecret}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-[#4B5563]">
                      Enter 6-digit code from app
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      autoFocus
                      value={totpCode}
                      onChange={(e) =>
                        setTotpCode(
                          e.target.value.replace(/\D/g, '').slice(0, 6)
                        )
                      }
                      placeholder="000000"
                      className="h-[42px] w-full rounded-[11px] border border-[#E7E6EB] bg-white px-4 text-center font-mono text-[17px] font-semibold tracking-[0.35em] text-[#1F2937] tabular-nums placeholder:tracking-[0.25em] placeholder:text-[#9CA3AF] focus:border-[#6D28D9] focus:outline-none"
                    />
                  </div>

                  {totpError && (
                    <p className="rounded-[10px] border border-[#FECACA] bg-[#FEE2E2]/60 px-3 py-1.5 text-[12px] font-medium text-[#DC2626]">
                      {totpError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex h-[42px] w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-[#6D28D9] to-[#4C1D95] px-5 text-[14px] font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    <span>
                      {submitting
                        ? 'Confirming...'
                        : 'Verify & complete sign up'}
                    </span>
                    <ArrowRight size={16} />
                  </button>

                  <div className="mt-auto flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => void switchMode('signup')}
                      className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#6B7280] hover:text-[#4C1D95] cursor-pointer"
                    >
                      <ArrowLeft size={13} />
                      <span>Back to account details</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        onAuthenticated({
                          mode: 'signup',
                          fullName: fullName.trim(),
                          location: location.trim(),
                          email: signUpEmail.trim(),
                          password: signUpPassword,
                          twoFactorEnabled: false,
                        })
                      }
                      className="text-[12px] font-semibold text-[#6D28D9] hover:text-[#4C1D95] hover:underline disabled:opacity-60 cursor-pointer"
                    >
                      Skip for now
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
