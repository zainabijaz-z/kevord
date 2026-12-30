import React, {useState} from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  confirmTwoFactor,
  disableTwoFactor,
  setupTwoFactor,
  type TotpEnrollmentData,
} from '../services/authService';
import type {
  MessageRetentionPeriod,
  SettingsState,
  UserProfile,
} from '../types';
import {
  DEFAULT_MESSAGE_RETENTION,
  MESSAGE_RETENTION_OPTIONS,
} from '../utils/communityLocalStore';
import {
  GMAIL_VALIDATION_MESSAGE,
  isValidGmailAddress,
} from '../utils/emailValidation';
import {
  applyAppTheme,
  getStoredTheme,
  type AppTheme,
} from '../utils/theme';

type BooleanSettingKey =
  | 'emailDigest'
  | 'liveSessionReminders'
  | 'jobMatchAlerts'
  | 'publicPassport'
  | 'openToRecruiters';

interface SettingsViewProps {
  profile: UserProfile;
  settings: SettingsState;
  onToggleSetting: (key: BooleanSettingKey) => void;
  onChangeMessageRetention?: (period: MessageRetentionPeriod) => void;
  onUpdateEmail: (nextEmail: string) => Promise<void> | void;
  onChangePassword: (nextPassword: string) => Promise<void> | void;
  onToggleTwoFactor: (enabled: boolean) => void;
  onLogout: () => void;
  onDeleteAccount: (payload: {
    email: string;
    password: string;
    totpCode?: string;
  }) => Promise<void> | void;
  theme?: AppTheme;
  onChangeTheme?: (theme: AppTheme) => void;
}

