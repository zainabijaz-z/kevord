import React, {useEffect, useRef, useState} from 'react';
import {
  FileText,
  GraduationCap,
  ImagePlus,
  Link2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CertificateMediaItem,
  EducationItem,
  PortfolioLinkItem,
  ProjectItem,
  SkillItem,
} from '../types';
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

function buildEduYearOptions(): string[] {
  const currentYear = new Date().getFullYear();
  const years: string[] = [];
  for (let y = currentYear + 10; y >= 1970; y -= 1) {
    years.push(String(y));
  }
  return years;
}

const EDU_YEARS = buildEduYearOptions();

function getOrgInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'ED';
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

function formatEducationPeriod(
  startMonth?: string,
  startYear?: string,
  endMonth?: string,
  endYear?: string,
  fallback?: string
): string {
  const sm = toShortMonth(startMonth);
  const em = toShortMonth(endMonth);
  const startPart = startYear ? (sm ? `${sm} ${startYear}` : startYear) : sm;
  const endPart = endYear ? (em ? `${em} ${endYear}` : endYear) : em;
  if (startPart && endPart) return `${startPart} – ${endPart}`;
  if (startPart) return startPart;
  if (endPart) return endPart;
  return fallback?.trim() || '';
}

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  return /^https?:\/\/.+/i.test(url.trim());
}

/* =========================================================
 * Project Modal + Picker Modal
 * ========================================================= */

interface ProjectModalProps {
  open: boolean;
  initialItem: ProjectItem | null;
  existingProjects: ProjectItem[];
  onClose: () => void;
  onSave: (
    nextProjects: ProjectItem[],
    addedSkillNames: string[],
    toastMessage: string
  ) => Promise<void> | void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  open,
  initialItem,
  existingProjects,
  onClose,
  onSave,
}) => {
  const isEdit = Boolean(initialItem);
  const mediaFileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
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
      setTitle(initialItem.title ?? '');
      setSummary(initialItem.summary ?? '');
      setSkills(
        Array.isArray(initialItem.stack)
          ? initialItem.stack.map((s) => s.trim()).filter(Boolean)
          : []
      );
      setMedia(Array.isArray(initialItem.media) ? initialItem.media : []);
    } else {
      setTitle('');
      setSummary('');
      setSkills([]);
      setMedia([]);
    }
  }, [open, initialItem]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !uploadingMedia) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, saving, uploadingMedia]);

  if (!open) return null;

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

  const handleMediaFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setMediaMenuOpen(false);
    if (!file) return;
    if (media.length >= 50) {
      setError('You can add up to 50 media items per project.');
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
          id: `proj-media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
      setError('You can add up to 50 media items per project.');
      return;
    }
    setMedia((prev) => [
      ...prev,
      {
        id: `proj-media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
    if (!cleanTitle) {
      setError('Project name is required.');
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

    const record: ProjectItem = {
      id: initialItem?.id || `proj-${Date.now()}`,
      title: cleanTitle,
      period: initialItem?.period || String(new Date().getFullYear()),
      summary: summary.trim(),
      stack: finalSkills,
      media: media.length > 0 ? media : undefined,
    };

    const nextProjects =
      isEdit && initialItem
        ? existingProjects.map((p) => (p.id === initialItem.id ? record : p))
        : [record, ...existingProjects];

    setSaving(true);
    setError('');
    try {
      await onSave(
        nextProjects,
        finalSkills,
        isEdit ? 'Project updated' : 'Project added'
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialItem) return;
    const nextProjects = existingProjects.filter((p) => p.id !== initialItem.id);
    setSaving(true);
    setError('');
    try {
      await onSave(nextProjects, [], 'Project removed');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!saving && !uploadingMedia) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? 'Edit project' : 'Add project'}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-[740px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[20px] font-semibold text-[#0F172A]">
            {isEdit ? 'Edit project' : 'Add project'}
          </h2>
          <button
            type="button"
            disabled={saving || uploadingMedia}
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E8F0] text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <p className="text-[12px] text-[#64748B]">* Indicates required</p>

            {/* Project name */}
            <div>
              <label
                htmlFor="proj-name"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Project name*
              </label>
              <input
                id="proj-name"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={255}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
              <div className="mt-1 flex justify-end text-[11.5px] text-[#64748B] tabular-nums">
                {title.length}/255
              </div>
            </div>

            {/* Description */}
            <div>
              <label
                htmlFor="proj-description"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Description
              </label>
              <textarea
                id="proj-description"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                rows={4}
                maxLength={2000}
                className="w-full resize-y rounded-[6px] border border-[#64748B] bg-white px-3 py-2.5 text-[14px] leading-relaxed text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
              <div className="mt-1 flex justify-end text-[11.5px] text-[#64748B] tabular-nums">
                {summary.length}/2,000
              </div>
            </div>

            {/* Skills */}
            <div>
              <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Skills
              </h3>
              <p className="mt-1 text-[13px] text-[#475569]">
                We recommend adding your top 5 skills used in this project. They’ll also appear in your Skills section.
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
                    placeholder="Example: TypeScript, React, Cybersecurity"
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
            <div>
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
                            setMedia((prev) => prev.filter((m) => m.id !== item.id))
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
                    placeholder="https://example.com/project"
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
                    <span>Delete project</span>
                  </button>
                ))}
            </div>

            <button
              type="submit"
              disabled={saving || uploadingMedia}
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

