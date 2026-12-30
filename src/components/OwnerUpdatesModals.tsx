import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileCode2,
  GitBranch,
  GitCompare,
  GitMerge,
  Github,
  Globe,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  GitHubAccountSummary,
  GitHubBranchSummary,
  GitHubCompareResponse,
  GitHubDiffResponse,
  GitHubFileAction,
  GitHubRepoSummary,
  GitHubStatusResponse,
  SiteLiveConfig,
  SiteUpdateHistoryItem,
  SiteUpdateScheduleInput,
} from '../types';
import {
  applyGitHubCombine,
  compareGitHubRepos,
  disconnectGitHubAccount,
  fetchGitHubAuthUrl,
  fetchGitHubBranches,
  fetchGitHubFileDiff,
  fetchGitHubRepos,
  fetchGitHubStatus,
  fetchCustomHtmlPage,
} from '../services/siteUpdatesService';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const FALLBACK_TIMEZONES = [
  'Asia/Karachi',
  'UTC',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Australia/Sydney',
];

export function getSupportedTimeZones(): string[] {
  try {
    const intlObj = Intl as unknown as {
      supportedValuesOf?: (key: string) => string[];
    };
    const list = intlObj.supportedValuesOf?.('timeZone');
    if (Array.isArray(list) && list.length > 0) {
      const sorted = Array.from(new Set(list)).sort();
      return ['Asia/Karachi', 'UTC', ...sorted.filter((tz) => tz !== 'Asia/Karachi' && tz !== 'UTC')];
    }
  } catch {
    // Fallback below
  }
  return FALLBACK_TIMEZONES;
}

export function getDefaultScheduleInput(): SiteUpdateScheduleInput {
  const future = new Date(Date.now() + 60 * 60 * 1000);
  return {
    year: future.getFullYear(),
    month: future.getMonth() + 1,
    day: future.getDate(),
    hour: future.getHours(),
    minute: Math.floor(future.getMinutes() / 5) * 5,
    timezone: 'Asia/Karachi',
  };
}

function previewZonedLabel(input: SiteUpdateScheduleInput): string {
  try {
    const m = MONTH_NAMES[Math.max(0, Math.min(11, input.month - 1))];
    const hh = String(input.hour).padStart(2, '0');
    const mm = String(input.minute).padStart(2, '0');
    return `${input.day} ${m} ${input.year}, ${hh}:${mm} (${input.timezone})`;
  } catch {
    return `${input.year}-${input.month}-${input.day} ${input.hour}:${input.minute} ${input.timezone}`;
  }
}

const FEATURE_META: {
  key: keyof SiteLiveConfig['features'];
  label: string;
  desc: string;
}[] = [
  {key: 'homeFeed', label: 'Home Feed', desc: 'Main posts stream & discussions'},
  {key: 'communities', label: 'Communities', desc: 'Groups & private live chats'},
  {key: 'courses', label: 'Courses', desc: 'Learning catalog & enrollments'},
  {key: 'opportunities', label: 'Opportunities', desc: 'Job listings & applications'},
  {key: 'supporters', label: 'Supporters', desc: 'Member networking directory'},
  {key: 'passportRequests', label: 'E-Passport Requests', desc: 'Silver & Golden requests'},
];

