import React, {useEffect, useRef, useState} from 'react';
import {Building2, ImagePlus, Pencil, Plus, Trash2, X} from 'lucide-react';
import type {ExperienceItem} from '../types';
import {
  EMPLOYMENT_TYPES,
  EXPERIENCE_MONTHS,
  formatExperiencePeriod,
  isExperienceCurrent,
  parsePeriodFallback,
} from '../utils/experience';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {uploadMediaFile} from '../services/storageService';

const FULL_MONTH_NAMES = [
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
] as const;

const LOCATION_TYPES = ['On-site', 'Hybrid', 'Remote'] as const;

const FOUND_VIA_OPTIONS = [
  'Kevord',
  'Company website',
  'Referral',
  'Recruiter',
  'Job board',
  'Community',
  'Other',
] as const;

function buildYearOptions(): string[] {
  const currentYear = new Date().getFullYear();
  const years: string[] = [];
  for (let y = currentYear + 1; y >= 1970; y -= 1) {
    years.push(String(y));
  }
  return years;
}

const YEAR_OPTIONS = buildYearOptions();

function toShortMonth(month?: string): string {
  if (!month) return '';
  const clean = month.trim().slice(0, 3).toLowerCase();
  const idx = EXPERIENCE_MONTHS.findIndex((m) => m.toLowerCase() === clean);
  return idx >= 0 ? EXPERIENCE_MONTHS[idx] : '';
}

function toFullMonth(month?: string): string {
  if (!month) return FULL_MONTH_NAMES[new Date().getMonth()];
  const clean = month.trim().slice(0, 3).toLowerCase();
  const idx = EXPERIENCE_MONTHS.findIndex((m) => m.toLowerCase() === clean);
  return idx >= 0 ? FULL_MONTH_NAMES[idx] : FULL_MONTH_NAMES[new Date().getMonth()];
}

function getOrgInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'CO';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

interface ExperienceModalProps {
  open: boolean;
  initialItem: ExperienceItem | null;
  existingExperience: ExperienceItem[];
  onClose: () => void;
  onSave: (nextExperience: ExperienceItem[], toastMessage: string) => Promise<void> | void;
}