export const ProjectPickerModal: React.FC<{
  open: boolean;
  items: ProjectItem[];
  onClose: () => void;
  onSelect: (item: ProjectItem) => void;
  onAddNew: () => void;
}> = ({open, items, onClose, onSelect, onAddNew}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit projects"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[19px] font-semibold text-[#0F172A]">
            Edit projects
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddNew();
              }}
              aria-label="Add project"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              <Plus size={19} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              <X size={19} />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 divide-y divide-[#E2E8F0] overflow-y-auto px-6 py-2">
          {items.length === 0 ? (
            <p className="py-8 text-center text-[13.5px] text-[#64748B]">
              No projects added yet. Click + to add one.
            </p>
          ) : (
            items.map((proj) => (
              <div
                key={proj.id}
                className="flex items-center justify-between gap-3 py-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                    {proj.title}
                  </p>
                  {proj.summary && (
                    <p className="line-clamp-1 text-[12.5px] text-[#475569]">
                      {proj.summary}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelect(proj);
                  }}
                  aria-label={`Edit ${proj.title}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                >
                  <Pencil size={16} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* =========================================================
 * Education Modal + Picker Modal
 * ========================================================= */

interface EducationModalProps {
  open: boolean;
  initialItem: EducationItem | null;
  existingEducation: EducationItem[];
  onClose: () => void;
  onSave: (
    nextEducation: EducationItem[],
    toastMessage: string
  ) => Promise<void> | void;
}

export const EducationModal: React.FC<EducationModalProps> = ({
  open,
  initialItem,
  existingEducation,
  onClose,
  onSave,
}) => {
  const isEdit = Boolean(initialItem);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [institution, setInstitution] = useState('');
  const [schoolLogoUrl, setSchoolLogoUrl] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [degree, setDegree] = useState('');
  const [fieldOfStudy, setFieldOfStudy] = useState('');
  const [startMonth, setStartMonth] = useState('');
  const [startYear, setStartYear] = useState('');
  const [endMonth, setEndMonth] = useState('');
  const [endYear, setEndYear] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setError('');

    if (initialItem) {
      setInstitution(initialItem.institution ?? '');
      setSchoolLogoUrl(initialItem.schoolLogoUrl ?? '');
      setDegree(initialItem.degree ?? '');
      setFieldOfStudy(initialItem.fieldOfStudy ?? '');
      setStartMonth(normalizeFullMonth(initialItem.startMonth));
      setStartYear(initialItem.startYear ?? '');
      setEndMonth(normalizeFullMonth(initialItem.endMonth));
      setEndYear(initialItem.endYear ?? '');
    } else {
      setInstitution('');
      setSchoolLogoUrl('');
      setDegree('');
      setFieldOfStudy('');
      setStartMonth('');
      setStartYear('');
      setEndMonth('');
      setEndYear('');
    }
  }, [open, initialItem]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !uploadingLogo) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, saving, uploadingLogo]);

  if (!open) return null;

  const safeLogoPreview = getSafeImageUrl(schoolLogoUrl);

  const handleLogoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file for the school logo.');
      return;
    }
    setUploadingLogo(true);
    setError('');
    try {
      const url = await uploadMediaFile(file, 'opportunities');
      setSchoolLogoUrl(url);
    } catch {
      setError('Failed to upload school logo. Please try again.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSchool = institution.trim();
    if (!cleanSchool) {
      setError('School is required.');
      return;
    }

    const record: EducationItem = {
      id: initialItem?.id || `edu-${Date.now()}`,
      institution: cleanSchool,
      degree: degree.trim(),
      fieldOfStudy: fieldOfStudy.trim() || undefined,
      schoolLogoUrl: schoolLogoUrl.trim() || undefined,
      startMonth: startMonth || undefined,
      startYear: startYear || undefined,
      endMonth: endMonth || undefined,
      endYear: endYear || undefined,
      period: formatEducationPeriod(
        startMonth,
        startYear,
        endMonth,
        endYear,
        initialItem?.period
      ),
    };

    const nextEducation =
      isEdit && initialItem
        ? existingEducation.map((item) =>
            item.id === initialItem.id ? record : item
          )
        : [record, ...existingEducation];

    setSaving(true);
    setError('');
    try {
      await onSave(
        nextEducation,
        isEdit ? 'Education updated' : 'Education added'
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save education.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialItem) return;
    const nextEducation = existingEducation.filter(
      (item) => item.id !== initialItem.id
    );
    setSaving(true);
    setError('');
    try {
      await onSave(nextEducation, 'Education removed');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete education.'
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
        aria-label={isEdit ? 'Edit education' : 'Add education'}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-[740px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[20px] font-semibold text-[#0F172A]">
            {isEdit ? 'Edit education' : 'Add education'}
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
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <p className="text-[12px] text-[#64748B]">* Indicates required</p>

            {/* School */}
            <div>
              <label
                htmlFor="edu-school"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                School*
              </label>
              <input
                id="edu-school"
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Ex: Boston University"
                maxLength={140}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {/* Official School Logo */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-white font-display text-[12px] font-bold text-[#0F172A]">
                  {safeLogoPreview ? (
                    <img
                      src={safeLogoPreview}
                      alt={`${institution || 'School'} logo`}
                      className="h-full w-full object-contain p-0.5"
                    />
                  ) : institution.trim() ? (
                    getOrgInitials(institution)
                  ) : (
                    <GraduationCap size={19} className="text-[#64748B]" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0F172A]">
                    Official school logo
                  </p>
                  <p className="text-[11.5px] text-[#64748B]">
                    Upload a square PNG, JPG, or WebP logo for this institution.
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
                  className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] border border-[#CBD5E1] bg-white px-3 text-[12px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-60 cursor-pointer"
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
                    onClick={() => setSchoolLogoUrl('')}
                    aria-label="Remove logo"
                    className="flex h-[32px] w-[32px] items-center justify-center rounded-[8px] border border-[#FECACA] bg-white text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Degree */}
            <div>
              <label
                htmlFor="edu-degree"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Degree
              </label>
              <input
                id="edu-degree"
                type="text"
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
                placeholder="Ex: Bachelor of Science"
                maxLength={120}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {/* Field of study */}
            <div>
              <label
                htmlFor="edu-field"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Field of study
              </label>
              <input
                id="edu-field"
                type="text"
                value={fieldOfStudy}
                onChange={(e) => setFieldOfStudy(e.target.value)}
                placeholder="Ex: Business"
                maxLength={120}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {/* Start date */}
            <div>
              <p className="mb-1.5 text-[13.5px] font-medium text-[#334155]">
                Start date
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edu-start-month"
                    className="mb-1 block text-[12.5px] text-[#475569]"
                  >
                    Month
                  </label>
                  <select
                    id="edu-start-month"
                    value={startMonth}
                    onChange={(e) => setStartMonth(e.target.value)}
                    className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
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
                    htmlFor="edu-start-year"
                    className="mb-1 block text-[12.5px] text-[#475569]"
                  >
                    Year
                  </label>
                  <select
                    id="edu-start-year"
                    value={startYear}
                    onChange={(e) => setStartYear(e.target.value)}
                    className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                  >
                    <option value="">Year</option>
                    {EDU_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* End date */}
            <div>
              <p className="mb-1.5 text-[13.5px] font-medium text-[#334155]">
                End date (or expected)
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edu-end-month"
                    className="mb-1 block text-[12.5px] text-[#475569]"
                  >
                    Month
                  </label>
                  <select
                    id="edu-end-month"
                    value={endMonth}
                    onChange={(e) => setEndMonth(e.target.value)}
                    className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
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
                    htmlFor="edu-end-year"
                    className="mb-1 block text-[12.5px] text-[#475569]"
                  >
                    Year
                  </label>
                  <select
                    id="edu-end-year"
                    value={endYear}
                    onChange={(e) => setEndYear(e.target.value)}
                    className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                  >
                    <option value="">Year</option>
                    {EDU_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {error && (
              <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] font-medium text-[#B91C1C]">
                {error}
              </p>
            )}
          </div>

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
                    className="inline-flex h-[34px] items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 size={15} />
                    <span>Delete education</span>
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

export const EducationPickerModal: React.FC<{
  open: boolean;
  items: EducationItem[];
  onClose: () => void;
  onSelect: (item: EducationItem) => void;
  onAddNew: () => void;
}> = ({open, items, onClose, onSelect, onAddNew}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit education"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[19px] font-semibold text-[#0F172A]">
            Edit education
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddNew();
              }}
              aria-label="Add education"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              <Plus size={19} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              <X size={19} />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 divide-y divide-[#E2E8F0] overflow-y-auto px-6 py-2">
          {items.length === 0 ? (
            <p className="py-8 text-center text-[13.5px] text-[#64748B]">
              No education entries added yet. Click + to add one.
            </p>
          ) : (
            items.map((edu) => {
              const logoUrl = getSafeImageUrl(edu.schoolLogoUrl);
              return (
                <div
                  key={edu.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] font-display text-[12px] font-bold text-[#0F172A]">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={`${edu.institution} logo`}
                          className="h-full w-full object-contain p-0.5"
                        />
                      ) : (
                        getOrgInitials(edu.institution)
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                        {edu.institution}
                      </p>
                      {(edu.degree || edu.fieldOfStudy) && (
                        <p className="truncate text-[12.5px] text-[#475569]">
                          {[edu.degree, edu.fieldOfStudy]
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                      )}
                      {edu.period && (
                        <p className="text-[12px] text-[#64748B] tabular-nums">
                          {edu.period}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelect(edu);
                    }}
                    aria-label={`Edit ${edu.institution}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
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

/* =========================================================
 * Skills Modal (Add + Manage/Remove)
 * ========================================================= */

interface SkillsModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  existingSkills: SkillItem[];
  onClose: () => void;
  onSave: (
    nextSkills: SkillItem[],
    toastMessage: string
  ) => Promise<void> | void;
}

export const SkillsModal: React.FC<SkillsModalProps> = ({
  open,
  mode,
  existingSkills,
  onClose,
  onSave,
}) => {
  const [skillInput, setSkillInput] = useState('');
  const [draftSkills, setDraftSkills] = useState<SkillItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setSkillInput('');
    setDraftSkills(existingSkills.map((s) => ({...s})));
    setError('');
  }, [open, existingSkills]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, saving]);

  if (!open) return null;

  const appendSkills = (raw: string) => {
    const incoming = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (incoming.length === 0) return;
    setDraftSkills((prev) => {
      const existingLower = new Set(prev.map((s) => s.name.toLowerCase()));
      const next = [...prev];
      for (const name of incoming) {
        if (!existingLower.has(name.toLowerCase())) {
          existingLower.add(name.toLowerCase());
          next.push({name, score: 25});
        }
      }
      return next;
    });
  };

  const handleAddInline = () => {
    if (!skillInput.trim()) return;
    appendSkills(skillInput);
    setSkillInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let finalList = [...draftSkills];
    if (skillInput.trim()) {
      const existingLower = new Set(
        finalList.map((s) => s.name.toLowerCase())
      );
      for (const name of skillInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)) {
        if (!existingLower.has(name.toLowerCase())) {
          existingLower.add(name.toLowerCase());
          finalList.push({name, score: 25});
        }
      }
    }

    setSaving(true);
    setError('');
    try {
      await onSave(
        finalList,
        mode === 'add' ? 'Skills updated' : 'Skills saved'
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save skills.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'add' ? 'Add skill' : 'Edit skills'}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[20px] font-semibold text-[#0F172A]">
            {mode === 'add' ? 'Add skill' : 'Edit skills'}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
            <div>
              <label
                htmlFor="profile-skill-input"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Skill (press Enter or separate with commas)
              </label>
              <div className="flex gap-2">
                <input
                  id="profile-skill-input"
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddInline();
                    }
                  }}
                  autoFocus
                  placeholder="Ex: Cloud Security, Python, Project Management"
                  className="h-[40px] flex-1 rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={handleAddInline}
                  className="inline-flex h-[40px] shrink-0 items-center gap-1 rounded-[6px] border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Add</span>
                </button>
              </div>
            </div>

            <div>
              <p className="mb-2 text-[12.5px] font-medium text-[#475569]">
                Your skills ({draftSkills.length})
              </p>
              {draftSkills.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-[#CBD5E1] px-4 py-6 text-center text-[13px] text-[#64748B]">
                  No skills added yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {draftSkills.map((skill) => (
                    <span
                      key={skill.name}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-1 text-[12.5px] font-medium text-[#0F172A]"
                    >
                      <span>{skill.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftSkills((prev) =>
                            prev.filter((s) => s.name !== skill.name)
                          )
                        }
                        aria-label={`Remove ${skill.name}`}
                        className="rounded-full text-[#64748B] hover:text-[#DC2626] cursor-pointer"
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

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
            <button
              type="submit"
              disabled={saving}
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

/* =========================================================
 * Portfolio Modal + Picker Modal
 * ========================================================= */

function normalizePortfolioUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

interface PortfolioModalProps {
  open: boolean;
  initialItem: PortfolioLinkItem | null;
  existingLinks: PortfolioLinkItem[];
  onClose: () => void;
  onSave: (
    nextLinks: PortfolioLinkItem[],
    toastMessage: string
  ) => Promise<void> | void;
}

export const PortfolioModal: React.FC<PortfolioModalProps> = ({
  open,
  initialItem,
  existingLinks,
  onClose,
  onSave,
}) => {
  const isEdit = Boolean(initialItem);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setError('');
    if (initialItem) {
      setLabel(initialItem.label ?? '');
      setUrl(initialItem.url ?? '');
      setLogoUrl(initialItem.logoUrl ?? '');
    } else {
      setLabel('');
      setUrl('');
      setLogoUrl('');
    }
  }, [open, initialItem]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !uploadingLogo) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, saving, uploadingLogo]);

  if (!open) return null;

  const safeLogoPreview = getSafeImageUrl(logoUrl);

  const handleLogoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file for the portfolio logo.');
      return;
    }
    setUploadingLogo(true);
    setError('');
    try {
      const uploaded = await uploadMediaFile(file, 'opportunities');
      setLogoUrl(uploaded);
    } catch {
      setError('Failed to upload logo image. Please try again.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    const normalizedUrl = normalizePortfolioUrl(url);

    if (!cleanLabel) {
      setError('Title is required.');
      return;
    }
    if (!normalizedUrl) {
      setError('Link is required.');
      return;
    }
    try {
      const parsed = new URL(normalizedUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setError('Please enter a valid http:// or https:// link.');
        return;
      }
    } catch {
      setError('Please enter a valid website link (e.g. https://example.com).');
      return;
    }

    const record: PortfolioLinkItem = {
      id: initialItem?.id || `portfolio-${Date.now()}`,
      label: cleanLabel,
      url: normalizedUrl,
      logoUrl: logoUrl.trim() || undefined,
    };

    const nextLinks =
      isEdit && initialItem
        ? existingLinks.map((item) =>
            item.id === initialItem.id ? record : item
          )
        : [record, ...existingLinks];

    setSaving(true);
    setError('');
    try {
      await onSave(
        nextLinks,
        isEdit ? 'Portfolio updated' : 'Portfolio link added'
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save portfolio link.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialItem) return;
    const nextLinks = existingLinks.filter((item) => item.id !== initialItem.id);
    setSaving(true);
    setError('');
    try {
      await onSave(nextLinks, 'Portfolio link removed');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete portfolio link.'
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
        aria-label={isEdit ? 'Edit portfolio link' : 'Add portfolio link'}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-[600px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[20px] font-semibold text-[#0F172A]">
            {isEdit ? 'Edit portfolio' : 'Add portfolio'}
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
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <p className="text-[12px] text-[#64748B]">* Indicates required</p>

            {/* Title */}
            <div>
              <label
                htmlFor="portfolio-title"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Title*
              </label>
              <input
                id="portfolio-title"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ex: Personal Website, GitHub, Case Studies"
                maxLength={120}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {/* Link */}
            <div>
              <label
                htmlFor="portfolio-url"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Website / Portfolio link*
              </label>
              <input
                id="portfolio-url"
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://yourportfolio.com"
                maxLength={500}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {/* Logo / Image */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-white font-display text-[12px] font-bold text-[#0F172A]">
                  {safeLogoPreview ? (
                    <img
                      src={safeLogoPreview}
                      alt={`${label || 'Portfolio'} logo`}
                      className="h-full w-full object-contain p-0.5"
                    />
                  ) : label.trim() ? (
                    getOrgInitials(label)
                  ) : (
                    <Link2 size={19} className="text-[#64748B]" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0F172A]">
                    Logo / image
                  </p>
                  <p className="text-[11.5px] text-[#64748B]">
                    Upload a square PNG, JPG, or WebP logo for this link.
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
                  className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] border border-[#CBD5E1] bg-white px-3 text-[12px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-60 cursor-pointer"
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
                    onClick={() => setLogoUrl('')}
                    aria-label="Remove logo"
                    className="flex h-[32px] w-[32px] items-center justify-center rounded-[8px] border border-[#FECACA] bg-white text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {error && (
              <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] font-medium text-[#B91C1C]">
                {error}
              </p>
            )}
          </div>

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
                    className="inline-flex h-[34px] items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 size={15} />
                    <span>Delete link</span>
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

export const PortfolioPickerModal: React.FC<{
  open: boolean;
  items: PortfolioLinkItem[];
  onClose: () => void;
  onSelect: (item: PortfolioLinkItem) => void;
  onAddNew: () => void;
}> = ({open, items, onClose, onSelect, onAddNew}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit portfolio"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[19px] font-semibold text-[#0F172A]">
            Edit portfolio
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddNew();
              }}
              aria-label="Add portfolio link"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              <Plus size={19} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              <X size={19} />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 divide-y divide-[#E2E8F0] overflow-y-auto px-6 py-2">
          {items.length === 0 ? (
            <p className="py-8 text-center text-[13.5px] text-[#64748B]">
              No portfolio links added yet. Click + to add one.
            </p>
          ) : (
            items.map((item) => {
              const logoUrl = getSafeImageUrl(item.logoUrl);
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] font-display text-[12px] font-bold text-[#0F172A]">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={`${item.label} logo`}
                          className="h-full w-full object-contain p-0.5"
                        />
                      ) : (
                        <Link2 size={17} className="text-[#475569]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                        {item.label}
                      </p>
                      <p className="truncate text-[12px] text-[#64748B]">
                        {item.url}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelect(item);
                    }}
                    aria-label={`Edit ${item.label}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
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