const ModalFrame: React.FC<{
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({title, subtitle, maxWidthClass = 'max-w-xl', onClose, children}) => {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/40 p-4 backdrop-blur-[1px]"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[90vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-[16px] border border-[#E2E8F0] bg-white`}
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
          <div className="min-w-0">
            <h3 className="font-display truncate text-[16px] font-semibold text-[#1F2937]">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-[#6B7280]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
};

export const ScheduleFields: React.FC<{
  value: SiteUpdateScheduleInput;
  onChange: (next: SiteUpdateScheduleInput) => void;
}> = ({value, onChange}) => {
  const timezones = useMemo(() => getSupportedTimeZones(), []);
  const currentYear = new Date().getFullYear();
  const years = Array.from({length: 6}, (_, i) => currentYear + i);
  const daysInMonth = new Date(value.year, value.month, 0).getDate();

  return (
    <div className="space-y-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#0F172A]">
        <CalendarClock size={14} />
        <span>Schedule Date, Time &amp; Timezone</span>
      </div>

      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
            Year
          </span>
          <select
            value={value.year}
            onChange={(e) => onChange({...value, year: Number(e.target.value)})}
            className="h-[36px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-2 text-[12.5px] text-[#1F2937]"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
            Month
          </span>
          <select
            value={value.month}
            onChange={(e) => {
              const nextMonth = Number(e.target.value);
              const maxDay = new Date(value.year, nextMonth, 0).getDate();
              onChange({...value, month: nextMonth, day: Math.min(value.day, maxDay)});
            }}
            className="h-[36px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-2 text-[12.5px] text-[#1F2937]"
          >
            {MONTH_NAMES.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m.slice(0, 3)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
            Day
          </span>
          <select
            value={Math.min(value.day, daysInMonth)}
            onChange={(e) => onChange({...value, day: Number(e.target.value)})}
            className="h-[36px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-2 text-[12.5px] text-[#1F2937]"
          >
            {Array.from({length: daysInMonth}, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
            Hour (24h)
          </span>
          <select
            value={value.hour}
            onChange={(e) => onChange({...value, hour: Number(e.target.value)})}
            className="h-[36px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-2 text-[12.5px] text-[#1F2937]"
          >
            {Array.from({length: 24}, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
            Minute
          </span>
          <select
            value={value.minute}
            onChange={(e) => onChange({...value, minute: Number(e.target.value)})}
            className="h-[36px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-2 text-[12.5px] text-[#1F2937]"
          >
            {Array.from({length: 60}, (_, m) => (
              <option key={m} value={m}>
                {String(m).padStart(2, '0')}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block space-y-1">
        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
          <Globe size={11} />
          <span>Time Zone</span>
        </span>
        <select
          value={value.timezone}
          onChange={(e) => onChange({...value, timezone: e.target.value})}
          className="h-[36px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 text-[12.5px] text-[#1F2937]"
        >
          {timezones.map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
        </select>
      </label>

      <div className="rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-2 text-[11.5px] text-[#4B5563]">
        <span className="font-semibold text-[#0F172A]">Target execution:</span>{' '}
        {previewZonedLabel(value)}
      </div>
    </div>
  );
};

// --- Go Live Confirmation Modal ---
export const GoLiveModal: React.FC<{
  target: SiteUpdateHistoryItem;
  busy: boolean;
  onConfirm: (payload: {note: string; versionLabel?: string}) => Promise<void>;
  onClose: () => void;
}> = ({target, busy, onConfirm, onClose}) => {
  const [versionLabel, setVersionLabel] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setError('');
    try {
      await onConfirm({
        note,
        versionLabel: versionLabel.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to switch live release.');
    }
  };

  return (
    <ModalFrame
      title={`Go Live with ${target.versionLabel}`}
      subtitle={target.title}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-[12px] border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-[12.5px] text-[#166534]">
          <ShieldCheck size={16} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Zero user data will be removed.</p>
            <p className="mt-0.5 text-[11.5px] text-[#15803D]">
              Switching live restores the exact feature configuration from{' '}
              <strong>{target.versionLabel}</strong> immediately while keeping all member profiles,
              posts, courses, communities, jobs, supporters, and E-Passport records untouched. A
              new permanent entry will be added to Updates history.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11.5px]">
          {FEATURE_META.map((feat) => {
            const on = target.configSnapshot.features[feat.key];
            return (
              <div
                key={feat.key}
                className={`flex items-center justify-between rounded-[8px] border px-2.5 py-1.5 ${
                  on
                    ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#6B7280]'
                }`}
              >
                <span className="truncate font-medium">{feat.label}</span>
                <span className="ml-2 text-[10.5px] font-semibold">
                  {on ? 'ON' : 'OFF'}
                </span>
              </div>
            );
          })}
        </div>

        <label className="block space-y-1">
          <span className="text-[11.5px] font-semibold text-[#374151]">
            Version label (optional)
          </span>
          <input
            type="text"
            value={versionLabel}
            onChange={(e) => setVersionLabel(e.target.value)}
            maxLength={40}
            placeholder="e.g., v2.0.0 (leave blank to auto-number)"
            className="h-[36px] w-full rounded-[10px] border border-[#E2E8F0] px-3 font-mono text-[12.5px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11.5px] font-semibold text-[#374151]">
            Release note (optional)
          </span>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Why are you switching live to this version?"
            className="w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[12.5px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
          />
        </label>

        {error && (
          <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] rounded-[9px] border border-[#E2E8F0] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSubmit()}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-[9px] bg-[#0F172A] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />}
            <span>{busy ? 'Going Live...' : 'Confirm Go Live'}</span>
          </button>
        </div>
      </div>
    </ModalFrame>
  );
};

// --- Create Snapshot Modal ---
export const CreateSnapshotModal: React.FC<{
  currentConfig: SiteLiveConfig;
  busy: boolean;
  onSubmit: (payload: {
    title: string;
    summary: string;
    versionLabel?: string;
    goLiveNow: boolean;
    config: Partial<SiteLiveConfig>;
  }) => Promise<void>;
  onClose: () => void;
}> = ({currentConfig, busy, onSubmit, onClose}) => {
  const [title, setTitle] = useState('');
  const [versionLabel, setVersionLabel] = useState('');
  const [summary, setSummary] = useState('');
  const [goLiveNow, setGoLiveNow] = useState(true);
  const [features, setFeatures] = useState({...currentConfig.features});
  const [bannerEnabled, setBannerEnabled] = useState(currentConfig.liveBannerEnabled);
  const [bannerText, setBannerText] = useState(currentConfig.liveBannerText);
  const [bannerTone, setBannerTone] = useState<SiteLiveConfig['liveBannerTone']>(
    currentConfig.liveBannerTone
  );
  const [readOnlyMode, setReadOnlyMode] = useState(currentConfig.readOnlyMode);
  const [maintenanceNote, setMaintenanceNote] = useState(currentConfig.maintenanceNote);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Enter a clear title for this update snapshot.');
      return;
    }
    setError('');
    try {
      await onSubmit({
        title: title.trim(),
        summary: summary.trim(),
        versionLabel: versionLabel.trim() || undefined,
        goLiveNow,
        config: {
          features,
          liveBannerEnabled: bannerEnabled,
          liveBannerText: bannerText.trim(),
          liveBannerTone: bannerTone,
          readOnlyMode,
          maintenanceNote: maintenanceNote.trim(),
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create snapshot.');
    }
  };

  return (
    <ModalFrame
      title="Create Website Snapshot"
      subtitle="Save current workspace files and feature state to permanent Updates history."
      maxWidthClass="max-w-2xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[11.5px] font-semibold text-[#374151]">
              Update Title *
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Holiday Banner & Courses Release"
              className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11.5px] font-semibold text-[#374151]">
              Version
            </span>
            <input
              type="text"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              maxLength={40}
              placeholder="e.g., v2.0.0"
              className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] px-3 font-mono text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
            />
          </label>
          <label className="space-y-1 sm:col-span-3">
            <span className="text-[11.5px] font-semibold text-[#374151]">Summary</span>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Describe what changed in this version..."
              className="w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[12.5px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="text-[11.5px] font-semibold text-[#374151]">
            Live Feature Modules
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {FEATURE_META.map((feat) => {
              const checked = features[feat.key];
              return (
                <button
                  key={feat.key}
                  type="button"
                  onClick={() =>
                    setFeatures((prev) => ({...prev, [feat.key]: !prev[feat.key]}))
                  }
                  className={`flex items-center justify-between rounded-[10px] border px-3 py-2 text-left transition-colors cursor-pointer ${
                    checked
                      ? 'border-[#CBD5E1] bg-[#F1F5F9]/55 text-[#0F172A]'
                      : 'border-[#E2E8F0] bg-white text-[#6B7280]'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-[12px] font-semibold">{feat.label}</div>
                    <div className="truncate text-[10.5px] opacity-80">{feat.desc}</div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      checked
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#E5E7EB] text-[#4B5563]'
                    }`}
                  >
                    {checked ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <label className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[#374151] cursor-pointer">
            <span>Show Live Announcement Banner</span>
            <input
              type="checkbox"
              checked={bannerEnabled}
              onChange={(e) => setBannerEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#0F172A]"
            />
          </label>
          {bannerEnabled && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                type="text"
                value={bannerText}
                onChange={(e) => setBannerText(e.target.value)}
                placeholder="Live announcement text..."
                className="h-[34px] rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 text-[12px] sm:col-span-3"
              />
              <select
                value={bannerTone}
                onChange={(e) =>
                  setBannerTone(e.target.value as SiteLiveConfig['liveBannerTone'])
                }
                className="h-[34px] rounded-[8px] border border-[#E2E8F0] bg-white px-2 text-[12px]"
              >
                <option value="violet">Violet</option>
                <option value="info">Blue</option>
                <option value="amber">Amber</option>
                <option value="green">Green</option>
              </select>
            </div>
          )}

          <div className="border-t border-[#E2E8F0] pt-2.5">
            <label className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[#374151] cursor-pointer">
              <span>Read-Only Maintenance Notice</span>
              <input
                type="checkbox"
                checked={readOnlyMode}
                onChange={(e) => setReadOnlyMode(e.target.checked)}
                className="h-4 w-4 accent-[#0F172A]"
              />
            </label>
            {readOnlyMode && (
              <input
                type="text"
                value={maintenanceNote}
                onChange={(e) => setMaintenanceNote(e.target.value)}
                placeholder="Optional note shown to users during maintenance..."
                className="mt-2 h-[34px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 text-[12px]"
              />
            )}
          </div>
        </div>

        <label className="flex items-center gap-2 text-[12.5px] font-semibold text-[#1F2937] cursor-pointer">
          <input
            type="checkbox"
            checked={goLiveNow}
            onChange={(e) => setGoLiveNow(e.target.checked)}
            className="h-4 w-4 accent-[#0F172A]"
          />
          <span>Make this snapshot Go Live immediately (keeps all user data)</span>
        </label>

        {error && (
          <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] rounded-[9px] border border-[#E2E8F0] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSave()}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-[9px] bg-[#0F172A] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            <span>{goLiveNow ? 'Save & Go Live' : 'Save Snapshot'}</span>
          </button>
        </div>
      </div>
    </ModalFrame>
  );
};

// --- Schedule Live Modal ---
export const ScheduleLiveModal: React.FC<{
  target: SiteUpdateHistoryItem;
  busy: boolean;
  onConfirm: (payload: {
    versionLabel?: string;
    note: string;
    schedule: SiteUpdateScheduleInput;
  }) => Promise<void>;
  onClose: () => void;
}> = ({target, busy, onConfirm, onClose}) => {
  const [schedule, setSchedule] = useState<SiteUpdateScheduleInput>(() =>
    getDefaultScheduleInput()
  );
  const [versionLabel, setVersionLabel] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setError('');
    try {
      await onConfirm({
        versionLabel: versionLabel.trim() || undefined,
        note: note.trim(),
        schedule,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule live update.');
    }
  };

  return (
    <ModalFrame
      title={`Schedule Live: ${target.versionLabel}`}
      subtitle={`${target.title} — runs automatically at your chosen date, time, and timezone.`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <ScheduleFields value={schedule} onChange={setSchedule} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-[11.5px] font-semibold text-[#374151]">
              Version (optional)
            </span>
            <input
              type="text"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              maxLength={40}
              placeholder="e.g., v2.1.0"
              className="h-[36px] w-full rounded-[9px] border border-[#E2E8F0] px-3 font-mono text-[12.5px]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11.5px] font-semibold text-[#374151]">
              Schedule note (optional)
            </span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Switch live during low-traffic window"
              className="h-[36px] w-full rounded-[9px] border border-[#E2E8F0] px-3 text-[12.5px]"
            />
          </label>
        </div>

        <div className="flex items-start gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11.5px] text-[#4B5563]">
          <Clock size={14} className="mt-0.5 shrink-0 text-[#0F172A]" />
          <span>
            You can cancel this pending live anytime before it runs. Cancelling keeps the
            history entry permanently recorded.
          </span>
        </div>

        {error && (
          <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] rounded-[9px] border border-[#E2E8F0] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSubmit()}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-[9px] bg-[#0F172A] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
          >
            {busy ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <CalendarClock size={14} />
            )}
            <span>Schedule Pending Live</span>
          </button>
        </div>
      </div>
    </ModalFrame>
  );
};

// --- Cancel Pending Live Modal ---
export const CancelScheduleModal: React.FC<{
  target: SiteUpdateHistoryItem;
  busy: boolean;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}> = ({target, busy, onConfirm, onClose}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    setError('');
    try {
      await onConfirm(reason.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel pending live.');
    }
  };

  return (
    <ModalFrame
      title="Cancel Pending Live"
      subtitle={`${target.versionLabel} · ${target.title}`}
      maxWidthClass="max-w-md"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12px] text-[#92400E]">
          This stops the scheduled rollout from going live.{' '}
          <strong>History cannot be deleted</strong> — this entry will remain permanently
          recorded with status <strong>Cancelled</strong>.
        </div>

        <label className="block space-y-1">
          <span className="text-[11.5px] font-semibold text-[#374151]">
            Reason (optional)
          </span>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why are you cancelling this scheduled live?"
            className="w-full rounded-[9px] border border-[#E2E8F0] px-3 py-2 text-[12.5px]"
          />
        </label>

        {error && (
          <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] rounded-[9px] border border-[#E2E8F0] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] cursor-pointer"
          >
            Keep Scheduled
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-[9px] bg-[#DC2626] px-4 text-[12.5px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
          >
            {busy && <Loader2 size={14} className="animate-spin" />}
            <span>Cancel Pending Live</span>
          </button>
        </div>
      </div>
    </ModalFrame>
  );
};

// --- Merge Two Histories Modal ---
export const MergeHistoriesModal: React.FC<{
  histories: SiteUpdateHistoryItem[];
  busy: boolean;
  onSubmit: (payload: {
    baseHistoryId: string;
    incomingHistoryId: string;
    versionLabel?: string;
    title: string;
    summary: string;
    mode: 'live' | 'schedule' | 'draft';
    schedule?: SiteUpdateScheduleInput;
    fileChoices: Record<string, 'base' | 'incoming' | 'skip'>;
    featureChoices: Record<string, 'base' | 'incoming'>;
  }) => Promise<void>;
  onClose: () => void;
}> = ({histories, busy, onSubmit, onClose}) => {
  const [baseId, setBaseId] = useState(histories[1]?.id ?? histories[0]?.id ?? '');
  const [incomingId, setIncomingId] = useState(histories[0]?.id ?? '');
  const [versionLabel, setVersionLabel] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [mode, setMode] = useState<'live' | 'schedule' | 'draft'>('live');
  const [schedule, setSchedule] = useState<SiteUpdateScheduleInput>(() =>
    getDefaultScheduleInput()
  );
  const [featureChoices, setFeatureChoices] = useState<Record<string, 'base' | 'incoming'>>({});
  const [fileChoices, setFileChoices] = useState<Record<string, 'base' | 'incoming' | 'skip'>>({});
  const [error, setError] = useState('');

  const base = histories.find((h) => h.id === baseId);
  const incoming = histories.find((h) => h.id === incomingId);

  const fileDiffs = useMemo(() => {
    if (!base || !incoming) return [];
    const bMap = new Map(base.fileManifest.map((f) => [f.path, f]));
    const iMap = new Map(incoming.fileManifest.map((f) => [f.path, f]));
    const allPaths = Array.from(new Set([...bMap.keys(), ...iMap.keys()])).sort();
    return allPaths
      .map((p) => {
        const b = bMap.get(p);
        const i = iMap.get(p);
        if (b && i && b.sha === i.sha) return null;
        return {
          path: p,
          baseSha: b?.sha,
          incomingSha: i?.sha,
          kind: !b ? 'added' : !i ? 'base-only' : 'modified',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [base, incoming]);

  // Auto-select changed files from incoming when histories change
  useEffect(() => {
    if (!base || !incoming) return;
    const nextFileChoices: Record<string, 'base' | 'incoming' | 'skip'> = {};
    for (const d of fileDiffs) {
      nextFileChoices[d.path] = d.kind === 'base-only' ? 'base' : 'incoming';
    }
    setFileChoices(nextFileChoices);

    const nextFeatureChoices: Record<string, 'base' | 'incoming'> = {};
    for (const feat of FEATURE_META) {
      const bVal = base.configSnapshot.features[feat.key];
      const iVal = incoming.configSnapshot.features[feat.key];
      nextFeatureChoices[feat.key] = bVal !== iVal ? 'incoming' : 'base';
    }
    setFeatureChoices(nextFeatureChoices);
  }, [baseId, incomingId, fileDiffs.length]);

  const handleSubmit = async () => {
    if (!baseId || !incomingId || baseId === incomingId) {
      setError('Pick two different history versions to merge.');
      return;
    }
    setError('');
    try {
      await onSubmit({
        baseHistoryId: baseId,
        incomingHistoryId: incomingId,
        versionLabel: versionLabel.trim() || undefined,
        title: title.trim() || `Merged ${base?.versionLabel} + ${incoming?.versionLabel}`,
        summary: summary.trim(),
        mode,
        schedule: mode === 'schedule' ? schedule : undefined,
        fileChoices,
        featureChoices,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to merge histories.');
    }
  };

  return (
    <ModalFrame
      title="Merge Two Histories"
      subtitle="Combine features and files from two saved releases. Both parent histories remain permanently preserved."
      maxWidthClass="max-w-3xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
          <label className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
              History A (Base)
            </span>
            <select
              value={baseId}
              onChange={(e) => setBaseId(e.target.value)}
              className="h-[38px] w-full rounded-[9px] border border-[#E2E8F0] bg-white px-2.5 text-[12.5px]"
            >
              {histories.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.versionLabel} — {h.title}
                </option>
              ))}
            </select>
          </label>
          <div className="hidden pb-2 text-[#0F172A] sm:block">
            <GitMerge size={18} />
          </div>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
              History B (Incoming)
            </span>
            <select
              value={incomingId}
              onChange={(e) => setIncomingId(e.target.value)}
              className="h-[38px] w-full rounded-[9px] border border-[#E2E8F0] bg-white px-2.5 text-[12.5px]"
            >
              {histories.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.versionLabel} — {h.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1">
            <span className="text-[11.5px] font-semibold text-[#374151]">
              Merged Release Title
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                base && incoming
                  ? `Merged ${base.versionLabel} + ${incoming.versionLabel}`
                  : 'Merged Release'
              }
              className="h-[36px] w-full rounded-[9px] border border-[#E2E8F0] px-3 text-[12.5px]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11.5px] font-semibold text-[#374151]">
              Version (optional)
            </span>
            <input
              type="text"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              maxLength={40}
              placeholder="e.g., v2.0.0"
              className="h-[36px] w-full rounded-[9px] border border-[#E2E8F0] px-3 font-mono text-[12.5px]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11.5px] font-semibold text-[#374151]">Notes</span>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Optional description of combined release"
              className="h-[36px] w-full rounded-[9px] border border-[#E2E8F0] px-3 text-[12.5px]"
            />
          </label>
        </div>

        {/* Per-feature comparison */}
        {base && incoming && (
          <div className="space-y-2">
            <div className="text-[11.5px] font-semibold text-[#374151]">
              Feature Flags Selection (auto-picks differences from B)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FEATURE_META.map((feat) => {
                const aVal = base.configSnapshot.features[feat.key];
                const bVal = incoming.configSnapshot.features[feat.key];
                const choice = featureChoices[feat.key] ?? 'base';
                const differs = aVal !== bVal;
                return (
                  <div
                    key={feat.key}
                    className={`rounded-[10px] border p-2.5 text-[11.5px] ${
                      differs
                        ? 'border-[#CBD5E1] bg-[#F8FAFC]'
                        : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#1F2937]">{feat.label}</span>
                      {differs && (
                        <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                          Changed
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setFeatureChoices((p) => ({...p, [feat.key]: 'base'}))
                        }
                        className={`rounded-[7px] border px-2 py-1 text-[10.5px] font-semibold cursor-pointer ${
                          choice === 'base'
                            ? 'border-[#0F172A] bg-[#0F172A] text-white'
                            : 'border-[#E2E8F0] bg-white text-[#4B5563]'
                        }`}
                      >
                        A ({aVal ? 'ON' : 'OFF'})
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFeatureChoices((p) => ({...p, [feat.key]: 'incoming'}))
                        }
                        className={`rounded-[7px] border px-2 py-1 text-[10.5px] font-semibold cursor-pointer ${
                          choice === 'incoming'
                            ? 'border-[#0F172A] bg-[#0F172A] text-white'
                            : 'border-[#E2E8F0] bg-white text-[#4B5563]'
                        }`}
                      >
                        B ({bVal ? 'ON' : 'OFF'})
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Changed files selection */}
        {base && incoming && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-[#374151]">
                Manifest File Changes ({fileDiffs.length})
              </span>
              {fileDiffs.length > 0 && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, 'base' | 'incoming' | 'skip'> = {};
                      for (const d of fileDiffs) next[d.path] = 'base';
                      setFileChoices(next);
                    }}
                    className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 font-semibold text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    All from A
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, 'base' | 'incoming' | 'skip'> = {};
                      for (const d of fileDiffs) next[d.path] = 'incoming';
                      setFileChoices(next);
                    }}
                    className="rounded border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 font-semibold text-[#0F172A] hover:bg-[#E2E8F0] cursor-pointer"
                  >
                    All from B
                  </button>
                </div>
              )}
            </div>

            {fileDiffs.length === 0 ? (
              <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-center text-[12px] text-[#6B7280]">
                Both histories share identical tracked file manifests. Feature toggles above
                will still be merged.
              </div>
            ) : (
              <div className="max-h-[200px] divide-y divide-[#E2E8F0] overflow-y-auto rounded-[10px] border border-[#E2E8F0]">
                {fileDiffs.map((d) => {
                  const pick = fileChoices[d.path] ?? 'incoming';
                  return (
                    <div
                      key={d.path}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11.5px]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileCode2 size={12} className="shrink-0 text-[#0F172A]" />
                        <span className="truncate font-mono text-[#1F2937]">{d.path}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase ${
                            d.kind === 'added'
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : d.kind === 'modified'
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : 'bg-[#F3F4F6] text-[#4B5563]'
                          }`}
                        >
                          {d.kind}
                        </span>
                      </div>
                      <select
                        value={pick}
                        onChange={(e) =>
                          setFileChoices((p) => ({
                            ...p,
                            [d.path]: e.target.value as 'base' | 'incoming' | 'skip',
                          }))
                        }
                        className="h-[26px] rounded-[6px] border border-[#E2E8F0] bg-white px-2 text-[11px] font-medium"
                      >
                        <option value="base">Keep A ({base.versionLabel})</option>
                        <option value="incoming">Take B ({incoming.versionLabel})</option>
                        <option value="skip">Exclude</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Execution mode */}
        <div className="flex flex-wrap gap-2">
          {[
            {id: 'live' as const, label: 'Merge & Go Live Now'},
            {id: 'schedule' as const, label: 'Schedule Merge Live'},
            {id: 'draft' as const, label: 'Save to History Only'},
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id)}
              className={`rounded-[9px] border px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${
                mode === opt.id
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#F8FAFC]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {mode === 'schedule' && (
          <ScheduleFields value={schedule} onChange={setSchedule} />
        )}

        {error && (
          <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] rounded-[9px] border border-[#E2E8F0] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !base || !incoming || baseId === incomingId}
            onClick={() => void handleSubmit()}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-[9px] bg-[#0F172A] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <GitMerge size={14} />}
            <span>
              {mode === 'live'
                ? 'Merge & Go Live'
                : mode === 'schedule'
                  ? 'Schedule Merge'
                  : 'Save Merge'}
            </span>
          </button>
        </div>
      </div>
    </ModalFrame>
  );
};

// --- Multi-Account GitHub OAuth & Repo Combine Modal ---
export const GitHubCombineModal: React.FC<{
  initialStatus: GitHubStatusResponse | null;
  onStatusChanged: (status: GitHubStatusResponse) => void;
  onCombined: () => Promise<void>;
  onClose: () => void;
}> = ({initialStatus, onStatusChanged, onCombined, onClose}) => {
  const [status, setStatus] = useState<GitHubStatusResponse | null>(initialStatus);
  const [connecting, setConnecting] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Account -> Repo -> Branch pickers
  const [sourceAccountId, setSourceAccountId] = useState('');
  const [targetAccountId, setTargetAccountId] = useState('');
  const [reposByAccount, setReposByAccount] = useState<Record<string, GitHubRepoSummary[]>>({});
  const [loadingReposFor, setLoadingReposFor] = useState<string | null>(null);
  const [sourceRepo, setSourceRepo] = useState('');
  const [targetRepo, setTargetRepo] = useState('');
  const [sourceBranches, setSourceBranches] = useState<GitHubBranchSummary[]>([]);
  const [targetBranches, setTargetBranches] = useState<GitHubBranchSummary[]>([]);
  const [sourceBranch, setSourceBranch] = useState('main');
  const [targetBranch, setTargetBranch] = useState('main');

  // Compare & customizable file actions
  const [comparing, setComparing] = useState(false);
  const [compareResult, setCompareResult] = useState<GitHubCompareResponse | null>(null);
  const [fileActions, setFileActions] = useState<Record<string, GitHubFileAction>>({});
  const [fileFilter, setFileFilter] = useState<'changed' | 'all' | 'added' | 'modified' | 'deleted' | 'selected'>('changed');
  const [fileSearch, setFileSearch] = useState('');
  const [activeDiff, setActiveDiff] = useState<GitHubDiffResponse | null>(null);
  const [loadingDiffPath, setLoadingDiffPath] = useState<string | null>(null);

  // Commit & history options
  const [combineVersion, setCombineVersion] = useState('');
  const [combineTitle, setCombineTitle] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [goLiveAfter, setGoLiveAfter] = useState(true);
  const [applying, setApplying] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const accounts: GitHubAccountSummary[] = status?.accounts ?? [];
  const runtimeCallbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : status?.callbackUrl ?? '/auth/callback';

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const refreshStatus = async () => {
    try {
      const next = await fetchGitHubStatus();
      setStatus(next);
      onStatusChanged(next);
      if (next.accounts.length > 0 && !sourceAccountId) {
        setSourceAccountId(next.accounts[0].id);
      }
      if (next.accounts.length > 0 && !targetAccountId) {
        setTargetAccountId(next.accounts[1]?.id ?? next.accounts[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh GitHub status.');
    }
  };

  useEffect(() => {
    void refreshStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // OAuth popup postMessage listener (strict exact same-origin check!)
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError('');
        setSuccessMsg(
          event.data?.account?.login
            ? `Connected GitHub account @${event.data.account.login}.`
            : 'GitHub account connected.'
        );
        void refreshStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(String(event.data?.error || 'GitHub authentication failed.'));
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load repos when source/target account selected
  const ensureReposLoaded = async (accountId: string) => {
    if (!accountId || reposByAccount[accountId]) return;
    setLoadingReposFor(accountId);
    try {
      const repos = await fetchGitHubRepos(accountId);
      setReposByAccount((prev) => ({...prev, [accountId]: repos}));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load repositories.');
    } finally {
      setLoadingReposFor(null);
    }
  };

  useEffect(() => {
    if (sourceAccountId) void ensureReposLoaded(sourceAccountId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceAccountId]);

  useEffect(() => {
    if (targetAccountId) void ensureReposLoaded(targetAccountId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetAccountId]);

  useEffect(() => {
    if (!sourceAccountId || !sourceRepo) return;
    void fetchGitHubBranches(sourceAccountId, sourceRepo)
      .then((b) => {
        setSourceBranches(b);
        if (b.length > 0 && !b.some((x) => x.name === sourceBranch)) {
          setSourceBranch(b[0].name);
        }
      })
      .catch(() => setSourceBranches([]));
  }, [sourceAccountId, sourceRepo, sourceBranch]);

  useEffect(() => {
    if (!targetAccountId || !targetRepo) return;
    void fetchGitHubBranches(targetAccountId, targetRepo)
      .then((b) => {
        setTargetBranches(b);
        if (b.length > 0 && !b.some((x) => x.name === targetBranch)) {
          setTargetBranch(b[0].name);
        }
      })
      .catch(() => setTargetBranches([]));
  }, [targetAccountId, targetRepo, targetBranch]);

  const handleConnectGitHub = async () => {
    setError('');
    setSuccessMsg('');
    setConnecting(true);
    try {
      const {url} = await fetchGitHubAuthUrl();
      const popup = window.open(url, 'github_oauth_popup', 'width=620,height=720');
      if (!popup) {
        setConnecting(false);
        setError('Please allow popups for this site to connect your GitHub account.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        void refreshStatus();
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'Unable to start GitHub OAuth.');
    }
  };

  const handleDisconnect = async (id: string) => {
    setError('');
    try {
      await disconnectGitHubAccount(id);
      if (sourceAccountId === id) setSourceAccountId('');
      if (targetAccountId === id) setTargetAccountId('');
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect account.');
    }
  };

  const handleCompare = async () => {
    if (!sourceAccountId || !sourceRepo || !targetAccountId || !targetRepo) {
      setError('Select source and target GitHub accounts and repositories first.');
      return;
    }
    setError('');
    setSuccessMsg('');
    setActiveDiff(null);
    setComparing(true);
    try {
      const res = await compareGitHubRepos({
        sourceAccountId,
        sourceRepo,
        sourceBranch,
        targetAccountId,
        targetRepo,
        targetBranch,
      });
      setCompareResult(res);
      // Auto-select modified -> replace, added -> add; target-only -> keep; unchanged -> skip
      const autoMap: Record<string, GitHubFileAction> = {};
      for (const f of res.files) {
        autoMap[f.path] = f.defaultAction;
      }
      setFileActions(autoMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compare repositories.');
    } finally {
      setComparing(false);
    }
  };

  const handleViewDiff = async (filePath: string) => {
    setLoadingDiffPath(filePath);
    setError('');
    try {
      const diff = await fetchGitHubFileDiff({
        sourceAccountId,
        sourceRepo,
        sourceBranch,
        targetAccountId,
        targetRepo,
        targetBranch,
        path: filePath,
      });
      setActiveDiff(diff);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch diff for this file.');
    } finally {
      setLoadingDiffPath(null);
    }
  };

  const selectedOps = useMemo(() => {
    if (!compareResult) return [];
    return compareResult.files
      .map((f) => ({path: f.path, action: fileActions[f.path] ?? f.defaultAction}))
      .filter((op) => op.action === 'add' || op.action === 'replace' || op.action === 'remove');
  }, [compareResult, fileActions]);

  const filteredFiles = useMemo(() => {
    if (!compareResult) return [];
    const q = fileSearch.trim().toLowerCase();
    return compareResult.files.filter((f) => {
      const act = fileActions[f.path] ?? f.defaultAction;
      if (fileFilter === 'changed' && f.changeType === 'unchanged') return false;
      if (fileFilter === 'added' && f.changeType !== 'added') return false;
      if (fileFilter === 'modified' && f.changeType !== 'modified') return false;
      if (fileFilter === 'deleted' && f.changeType !== 'deleted') return false;
      if (fileFilter === 'selected' && !(act === 'add' || act === 'replace' || act === 'remove')) {
        return false;
      }
      if (q && !f.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [compareResult, fileActions, fileFilter, fileSearch]);

  const handleApplyCombine = async () => {
    if (selectedOps.length === 0) {
      setError('Select at least one file action (Add, Replace, or Remove).');
      return;
    }
    setError('');
    setApplying(true);
    try {
      await applyGitHubCombine({
        sourceAccountId,
        sourceRepo,
        sourceBranch,
        targetAccountId,
        targetRepo,
        targetBranch,
        commitMessage:
          commitMessage.trim() ||
          `Combine ${sourceRepo}@${sourceBranch} into ${targetRepo}@${targetBranch}`,
        versionLabel: combineVersion.trim() || undefined,
        title: combineTitle.trim() || undefined,
        goLiveAfter,
        operations: selectedOps,
      });
      await onCombined();
      setSuccessMsg(
        `Applied ${selectedOps.length} file change(s) to ${targetRepo}@${targetBranch} and logged permanently in Updates history.`
      );
      setCompareResult(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply GitHub combine.');
    } finally {
      setApplying(false);
    }
  };

  const srcRepos = reposByAccount[sourceAccountId] ?? [];
  const tgtRepos = reposByAccount[targetAccountId] ?? [];

  return (
    <ModalFrame
      title="GitHub Accounts & Repo Combine"
      subtitle="Connect multiple GitHub accounts, compare files across repos/branches, customize every file action, and record changes in Updates history."
      maxWidthClass="max-w-5xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* Connected Accounts Section */}
        <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Github size={16} className="text-[#1F2937]" />
              <span className="text-[13px] font-semibold text-[#1F2937]">
                Connected GitHub Accounts ({accounts.length})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshStatus()}
                className="inline-flex h-[32px] items-center gap-1 rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 text-[11.5px] font-semibold text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                disabled={connecting}
                onClick={() => void handleConnectGitHub()}
                className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] bg-[#1F2937] px-3 text-[11.5px] font-semibold text-white hover:bg-[#111827] disabled:opacity-60 cursor-pointer"
              >
                {connecting ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Link2 size={12} />
                )}
                <span>{connecting ? 'Connecting...' : 'Connect GitHub Account'}</span>
              </button>
            </div>
          </div>

          {!status?.configured && (
            <div className="mt-3 space-y-2 rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[11.5px] text-[#92400E]">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle size={13} />
                <span>GitHub OAuth setup needed in AI Studio Settings &gt; Secrets</span>
              </div>
              <p>
                Set <code className="font-mono font-semibold">GITHUB_CLIENT_ID</code> and{' '}
                <code className="font-mono font-semibold">GITHUB_CLIENT_SECRET</code> in{' '}
                <strong>Settings &gt; Secrets</strong>, and add this Authorization Callback URL
                in your GitHub OAuth App:
              </p>
              <div className="flex items-center gap-2 rounded-[7px] border border-[#FCD34D] bg-white px-2.5 py-1.5 font-mono text-[11px] text-[#1F2937]">
                <span className="flex-1 truncate">{runtimeCallbackUrl}</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(runtimeCallbackUrl);
                    setCopiedCallback(true);
                    setTimeout(() => setCopiedCallback(false), 1800);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-[#F1F5F9] px-2 py-0.5 font-sans text-[10.5px] font-semibold text-[#0F172A] cursor-pointer"
                >
                  {copiedCallback ? <Check size={10} /> : <Copy size={10} />}
                  <span>{copiedCallback ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          )}

          {accounts.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="inline-flex items-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px]"
                >
                  {acc.avatarUrl ? (
                    <img
                      src={acc.avatarUrl}
                      alt={acc.login}
                      className="h-5 w-5 rounded-full object-cover"
                    />
                  ) : (
                    <Github size={14} className="text-[#4B5563]" />
                  )}
                  <span className="font-semibold text-[#1F2937]">@{acc.login}</span>
                  <button
                    type="button"
                    onClick={() => void handleDisconnect(acc.id)}
                    title={`Disconnect @${acc.login}`}
                    className="rounded p-0.5 text-[#9CA3AF] hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Source & Target Account / Repo / Branch Selectors */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto_1fr] lg:items-center">
          <div className="space-y-2 rounded-[12px] border border-[#E2E8F0] bg-white p-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#0F172A]">
              Source (Copy From)
            </div>
            <select
              value={sourceAccountId}
              onChange={(e) => {
                setSourceAccountId(e.target.value);
                setSourceRepo('');
                setCompareResult(null);
              }}
              className="h-[34px] w-full rounded-[8px] border border-[#E2E8F0] px-2 text-[12px]"
            >
              <option value="">Select GitHub account...</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  @{a.login} ({a.displayName})
                </option>
              ))}
            </select>
            <select
              value={sourceRepo}
              disabled={!sourceAccountId || loadingReposFor === sourceAccountId}
              onChange={(e) => {
                const full = e.target.value;
                setSourceRepo(full);
                const found = srcRepos.find((r) => r.fullName === full);
                if (found) setSourceBranch(found.defaultBranch);
                setCompareResult(null);
              }}
              className="h-[34px] w-full rounded-[8px] border border-[#E2E8F0] px-2 text-[12px]"
            >
              <option value="">
                {loadingReposFor === sourceAccountId
                  ? 'Loading repositories...'
                  : 'Select repository...'}
              </option>
              {srcRepos.map((r) => (
                <option key={r.id} value={r.fullName}>
                  {r.fullName} {r.isPrivate ? '(private)' : '(public)'}
                </option>
              ))}
            </select>
            <select
              value={sourceBranch}
              disabled={!sourceRepo}
              onChange={(e) => {
                setSourceBranch(e.target.value);
                setCompareResult(null);
              }}
              className="h-[34px] w-full rounded-[8px] border border-[#E2E8F0] px-2 text-[12px]"
            >
              {(sourceBranches.length > 0 ? sourceBranches : [{name: sourceBranch, sha: ''}]).map(
                (b) => (
                  <option key={b.name} value={b.name}>
                    {b.name} {b.sha ? `(${b.sha})` : ''}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="flex justify-center text-[#0F172A]">
            <ArrowRight size={20} className="rotate-90 lg:rotate-0" />
          </div>

          <div className="space-y-2 rounded-[12px] border border-[#E2E8F0] bg-white p-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#0E7490]">
              Target (Combine Into)
            </div>
            <select
              value={targetAccountId}
              onChange={(e) => {
                setTargetAccountId(e.target.value);
                setTargetRepo('');
                setCompareResult(null);
              }}
              className="h-[34px] w-full rounded-[8px] border border-[#E2E8F0] px-2 text-[12px]"
            >
              <option value="">Select GitHub account...</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  @{a.login} ({a.displayName})
                </option>
              ))}
            </select>
            <select
              value={targetRepo}
              disabled={!targetAccountId || loadingReposFor === targetAccountId}
              onChange={(e) => {
                const full = e.target.value;
                setTargetRepo(full);
                const found = tgtRepos.find((r) => r.fullName === full);
                if (found) setTargetBranch(found.defaultBranch);
                setCompareResult(null);
              }}
              className="h-[34px] w-full rounded-[8px] border border-[#E2E8F0] px-2 text-[12px]"
            >
              <option value="">
                {loadingReposFor === targetAccountId
                  ? 'Loading repositories...'
                  : 'Select repository...'}
              </option>
              {tgtRepos.map((r) => (
                <option key={r.id} value={r.fullName}>
                  {r.fullName} {r.isPrivate ? '(private)' : '(public)'}
                </option>
              ))}
            </select>
            <select
              value={targetBranch}
              disabled={!targetRepo}
              onChange={(e) => {
                setTargetBranch(e.target.value);
                setCompareResult(null);
              }}
              className="h-[34px] w-full rounded-[8px] border border-[#E2E8F0] px-2 text-[12px]"
            >
              {(targetBranches.length > 0 ? targetBranches : [{name: targetBranch, sha: ''}]).map(
                (b) => (
                  <option key={b.name} value={b.name}>
                    {b.name} {b.sha ? `(${b.sha})` : ''}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11.5px] text-[#6B7280]">
            Compares every file SHA across both GitHub accounts and auto-selects modified &amp;
            added files.
          </div>
          <button
            type="button"
            disabled={comparing || !sourceRepo || !targetRepo}
            onClick={() => void handleCompare()}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-[9px] bg-[#0F172A] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer"
          >
            {comparing ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <GitCompare size={14} />
            )}
            <span>{comparing ? 'Comparing...' : 'Compare Files'}</span>
          </button>
        </div>

        {error && (
          <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-[10px] border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[12px] text-[#166534]">
            <CheckCircle2 size={14} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Compare Results & Customizable Per-File Actions */}
        {compareResult && (
          <div className="space-y-3 rounded-[12px] border border-[#E2E8F0] bg-white p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                <span className="rounded bg-[#FEF3C7] px-2 py-0.5 font-semibold text-[#92400E]">
                  {compareResult.summary.modified} modified
                </span>
                <span className="rounded bg-[#DCFCE7] px-2 py-0.5 font-semibold text-[#166534]">
                  {compareResult.summary.added} added
                </span>
                <span className="rounded bg-[#F3F4F6] px-2 py-0.5 font-semibold text-[#4B5563]">
                  {compareResult.summary.targetOnly} target-only
                </span>
                <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-semibold text-[#0F172A]">
                  {selectedOps.length} selected to apply
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, GitHubFileAction> = {};
                    for (const f of compareResult.files) next[f.path] = f.defaultAction;
                    setFileActions(next);
                  }}
                  className="rounded-[7px] border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-1 font-semibold text-[#0F172A] cursor-pointer"
                >
                  Auto-select changed
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, GitHubFileAction> = {};
                    for (const f of compareResult.files) next[f.path] = 'skip';
                    setFileActions(next);
                  }}
                  className="rounded-[7px] border border-[#E2E8F0] bg-white px-2 py-1 font-semibold text-[#4B5563] cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={fileSearch}
                onChange={(e) => setFileSearch(e.target.value)}
                placeholder="Filter file path..."
                className="h-[32px] min-w-[180px] flex-1 rounded-[8px] border border-[#E2E8F0] px-2.5 text-[12px]"
              />
              {(['changed', 'selected', 'modified', 'added', 'deleted', 'all'] as const).map(
                (tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFileFilter(tab)}
                    className={`rounded-[7px] px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                      fileFilter === tab
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#F8FAFC] text-[#4B5563] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {tab}
                  </button>
                )
              )}
            </div>

            <div className="max-h-[260px] divide-y divide-[#E2E8F0] overflow-y-auto rounded-[10px] border border-[#E2E8F0]">
              {filteredFiles.length === 0 ? (
                <div className="p-4 text-center text-[12px] text-[#6B7280]">
                  No files match this filter.
                </div>
              ) : (
                filteredFiles.map((file) => {
                  const action = fileActions[file.path] ?? file.defaultAction;
                  return (
                    <div
                      key={file.path}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11.5px] hover:bg-[#F8FAFC]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <FileCode2 size={13} className="shrink-0 text-[#0F172A]" />
                        <span className="truncate font-mono text-[#1F2937]">{file.path}</span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase ${
                            file.changeType === 'added'
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : file.changeType === 'modified'
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : file.changeType === 'deleted'
                                  ? 'bg-[#FEE2E2] text-[#991B1B]'
                                  : 'bg-[#F3F4F6] text-[#6B7280]'
                          }`}
                        >
                          {file.changeType === 'deleted' ? 'target-only' : file.changeType}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleViewDiff(file.path)}
                          className="inline-flex h-[26px] items-center gap-1 rounded-[6px] border border-[#E2E8F0] bg-white px-2 text-[10.5px] font-semibold text-[#4B5563] hover:text-[#0F172A] cursor-pointer"
                        >
                          {loadingDiffPath === file.path ? (
                            <Loader2 size={11} className="animate-spin" />
                          ) : (
                            <GitBranch size={11} />
                          )}
                          <span>Diff</span>
                        </button>
                        <select
                          value={action}
                          onChange={(e) =>
                            setFileActions((p) => ({
                              ...p,
                              [file.path]: e.target.value as GitHubFileAction,
                            }))
                          }
                          className="h-[26px] rounded-[6px] border border-[#E2E8F0] bg-white px-2 text-[11px] font-semibold text-[#1F2937]"
                        >
                          {file.changeType !== 'deleted' && (
                            <option value="replace">Replace target w/ source</option>
                          )}
                          {file.changeType === 'added' && (
                            <option value="add">Add from source</option>
                          )}
                          <option value="keep">Keep target</option>
                          {file.changeType !== 'added' && (
                            <option value="remove">Remove from target</option>
                          )}
                          <option value="skip">Skip</option>
                        </select>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Inline Line-by-Line Diff Preview */}
            {activeDiff && (
              <div className="rounded-[10px] border border-[#CBD5E1] bg-[#0F172A] text-[#E2E8F0]">
                <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-[11.5px]">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono font-semibold text-white">
                      {activeDiff.path}
                    </span>
                    <span className="text-[#4ADE80]">+{activeDiff.addedLines}</span>
                    <span className="text-[#F87171]">-{activeDiff.removedLines}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveDiff(null)}
                    className="rounded p-0.5 text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
                <pre className="max-h-[220px] overflow-auto p-3 font-mono text-[11px] leading-relaxed">
                  {activeDiff.diffText.split('\n').map((line, i) => (
                    <div
                      key={i}
                      className={
                        line.startsWith('+')
                          ? 'bg-[#166534]/35 text-[#BBF7D0]'
                          : line.startsWith('-')
                            ? 'bg-[#991B1B]/35 text-[#FECACA]'
                            : line.startsWith('@@')
                              ? 'text-[#A78BFA]'
                              : 'text-[#CBD5E1]'
                      }
                    >
                      {line}
                    </div>
                  ))}
                </pre>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                value={combineVersion}
                onChange={(e) => setCombineVersion(e.target.value)}
                maxLength={40}
                placeholder="Version (e.g. v2.0.0)"
                className="h-[36px] rounded-[9px] border border-[#E2E8F0] px-3 font-mono text-[12px]"
              />
              <input
                type="text"
                value={combineTitle}
                onChange={(e) => setCombineTitle(e.target.value)}
                placeholder="History entry title (optional)"
                className="h-[36px] rounded-[9px] border border-[#E2E8F0] px-3 text-[12px]"
              />
              <input
                type="text"
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
                placeholder="GitHub commit message..."
                className="h-[36px] rounded-[9px] border border-[#E2E8F0] px-3 text-[12px]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#1F2937] cursor-pointer">
                <input
                  type="checkbox"
                  checked={goLiveAfter}
                  onChange={(e) => setGoLiveAfter(e.target.checked)}
                  className="h-4 w-4 accent-[#0F172A]"
                />
                <span>Mark resulting release as Live after GitHub commit</span>
              </label>

              <button
                type="button"
                disabled={applying || selectedOps.length === 0}
                onClick={() => void handleApplyCombine()}
                className="inline-flex h-[36px] items-center gap-1.5 rounded-[9px] bg-[#16A34A] px-4 text-[12.5px] font-semibold text-white hover:bg-[#15803D] disabled:opacity-50 cursor-pointer"
              >
                {applying ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ExternalLink size={14} />
                )}
                <span>
                  {applying
                    ? 'Applying Combine...'
                    : `Apply ${selectedOps.length} File Change(s)`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalFrame>
  );
};

// --- Upload Custom .html Page Override Modal (Non-Owners Only) ---
const MAX_LOCAL_HTML_BYTES = 2 * 1024 * 1024; // 2 MB

export const UploadCustomHtmlModal: React.FC<{
  busy: boolean;
  onSubmit: (payload: {
    fileName: string;
    htmlContent: string;
    versionLabel?: string;
    title: string;
    summary: string;
    mode: 'stage' | 'live' | 'schedule' | 'draft';
    schedule?: SiteUpdateScheduleInput;
  }) => Promise<void>;
  onClose: () => void;
}> = ({busy, onSubmit, onClose}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [htmlContent, setHtmlContent] = useState('');
  const [versionLabel, setVersionLabel] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [mode, setMode] = useState<'stage' | 'live' | 'schedule' | 'draft'>('stage');
  const [schedule, setSchedule] = useState<SiteUpdateScheduleInput>(() =>
    getDefaultScheduleInput()
  );
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState('');

  const handleSelectedFile = (file: File | null | undefined) => {
    setError('');
    if (!file) return;
    if (!/\.html$/i.test(file.name.trim())) {
      setFileName('');
      setFileSize(0);
      setHtmlContent('');
      setError('Only .html files are allowed. Please select a file ending in .html.');
      return;
    }
    if (file.size <= 0) {
      setError('The selected .html file is empty.');
      return;
    }
    if (file.size > MAX_LOCAL_HTML_BYTES) {
      setError('HTML file must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (!text.trim() || text.includes('\0')) {
        setError('Invalid or unreadable .html file.');
        return;
      }
      setFileName(file.name);
      setFileSize(file.size);
      setHtmlContent(text);
      setTitle((prev) => prev || file.name.replace(/\.html$/i, ''));
      setShowPreview(true);
    };
    reader.onerror = () => {
      setError('Could not read the selected .html file.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleSubmit = async () => {
    setError('');
    if (!fileName || !htmlContent) {
      setError('Choose a local .html file first.');
      return;
    }
    try {
      await onSubmit({
        fileName,
        htmlContent,
        versionLabel: versionLabel.trim() || undefined,
        title: title.trim() || `Custom HTML: ${fileName}`,
        summary: summary.trim(),
        mode,
        schedule: mode === 'schedule' ? schedule : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload .html file.');
    }
  };

  return (
    <ModalFrame
      title="Upload Custom .html Override"
      subtitle="Upload a single .html file from your computer. Only non-owner users (without the Owner badge) will see this page."
      maxWidthClass="max-w-3xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-[12px] border border-[#BAE6FD] bg-[#F0F9FF] p-3 text-[12px] text-[#0C4A6E]">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#0E7490]" />
          <div>
            <p className="font-semibold">Owners always keep full access to Kevord.</p>
            <p className="mt-0.5 text-[11.5px] text-[#075985]">
              When active, everyone without the Owner badge (and signed-out visitors) will see the
              uploaded HTML page in an isolated sandbox frame. Owners can turn it off anytime from
              Updates. Zero user data is changed.
            </p>
          </div>
        </div>

        {/* Strict .html drag-and-drop / picker */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            handleSelectedFile(dropped);
          }}
          className={`flex flex-col items-center justify-center rounded-[12px] border-2 border-dashed px-4 py-6 text-center transition-colors ${
            dragging
              ? 'border-[#0F172A] bg-[#F1F5F9]/50'
              : fileName
                ? 'border-[#86EFAC] bg-[#F0FDF4]'
                : 'border-[#E2E8F0] bg-[#F8FAFC]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".html,text/html"
            className="hidden"
            onChange={(e) => {
              handleSelectedFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <Upload
            size={22}
            className={fileName ? 'text-[#16A34A]' : 'text-[#0F172A]'}
          />
          {fileName ? (
            <>
              <p className="mt-2 text-[13px] font-semibold text-[#166534]">{fileName}</p>
              <p className="text-[11.5px] text-[#15803D]">
                {Math.max(1, Math.round(fileSize / 1024))} KB · Valid .html file ready
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-[30px] items-center gap-1 rounded-[7px] border border-[#BBF7D0] bg-white px-2.5 text-[11.5px] font-semibold text-[#166534] hover:bg-[#DCFCE7] cursor-pointer"
                >
                  Choose different .html
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="inline-flex h-[30px] items-center gap-1 rounded-[7px] border border-[#E2E8F0] bg-white px-2.5 text-[11.5px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Eye size={12} />
                  <span>{showPreview ? 'Hide Preview' : 'Show Preview'}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-[13px] font-semibold text-[#1F2937]">
                Drop a local <span className="font-mono text-[#0F172A]">.html</span> file here
              </p>
              <p className="mt-0.5 text-[11.5px] text-[#6B7280]">
                Strictly .html only · Max 2 MB
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 inline-flex h-[34px] items-center gap-1.5 rounded-[9px] bg-[#0F172A] px-3.5 text-[12px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
              >
                <Upload size={13} />
                <span>Select .html File</span>
              </button>
            </>
          )}
        </div>

        {/* Sandboxed preview of the uploaded file */}
        {showPreview && htmlContent && (
          <div className="overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-white">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[11px] font-semibold text-[#4B5563]">
              <span>Sandboxed Preview (Non-Owner View)</span>
              <span className="font-mono text-[10.5px] text-[#6B7280]">{fileName}</span>
            </div>
            <iframe
              title={`Preview: ${fileName}`}
              srcDoc={htmlContent}
              sandbox="allow-scripts allow-forms"
              referrerPolicy="no-referrer"
              className="h-[240px] w-full border-0 bg-white"
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1">
            <span className="text-[11.5px] font-semibold text-[#374151]">
              Version (optional)
            </span>
            <input
              type="text"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              maxLength={40}
              placeholder="e.g., v2.0.0"
              className="h-[36px] w-full rounded-[9px] border border-[#E2E8F0] px-3 font-mono text-[12.5px]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11.5px] font-semibold text-[#374151]">
              History Title
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Scheduled Maintenance Page"
              className="h-[36px] w-full rounded-[9px] border border-[#E2E8F0] px-3 text-[12.5px]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11.5px] font-semibold text-[#374151]">
              Note (optional)
            </span>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Shown in Updates history"
              className="h-[36px] w-full rounded-[9px] border border-[#E2E8F0] px-3 text-[12.5px]"
            />
          </label>
        </div>

        {/* Execution mode */}
        <div className="flex flex-wrap gap-2">
          {[
            {id: 'stage' as const, label: 'Upload (Ready for Go Live .html)'},
            {id: 'live' as const, label: 'Upload & Go Live Now'},
            {id: 'schedule' as const, label: 'Schedule Live'},
            {id: 'draft' as const, label: 'Save to History Only'},
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id)}
              className={`rounded-[9px] border px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${
                mode === opt.id
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#F8FAFC]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {mode === 'schedule' && (
          <ScheduleFields value={schedule} onChange={setSchedule} />
        )}

        {error && (
          <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] rounded-[9px] border border-[#E2E8F0] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !htmlContent}
            onClick={() => void handleSubmit()}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-[9px] bg-[#0F172A] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            <span>
              {mode === 'stage'
                ? 'Upload .html'
                : mode === 'live'
                  ? 'Go Live .html Now'
                  : mode === 'schedule'
                    ? 'Schedule .html Live'
                    : 'Save .html to History'}
            </span>
          </button>
        </div>
      </div>
    </ModalFrame>
  );
};

// --- Preview Historical Custom HTML Modal (Owners Only) ---
export const PreviewCustomHtmlModal: React.FC<{
  pageId: string;
  fileName: string;
  onClose: () => void;
}> = ({pageId, fileName, onClose}) => {
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    setHtmlContent(null);
    void fetchCustomHtmlPage(pageId, {authenticated: true})
      .then((res) => {
        if (active) setHtmlContent(res.htmlContent);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load HTML preview.');
        }
      });
    return () => {
      active = false;
    };
  }, [pageId]);

  return (
    <ModalFrame
      title={`Preview: ${fileName}`}
      subtitle="Sandboxed owner preview (identical to what non-owner users see when active)."
      maxWidthClass="max-w-4xl"
      onClose={onClose}
    >
      {error ? (
        <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-[12.5px] text-[#991B1B]">
          {error}
        </div>
      ) : htmlContent === null ? (
        <div className="flex h-[320px] items-center justify-center text-[13px] text-[#6B7280]">
          <Loader2 size={18} className="mr-2 animate-spin text-[#0F172A]" />
          Loading HTML preview...
        </div>
      ) : (
        <iframe
          title={`Preview: ${fileName}`}
          srcDoc={htmlContent}
          sandbox="allow-scripts allow-forms allow-popups"
          referrerPolicy="no-referrer"
          className="h-[520px] w-full rounded-[10px] border border-[#E2E8F0] bg-white"
        />
      )}
    </ModalFrame>
  );
};