export const ExperienceModal: React.FC<ExperienceModalProps> = ({
  open,
  initialItem,
  existingExperience,
  onClose,
  onSave,
}) => {
  const isEdit = Boolean(initialItem);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [role, setRole] = useState('');
  const [company, setCompany] = useState('');
  const [companyLogoUrl, setCompanyLogoUrl] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [location, setLocation] = useState('');
  const [locationType, setLocationType] = useState('');
  const [employmentType, setEmploymentType] = useState('');
  const [foundVia, setFoundVia] = useState('');
  const [isCurrent, setIsCurrent] = useState(true);
  const [startMonth, setStartMonth] = useState<string>(
    FULL_MONTH_NAMES[new Date().getMonth()]
  );
  const [startYear, setStartYear] = useState<string>(
    String(new Date().getFullYear())
  );
  const [endMonth, setEndMonth] = useState<string>(
    FULL_MONTH_NAMES[new Date().getMonth()]
  );
  const [endYear, setEndYear] = useState<string>(
    String(new Date().getFullYear())
  );
  const [endCurrentIds, setEndCurrentIds] = useState<Set<string>>(new Set());
  const [description, setDescription] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const now = new Date();
    const curFullMonth = FULL_MONTH_NAMES[now.getMonth()];
    const curYear = String(now.getFullYear());

    setConfirmDelete(false);
    setError('');
    setSkillInput('');
    setEndCurrentIds(new Set());

    if (initialItem) {
      const parsed = parsePeriodFallback(initialItem.period);
      setRole(initialItem.role ?? '');
      setCompany(initialItem.company ?? '');
      setCompanyLogoUrl(initialItem.companyLogoUrl ?? '');
      setLocation(initialItem.location ?? '');
      setLocationType(initialItem.locationType ?? '');
      setEmploymentType(initialItem.employmentType ?? '');
      setFoundVia(initialItem.foundVia ?? '');
      const currentFlag =
        typeof initialItem.isCurrent === 'boolean'
          ? initialItem.isCurrent
          : parsed.isCurrent;
      setIsCurrent(currentFlag);
      setStartMonth(toFullMonth(initialItem.startMonth || parsed.startMonth));
      setStartYear(initialItem.startYear || parsed.startYear || curYear);
      setEndMonth(toFullMonth(initialItem.endMonth || parsed.endMonth));
      setEndYear(initialItem.endYear || parsed.endYear || curYear);
      setDescription(initialItem.description ?? '');
      setSkills(
        Array.isArray(initialItem.skills)
          ? initialItem.skills.map((s) => s.trim()).filter(Boolean)
          : []
      );
    } else {
      setRole('');
      setCompany('');
      setCompanyLogoUrl('');
      setLocation('');
      setLocationType('');
      setEmploymentType('');
      setFoundVia('');
      setIsCurrent(true);
      setStartMonth(curFullMonth);
      setStartYear(curYear);
      setEndMonth(curFullMonth);
      setEndYear(curYear);
      setDescription('');
      setSkills([]);
    }
  }, [open, initialItem]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !uploadingLogo) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, saving, uploadingLogo]);

  if (!open) return null;

  const otherCurrentRoles = isEdit
    ? []
    : existingExperience.filter((item) => isExperienceCurrent(item));

  const safeLogoPreview = getSafeImageUrl(companyLogoUrl);

  const handleLogoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file for the organization logo.');
      return;
    }
    setUploadingLogo(true);
    setError('');
    try {
      const url = await uploadMediaFile(file, 'opportunities');
      setCompanyLogoUrl(url);
    } catch {
      setError('Failed to upload organization logo. Please try again.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const addSkillTokens = (raw: string) => {
    const incoming = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (incoming.length === 0) return;
    setSkills((prev) => {
      const existingLower = new Set(prev.map((s) => s.toLowerCase()));
      const next = [...prev];
      for (const token of incoming) {
        if (!existingLower.has(token.toLowerCase())) {
          existingLower.add(token.toLowerCase());
          next.push(token);
        }
      }
      return next;
    });
  };

  const handleAddSkillClick = () => {
    if (!skillInput.trim()) return;
    addSkillTokens(skillInput);
    setSkillInput('');
  };

  const toggleEndCurrentRole = (id: string) => {
    setEndCurrentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRole = role.trim();
    const cleanCompany = company.trim();

    if (!cleanRole) {
      setError('Job title is required.');
      return;
    }
    if (!cleanCompany) {
      setError('Organization is required.');
      return;
    }
    if (!startYear.trim()) {
      setError('Start year is required.');
      return;
    }
    if (!isCurrent && !endYear.trim()) {
      setError('End year is required when this is not your current role.');
      return;
    }

    const shortStartMonth = toShortMonth(startMonth);
    const shortEndMonth = isCurrent ? undefined : toShortMonth(endMonth);

    // Flush any unsaved typed skill text before saving
    let finalSkills = [...skills];
    if (skillInput.trim()) {
      const existingLower = new Set(finalSkills.map((s) => s.toLowerCase()));
      for (const token of skillInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)) {
        if (!existingLower.has(token.toLowerCase())) {
          existingLower.add(token.toLowerCase());
          finalSkills.push(token);
        }
      }
    }

    const record: ExperienceItem = {
      id: initialItem?.id || `exp-${Date.now()}`,
      role: cleanRole,
      company: cleanCompany,
      period: '',
      employmentType: employmentType || undefined,
      location: location.trim() || undefined,
      locationType: locationType || undefined,
      foundVia: foundVia || undefined,
      companyLogoUrl: companyLogoUrl.trim() || undefined,
      startMonth: shortStartMonth || undefined,
      startYear: startYear.trim(),
      endMonth: shortEndMonth || undefined,
      endYear: isCurrent ? undefined : endYear.trim(),
      isCurrent,
      description: description.trim() || undefined,
      skills: finalSkills.length > 0 ? finalSkills : undefined,
    };
    record.period = formatExperiencePeriod(record) || (isCurrent ? 'Present' : startYear.trim());

    const now = new Date();
    const nowShortMonth = EXPERIENCE_MONTHS[now.getMonth()];
    const nowYear = String(now.getFullYear());

    let nextList: ExperienceItem[];
    if (isEdit && initialItem) {
      nextList = existingExperience.map((item) =>
        item.id === initialItem.id ? record : item
      );
    } else {
      const updatedExisting = existingExperience.map((item) => {
        if (isCurrent && endCurrentIds.has(item.id)) {
          const ended: ExperienceItem = {
            ...item,
            isCurrent: false,
            endMonth: nowShortMonth,
            endYear: nowYear,
          };
          ended.period = formatExperiencePeriod(ended);
          return ended;
        }
        return item;
      });
      nextList = [record, ...updatedExisting];
    }

    setSaving(true);
    setError('');
    try {
      await onSave(
        nextList,
        isEdit ? 'Experience updated' : 'Experience added'
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save experience.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialItem) return;
    const nextList = existingExperience.filter(
      (item) => item.id !== initialItem.id
    );
    setSaving(true);
    setError('');
    try {
      await onSave(nextList, 'Experience removed');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete experience.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!saving && !uploadingLogo) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? 'Edit experience' : 'Add a role to your profile'}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-[740px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[20px] font-semibold text-[#0F172A]">
            {isEdit ? 'Edit experience' : 'Add a role to your profile'}
          </h2>
          <button
            type="button"
            disabled={saving || uploadingLogo}
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E8F0] text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {/* Job title & Organization */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="exp-job-title"
                  className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                >
                  Job title*
                </label>
                <input
                  id="exp-job-title"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Example: Senior Product Manager"
                  maxLength={100}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                />
              </div>

              <div>
                <label
                  htmlFor="exp-organization"
                  className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                >
                  Organization*
                </label>
                <input
                  id="exp-organization"
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Example: Microsoft"
                  maxLength={100}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                />
              </div>
            </div>

            {/* Official Organization / Company Logo */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-white font-display text-[12px] font-bold text-[#0F172A]">
                  {safeLogoPreview ? (
                    <img
                      src={safeLogoPreview}
                      alt={`${company || 'Organization'} logo`}
                      className="h-full w-full object-contain p-0.5"
                    />
                  ) : company.trim() ? (
                    getOrgInitials(company)
                  ) : (
                    <Building2 size={18} className="text-[#64748B]" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0F172A]">
                    Official organization logo
                  </p>
                  <p className="text-[11.5px] text-[#64748B]">
                    Upload a square PNG, JPG, or WebP logo for this company.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleLogoPick(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingLogo || saving}
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] border border-[#CBD5E1] bg-white px-3 text-[12px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] disabled:opacity-60 cursor-pointer"
                >
                  <ImagePlus size={14} />
                  <span>
                    {uploadingLogo
                      ? 'Uploading...'
                      : safeLogoPreview
                        ? 'Change logo'
                        : 'Upload logo'}
                  </span>
                </button>
                {safeLogoPreview && (
                  <button
                    type="button"
                    disabled={uploadingLogo || saving}
                    onClick={() => setCompanyLogoUrl('')}
                    aria-label="Remove logo"
                    title="Remove logo"
                    className="flex h-[32px] w-[32px] items-center justify-center rounded-[8px] border border-[#FECACA] bg-white text-[#DC2626] transition-colors hover:bg-[#FEF2F2] disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Location & Location type */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="exp-location"
                  className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                >
                  Location
                </label>
                <input
                  id="exp-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City or region"
                  maxLength={100}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                />
              </div>

              <div>
                <label
                  htmlFor="exp-location-type"
                  className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                >
                  Location type
                </label>
                <select
                  id="exp-location-type"
                  value={locationType}
                  onChange={(e) => setLocationType(e.target.value)}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                >
                  <option value="">Please select</option>
                  {LOCATION_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Employment type & Where did you find this job */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="exp-employment-type"
                  className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                >
                  Employment type
                </label>
                <select
                  id="exp-employment-type"
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value)}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                >
                  <option value="">Please select</option>
                  {EMPLOYMENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                  <option value="Seasonal">Seasonal</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="exp-found-via"
                  className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                >
                  Where did you find this job
                </label>
                <select
                  id="exp-found-via"
                  value={foundVia}
                  onChange={(e) => setFoundVia(e.target.value)}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                >
                  <option value="">Please select</option>
                  {FOUND_VIA_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* I currently work here */}
            <label className="flex w-fit items-center gap-2.5 pt-1 text-[14px] font-medium text-[#1E293B] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isCurrent}
                onChange={(e) => setIsCurrent(e.target.checked)}
                className="h-[18px] w-[18px] rounded-[4px] border-[#64748B] accent-[#057642] cursor-pointer"
              />
              <span>I currently work here</span>
            </label>

            {/* Start Month & Start Year */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="exp-start-month"
                  className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                >
                  Start month
                </label>
                <select
                  id="exp-start-month"
                  value={startMonth}
                  onChange={(e) => setStartMonth(e.target.value)}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                >
                  {FULL_MONTH_NAMES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="exp-start-year"
                  className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                >
                  Start year*
                </label>
                <select
                  id="exp-start-year"
                  value={startYear}
                  onChange={(e) => setStartYear(e.target.value)}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                >
                  {YEAR_OPTIONS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* End Month & End Year (when not current) */}
            {!isCurrent && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="exp-end-month"
                    className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                  >
                    End month
                  </label>
                  <select
                    id="exp-end-month"
                    value={endMonth}
                    onChange={(e) => setEndMonth(e.target.value)}
                    className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                  >
                    {FULL_MONTH_NAMES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="exp-end-year"
                    className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                  >
                    End year*
                  </label>
                  <select
                    id="exp-end-year"
                    value={endYear}
                    onChange={(e) => setEndYear(e.target.value)}
                    className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                  >
                    {YEAR_OPTIONS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* End current position checkboxes (when adding a new current role) */}
            {!isEdit && isCurrent && otherCurrentRoles.length > 0 && (
              <div className="space-y-2.5 pt-1">
                {otherCurrentRoles.map((item) => (
                  <label
                    key={item.id}
                    className="flex w-fit items-center gap-2.5 text-[14px] text-[#334155] cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={endCurrentIds.has(item.id)}
                      onChange={() => toggleEndCurrentRole(item.id)}
                      className="h-[18px] w-[18px] rounded-[4px] border-[#64748B] accent-[#057642] cursor-pointer"
                    />
                    <span>End current position as of now - {item.role}</span>
                  </label>
                ))}
              </div>
            )}

            {/* Highlights / Description */}
            <div className="pt-1">
              <label
                htmlFor="exp-highlights"
                className="mb-1.5 block text-[13.5px] font-semibold text-[#0F172A]"
              >
                Highlights
              </label>
              <textarea
                id="exp-highlights"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                maxLength={2000}
                placeholder="Describe your responsibilities, achievements, and key highlights..."
                className="w-full resize-y rounded-[8px] border border-[#64748B] bg-white px-3 py-2.5 text-[14px] leading-relaxed text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
              <div className="mt-1 flex justify-end text-[11.5px] text-[#64748B] tabular-nums">
                {description.length}/2,000
              </div>
            </div>

            {/* Skills learned */}
            <div>
              <label
                htmlFor="exp-skills-input"
                className="mb-1.5 block text-[13.5px] font-semibold text-[#0F172A]"
              >
                Skills
              </label>
              <p className="mb-2 text-[12px] text-[#64748B]">
                Add skills you used or learned in this role (press Enter or separate with commas).
              </p>
              <div className="flex gap-2">
                <input
                  id="exp-skills-input"
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSkillClick();
                    }
                  }}
                  placeholder="Example: Cybersecurity, Cloud Security, React"
                  className="h-[38px] flex-1 rounded-[6px] border border-[#64748B] bg-white px-3 text-[13.5px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={handleAddSkillClick}
                  className="inline-flex h-[38px] shrink-0 items-center gap-1 rounded-[6px] border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-[13px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Add</span>
                </button>
              </div>
              {skills.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-1 text-[12.5px] font-medium text-[#0F172A]"
                    >
                      <span>{skill}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSkills((prev) => prev.filter((s) => s !== skill))
                        }
                        aria-label={`Remove ${skill}`}
                        className="ml-0.5 rounded-full text-[#64748B] transition-colors hover:text-[#DC2626] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] font-medium text-[#B91C1C]">
                {error}
              </p>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
            <div>
              {isEdit &&
                (confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleDelete()}
                      className="inline-flex h-[34px] items-center rounded-full bg-[#DC2626] px-4 text-[12.5px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmDelete(false)}
                      className="inline-flex h-[34px] items-center rounded-full border border-[#CBD5E1] bg-white px-3.5 text-[12.5px] font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex h-[34px] items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-[#DC2626] transition-colors hover:bg-[#FEF2F2] disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 size={15} />
                    <span>Delete experience</span>
                  </button>
                ))}
            </div>

            <button
              type="submit"
              disabled={saving || uploadingLogo}
              className="inline-flex h-[36px] min-w-[82px] items-center justify-center rounded-full bg-[#0A66C2] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#004182] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ExperiencePickerModalProps {
  open: boolean;
  items: ExperienceItem[];
  onClose: () => void;
  onSelect: (item: ExperienceItem) => void;
  onAddNew: () => void;
}

export const ExperiencePickerModal: React.FC<ExperiencePickerModalProps> = ({
  open,
  items,
  onClose,
  onSelect,
  onAddNew,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit experience"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[19px] font-semibold text-[#0F172A]">
            Edit experience
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddNew();
              }}
              aria-label="Add experience"
              title="Add experience"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              <Plus size={19} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              <X size={19} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 divide-y divide-[#E2E8F0] overflow-y-auto px-6 py-2">
          {items.length === 0 ? (
            <p className="py-8 text-center text-[13.5px] text-[#64748B]">
              No experience entries yet. Click + to add one.
            </p>
          ) : (
            items.map((exp) => {
              const logoUrl = getSafeImageUrl(exp.companyLogoUrl);
              return (
                <div
                  key={exp.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] font-display text-[12px] font-bold text-[#0F172A]">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={`${exp.company} logo`}
                          className="h-full w-full object-contain p-0.5"
                        />
                      ) : (
                        getOrgInitials(exp.company)
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                        {exp.role}
                      </p>
                      <p className="truncate text-[12.5px] text-[#475569]">
                        {exp.company}
                        {exp.employmentType ? ` · ${exp.employmentType}` : ''}
                      </p>
                      <p className="text-[12px] text-[#64748B] tabular-nums">
                        {formatExperiencePeriod(exp)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelect(exp);
                    }}
                    aria-label={`Edit ${exp.role}`}
                    title={`Edit ${exp.role}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                  >
                    <Pencil size={16} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
