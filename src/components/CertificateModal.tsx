import React, {useEffect, useRef, useState} from 'react';
import {
  Building2,
  ExternalLink,
  FileText,
  ImagePlus,
  Link2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {CertificateItem, CertificateMediaItem} from '../types';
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

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function buildYearOptions(): string[] {
  const currentYear = new Date().getFullYear();
  const years: string[] = [];
  for (let y = currentYear + 10; y >= 1970; y -= 1) {
    years.push(String(y));
  }
  return years;
}

const YEAR_OPTIONS = buildYearOptions();

function getOrgInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'CO';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

function normalizeFullMonth(raw?: string): string {
  if (!raw) return '';
  const prefix = raw.trim().slice(0, 3).toLowerCase();
  const idx = SHORT_MONTHS.findIndex((m) => m.toLowerCase() === prefix);
  return idx >= 0 ? FULL_MONTH_NAMES[idx] : '';
}

function toShortMonth(raw?: string): string {
  if (!raw) return '';
  const prefix = raw.trim().slice(0, 3).toLowerCase();
  const idx = SHORT_MONTHS.findIndex((m) => m.toLowerCase() === prefix);
  return idx >= 0 ? SHORT_MONTHS[idx] : '';
}

function formatDateSummary(
  issueMonth?: string,
  issueYear?: string,
  fallback?: string
): string {
  const shortM = toShortMonth(issueMonth);
  if (issueYear) {
    return shortM ? `${shortM} ${issueYear}` : issueYear;
  }
  if (shortM) return shortM;
  return fallback?.trim() || 'Issued';
}

function parseLegacyCertDate(dateStr?: string): {
  issueMonth: string;
  issueYear: string;
} {
  const raw = (dateStr || '').trim();
  const yearMatch = raw.match(/\b(19|20)\d{2}\b/);
  const monthMatch = raw.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b/i
  );
  return {
    issueMonth: normalizeFullMonth(monthMatch?.[0]),
    issueYear: yearMatch?.[0] ?? '',
  };
}

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  return /^https?:\/\/.+/i.test(url.trim());
}

interface CertificateModalProps {
  open: boolean;
  initialItem: CertificateItem | null;
  existingCertificates: CertificateItem[];
  onClose: () => void;
  onSave: (
    nextCertificates: CertificateItem[],
    addedSkillNames: string[],
    toastMessage: string
  ) => Promise<void> | void;
}