const SETTING_ROWS: {
  key: BooleanSettingKey;
  title: string;
  description: string;
}[] = [
  {
    key: 'emailDigest',
    title: 'Weekly community digest',
    description:
      'Receive a summary of top engineering guides and replies every Monday.',
  },
  {
    key: 'liveSessionReminders',
    title: 'Live session reminders',
    description:
      'Get notified 30 minutes before enrolled lab workshops begin.',
  },
  {
    key: 'jobMatchAlerts',
    title: 'Skill-matched role alerts',
    description:
      'Notify when verified partner teams post roles matching your passport.',
  },
  {
    key: 'publicPassport',
    title: 'Public E-Passport verification',
    description:
      'Allow anyone with your verification link to inspect verified skill scores.',
  },
  {
    key: 'openToRecruiters',
    title: 'Recruiter visibility',
    description:
      'Highlight your availability status in verified talent searches.',
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onToggleSetting,
  onChangeMessageRetention,
  onUpdateEmail,
  onChangePassword,
  onToggleTwoFactor,
  onLogout,
  onDeleteAccount,
  theme,
  onChangeTheme,
}) => {
  const [localTheme, setLocalTheme] = useState<AppTheme>(() =>
    getStoredTheme()
  );
  const activeTheme: AppTheme = theme ?? localTheme;

  const handleSelectTheme = (nextTheme: AppTheme) => {
    setLocalTheme(nextTheme);
    applyAppTheme(nextTheme);
    onChangeTheme?.(nextTheme);
  };

  const messageRetention: MessageRetentionPeriod =
    settings.messageRetention ?? DEFAULT_MESSAGE_RETENTION;
  const currentEmail = settings.accountEmail ?? 'official@kevord.com';
  const twoFactorEnabled = Boolean(settings.twoFactorEnabled);

  const [emailFormOpen, setEmailFormOpen] = useState(false);
  const [newEmail, setNewEmail] = useState(currentEmail);
  const [emailPassword, setEmailPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);

  const [passwordFormOpen, setPasswordFormOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [twoFaSetupOpen, setTwoFaSetupOpen] = useState(false);
  const [twoFaEnrollment, setTwoFaEnrollment] =
    useState<TotpEnrollmentData | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaError, setTwoFaError] = useState('');
  const [twoFaBusy, setTwoFaBusy] = useState(false);
  const [showManualKey, setShowManualKey] = useState(false);

  const [deleteFormOpen, setDeleteFormOpen] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteTotpCode, setDeleteTotpCode] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newEmail.trim();
    if (!isValidGmailAddress(trimmed)) {
      setEmailError(GMAIL_VALIDATION_MESSAGE);
      return;
    }
    if (!emailPassword.trim()) {
      setEmailError('Enter your current password to confirm.');
      return;
    }
    setEmailSaving(true);
    setEmailError('');
    try {
      await onUpdateEmail(trimmed);
      setEmailPassword('');
      setEmailFormOpen(false);
    } catch (err) {
      setEmailError(
        err instanceof Error ? err.message : 'Unable to update email.'
      );
    } finally {
      setEmailSaving(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword.trim()) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (nextPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (nextPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    setPasswordSaving(true);
    setPasswordError('');
    try {
      await onChangePassword(nextPassword);
      setCurrentPassword('');
      setNextPassword('');
      setConfirmPassword('');
      setPasswordFormOpen(false);
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Unable to update password.'
      );
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleTwoFactorSwitch = async () => {
    if (twoFactorEnabled) {
      setTwoFaBusy(true);
      setTwoFaError('');
      try {
        await disableTwoFactor(currentEmail);
        onToggleTwoFactor(false);
        setTwoFaSetupOpen(false);
        setTwoFaEnrollment(null);
        setTwoFaCode('');
      } catch (err) {
        setTwoFaError(
          err instanceof Error ? err.message : 'Failed to disable 2FA.'
        );
      } finally {
        setTwoFaBusy(false);
      }
      return;
    }

    if (twoFaSetupOpen) {
      setTwoFaSetupOpen(false);
      setTwoFaError('');
      return;
    }

    setTwoFaSetupOpen(true);
    setTwoFaBusy(true);
    setTwoFaError('');
    try {
      const enrollment = await setupTwoFactor(currentEmail);
      setTwoFaEnrollment(enrollment);
      setShowManualKey(false);
      setTwoFaCode('');
    } catch (err) {
      setTwoFaSetupOpen(false);
      setTwoFaError(
        err instanceof Error ? err.message : 'Failed to prepare 2FA QR code.'
      );
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleConfirmTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = twoFaCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(digits)) {
      setTwoFaError('Enter the 6-digit code from your Google Authenticator app.');
      return;
    }
    setTwoFaBusy(true);
    setTwoFaError('');
    try {
      await confirmTwoFactor(digits, currentEmail);
      onToggleTwoFactor(true);
      setTwoFaSetupOpen(false);
      setTwoFaEnrollment(null);
      setTwoFaCode('');
    } catch (err) {
      setTwoFaError(
        err instanceof Error ? err.message : 'Invalid verification code.'
      );
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleDeleteAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = deleteEmail.trim();
    if (!isValidGmailAddress(trimmedEmail)) {
      setDeleteError(GMAIL_VALIDATION_MESSAGE);
      return;
    }
    if (trimmedEmail.toLowerCase() !== currentEmail.trim().toLowerCase()) {
      setDeleteError('Entered email does not match your current account email.');
      return;
    }
    if (!deletePassword) {
      setDeleteError('Enter your password to confirm account deletion.');
      return;
    }

    let cleanedTotp: string | undefined;
    if (twoFactorEnabled) {
      const digits = deleteTotpCode.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(digits)) {
        setDeleteError(
          'Enter the 6-digit 2FA code from Google Authenticator.'
        );
        return;
      }
      cleanedTotp = digits;
    }

    setDeletingAccount(true);
    setDeleteError('');
    try {
      await onDeleteAccount({
        email: trimmedEmail,
        password: deletePassword,
        totpCode: cleanedTotp,
      });
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to delete account.'
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Appearance (Light: white + light purple, Dark: black + light purple) */}
      <section
        className="rounded-[16px] border border-[#E2E8F0] bg-white p-6"
        style={{boxShadow: 'var(--shadow-card)'}}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F5F3FF] text-[#7C3AED]">
            <Palette size={17} />
          </div>
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Appearance
            </h2>
            <p className="text-[12px] text-[#6B7280]">
              Choose your preferred theme.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Light Theme Card */}
          <button
            type="button"
            onClick={() => handleSelectTheme('light')}
            aria-pressed={activeTheme === 'light'}
            className={`group flex flex-col overflow-hidden rounded-[14px] border-2 p-3 text-left transition-all cursor-pointer ${
              activeTheme === 'light'
                ? 'border-[#8B5CF6] bg-[#F5F3FF]'
                : 'border-[#E2E8F0] bg-white hover:border-[#C4B5FD]'
            }`}
          >
            {/* Preview swatch: White + Light Purple */}
            <div
              className="flex h-20 w-full flex-col justify-between rounded-[10px] border p-2.5"
              style={{backgroundColor: '#FFFFFF', borderColor: '#E9E3F5'}}
            >
              <div className="flex items-center justify-between">
                <span
                  className="h-2.5 w-14 rounded-full"
                  style={{backgroundColor: '#C4B5FD'}}
                />
                <span
                  className="h-3.5 w-3.5 rounded-full"
                  style={{backgroundColor: '#A78BFA'}}
                />
              </div>
              <div className="space-y-1.5">
                <span
                  className="block h-2 w-4/5 rounded-full"
                  style={{backgroundColor: '#EDE9FE'}}
                />
                <span
                  className="block h-2 w-1/2 rounded-full"
                  style={{backgroundColor: '#DDD6FE'}}
                />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sun size={15} style={{color: '#7C3AED'}} />
                <div>
                  <div className="text-[13.5px] font-semibold text-[#0F172A]">
                    Light theme
                  </div>
                  <div className="text-[11.5px] text-[#64748B]">
                    White & light purple
                  </div>
                </div>
              </div>
              {activeTheme === 'light' && (
                <span
                  className="flex h-5 w-5 items-center justify-center rounded-full"
                  style={{backgroundColor: '#7C3AED', color: '#FFFFFF'}}
                >
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
            </div>
          </button>

          {/* Dark Theme Card */}
          <button
            type="button"
            onClick={() => handleSelectTheme('dark')}
            aria-pressed={activeTheme === 'dark'}
            className={`group flex flex-col overflow-hidden rounded-[14px] border-2 p-3 text-left transition-all cursor-pointer ${
              activeTheme === 'dark'
                ? 'border-[#A78BFA] bg-[#F5F3FF]'
                : 'border-[#E2E8F0] bg-white hover:border-[#C4B5FD]'
            }`}
          >
            {/* Preview swatch: Black + Light Purple */}
            <div
              className="flex h-20 w-full flex-col justify-between rounded-[10px] border p-2.5"
              style={{backgroundColor: '#09090B', borderColor: '#2C253D'}}
            >
              <div className="flex items-center justify-between">
                <span
                  className="h-2.5 w-14 rounded-full"
                  style={{backgroundColor: '#A78BFA'}}
                />
                <span
                  className="h-3.5 w-3.5 rounded-full"
                  style={{backgroundColor: '#C4B5FD'}}
                />
              </div>
              <div className="space-y-1.5">
                <span
                  className="block h-2 w-4/5 rounded-full"
                  style={{backgroundColor: '#2A1F47'}}
                />
                <span
                  className="block h-2 w-1/2 rounded-full"
                  style={{backgroundColor: '#3E3357'}}
                />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Moon size={15} style={{color: '#A78BFA'}} />
                <div>
                  <div className="text-[13.5px] font-semibold text-[#0F172A]">
                    Dark theme
                  </div>
                  <div className="text-[11.5px] text-[#64748B]">
                    Black & light purple
                  </div>
                </div>
              </div>
              {activeTheme === 'dark' && (
                <span
                  className="flex h-5 w-5 items-center justify-center rounded-full"
                  style={{backgroundColor: '#A78BFA', color: '#09090B'}}
                >
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
            </div>
          </button>
        </div>
      </section>

      {/* Account & Security */}
      <section
        className="rounded-[16px] border border-[#E2E8F0] bg-white p-6"
        style={{boxShadow: 'var(--shadow-card)'}}
      >
        <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
          Account & security
        </h2>

        <div className="mt-3 divide-y divide-[#E2E8F0]">
          {/* 1. Email Change */}
          <div className="py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F1F5F9] text-[#0F172A]">
                  <Mail size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#1F2937]">
                    Email address
                  </div>
                  <div className="mt-0.5 truncate text-[12px] text-[#6B7280]">
                    {currentEmail}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewEmail(currentEmail);
                  setEmailError('');
                  setEmailFormOpen((prev) => !prev);
                }}
                className="h-[34px] shrink-0 rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 text-[12px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                {emailFormOpen ? 'Cancel' : 'Change email'}
              </button>
            </div>

            {emailFormOpen && (
              <form
                onSubmit={handleSaveEmail}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
                    e.preventDefault();
                  }
                }}
                className="mt-3.5 space-y-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#4B5563]">
                      New email address
                    </label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="name@gmail.com"
                      className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#4B5563]">
                      Current password
                    </label>
                    <input
                      type="password"
                      value={emailPassword}
                      onChange={(e) => setEmailPassword(e.target.value)}
                      placeholder="Confirm password"
                      className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>
                </div>
                {emailError && (
                  <p className="text-[12px] font-medium text-[#DC2626]">
                    {emailError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEmailFormOpen(false)}
                    className="h-[34px] rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 text-[12px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={emailSaving}
                    className="h-[34px] rounded-[10px] bg-[#0F172A] px-4 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
                  >
                    {emailSaving ? 'Saving...' : 'Save email'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* 2. Password Change */}
          <div className="py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F1F5F9] text-[#0F172A]">
                  <KeyRound size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#1F2937]">
                    Password
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#6B7280]">
                    Update your account password anytime to keep your profile secure.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPasswordError('');
                  setPasswordFormOpen((prev) => !prev);
                }}
                className="h-[34px] shrink-0 rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 text-[12px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                {passwordFormOpen ? 'Cancel' : 'Change password'}
              </button>
            </div>

            {passwordFormOpen && (
              <form
                onSubmit={handleSavePassword}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
                    e.preventDefault();
                  }
                }}
                className="mt-3.5 space-y-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#4B5563]">
                      Current password
                    </label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#4B5563]">
                      New password
                    </label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      value={nextPassword}
                      onChange={(e) => setNextPassword(e.target.value)}
                      placeholder="Min. 8 characters"
                      className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#4B5563]">
                      Confirm new password
                    </label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>
                </div>
                {passwordError && (
                  <p className="text-[12px] font-medium text-[#DC2626]">
                    {passwordError}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPasswords((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] hover:text-[#0F172A] cursor-pointer"
                  >
                    {showPasswords ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>{showPasswords ? 'Hide passwords' : 'Show passwords'}</span>
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPasswordFormOpen(false)}
                      className="h-[34px] rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 text-[12px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={passwordSaving}
                      className="h-[34px] rounded-[10px] bg-[#0F172A] px-4 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
                    >
                      {passwordSaving ? 'Updating...' : 'Update password'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* 3. Two-Factor Authentication (2FA) via Google Authenticator */}
          <div className="py-3.5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <div
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${
                    twoFactorEnabled
                      ? 'bg-[#DCFCE7] text-[#16A34A]'
                      : 'bg-[#F1F5F9] text-[#0F172A]'
                  }`}
                >
                  <ShieldCheck size={16} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-semibold text-[#1F2937]">
                      Two-factor authentication (2FA)
                    </span>
                    {twoFactorEnabled && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-semibold text-[#166534]">
                        <CheckCircle2 size={11} />
                        <span>Enabled</span>
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#6B7280]">
                    {twoFactorEnabled
                      ? 'Google Authenticator verification is active on sign-in.'
                      : 'Scan a QR code with Google Authenticator to protect your account.'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                disabled={twoFaBusy}
                aria-checked={twoFactorEnabled || twoFaSetupOpen}
                aria-label="Enable two-factor authentication (2FA)"
                onClick={() => void handleTwoFactorSwitch()}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ease-out cursor-pointer disabled:cursor-wait disabled:opacity-75 ${
                  twoFactorEnabled || twoFaSetupOpen
                    ? 'bg-[#0F172A]'
                    : 'bg-[#E2E8F0]'
                }`}
              >
                <span
                  className={`pointer-events-none absolute top-1 left-0 h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ease-out will-change-transform ${
                    twoFactorEnabled || twoFaSetupOpen
                      ? 'translate-x-[24px]'
                      : 'translate-x-[4px]'
                  }`}
                />
              </button>
            </div>

            {!twoFactorEnabled && twoFaSetupOpen && twoFaEnrollment && (
              <form
                onSubmit={handleConfirmTwoFactor}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
                    e.preventDefault();
                  }
                }}
                className="mt-3.5 space-y-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <img
                    src={twoFaEnrollment.qrDataUrl}
                    alt="Google Authenticator QR code"
                    className="h-[116px] w-[116px] shrink-0 rounded-[10px] border border-[#E2E8F0] bg-white p-1.5"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="text-[13px] font-semibold text-[#1F2937]">
                      Scan QR code with Google Authenticator
                    </div>
                    <p className="text-[12px] text-[#6B7280]">
                      Scan this code in Google Authenticator, then enter the rotating 6-digit code below to activate 2FA.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowManualKey((prev) => !prev)}
                      className="text-[11px] font-semibold text-[#0F172A] hover:underline cursor-pointer"
                    >
                      {showManualKey ? 'Hide setup key' : "Can't scan? Show setup key"}
                    </button>
                    {showManualKey && (
                      <div className="inline-block rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0F172A]">
                        {twoFaEnrollment.manualSecret}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={twoFaCode}
                    onChange={(e) =>
                      setTwoFaCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="6-digit code"
                    className="h-[38px] w-[170px] rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-center font-mono text-[14px] font-semibold tracking-[0.2em] text-[#1F2937] tabular-nums focus:border-[#0F172A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={twoFaBusy}
                    className="h-[38px] rounded-[10px] bg-[#0F172A] px-4 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
                  >
                    {twoFaBusy ? 'Verifying...' : 'Verify & enable 2FA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTwoFaSetupOpen(false);
                      setTwoFaEnrollment(null);
                      setTwoFaError('');
                    }}
                    className="h-[38px] rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 text-[12px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                {twoFaError && (
                  <p className="text-[12px] font-medium text-[#DC2626]">
                    {twoFaError}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* 4. Log Out */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div className="flex min-w-0 items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#FEE2E2] text-[#DC2626]">
                <LogOut size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[#1F2937]">
                  Session
                </div>
                <div className="mt-0.5 text-[12px] text-[#6B7280]">
                  Sign out of your Kevord account on this device.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex h-[36px] shrink-0 items-center gap-1.5 rounded-[10px] border border-[#FECACA] bg-white px-4 text-[13px] font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2] cursor-pointer whitespace-nowrap"
            >
              <LogOut size={14} />
              <span>Log out</span>
            </button>
          </div>

          {/* 5. Delete Account */}
          <div className="pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#FEE2E2] text-[#DC2626]">
                  <Trash2 size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#1F2937]">
                    Delete account
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#6B7280]">
                    Permanently delete your account, E-Passport, and all associated data.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteError('');
                  setDeleteEmail('');
                  setDeletePassword('');
                  setDeleteTotpCode('');
                  setShowDeletePassword(false);
                  setDeleteFormOpen((prev) => !prev);
                }}
                className="inline-flex h-[36px] shrink-0 items-center gap-1.5 rounded-[10px] border border-[#FECACA] bg-white px-4 text-[13px] font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2] cursor-pointer whitespace-nowrap"
              >
                <Trash2 size={14} />
                <span>{deleteFormOpen ? 'Cancel' : 'Delete account'}</span>
              </button>
            </div>

            {deleteFormOpen && (
              <form
                onSubmit={handleDeleteAccountSubmit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
                    e.preventDefault();
                  }
                }}
                className="mt-3.5 space-y-3 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2]/70 p-4"
              >
                <p className="text-[12px] font-medium text-[#991B1B]">
                  This action is permanent and cannot be undone. Confirm your credentials{twoFactorEnabled ? ' and 2FA code' : ''} to delete your account.
                </p>

                <div
                  className={`grid grid-cols-1 gap-3 ${
                    twoFactorEnabled ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                  }`}
                >
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#4B5563]">
                      Account email
                    </label>
                    <input
                      type="email"
                      autoComplete="email"
                      value={deleteEmail}
                      onChange={(e) => setDeleteEmail(e.target.value)}
                      placeholder={currentEmail}
                      className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#4B5563]">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showDeletePassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="Enter your password"
                        className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white pr-9 pl-3 text-[13px] text-[#1F2937] focus:border-[#DC2626] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDeletePassword((prev) => !prev)}
                        aria-label={showDeletePassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#6B7280] hover:text-[#1F2937] cursor-pointer"
                      >
                        {showDeletePassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  {twoFactorEnabled && (
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#4B5563]">
                        2FA code (Google Authenticator)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={deleteTotpCode}
                        onChange={(e) =>
                          setDeleteTotpCode(
                            e.target.value.replace(/\D/g, '').slice(0, 6)
                          )
                        }
                        placeholder="000000"
                        className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 font-mono text-[14px] font-semibold tracking-[0.2em] text-[#1F2937] tabular-nums focus:border-[#DC2626] focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {deleteError && (
                  <p className="text-[12px] font-medium text-[#DC2626]">
                    {deleteError}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDeleteFormOpen(false)}
                    className="h-[34px] rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 text-[12px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={deletingAccount}
                    className="h-[34px] rounded-[10px] bg-[#DC2626] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
                  >
                    {deletingAccount
                      ? 'Deleting account...'
                      : 'Permanently delete account'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Preferences & Notifications */}
      <section
        className="rounded-[16px] border border-[#E2E8F0] bg-white p-6"
        style={{boxShadow: 'var(--shadow-card)'}}
      >
        <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
          Preferences and privacy
        </h2>
        <div className="mt-3 divide-y divide-[#E2E8F0]">
          {SETTING_ROWS.map((row) => {
            const enabled = settings[row.key];
            return (
              <div
                key={row.key}
                className="flex items-center justify-between gap-4 py-3.5"
              >
                <div>
                  <div className="text-[14px] font-semibold text-[#1F2937]">
                    {row.title}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#6B7280]">
                    {row.description}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={row.title}
                  onClick={() => onToggleSetting(row.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ease-out cursor-pointer ${
                    enabled ? 'bg-[#0F172A]' : 'bg-[#E2E8F0]'
                  }`}
                >
                  <span
                    className={`pointer-events-none absolute top-1 left-0 h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ease-out will-change-transform ${
                      enabled ? 'translate-x-[24px]' : 'translate-x-[4px]'
                    }`}
                  />
                </button>
              </div>
            );
          })}

          {/* Community chat local message retention */}
          <div className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center">
            <div>
              <div className="text-[14px] font-semibold text-[#1F2937]">
                Auto-delete community messages
              </div>
              <div className="mt-0.5 text-[12px] text-[#6B7280]">
                Community messages are saved only on this device and cleared when you log out or after the time you pick.
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {MESSAGE_RETENTION_OPTIONS.map((opt) => {
                const active = messageRetention === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeMessageRetention?.(opt.id)}
                    className={`rounded-[9px] px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