export const CertificateModal: React.FC<CertificateModalProps> = ({
  open,
  initialItem,
  existingCertificates,
  onClose,
  onSave,
}) => {
  const isEdit = Boolean(initialItem);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const mediaFileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [issuer, setIssuer] = useState('');
  const [issuerLogoUrl, setIssuerLogoUrl] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [issueMonth, setIssueMonth] = useState('');
  const [issueYear, setIssueYear] = useState('');
  const [expirationMonth, setExpirationMonth] = useState('');
  const [expirationYear, setExpirationYear] = useState('');
  const [credentialId, setCredentialId] = useState('');
  const [credentialUrl, setCredentialUrl] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInputOpen, setSkillInputOpen] = useState(false);
  const [skillDraft, setSkillDraft] = useState('');
  const [media, setMedia] = useState<CertificateMediaItem[]>([]);
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);
  const [mediaLinkOpen, setMediaLinkOpen] = useState(false);
  const [mediaLinkTitle, setMediaLinkTitle] = useState('');
  const [mediaLinkUrl, setMediaLinkUrl] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setError('');
    setSkillInputOpen(false);
    setSkillDraft('');
    setMediaMenuOpen(false);
    setMediaLinkOpen(false);
    setMediaLinkTitle('');
    setMediaLinkUrl('');

    if (initialItem) {
      const legacy = parseLegacyCertDate(initialItem.date);
      setTitle(initialItem.title ?? '');
      setIssuer(initialItem.issuer ?? '');
      setIssuerLogoUrl(initialItem.issuerLogoUrl ?? '');
      setIssueMonth(
        normalizeFullMonth(initialItem.issueMonth) || legacy.issueMonth
      );
      setIssueYear(initialItem.issueYear || legacy.issueYear);
      setExpirationMonth(normalizeFullMonth(initialItem.expirationMonth));
      setExpirationYear(initialItem.expirationYear ?? '');
      setCredentialId(initialItem.credentialId ?? '');
      setCredentialUrl(initialItem.credentialUrl ?? '');
      setSkills(
        Array.isArray(initialItem.skills)
          ? initialItem.skills.map((s) => s.trim()).filter(Boolean)
          : []
      );
      setMedia(Array.isArray(initialItem.media) ? initialItem.media : []);
    } else {
      setTitle('');
      setIssuer('');
      setIssuerLogoUrl('');
      setIssueMonth('');
      setIssueYear('');
      setExpirationMonth('');
      setExpirationYear('');
      setCredentialId('');
      setCredentialUrl('');
      setSkills([]);
      setMedia([]);
    }
  }, [open, initialItem]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !uploadingLogo && !uploadingMedia) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, saving, uploadingLogo, uploadingMedia]);

  if (!open) return null;

  const safeLogoPreview = getSafeImageUrl(issuerLogoUrl);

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
      setIssuerLogoUrl(url);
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
      const lowerSet = new Set(prev.map((s) => s.toLowerCase()));
      const next = [...prev];
      for (const token of incoming) {
        if (!lowerSet.has(token.toLowerCase())) {
          lowerSet.add(token.toLowerCase());
          next.push(token);
        }
      }
      return next;
    });
  };

  const handleAddSkillSubmit = () => {
    if (!skillDraft.trim()) return;
    addSkillTokens(skillDraft);
    setSkillDraft('');
  };

  const handleMediaFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setMediaMenuOpen(false);
    if (!file) return;
    if (media.length >= 50) {
      setError('You can add up to 50 media items per certification.');
      return;
    }
    setUploadingMedia(true);
    setError('');
    try {
      const url = await uploadMediaFile(
        file,
        file.type.startsWith('image/') ? 'posts' : 'cvs'
      );
      setMedia((prev) => [
        ...prev,
        {
          id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: file.name.replace(/\.[^.]+$/, '') || 'Attachment',
          url,
          type: file.type.startsWith('image/') ? 'image' : 'document',
        },
      ]);
    } catch {
      setError('Failed to upload media file. Please try again.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleAddMediaLink = () => {
    const trimmedUrl = mediaLinkUrl.trim();
    if (!isSafeHttpUrl(trimmedUrl)) {
      setError('Please enter a valid http:// or https:// media link.');
      return;
    }
    if (media.length >= 50) {
      setError('You can add up to 50 media items per certification.');
      return;
    }
    setMedia((prev) => [
      ...prev,
      {
        id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: mediaLinkTitle.trim() || trimmedUrl,
        url: trimmedUrl,
        type: 'link',
      },
    ]);
    setMediaLinkTitle('');
    setMediaLinkUrl('');
    setMediaLinkOpen(false);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanIssuer = issuer.trim();
    const cleanUrl = credentialUrl.trim();

    if (!cleanTitle) {
      setError('Certification name is required.');
      return;
    }
    if (!cleanIssuer) {
      setError('Issuing organization is required.');
      return;
    }
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      setError('Credential URL must start with http:// or https://.');
      return;
    }

    let finalSkills = [...skills];
    if (skillDraft.trim()) {
      const lowerSet = new Set(finalSkills.map((s) => s.toLowerCase()));
      for (const token of skillDraft
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)) {
        if (!lowerSet.has(token.toLowerCase())) {
          lowerSet.add(token.toLowerCase());
          finalSkills.push(token);
        }
      }
    }

    const record: CertificateItem = {
      id: initialItem?.id || `cert-${Date.now()}`,
      title: cleanTitle,
      issuer: cleanIssuer,
      date: formatDateSummary(issueMonth, issueYear, initialItem?.date),
      verified: initialItem?.verified ?? false,
      issuerLogoUrl: issuerLogoUrl.trim() || undefined,
      issueMonth: issueMonth || undefined,
      issueYear: issueYear || undefined,
      expirationMonth: expirationMonth || undefined,
      expirationYear: expirationYear || undefined,
      credentialId: credentialId.trim() || undefined,
      credentialUrl: cleanUrl || undefined,
      skills: finalSkills.length > 0 ? finalSkills : undefined,
      media: media.length > 0 ? media : undefined,
    };

    const nextCertificates = isEdit && initialItem
      ? existingCertificates.map((c) => (c.id === initialItem.id ? record : c))
      : [record, ...existingCertificates];

    setSaving(true);
    setError('');
    try {
      await onSave(
        nextCertificates,
        finalSkills,
        isEdit ? 'Certification updated' : 'Certification added'
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save certification.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialItem) return;
    const nextCertificates = existingCertificates.filter(
      (c) => c.id !== initialItem.id
    );
    setSaving(true);
    setError('');
    try {
      await onSave(nextCertificates, [], 'Certification removed');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete certification.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!saving && !uploadingLogo && !uploadingMedia) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          isEdit ? 'Edit license or certification' : 'Add license or certification'
        }
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-[740px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[20px] font-semibold text-[#0F172A]">
            {isEdit
              ? 'Edit license or certification'
              : 'Add license or certification'}
          </h2>
          <button
            type="button"
            disabled={saving || uploadingLogo || uploadingMedia}
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E8F0] text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <p className="text-[12px] text-[#64748B]">* Indicates required</p>

            {/* Name */}
            <div>
              <label
                htmlFor="cert-name"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Name*
              </label>
              <input
                id="cert-name"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Microsoft certified network associate security"
                maxLength={140}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {/* Issuing organization */}
            <div>
              <label
                htmlFor="cert-issuer"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Issuing organization*
              </label>
              <input
                id="cert-issuer"
                type="text"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                placeholder="Ex: Microsoft"
                maxLength={100}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {/* Official organization logo */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-white font-display text-[12px] font-bold text-[#0F172A]">
                  {safeLogoPreview ? (
                    <img
                      src={safeLogoPreview}
                      alt={`${issuer || 'Organization'} logo`}
                      className="h-full w-full object-contain p-0.5"
                    />
                  ) : issuer.trim() ? (
                    getOrgInitials(issuer)
                  ) : (
                    <Building2 size={18} className="text-[#64748B]" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0F172A]">
                    Official organization logo
                  </p>
                  <p className="text-[11.5px] text-[#64748B]">
                    Upload a square PNG, JPG, or WebP logo for the issuer.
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
                    onClick={() => setIssuerLogoUrl('')}
                    aria-label="Remove logo"
                    title="Remove logo"
                    className="flex h-[32px] w-[32px] items-center justify-center rounded-[8px] border border-[#FECACA] bg-white text-[#DC2626] transition-colors hover:bg-[#FEF2F2] disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Issue date */}
            <div>
              <p className="mb-1.5 text-[13.5px] font-medium text-[#334155]">
                Issue date
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="cert-issue-month"
                    className="mb-1 block text-[12.5px] text-[#475569]"
                  >
                    Month
                  </label>
                  <select
                    id="cert-issue-month"
                    value={issueMonth}
                    onChange={(e) => setIssueMonth(e.target.value)}
                    className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                  >
                    <option value="">Month</option>
                    {FULL_MONTH_NAMES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="cert-issue-year"
                    className="mb-1 block text-[12.5px] text-[#475569]"
                  >
                    Year
                  </label>
                  <select
                    id="cert-issue-year"
                    value={issueYear}
                    onChange={(e) => setIssueYear(e.target.value)}
                    className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                  >
                    <option value="">Year</option>
                    {YEAR_OPTIONS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Expiration date */}
            <div>
              <p className="mb-1.5 text-[13.5px] font-medium text-[#334155]">
                Expiration date
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="cert-exp-month"
                    className="mb-1 block text-[12.5px] text-[#475569]"
                  >
                    Month
                  </label>
                  <select
                    id="cert-exp-month"
                    value={expirationMonth}
                    onChange={(e) => setExpirationMonth(e.target.value)}
                    className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                  >
                    <option value="">Month</option>
                    {FULL_MONTH_NAMES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="cert-exp-year"
                    className="mb-1 block text-[12.5px] text-[#475569]"
                  >
                    Year
                  </label>
                  <select
                    id="cert-exp-year"
                    value={expirationYear}
                    onChange={(e) => setExpirationYear(e.target.value)}
                    className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                  >
                    <option value="">Year</option>
                    {YEAR_OPTIONS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Credential ID */}
            <div>
              <label
                htmlFor="cert-credential-id"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Credential ID
              </label>
              <input
                id="cert-credential-id"
                type="text"
                value={credentialId}
                onChange={(e) => setCredentialId(e.target.value)}
                maxLength={80}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
              <div className="mt-1 flex justify-end text-[11.5px] text-[#64748B] tabular-nums">
                {credentialId.length}/80
              </div>
            </div>

            {/* Credential URL */}
            <div>
              <label
                htmlFor="cert-credential-url"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Credential URL
              </label>
              <input
                id="cert-credential-url"
                type="url"
                value={credentialUrl}
                onChange={(e) => setCredentialUrl(e.target.value)}
                placeholder="https://"
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {/* Skills */}
            <div className="pt-1">
              <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Skills
              </h3>
              <p className="mt-1 text-[13px] text-[#475569]">
                Associate at least 1 skill to this license or certification. It’ll also appear in your Skills section.
              </p>

              {skills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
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
                        className="ml-0.5 rounded-full text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {skillInputOpen ? (
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={skillDraft}
                    onChange={(e) => setSkillDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSkillSubmit();
                      }
                    }}
                    autoFocus
                    placeholder="Example: Network Security, Azure, Cloud Security"
                    className="h-[36px] flex-1 rounded-[6px] border border-[#64748B] bg-white px-3 text-[13.5px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                  />
                  <button
                    type="button"
                    onClick={handleAddSkillSubmit}
                    className="inline-flex h-[36px] items-center rounded-full bg-[#0A66C2] px-4 text-[13px] font-semibold text-white hover:bg-[#004182] cursor-pointer"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSkillInputOpen(false);
                      setSkillDraft('');
                    }}
                    className="inline-flex h-[36px] items-center rounded-full border border-[#CBD5E1] px-3 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSkillInputOpen(true)}
                  className="mt-3 inline-flex h-[34px] items-center gap-1.5 rounded-full border border-[#0A66C2] bg-white px-4 text-[13px] font-semibold text-[#0A66C2] transition-colors hover:bg-[#EFF6FF] cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Add skill</span>
                </button>
              )}
            </div>

            {/* Media */}
            <div className="pt-1">
              <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Media
              </h3>
              <p className="mt-1 text-[13px] text-[#475569]">
                Add media like images, documents, sites or presentations (up to 50).
              </p>

              <input
                ref={mediaFileInputRef}
                type="file"
                accept="image/*,.pdf,.doc,.docx,.ppt,.pptx"
                onChange={(e) => void handleMediaFilePick(e)}
                className="hidden"
              />

              {media.length > 0 && (
                <div className="mt-3 space-y-2">
                  {media.map((item) => {
                    const safeImg =
                      item.type === 'image' ? getSafeImageUrl(item.url) : undefined;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {safeImg ? (
                            <img
                              src={safeImg}
                              alt={item.title}
                              className="h-10 w-14 shrink-0 rounded-[6px] border border-[#E2E8F0] object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border border-[#E2E8F0] bg-white text-[#475569]">
                              {item.type === 'link' ? (
                                <Link2 size={16} />
                              ) : (
                                <FileText size={16} />
                              )}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-[#0F172A]">
                              {item.title}
                            </p>
                            <p className="truncate text-[11.5px] text-[#64748B]">
                              {item.type === 'image'
                                ? 'Image'
                                : item.type === 'document'
                                  ? 'Document'
                                  : item.url}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setMedia((prev) =>
                              prev.filter((m) => m.id !== item.id)
                            )
                          }
                          aria-label={`Remove ${item.title}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#64748B] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {mediaLinkOpen && (
                <div className="mt-3 space-y-2 rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC] p-3">
                  <input
                    type="text"
                    value={mediaLinkTitle}
                    onChange={(e) => setMediaLinkTitle(e.target.value)}
                    placeholder="Title (optional)"
                    className="h-[36px] w-full rounded-[6px] border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A]"
                  />
                  <input
                    type="url"
                    value={mediaLinkUrl}
                    onChange={(e) => setMediaLinkUrl(e.target.value)}
                    placeholder="https://example.com/certificate"
                    className="h-[36px] w-full rounded-[6px] border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMediaLinkOpen(false);
                        setMediaLinkTitle('');
                        setMediaLinkUrl('');
                      }}
                      className="h-[32px] rounded-full border border-[#CBD5E1] bg-white px-3 text-[12px] font-semibold text-[#475569] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleAddMediaLink}
                      className="h-[32px] rounded-full bg-[#0A66C2] px-3.5 text-[12px] font-semibold text-white hover:bg-[#004182] cursor-pointer"
                    >
                      Add link
                    </button>
                  </div>
                </div>
              )}

              <div className="relative mt-3 inline-block">
                <button
                  type="button"
                  disabled={uploadingMedia || saving}
                  onClick={() => setMediaMenuOpen((prev) => !prev)}
                  className="inline-flex h-[34px] items-center gap-1.5 rounded-full border border-[#0A66C2] bg-white px-4 text-[13px] font-semibold text-[#0A66C2] transition-colors hover:bg-[#EFF6FF] disabled:opacity-60 cursor-pointer"
                >
                  <Plus size={15} />
                  <span>{uploadingMedia ? 'Uploading...' : 'Add media'}</span>
                </button>

                {mediaMenuOpen && (
                  <div
                    role="menu"
                    className="absolute bottom-11 left-0 z-30 w-[184px] rounded-[12px] border border-[#E2E8F0] bg-white p-1.5 shadow-lg"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMediaMenuOpen(false);
                        mediaFileInputRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      <ImagePlus size={15} className="text-[#475569]" />
                      <span>Upload image or file</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMediaMenuOpen(false);
                        setMediaLinkOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      <Link2 size={15} className="text-[#475569]" />
                      <span>Add a link</span>
                    </button>
                  </div>
                )}
              </div>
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
                    <span>Delete certification</span>
                  </button>
                ))}
            </div>

            <button
              type="submit"
              disabled={saving || uploadingLogo || uploadingMedia}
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

interface CertificatePickerModalProps {
  open: boolean;
  items: CertificateItem[];
  onClose: () => void;
  onSelect: (item: CertificateItem) => void;
  onAddNew: () => void;
}

export const CertificatePickerModal: React.FC<CertificatePickerModalProps> = ({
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
        aria-label="Edit licenses & certifications"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[19px] font-semibold text-[#0F172A]">
            Edit licenses & certifications
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddNew();
              }}
              aria-label="Add certification"
              title="Add certification"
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
              No certifications added yet. Click + to add one.
            </p>
          ) : (
            items.map((cert) => {
              const logoUrl = getSafeImageUrl(cert.issuerLogoUrl);
              return (
                <div
                  key={cert.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] font-display text-[12px] font-bold text-[#0F172A]">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={`${cert.issuer} logo`}
                          className="h-full w-full object-contain p-0.5"
                        />
                      ) : (
                        getOrgInitials(cert.issuer)
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                        {cert.title}
                      </p>
                      <p className="truncate text-[12.5px] text-[#475569]">
                        {cert.issuer}
                      </p>
                      <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
                        <span>{cert.date}</span>
                        {cert.credentialUrl && isSafeHttpUrl(cert.credentialUrl) && (
                          <a
                            href={cert.credentialUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[#0A66C2] hover:underline"
                          >
                            <span>Credential</span>
                            <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelect(cert);
                    }}
                    aria-label={`Edit ${cert.title}`}
                    title={`Edit ${cert.title}`}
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
