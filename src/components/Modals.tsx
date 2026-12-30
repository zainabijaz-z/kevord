import React, {useEffect, useRef, useState} from 'react';
import {handleDesktopEnterToSend} from '../utils/keyboardSubmit';
import {formatCompactCount} from '../utils/formatCount';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Crown,
  Download,
  EyeOff,
  FileText,
  Flag,
  FolderGit2,
  Globe,
  ImagePlus,
  Info,
  Lock,
  MapPin,
  MessageCircle,
  MoreVertical,
  Pencil,
  Plus,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  UserCheck,
  UserCog,
  UserMinus,
  UserPlus,
  UserX,
  Users,
  Video,
  X,
} from 'lucide-react';
import {INITIAL_PROFILE} from '../data/mockData';
import {uploadMediaFile} from '../services/storageService';
import {ConfirmDialog} from './ConfirmDialog';
import {ImageCropModal, type CropAspectPreset} from './ImageCropModal';
import {ImageLightbox} from './ImageLightbox';
import {
  REACTION_BY_ID,
  ReactionIcon,
  ReactionPickerBar,
  normalizeReactionId,
} from './ReactionPicker';
import {
  EMPLOYMENT_TYPES,
  EXPERIENCE_MONTHS,
  formatExperiencePeriod,
  parsePeriodFallback,
} from '../utils/experience';
import type {
  CertificateItem,
  CommunityCategory,
  CommunityGroup,
  CommunityMember,
  CourseCategory,
  CourseItem,
  ExperienceItem,
  FeedPost,
  JobApplicationItem,
  JobItem,
  ProfileBadge,
  ProjectItem,
  SkillItem,
  SupporterItem,
  UserProfile,
} from '../types';
import {
  getStatusCircleMeta,
  hasActivePassport,
  PROFILE_BADGE_META,
  PROFILE_BADGE_OPTIONS,
  resolveProfileBadge,
} from '../utils/profileBadge';
import {normalizeGoogleMeetLink} from '../utils/meetingLink';
import {
  ALLOWED_BANNER_MIME_TYPES,
  getSafeImageUrl,
  MAX_BANNER_FILE_BYTES,
} from '../utils/safeImageUrl';
import {AccountBadges} from './AccountBadge';

const preventEnterInputSubmit = (e: React.KeyboardEvent<HTMLFormElement>) => {
  if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
    e.preventDefault();
  }
};

/* 1. New Post Modal */
interface NewPostModalProps {
  open: boolean;
  initialMode?: 'post' | 'photo' | 'video' | 'article';
  onClose: () => void;
  onPublish: (
    tag: FeedPost['tag'],
    body: string,
    media?: FeedPost['media'],
    scheduledFor?: string
  ) => void;
}

const POST_TAGS: FeedPost['tag'][] = ['Guide', 'Tip', 'Question', 'News', 'Achievement'];

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export const NewPostModal: React.FC<NewPostModalProps> = ({
  open,
  initialMode = 'post',
  onClose,
  onPublish,
}) => {
  const [tag, setTag] = useState<FeedPost['tag']>('Tip');
  const [body, setBody] = useState('');
  const [media, setMedia] = useState<FeedPost['media'] | undefined>(undefined);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduleValue, setScheduleValue] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 60 * 60 * 1000))
  );
  const [scheduleError, setScheduleError] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const POST_IMAGE_PRESETS: CropAspectPreset[] = [
    {
      id: 'square',
      label: 'Square (1:1)',
      dimensionsLabel: '1080 × 1080 px',
      aspect: 1,
      maxOutputWidth: 1080,
      maxOutputHeight: 1080,
    },
    {
      id: 'landscape',
      label: 'Landscape (1.91:1)',
      dimensionsLabel: '1200 × 627 px',
      aspect: 1200 / 627,
      maxOutputWidth: 1200,
      maxOutputHeight: 627,
    },
    {
      id: 'portrait',
      label: 'Portrait (4:5)',
      dimensionsLabel: '1080 × 1350 px',
      aspect: 4 / 5,
      maxOutputWidth: 1080,
      maxOutputHeight: 1350,
    },
  ];

  useEffect(() => {
    if (!open) return;
    if (initialMode === 'article') {
      setTag('Guide');
    } else if (initialMode === 'post') {
      setTag('Tip');
    }
    const timer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
    return () => clearTimeout(timer);
  }, [open, initialMode]);

  if (!open) return null;

  const commitPostMediaFile = async (file: File) => {
    const isVideo = file.type.startsWith('video/');
    setUploadingMedia(true);
    setUploadError('');
    try {
      const uploadedUrl = await uploadMediaFile(file, 'posts');
      setMedia({
        type: isVideo ? 'video' : 'image',
        url: uploadedUrl,
        name: file.name,
      });
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to upload media file.'
      );
    } finally {
      setUploadingMedia(false);
      setPendingCropFile(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type.startsWith('image/') && file.type !== 'image/gif') {
      setUploadError('');
      setPendingCropFile(file);
      return;
    }
    await commitPostMediaFile(file);
  };

  const resetForm = () => {
    setBody('');
    setMedia(undefined);
    setPendingCropFile(null);
    setUploadError('');
    setIsScheduled(false);
    setScheduleError('');
    setScheduleValue(toLocalDateTimeInputValue(new Date(Date.now() + 60 * 60 * 1000)));
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingMedia) return;
    if (!body.trim() && !media) return;

    let scheduledForIso: string | undefined;
    if (isScheduled) {
      const parsed = new Date(scheduleValue);
      if (Number.isNaN(parsed.getTime())) {
        setScheduleError('Please choose a valid date and time.');
        return;
      }
      if (parsed.getTime() <= Date.now() + 30_000) {
        setScheduleError('Scheduled time must be in the future.');
        return;
      }
      scheduledForIso = parsed.toISOString();
    }

    onPublish(tag, body.trim(), media, scheduledForIso);
    resetForm();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/30 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create a new post"
        className="w-full max-w-lg rounded-[16px] border border-[#E2E8F0] bg-white p-6"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[18px] font-semibold text-[#0F172A]">
            {initialMode === 'article'
              ? 'Write article'
              : initialMode === 'video'
                ? 'Share a video'
                : initialMode === 'photo'
                  ? 'Share a photo'
                  : 'Create post'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          onKeyDown={preventEnterInputSubmit}
          className="mt-4 space-y-4"
        >
          <div>
            <label
              htmlFor="new-post-category"
              className="block text-[12px] font-semibold text-[#4B5563]"
            >
              Category
            </label>
            <div className="relative mt-1.5">
              <select
                id="new-post-category"
                value={tag}
                onChange={(e) => setTag(e.target.value as FeedPost['tag'])}
                className="h-[40px] w-full appearance-none rounded-[12px] border border-[#E2E8F0] bg-white pr-9 pl-3.5 text-[14px] font-medium text-[#1F2937] focus:border-[#0F172A] focus:outline-none cursor-pointer"
              >
                {POST_TAGS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={16}
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[#6B7280]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="new-post-body"
              className="block text-[12px] font-semibold text-[#4B5563]"
            >
              Message
            </label>
            <textarea
              ref={textareaRef}
              id="new-post-body"
              rows={initialMode === 'article' ? 6 : 4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                initialMode === 'article'
                  ? 'Write your article or in-depth guide for the Kevord community...'
                  : 'Share a tip, guide, question, or milestone with the Kevord community...'
              }
              className="mt-1.5 w-full rounded-[12px] border border-[#E2E8F0] bg-white p-3 text-[14px] text-[#1F2937] placeholder:text-[#757575] focus:border-[#0F172A] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#4B5563]">
              Media (optional)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <label className="inline-flex h-[38px] items-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-[13px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer">
                <ImagePlus size={16} className="text-[#0F172A]" />
                <Video size={16} className="text-[#0F172A]" />
                <span>
                  {uploadingMedia
                    ? 'Uploading media...'
                    : initialMode === 'video'
                      ? 'Upload video'
                      : initialMode === 'photo'
                        ? 'Upload photo'
                        : 'Upload image or video'}
                </span>
                <input
                  type="file"
                  accept={
                    initialMode === 'video'
                      ? 'video/*'
                      : initialMode === 'photo'
                        ? 'image/*'
                        : 'image/*,video/*'
                  }
                  disabled={uploadingMedia}
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </label>

              {media && (
                <button
                  type="button"
                  onClick={() => setMedia(undefined)}
                  className="inline-flex h-[34px] items-center gap-1 rounded-[10px] border border-[#E2E8F0] px-3 text-[12px] font-semibold text-[#4B5563] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              )}
            </div>

            <p className="mt-1.5 text-[11px] text-[#64748B]">
              Square (1:1): 1080 × 1080 px · Landscape (1.91:1): 1200 × 627 px · Portrait (4:5): 1080 × 1350 px
            </p>

            {uploadError && (
              <p className="mt-2 text-[12px] font-medium text-[#DC2626]">
                {uploadError}
              </p>
            )}

            {media && (
              <div className="mt-2.5 w-fit max-w-[240px] overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC]">
                {media.type === 'image' ? (
                  <img
                    src={media.url}
                    alt={media.name || 'Uploaded image preview'}
                    className="block max-h-[140px] w-auto max-w-full object-contain"
                  />
                ) : (
                  <video
                    src={media.url}
                    controls
                    className="block max-h-[140px] w-[240px] max-w-full bg-black"
                  />
                )}
              </div>
            )}
          </div>

          {/* Schedule Post Toggle */}
          <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1F2937]">
                <Clock size={15} className="text-[#0F172A]" />
                <span>Schedule for later</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isScheduled}
                onClick={() => {
                  setIsScheduled((prev) => {
                    const next = !prev;
                    if (next) {
                      setScheduleValue(
                        toLocalDateTimeInputValue(new Date(Date.now() + 60 * 60 * 1000))
                      );
                    }
                    setScheduleError('');
                    return next;
                  });
                }}
                className={`relative h-[22px] w-[40px] rounded-full transition-colors cursor-pointer ${
                  isScheduled ? 'bg-[#0F172A]' : 'bg-[#D1D5DB]'
                }`}
              >
                <span
                  className={`absolute top-[2px] left-[2px] h-[18px] w-[18px] rounded-full bg-white shadow transition-transform ${
                    isScheduled ? 'translate-x-[18px]' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {isScheduled && (
              <div className="mt-2.5 space-y-1.5">
                <label
                  htmlFor="new-post-schedule"
                  className="block text-[11.5px] font-medium text-[#4B5563]"
                >
                  Publish date &amp; time (your local timezone)
                </label>
                <input
                  id="new-post-schedule"
                  type="datetime-local"
                  value={scheduleValue}
                  min={toLocalDateTimeInputValue(new Date(Date.now() + 60_000))}
                  onChange={(e) => {
                    setScheduleValue(e.target.value);
                    setScheduleError('');
                  }}
                  className="h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
                {scheduleError && (
                  <p className="text-[11.5px] font-medium text-[#DC2626]">
                    {scheduleError}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleClose}
              className="h-[38px] rounded-[10px] border border-[#0F172A] bg-white px-[18px] text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploadingMedia || (!body.trim() && !media)}
              className="inline-flex h-[38px] items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-[18px] text-[13px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
            >
              {isScheduled && <Clock size={14} />}
              <span>
                {uploadingMedia
                  ? 'Uploading...'
                  : isScheduled
                    ? 'Schedule post'
                    : 'Publish post'}
              </span>
            </button>
          </div>
        </form>
      </div>
      <ImageCropModal
        file={pendingCropFile}
        shape="rect"
        aspect={1}
        aspectPresets={POST_IMAGE_PRESETS}
        title="Adjust post image"
        subtitle="Choose Square (1:1), Landscape (1.91:1), or Portrait (4:5)."
        saving={uploadingMedia}
        onCancel={() => setPendingCropFile(null)}
        onConfirm={(croppedFile) => commitPostMediaFile(croppedFile)}
      />
    </div>
  );
};

/* 2. Edit Profile Modal */
export type EditProfileSection =
  | 'basic'
  | 'skills'
  | 'experience'
  | 'certificates'
  | 'projects';

const EDIT_PROFILE_SECTIONS: {
  id: EditProfileSection;
  label: string;
  icon: React.ComponentType<{size?: number; className?: string}>;
}[] = [
  {id: 'basic', label: 'Basic', icon: User},
  {id: 'skills', label: 'Skills', icon: Sparkles},
  {id: 'experience', label: 'Experience', icon: Briefcase},
  {id: 'certificates', label: 'Certificates', icon: ShieldCheck},
  {id: 'projects', label: 'Projects', icon: FolderGit2},
];

interface EditProfileModalProps {
  open: boolean;
  profile: UserProfile;
  initialSection?: EditProfileSection;
  autoAddExperience?: boolean;
  onClose: () => void;
  onSave: (updates: Partial<UserProfile>) => Promise<void> | void;
  onGoToBilling?: () => void;
}

interface EditableExperienceDraft extends ExperienceItem {
  skillsText: string;
}

interface EditableProjectDraft {
  id: string;
  title: string;
  period: string;
  summary: string;
  stackText: string;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  open,
  profile,
  initialSection = 'basic',
  autoAddExperience = false,
  onClose,
  onSave,
  onGoToBilling,
}) => {
  const passportOwned = hasActivePassport(profile);
  const [activeSection, setActiveSection] =
    useState<EditProfileSection>('basic');
  const [fullName, setFullName] = useState(profile.fullName);
  const [headline, setHeadline] = useState(profile.headline);
  const [location, setLocation] = useState(profile.location);
  const [about, setAbout] = useState(profile.about);
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(
    profile.avatarUrl
  );
  const [bannerUrl, setBannerUrl] = useState<string | undefined>(
    profile.bannerUrl
  );
  const [badge, setBadge] = useState<ProfileBadge>(
    resolveProfileBadge(profile.badge, passportOwned)
  );
  const [uploadingTarget, setUploadingTarget] = useState<
    'avatar' | 'banner' | null
  >(null);
  const [cropState, setCropState] = useState<{
    file: File;
    target: 'avatar' | 'banner';
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [badgeMenuOpen, setBadgeMenuOpen] = useState(false);
  const badgeMenuRef = useRef<HTMLDivElement>(null);
  const [skills, setSkills] = useState<SkillItem[]>(profile.skills);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillScore, setNewSkillScore] = useState('25');

  const [experience, setExperience] = useState<EditableExperienceDraft[]>([]);
  const [certificates, setCertificates] = useState<CertificateItem[]>(
    profile.certificates
  );
  const [projects, setProjects] = useState<EditableProjectDraft[]>([]);

  useEffect(() => {
    if (!badgeMenuOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (
        badgeMenuRef.current &&
        !badgeMenuRef.current.contains(event.target as Node)
      ) {
        setBadgeMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBadgeMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [badgeMenuOpen]);

  useEffect(() => {
    if (open) {
      setActiveSection(initialSection);
      setFullName(profile.fullName);
      setHeadline(
        profile.headline.trim().toLowerCase() === 'axion member' ||
        profile.headline.trim().toLowerCase() === 'kevord member'
          ? ''
          : profile.headline
      );
      setLocation(profile.location);
      setAbout(profile.about);
      setAvatarUrl(profile.avatarUrl);
      setBannerUrl(profile.bannerUrl);
      setBadge(resolveProfileBadge(profile.badge, passportOwned));
      setBadgeMenuOpen(false);
      setCropState(null);
      setSaveError('');
      setSkills(profile.skills.map((s) => ({...s})));
      setNewSkillName('');
      setNewSkillScore('25');
      const mappedExp: EditableExperienceDraft[] = profile.experience.map((e) => {
        const parsed = parsePeriodFallback(e.period);
        return {
          ...e,
          startMonth: e.startMonth ?? parsed.startMonth,
          startYear: e.startYear ?? parsed.startYear,
          endMonth: e.endMonth ?? parsed.endMonth,
          endYear: e.endYear ?? parsed.endYear,
          isCurrent:
            typeof e.isCurrent === 'boolean' ? e.isCurrent : parsed.isCurrent,
          employmentType: e.employmentType ?? '',
          location: e.location ?? '',
          companyLogoUrl: e.companyLogoUrl ?? '',
          description: e.description ?? '',
          skillsText: (e.skills ?? []).join(', '),
        };
      });
      if (autoAddExperience) {
        const now = new Date();
        mappedExp.unshift({
          id: `exp-${Date.now()}`,
          role: '',
          company: '',
          period: `${EXPERIENCE_MONTHS[now.getMonth()]} ${now.getFullYear()} - Present`,
          employmentType: '',
          location: '',
          companyLogoUrl: '',
          startMonth: EXPERIENCE_MONTHS[now.getMonth()],
          startYear: String(now.getFullYear()),
          endMonth: '',
          endYear: '',
          isCurrent: true,
          description: '',
          skills: [],
          skillsText: '',
        });
      }
      setExperience(mappedExp);
      setCertificates(profile.certificates.map((c) => ({...c})));
      const sourceProjects = profile.projects ?? [];
      setProjects(
        sourceProjects.map((p) => ({
          id: p.id,
          title: p.title,
          period: p.period,
          summary: p.summary,
          stackText: p.stack.join(', '),
        }))
      );
    }
  }, [open, profile, passportOwned, initialSection, autoAddExperience]);

  if (!open) return null;

  const badgeMeta = getStatusCircleMeta(badge, profile.isOnline);

  const uploadProfileCroppedFile = async (
    file: File,
    target: 'avatar' | 'banner'
  ) => {
    setUploadingTarget(target);
    setSaveError('');
    try {
      const uploadedUrl = await uploadMediaFile(
        file,
        target === 'avatar' ? 'avatars' : 'banners'
      );
      if (target === 'avatar') setAvatarUrl(uploadedUrl);
      else setBannerUrl(uploadedUrl);
    } catch {
      setSaveError('Failed to upload image. Please try again.');
    } finally {
      setUploadingTarget(null);
      setCropState(null);
    }
  };

  const handleImagePick = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type === 'image/gif') {
      void uploadProfileCroppedFile(file, target);
      return;
    }
    setCropState({file, target});
  };

  const handleAddSkill = () => {
    const trimmed = newSkillName.trim();
    if (!trimmed) return;
    const numeric = Math.min(
      100,
      Math.max(1, Number(newSkillScore) || 20)
    );
    setSkills((prev) => [...prev, {name: trimmed, score: numeric}]);
    setNewSkillName('');
    setNewSkillScore('25');
  };

  const handleAddExperience = () => {
    const now = new Date();
    const curMonth = EXPERIENCE_MONTHS[now.getMonth()];
    const curYear = String(now.getFullYear());
    setExperience((prev) => [
      {
        id: `exp-${Date.now()}`,
        role: '',
        company: '',
        period: `${curMonth} ${curYear} - Present`,
        employmentType: '',
        location: '',
        companyLogoUrl: '',
        startMonth: curMonth,
        startYear: curYear,
        endMonth: '',
        endYear: '',
        isCurrent: true,
        description: '',
        skills: [],
        skillsText: '',
      },
      ...prev,
    ]);
  };

  const handleExperienceLogoFile = (expId: string, file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSaveError('Please select an image file for the company logo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      setExperience((prev) =>
        prev.map((item) =>
          item.id === expId ? {...item, companyLogoUrl: result} : item
        )
      );
    };
    reader.readAsDataURL(file);
  };

  const handleAddCertificate = () => {
    setCertificates((prev) => [
      ...prev,
      {
        id: `cert-${Date.now()}`,
        title: '',
        issuer: 'Kevord',
        date: 'Dec 2026',
        verified: true,
      },
    ]);
  };

  const handleAddProject = () => {
    setProjects((prev) => [
      ...prev,
      {
        id: `proj-${Date.now()}`,
        title: '',
        period: '2026',
        summary: '',
        stackText: '',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim() || profile.fullName;
    const parts = trimmedName.split(/\s+/);
    const initials = parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('');

    const cleanedSkills = skills
      .filter((s) => s.name.trim().length > 0)
      .map((s) => ({
        name: s.name.trim(),
        score: Math.min(100, Math.max(0, Number(s.score) || 0)),
      }));

    const cleanedExperience: ExperienceItem[] = experience
      .filter((exp) => exp.role.trim() || exp.company.trim())
      .map((exp) => {
        const parsedSkills = exp.skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const isCurrent = Boolean(exp.isCurrent);
        const normalized: ExperienceItem = {
          id: exp.id,
          role: exp.role.trim() || 'Engineer',
          company: exp.company.trim() || 'Company',
          period: '',
          employmentType: exp.employmentType?.trim() || undefined,
          location: exp.location?.trim() || undefined,
          companyLogoUrl: exp.companyLogoUrl?.trim() || undefined,
          startMonth: exp.startMonth?.trim() || undefined,
          startYear: exp.startYear?.trim() || undefined,
          endMonth: isCurrent ? undefined : (exp.endMonth?.trim() || undefined),
          endYear: isCurrent ? undefined : (exp.endYear?.trim() || undefined),
          isCurrent,
          description: exp.description?.trim() || undefined,
          skills: parsedSkills.length > 0 ? parsedSkills : undefined,
        };
        normalized.period =
          formatExperiencePeriod(normalized) || exp.period.trim() || 'Present';
        return normalized;
      });

    const cleanedCertificates = certificates
      .filter((cert) => cert.title.trim())
      .map((cert) => ({
        id: cert.id,
        title: cert.title.trim(),
        issuer: cert.issuer.trim() || 'Kevord',
        date: cert.date.trim() || '2026',
        verified: cert.verified,
      }));

    const cleanedProjects: ProjectItem[] = projects
      .filter((proj) => proj.title.trim())
      .map((proj) => ({
        id: proj.id,
        title: proj.title.trim(),
        period: proj.period.trim() || '2026',
        summary: proj.summary.trim(),
        stack: proj.stackText
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      }));

    setSaving(true);
    setSaveError('');
    try {
      await onSave({
        fullName: trimmedName,
        firstName: parts[0] || profile.firstName,
        initials: initials || profile.initials,
        headline: headline.trim(),
        location: location.trim() || profile.location,
        about: about.trim(),
        avatarUrl,
        bannerUrl,
        badge: resolveProfileBadge(badge, passportOwned),
        skills: cleanedSkills,
        experience: cleanedExperience,
        certificates: cleanedCertificates,
        projects: cleanedProjects,
      });
      onClose();
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/30 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit profile"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[18px] font-semibold text-[#0F172A]">
            Edit profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          onKeyDown={preventEnterInputSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {/* Two-column body: Left navigation + Right editor panel */}
          <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
            {/* Left-side navigation */}
            <nav
              aria-label="Edit profile sections"
              className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:w-[192px] sm:flex-col sm:border-r sm:border-b-0"
            >
              {EDIT_PROFILE_SECTIONS.map((section) => {
                const Icon = section.icon;
                const isActive = activeSection === section.id;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setActiveSection(section.id)}
                    className={`flex h-[38px] shrink-0 items-center gap-2.5 rounded-[10px] px-3 text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#F1F5F9] font-semibold text-[#0F172A]'
                        : 'font-medium text-[#4B5563] hover:bg-white hover:text-[#1F2937]'
                    }`}
                  >
                    <Icon
                      size={16}
                      className={isActive ? 'text-[#0F172A]' : 'text-[#6B7280]'}
                    />
                    <span>{section.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right-side content area */}
            <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
              {activeSection === 'basic' && (
                <div className="space-y-4">
                  {/* Profile Picture & Banner Uploader */}
                  <div className="rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC]">
                    <div className="relative h-[78px] w-full overflow-hidden rounded-t-[13px] border-b border-[#E2E8F0] bg-[#F1F5F9]">
                      {bannerUrl ? (
                        <img
                          src={bannerUrl}
                          alt="Banner preview"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 400 80"
                          className="pointer-events-none h-full w-full opacity-65"
                          fill="none"
                          preserveAspectRatio="none"
                        >
                          <path
                            d="M0 30 Q100 10 200 30 T400 30"
                            stroke="#CBD5E1"
                            strokeWidth="1.2"
                          />
                          <path
                            d="M0 50 Q100 30 200 50 T400 50"
                            stroke="#E2E8F0"
                            strokeWidth="1"
                          />
                        </svg>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="relative -mt-9 inline-flex shrink-0">
                        <div className="flex h-[56px] w-[56px] items-center justify-center overflow-hidden rounded-full border-[3px] border-[#F8FAFC] bg-[#CBD5E1] font-display text-[17px] font-semibold text-[#0F172A]">
                          {avatarUrl ? (
                            <img
                              src={avatarUrl}
                              alt="Profile picture preview"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            profile.initials
                          )}
                        </div>
                        <span
                          title={badgeMeta.meaning}
                          aria-label={badgeMeta.meaning}
                          className={`absolute -right-0.5 -bottom-0.5 h-[18px] w-[18px] rounded-full border-[3px] border-[#F8FAFC] ${badgeMeta.dotClass}`}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white px-2.5 text-[12px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer">
                          <ImagePlus size={13} />
                          <span>
                            {uploadingTarget === 'avatar'
                              ? 'Uploading...'
                              : 'Profile photo'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleImagePick(e, 'avatar')}
                            className="hidden"
                          />
                        </label>

                        <label className="inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white px-2.5 text-[12px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer">
                          <ImagePlus size={13} />
                          <span>
                            {uploadingTarget === 'banner'
                              ? 'Uploading...'
                              : 'Banner'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleImagePick(e, 'banner')}
                            className="hidden"
                          />
                        </label>

                        <div className="relative" ref={badgeMenuRef}>
                          <button
                            type="button"
                            onClick={() => setBadgeMenuOpen((prev) => !prev)}
                            aria-haspopup="listbox"
                            aria-expanded={badgeMenuOpen}
                            aria-label="Profile status"
                            className={`inline-flex h-[32px] items-center gap-2 rounded-[9px] border px-2.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                              badgeMenuOpen
                                ? 'border-[#0F172A] bg-[#F1F5F9] text-[#0F172A]'
                                : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F1F5F9]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`h-2.5 w-2.5 shrink-0 rounded-full ${PROFILE_BADGE_META[badge].dotClass}`}
                            />
                            <span>Status: {PROFILE_BADGE_META[badge].label}</span>
                            <ChevronDown
                              size={13}
                              className={`text-[#0F172A] transition-transform duration-150 ${
                                badgeMenuOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {badgeMenuOpen && (
                            <div
                              role="listbox"
                              aria-label="Select profile status"
                              className="absolute right-0 z-40 mt-2 w-[228px] rounded-[14px] border border-[#E2E8F0] bg-white p-1.5"
                              style={{boxShadow: 'var(--shadow-passport)'}}
                            >
                              {PROFILE_BADGE_OPTIONS.map((optionKey) => {
                                const meta = PROFILE_BADGE_META[optionKey];
                                const selected = badge === optionKey;
                                const locked = false;
                                return (
                                  <button
                                    key={optionKey}
                                    type="button"
                                    role="option"
                                    aria-selected={selected}
                                    disabled={locked}
                                    onClick={() => {
                                      if (locked) return;
                                      setBadge(optionKey);
                                      setBadgeMenuOpen(false);
                                    }}
                                    className={`flex w-full items-center justify-between gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors ${
                                      locked
                                        ? 'cursor-not-allowed opacity-55 text-[#6B7280]'
                                        : selected
                                          ? 'bg-[#F1F5F9] text-[#0F172A] cursor-pointer'
                                          : 'text-[#1F2937] hover:bg-[#F8FAFC] cursor-pointer'
                                    }`}
                                  >
                                    <span className="flex min-w-0 items-center gap-2.5">
                                      <span
                                        aria-hidden="true"
                                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`}
                                      />
                                      <span className="min-w-0">
                                        <span className="block text-[12px] font-semibold leading-tight">
                                          {meta.label}
                                        </span>
                                        <span className="block text-[11px] leading-tight text-[#6B7280]">
                                          {locked
                                            ? 'Requires E-Passport'
                                            : meta.meaning}
                                        </span>
                                      </span>
                                    </span>
                                    {locked ? (
                                      <Lock
                                        size={13}
                                        className="shrink-0 text-[#6B7280]"
                                      />
                                    ) : (
                                      selected && (
                                        <Check
                                          size={14}
                                          className="shrink-0 text-[#0F172A]"
                                        />
                                      )
                                    )}
                                  </button>
                                );
                              })}
                              {!passportOwned && onGoToBilling && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBadgeMenuOpen(false);
                                    onClose();
                                    onGoToBilling();
                                  }}
                                  className="mt-1 flex w-full items-center justify-center rounded-[9px] bg-[#F1F5F9] px-2.5 py-1.5 text-[11px] font-semibold text-[#0F172A] hover:bg-[#E2E8F0] cursor-pointer"
                                >
                                  Buy E-Passport in Finance
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      <p className="w-full text-[11px] text-[#64748B]">
                        Profile photo: 400 × 400 px or 800 × 800 px (1:1 square) · Banner: 1584 × 396 px (4:1)
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12px] font-semibold text-[#4B5563]">
                      Name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[14px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-semibold text-[#4B5563]">
                      Specialty
                    </label>
                    <input
                      type="text"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="e.g. Frontend Systems Engineer (optional)"
                      className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[14px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-semibold text-[#4B5563]">
                      Location
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[14px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-semibold text-[#4B5563]">
                      Introduction
                    </label>
                    <textarea
                      rows={3}
                      value={about}
                      onChange={(e) => setAbout(e.target.value)}
                      className="mt-1 w-full rounded-[12px] border border-[#E2E8F0] p-3 text-[14px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>

                </div>
              )}

              {activeSection === 'skills' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-end gap-2 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div className="min-w-[160px] flex-1">
                      <label className="block text-[11px] font-semibold text-[#4B5563]">
                        Add skill
                      </label>
                      <input
                        type="text"
                        value={newSkillName}
                        onChange={(e) => setNewSkillName(e.target.value)}
                        placeholder="e.g. Kubernetes"
                        className="mt-1 h-[36px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                      />
                    </div>
                    <div className="w-[82px]">
                      <label className="block text-[11px] font-semibold text-[#4B5563]">
                        Score
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={newSkillScore}
                        onChange={(e) => setNewSkillScore(e.target.value)}
                        className="mt-1 h-[36px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 text-[13px] text-[#1F2937] tabular-nums focus:border-[#0F172A] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddSkill}
                      className="inline-flex h-[36px] items-center gap-1 rounded-[10px] bg-[#0F172A] px-3.5 text-[12px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Add</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {skills.map((skill, idx) => (
                      <div
                        key={`${idx}-${skill.name}`}
                        className="flex items-center gap-2 rounded-[12px] border border-[#E2E8F0] bg-white p-2.5"
                      >
                        <input
                          type="text"
                          value={skill.name}
                          onChange={(e) =>
                            setSkills((prev) =>
                              prev.map((item, i) =>
                                i === idx ? {...item, name: e.target.value} : item
                              )
                            )
                          }
                          className="h-[34px] min-w-0 flex-1 rounded-[8px] border border-[#E2E8F0] px-2.5 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={skill.score}
                          onChange={(e) =>
                            setSkills((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {...item, score: Number(e.target.value) || 0}
                                  : item
                              )
                            )
                          }
                          className="h-[34px] w-[70px] rounded-[8px] border border-[#E2E8F0] px-2 text-[13px] text-[#1F2937] tabular-nums focus:border-[#0F172A] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSkills((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove skill"
                          className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[8px] text-[#6B7280] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSection === 'experience' && (() => {
                const currentYear = new Date().getFullYear();
                const yearOptions = Array.from(
                  {length: currentYear - 1970 + 2},
                  (_, i) => String(currentYear + 1 - i)
                );
                return (
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12px] font-medium text-[#6B7280]">
                        Add your company logo, role, timeline, description, and skills
                      </p>
                      <button
                        type="button"
                        onClick={handleAddExperience}
                        className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-3 text-[12px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                      >
                        <Plus size={14} />
                        <span>Add experience</span>
                      </button>
                    </div>

                    {experience.length === 0 && (
                      <div className="rounded-[12px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-6 text-center text-[12.5px] text-[#64748B]">
                        No experience entries yet. Click &ldquo;Add experience&rdquo; to add your first role.
                      </div>
                    )}

                    {experience.map((exp, idx) => {
                      const previewLogo = getSafeImageUrl(exp.companyLogoUrl);
                      const liveSkills = exp.skillsText
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      const isCur = Boolean(exp.isCurrent);
                      return (
                        <div
                          key={exp.id}
                          className="space-y-3 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11.5px] font-semibold text-[#0F172A]">
                                Role #{idx + 1}
                              </span>
                              {isCur && (
                                <span className="rounded-md bg-[#E2E8F0] px-2 py-0.5 text-[10.5px] font-semibold text-[#0F172A]">
                                  Present
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setExperience((prev) =>
                                  prev.filter((item) => item.id !== exp.id)
                                )
                              }
                              aria-label="Remove experience"
                              className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[#6B7280] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>

                          {/* Company Logo */}
                          <div className="flex items-center gap-3 rounded-[12px] border border-[#E2E8F0] bg-white p-2.5">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-[#F1F5F9] text-[12px] font-semibold text-[#475569]">
                              {previewLogo ? (
                                <img
                                  src={previewLogo}
                                  alt={exp.company || 'Company logo'}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <Building2 size={18} className="text-[#64748B]" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[8px] border border-[#CBD5E1] bg-white px-2.5 text-[11.5px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9]">
                                  <Upload size={12} />
                                  <span>{previewLogo ? 'Change logo' : 'Upload logo'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      handleExperienceLogoFile(exp.id, file);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                {exp.companyLogoUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExperience((prev) =>
                                        prev.map((item) =>
                                          item.id === exp.id
                                            ? {...item, companyLogoUrl: ''}
                                            : item
                                        )
                                      )
                                    }
                                    className="text-[11px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                              <input
                                type="url"
                                value={
                                  exp.companyLogoUrl?.startsWith('data:')
                                    ? ''
                                    : (exp.companyLogoUrl ?? '')
                                }
                                placeholder="Or paste company logo URL"
                                onChange={(e) =>
                                  setExperience((prev) =>
                                    prev.map((item) =>
                                      item.id === exp.id
                                        ? {...item, companyLogoUrl: e.target.value}
                                        : item
                                    )
                                  )
                                }
                                className="h-[30px] w-full rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[12px] text-[#1F2937] focus:border-[#0F172A] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>

                          {/* Role & Company */}
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <input
                              type="text"
                              value={exp.role}
                              placeholder="Role title (e.g. Cybersecurity Researcher)"
                              onChange={(e) =>
                                setExperience((prev) =>
                                  prev.map((item) =>
                                    item.id === exp.id
                                      ? {...item, role: e.target.value}
                                      : item
                                  )
                                )
                              }
                              className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={exp.company}
                              placeholder="Company name"
                              onChange={(e) =>
                                setExperience((prev) =>
                                  prev.map((item) =>
                                    item.id === exp.id
                                      ? {...item, company: e.target.value}
                                      : item
                                  )
                                )
                              }
                              className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                            />
                          </div>

                          {/* Employment type & Location */}
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <select
                              value={exp.employmentType ?? ''}
                              onChange={(e) =>
                                setExperience((prev) =>
                                  prev.map((item) =>
                                    item.id === exp.id
                                      ? {...item, employmentType: e.target.value}
                                      : item
                                  )
                                )
                              }
                              aria-label="Employment type"
                              className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                            >
                              <option value="">Employment type (optional)</option>
                              {EMPLOYMENT_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={exp.location ?? ''}
                              placeholder="Location (e.g. Lahore · Remote)"
                              onChange={(e) =>
                                setExperience((prev) =>
                                  prev.map((item) =>
                                    item.id === exp.id
                                      ? {...item, location: e.target.value}
                                      : item
                                  )
                                )
                              }
                              className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                            />
                          </div>

                          {/* Start Month / Year */}
                          <div className="space-y-2">
                            <label className="flex items-center gap-2 text-[12px] font-medium text-[#334155] cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={isCur}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setExperience((prev) =>
                                    prev.map((item) =>
                                      item.id === exp.id
                                        ? {
                                            ...item,
                                            isCurrent: checked,
                                            endMonth: checked ? '' : item.endMonth,
                                            endYear: checked ? '' : item.endYear,
                                          }
                                        : item
                                    )
                                  );
                                }}
                                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0F172A]"
                              />
                              <span>I am currently working in this role (Present)</span>
                            </label>

                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              <div>
                                <p className="mb-1 text-[11px] font-semibold text-[#64748B]">
                                  Start date
                                </p>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <select
                                    value={exp.startMonth ?? ''}
                                    onChange={(e) =>
                                      setExperience((prev) =>
                                        prev.map((item) =>
                                          item.id === exp.id
                                            ? {...item, startMonth: e.target.value}
                                            : item
                                        )
                                      )
                                    }
                                    aria-label="Start month"
                                    className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 text-[12.5px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                                  >
                                    <option value="">Month</option>
                                    {EXPERIENCE_MONTHS.map((m) => (
                                      <option key={m} value={m}>
                                        {m}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={exp.startYear ?? ''}
                                    onChange={(e) =>
                                      setExperience((prev) =>
                                        prev.map((item) =>
                                          item.id === exp.id
                                            ? {...item, startYear: e.target.value}
                                            : item
                                        )
                                      )
                                    }
                                    aria-label="Start year"
                                    className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 text-[12.5px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                                  >
                                    <option value="">Year</option>
                                    {yearOptions.map((y) => (
                                      <option key={y} value={y}>
                                        {y}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              <div>
                                <p className="mb-1 text-[11px] font-semibold text-[#64748B]">
                                  End date
                                </p>
                                {isCur ? (
                                  <div className="flex h-[36px] items-center rounded-[10px] border border-[#E2E8F0] bg-[#F1F5F9] px-3 text-[12.5px] font-semibold text-[#475569]">
                                    Present
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <select
                                      value={exp.endMonth ?? ''}
                                      onChange={(e) =>
                                        setExperience((prev) =>
                                          prev.map((item) =>
                                            item.id === exp.id
                                              ? {...item, endMonth: e.target.value}
                                              : item
                                          )
                                        )
                                      }
                                      aria-label="End month"
                                      className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 text-[12.5px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                                    >
                                      <option value="">Month</option>
                                      {EXPERIENCE_MONTHS.map((m) => (
                                        <option key={m} value={m}>
                                          {m}
                                        </option>
                                      ))}
                                    </select>
                                    <select
                                      value={exp.endYear ?? ''}
                                      onChange={(e) =>
                                        setExperience((prev) =>
                                          prev.map((item) =>
                                            item.id === exp.id
                                              ? {...item, endYear: e.target.value}
                                              : item
                                          )
                                        )
                                      }
                                      aria-label="End year"
                                      className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 text-[12.5px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                                    >
                                      <option value="">Year</option>
                                      {yearOptions.map((y) => (
                                        <option key={y} value={y}>
                                          {y}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Description */}
                          <textarea
                            rows={3}
                            value={exp.description ?? ''}
                            placeholder="Describe your responsibilities, achievements, and impact..."
                            onChange={(e) =>
                              setExperience((prev) =>
                                prev.map((item) =>
                                  item.id === exp.id
                                    ? {...item, description: e.target.value}
                                    : item
                                )
                              )
                            }
                            className="w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] leading-relaxed text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                          />

                          {/* Skills */}
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={exp.skillsText}
                              placeholder="Skills (comma-separated, e.g. Network Security, Cloud Security, Red Teaming)"
                              onChange={(e) =>
                                setExperience((prev) =>
                                  prev.map((item) =>
                                    item.id === exp.id
                                      ? {...item, skillsText: e.target.value}
                                      : item
                                  )
                                )
                              }
                              className="h-[36px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                            />
                            {liveSkills.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {liveSkills.map((sk, sIdx) => (
                                  <span
                                    key={`${exp.id}-sk-${sIdx}`}
                                    className="rounded-full border border-[#CBD5E1] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#334155]"
                                  >
                                    {sk}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {activeSection === 'certificates' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[12px] font-medium text-[#6B7280]">
                      Update certificates shown on your passport
                    </p>
                    <button
                      type="button"
                      onClick={handleAddCertificate}
                      className="inline-flex h-[34px] items-center gap-1.5 rounded-[10px] bg-[#F1F5F9] px-3 text-[12px] font-semibold text-[#0F172A] hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Add certificate</span>
                    </button>
                  </div>

                  {certificates.map((cert, idx) => (
                    <div
                      key={cert.id}
                      className="space-y-2.5 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#0F172A]">
                          Certificate #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCertificates((prev) =>
                              prev.filter((item) => item.id !== cert.id)
                            )
                          }
                          aria-label="Remove certificate"
                          className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[#6B7280] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={cert.title}
                        placeholder="Certificate title"
                        onChange={(e) =>
                          setCertificates((prev) =>
                            prev.map((item) =>
                              item.id === cert.id
                                ? {...item, title: e.target.value}
                                : item
                            )
                          )
                        }
                        className="h-[36px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                      />
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <input
                          type="text"
                          value={cert.issuer}
                          placeholder="Issuer"
                          onChange={(e) =>
                            setCertificates((prev) =>
                              prev.map((item) =>
                                item.id === cert.id
                                  ? {...item, issuer: e.target.value}
                                  : item
                              )
                            )
                          }
                          className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={cert.date}
                          placeholder="Date (e.g. Oct 2026)"
                          onChange={(e) =>
                            setCertificates((prev) =>
                              prev.map((item) =>
                                item.id === cert.id
                                  ? {...item, date: e.target.value}
                                  : item
                              )
                            )
                          }
                          className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[#1F2937] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cert.verified}
                          onChange={(e) =>
                            setCertificates((prev) =>
                              prev.map((item) =>
                                item.id === cert.id
                                  ? {...item, verified: e.target.checked}
                                  : item
                              )
                            )
                          }
                          className="h-4 w-4 accent-[#0F172A]"
                        />
                        <span>Verified credential</span>
                      </label>
                    </div>
                  ))}
                </div>
              )}

              {activeSection === 'projects' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[12px] font-medium text-[#6B7280]">
                      Showcase key engineering projects
                    </p>
                    <button
                      type="button"
                      onClick={handleAddProject}
                      className="inline-flex h-[34px] items-center gap-1.5 rounded-[10px] bg-[#F1F5F9] px-3 text-[12px] font-semibold text-[#0F172A] hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Add project</span>
                    </button>
                  </div>

                  {projects.map((project, idx) => (
                    <div
                      key={project.id}
                      className="space-y-2.5 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#0F172A]">
                          Project #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setProjects((prev) =>
                              prev.filter((item) => item.id !== project.id)
                            )
                          }
                          aria-label="Remove project"
                          className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[#6B7280] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_100px]">
                        <input
                          type="text"
                          value={project.title}
                          placeholder="Project title"
                          onChange={(e) =>
                            setProjects((prev) =>
                              prev.map((item) =>
                                item.id === project.id
                                  ? {...item, title: e.target.value}
                                  : item
                              )
                            )
                          }
                          className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={project.period}
                          placeholder="Year"
                          onChange={(e) =>
                            setProjects((prev) =>
                              prev.map((item) =>
                                item.id === project.id
                                  ? {...item, period: e.target.value}
                                  : item
                              )
                            )
                          }
                          className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] tabular-nums focus:border-[#0F172A] focus:outline-none"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={project.summary}
                        placeholder="Short summary of what you built"
                        onChange={(e) =>
                          setProjects((prev) =>
                            prev.map((item) =>
                              item.id === project.id
                                ? {...item, summary: e.target.value}
                                : item
                            )
                          )
                        }
                        className="w-full rounded-[10px] border border-[#E2E8F0] bg-white p-2.5 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={project.stackText}
                        placeholder="Tech stack (comma-separated, e.g. TypeScript, React, Redis)"
                        onChange={(e) =>
                          setProjects((prev) =>
                            prev.map((item) =>
                              item.id === project.id
                                ? {...item, stackText: e.target.value}
                                : item
                            )
                          )
                        }
                        className="h-[36px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
            {saveError ? (
              <p className="text-[12px] font-medium text-[#DC2626]">
                {saveError}
              </p>
            ) : (
              <span />
            )}
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-[38px] rounded-[10px] border border-[#0F172A] bg-white px-[18px] text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploadingTarget !== null}
                className="h-[38px] rounded-[10px] bg-[#0F172A] px-[18px] text-[13px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
      <ImageCropModal
        file={cropState?.file ?? null}
        shape={cropState?.target === 'avatar' ? 'circle' : 'rect'}
        aspect={cropState?.target === 'avatar' ? 1 : 4}
        maxOutputWidth={cropState?.target === 'avatar' ? 800 : 1584}
        maxOutputHeight={cropState?.target === 'avatar' ? 800 : 396}
        title={
          cropState?.target === 'avatar'
            ? 'Adjust profile photo'
            : 'Adjust profile banner'
        }
        subtitle={
          cropState?.target === 'avatar'
            ? 'Recommended: 400 × 400 px or 800 × 800 px (aspect ratio 1:1 square).'
            : 'Recommended dimensions: 1584 × 396 px (aspect ratio 4:1).'
        }
        saving={uploadingTarget !== null}
        onCancel={() => setCropState(null)}
        onConfirm={(croppedFile) => {
          if (cropState) {
            return uploadProfileCroppedFile(croppedFile, cropState.target);
          }
        }}
      />
    </div>
  );
};

/* 3. Billing Action Modal (Wallet Deposit / Withdrawal Flow) */
export interface BillingActionConfirmPayload {
  jazzcashMobile?: string;
  accountTitle?: string;
  externalTid?: string;
  referenceId?: string;
}

interface BillingActionModalProps {
  mode: 'deposit' | 'withdraw' | 'passport_qr' | null;
  availableBalance: number;
  pendingBalance?: number;
  totalEarnings?: number;
  selectedPayoutMethod: string;
  passportPrice?: number;
  onClose: () => void;
  onConfirm: (
    mode: 'deposit' | 'withdraw' | 'passport_qr',
    amount: number,
    details?: BillingActionConfirmPayload
  ) => Promise<void> | void;
}

export const BillingActionModal: React.FC<BillingActionModalProps> = ({
  mode,
  availableBalance,
  pendingBalance = 0,
  totalEarnings = 0,
  selectedPayoutMethod,
  passportPrice = 13500,
  onClose,
  onConfirm,
}) => {
  const [amount, setAmount] = useState('5000');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountTitle, setAccountTitle] = useState('');
  const [referenceNote, setReferenceNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isPassportAction = mode === 'passport_qr';
  const isWithdraw = mode === 'withdraw';

  useEffect(() => {
    if (!mode) return;
    setError('');
    setReferenceNote('');
    setAccountNumber('');
    setAccountTitle('');
    if (mode === 'passport_qr') {
      setAmount(String(passportPrice));
    } else if (mode === 'withdraw') {
      const defaultWithdraw = Math.min(5000, Math.max(0, Math.floor(availableBalance)));
      setAmount(defaultWithdraw > 0 ? String(defaultWithdraw) : '');
    } else {
      setAmount('5000');
    }
  }, [mode, passportPrice, availableBalance]);

  if (!mode) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = isPassportAction ? passportPrice : Number(amount);
    if (!Number.isFinite(numeric) || numeric < 1) {
      setError('Enter an amount of at least PKR 1.');
      return;
    }
    if (isWithdraw && numeric > availableBalance) {
      setError(
        `Amount exceeds your available balance (PKR ${availableBalance.toLocaleString()}). Pending balance cannot be withdrawn.`
      );
      return;
    }

    const trimmedAccount = accountNumber.trim();
    const trimmedRef = referenceNote.trim();

    if (isPassportAction) {
      if (!trimmedAccount) {
        setError('Enter your account or Raast number.');
        return;
      }
      if (!trimmedRef) {
        setError('Enter your payment reference or transaction ID.');
        return;
      }
    }

    setError('');
    setSubmitting(true);
    try {
      await onConfirm(mode, Math.round(numeric), {
        jazzcashMobile: trimmedAccount || undefined,
        accountTitle: accountTitle.trim() || undefined,
        externalTid: trimmedRef || undefined,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to process transaction.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/30 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[16px] border border-[#E2E8F0] bg-white p-6"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[18px] font-semibold text-[#0F172A]">
            {mode === 'deposit'
              ? 'Deposit Funds'
              : mode === 'passport_qr'
                ? 'E-Passport Payment'
                : 'Withdraw Funds'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          onKeyDown={preventEnterInputSubmit}
          className="mt-4 space-y-4"
        >
          <p className="text-[13px] text-[#6B7280]">
            {mode === 'deposit'
              ? 'Record a PKR deposit into your Kevord wallet.'
              : mode === 'passport_qr'
                ? `Submit your payment details for PKR ${passportPrice.toLocaleString()}. For E-Passport requests, an Owner will send you their Raast details and QR code directly.`
                : `Withdrawals are limited to your available balance and sent to ${selectedPayoutMethod}.`}
          </p>

          {isWithdraw && (
            <div className="grid grid-cols-3 gap-2 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px]">
              <div>
                <span className="block text-[#6B7280]">Available</span>
                <span className="font-semibold text-[#166534] tabular-nums">
                  PKR {Math.round(availableBalance).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="block text-[#6B7280]">Pending</span>
                <span className="font-semibold text-[#4B5563] tabular-nums">
                  PKR {Math.round(pendingBalance).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="block text-[#6B7280]">Total earned</span>
                <span className="font-semibold text-[#0F172A] tabular-nums">
                  PKR {Math.round(totalEarnings).toLocaleString()}
                </span>
              </div>
            </div>
          )}

          {!isPassportAction && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Amount (PKR)
                </label>
                {isWithdraw && availableBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmount(String(Math.floor(availableBalance)));
                      setError('');
                    }}
                    className="text-[11px] font-semibold text-[#0F172A] hover:underline cursor-pointer"
                  >
                    Use max (PKR {Math.floor(availableBalance).toLocaleString()})
                  </button>
                )}
              </div>
              <input
                type="number"
                min="1"
                max={isWithdraw ? Math.max(0, Math.floor(availableBalance)) : 10000000}
                step="1"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setError('');
                }}
                placeholder="Enter amount in PKR"
                className="mt-1 h-[40px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[14px] text-[#1F2937] tabular-nums focus:border-[#0F172A] focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                {isWithdraw
                  ? 'Account / Raast number (optional)'
                  : isPassportAction
                    ? 'Account / Raast number *'
                    : 'Account / Raast number (optional)'}
              </label>
              <input
                type="text"
                placeholder="e.g. 0300-1234567"
                value={accountNumber}
                onChange={(e) => {
                  setAccountNumber(e.target.value);
                  setError('');
                }}
                className="mt-1 h-[40px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            {isWithdraw ? (
              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Account title (optional)
                </label>
                <input
                  type="text"
                  placeholder="Account holder name"
                  value={accountTitle}
                  onChange={(e) => setAccountTitle(e.target.value)}
                  className="mt-1 h-[40px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  {isPassportAction
                    ? 'Reference / Transaction ID *'
                    : 'Reference / Transaction ID (optional)'}
                </label>
                <input
                  type="text"
                  placeholder="e.g. REF-123456"
                  value={referenceNote}
                  onChange={(e) => {
                    setReferenceNote(e.target.value);
                    setError('');
                  }}
                  className="mt-1 h-[40px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            )}
          </div>

          {error && <p className="text-[12px] text-[#DC2626]">{error}</p>}

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-[38px] rounded-[10px] border border-[#0F172A] bg-white px-[18px] text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (isWithdraw && availableBalance < 1)}
              className="h-[38px] rounded-[10px] bg-[#0F172A] px-[18px] text-[13px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Processing...'
                : mode === 'deposit'
                  ? 'Confirm deposit'
                  : mode === 'passport_qr'
                    ? 'Confirm payment'
                    : 'Confirm withdrawal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 4. Job Application Modal (with CV Upload) */
const MAX_CV_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_CV_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function isSafeClientCvUrl(raw?: string): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return true;
  }
  const lower = trimmed.toLowerCase();
  return (
    lower.startsWith('data:application/pdf;') ||
    lower.startsWith('data:application/msword;') ||
    lower.startsWith(
      'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;'
    ) ||
    lower.startsWith('data:image/png;') ||
    lower.startsWith('data:image/jpeg;') ||
    lower.startsWith('data:image/jpg;') ||
    lower.startsWith('data:image/webp;')
  );
}

interface JobApplyModalProps {
  job: JobItem | null;
  profile: UserProfile;
  onClose: () => void;
  onSubmitApplication: (
    jobId: string,
    payload: {
      note: string;
      cvUrl?: string;
      cvName?: string;
      portfolioUrl?: string;
    }
  ) => void;
}

export const JobApplyModal: React.FC<JobApplyModalProps> = ({
  job,
  profile,
  onClose,
  onSubmitApplication,
}) => {
  const [note, setNote] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [cvUrl, setCvUrl] = useState<string | undefined>(undefined);
  const [cvName, setCvName] = useState<string | undefined>(undefined);
  const [cvError, setCvError] = useState('');
  const [noteError, setNoteError] = useState('');
  const [portfolioError, setPortfolioError] = useState('');
  const [uploadingCv, setUploadingCv] = useState(false);

  useEffect(() => {
    if (job) {
      setNote('');
      setPortfolioUrl('');
      setCvUrl(undefined);
      setCvName(undefined);
      setCvError('');
      setNoteError('');
      setPortfolioError('');
      setUploadingCv(false);
    }
  }, [job, profile]);

  if (!job) return null;

  const handleCvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCvError('');

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const allowedExt = new Set(['pdf', 'doc', 'docx', 'png', 'jpg', 'jpeg', 'webp']);
    if (!ALLOWED_CV_MIME_TYPES.has(file.type) && !allowedExt.has(ext)) {
      setCvError('Please upload a PDF, DOC, DOCX, PNG, JPG, or WEBP file.');
      return;
    }
    if (file.size > MAX_CV_FILE_BYTES) {
      setCvError('CV file must be 5 MB or smaller.');
      return;
    }

    setUploadingCv(true);
    try {
      const uploadedUrl = await uploadMediaFile(file, 'cvs');
      setCvUrl(uploadedUrl);
      setCvName(file.name);
    } catch {
      setCvError('Could not upload CV file. Please try again.');
    } finally {
      setUploadingCv(false);
    }
  };

  const handleSubmit = () => {
    let valid = true;
    const trimmedNote = note.trim();
    const trimmedPortfolio = portfolioUrl.trim();

    if (!cvUrl) {
      setCvError('CV is required. Please upload your CV before applying.');
      valid = false;
    } else {
      setCvError('');
    }

    if (!trimmedNote) {
      setNoteError('Please write a proposal explaining why you are a great fit.');
      valid = false;
    } else {
      setNoteError('');
    }

    let safePortfolio: string | undefined = undefined;
    if (trimmedPortfolio) {
      try {
        const parsed = new URL(trimmedPortfolio);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          setPortfolioError('Portfolio link must start with https:// or http://');
          valid = false;
        } else {
          safePortfolio = parsed.toString();
          setPortfolioError('');
        }
      } catch {
        setPortfolioError('Please enter a valid portfolio URL (e.g. https://yourportfolio.com).');
        valid = false;
      }
    } else {
      setPortfolioError('');
    }

    if (!valid) return;

    onSubmitApplication(job.id, {
      note: trimmedNote,
      cvUrl,
      cvName,
      portfolioUrl: safePortfolio,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/30 p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-[16px] border border-[#E2E8F0] bg-white p-6"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[18px] font-semibold text-[#0F172A]">
            Apply for {job.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-1 text-[13px] text-[#6B7280]">
          {job.company}, {job.country} | {job.rateLabel}
        </p>

        {/* CV Attachment (Required) */}
        <div className="mt-4">
          <label className="block text-[12px] font-semibold text-[#4B5563]">
            Attach CV <span className="text-[#DC2626]">*</span>{' '}
            <span className="font-normal text-[#6B7280]">
              (PDF, DOC, DOCX, or image · max 5 MB)
            </span>
          </label>
          {cvUrl && cvName ? (
            <div className="mt-1.5 flex items-center justify-between gap-3 rounded-[12px] border border-[#E2E8F0] bg-[#F5F3FF] px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText size={16} className="shrink-0 text-[#0F172A]" />
                <span className="truncate text-[13px] font-medium text-[#1F2937]">
                  {cvName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCvUrl(undefined);
                  setCvName(undefined);
                  setCvError('');
                }}
                aria-label="Remove CV"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[#6B7280] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <label
              className={`mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-dashed px-4 py-3 text-[13px] font-semibold text-[#0F172A] transition-colors hover:border-[#0F172A] hover:bg-[#F1F5F9] ${
                cvError
                  ? 'border-[#DC2626] bg-[#FEF2F2]'
                  : 'border-[#CBD5E1] bg-[#F8FAFC]'
              }`}
            >
              <Upload size={15} className="text-[#0F172A]" />
              <span>{uploadingCv ? 'Uploading CV...' : 'Upload your CV (Required)'}</span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,image/png,image/jpeg,image/webp"
                onChange={(e) => void handleCvFileChange(e)}
                disabled={uploadingCv}
                className="hidden"
              />
            </label>
          )}
          {cvError && (
            <p className="mt-1.5 text-[12px] font-medium text-[#DC2626]">
              {cvError}
            </p>
          )}
        </div>

        {/* Portfolio Link (Optional) */}
        <div className="mt-4">
          <label className="block text-[12px] font-semibold text-[#4B5563]">
            Portfolio link{' '}
            <span className="font-normal text-[#6B7280]">(optional)</span>
          </label>
          <input
            type="url"
            value={portfolioUrl}
            onChange={(e) => {
              setPortfolioUrl(e.target.value);
              if (portfolioError) setPortfolioError('');
            }}
            placeholder="https://yourportfolio.com or GitHub/Behance link"
            className={`mt-1.5 h-[40px] w-full rounded-[12px] border px-3 text-[13.5px] text-[#1F2937] placeholder:text-[#9CA3AF] focus:outline-none ${
              portfolioError
                ? 'border-[#DC2626] focus:border-[#DC2626]'
                : 'border-[#E2E8F0] focus:border-[#0F172A]'
            }`}
          />
          {portfolioError && (
            <p className="mt-1.5 text-[12px] font-medium text-[#DC2626]">
              {portfolioError}
            </p>
          )}
        </div>

        {/* Proposal (Required) */}
        <div className="mt-4">
          <label className="block text-[12px] font-semibold text-[#4B5563]">
            Proposal <span className="text-[#DC2626]">*</span>{' '}
            <span className="font-normal text-[#6B7280]">
              (attached with Kevord E-Passport {profile.passportId || 'profile'})
            </span>
          </label>
          <textarea
            rows={4}
            required
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (noteError) setNoteError('');
            }}
            placeholder={`Write your proposal for "${job.title}" — share your relevant experience, approach, and availability...`}
            className={`mt-1.5 w-full rounded-[12px] border p-3 text-[14px] text-[#1F2937] placeholder:text-[#9CA3AF] focus:outline-none ${
              noteError
                ? 'border-[#DC2626] focus:border-[#DC2626]'
                : 'border-[#E2E8F0] focus:border-[#0F172A]'
            }`}
          />
          {noteError && (
            <p className="mt-1.5 text-[12px] font-medium text-[#DC2626]">
              {noteError}
            </p>
          )}
        </div>

        <div className="mt-4 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-[38px] rounded-[10px] border border-[#0F172A] bg-white px-[18px] text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={uploadingCv}
            onClick={handleSubmit}
            className="h-[38px] rounded-[10px] bg-[#0F172A] px-[18px] text-[13px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
          >
            Submit application
          </button>
        </div>
      </div>
    </div>
  );
};

/* 4b. Job Applicants Management Modal (CV review, open profile, Hire / Reject) */
interface JobApplicantsModalProps {
  job: JobItem | null;
  applications: JobApplicationItem[];
  loading: boolean;
  updatingId: string | null;
  onClose: () => void;
  onOpenProfile: (applicantId: string) => void;
  onUpdateStatus: (
    jobId: string,
    applicationId: string,
    status: 'hired' | 'rejected'
  ) => void;
}

export const JobApplicantsModal: React.FC<JobApplicantsModalProps> = ({
  job,
  applications,
  loading,
  updatingId,
  onClose,
  onOpenProfile,
  onUpdateStatus,
}) => {
  if (!job) return null;

  const handleOpenCv = (cvUrl: string, cvName?: string) => {
    if (!isSafeClientCvUrl(cvUrl)) return;
    if (cvUrl.startsWith('data:')) {
      try {
        const commaIdx = cvUrl.indexOf(',');
        if (commaIdx === -1) return;
        const header = cvUrl.slice(0, commaIdx);
        const base64 = cvUrl.slice(commaIdx + 1);
        const mimeMatch = header.match(/^data:([^;]+);/i);
        const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], {type: mime});
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = cvName || 'applicant-cv';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      } catch {
        // Ignore malformed data URLs
      }
      return;
    }
    const link = document.createElement('a');
    link.href = cvUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    if (cvName) link.download = cvName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/35 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Applicants for ${job.title}`}
        className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate font-display text-[18px] font-semibold text-[#0F172A]">
              Applicants · {job.title}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6B7280]">
              {job.company} · Review CVs, open applicant profiles, and hire or reject candidates.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close applicants modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-5">
          {loading ? (
            <div className="py-12 text-center text-[13px] text-[#6B7280]">
              Loading applicants...
            </div>
          ) : applications.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC] py-12 text-center">
              <Users size={26} className="mx-auto text-[#334155]" />
              <p className="mt-2 font-display text-[14px] font-semibold text-[#1F2937]">
                No applicants yet
              </p>
              <p className="mt-0.5 text-[12px] text-[#6B7280]">
                Candidates who apply with their CV will appear here.
              </p>
            </div>
          ) : (
            applications.map((app) => {
              const isUpdating = updatingId === app.id;
              const isHired = app.status === 'hired';
              const isRejected = app.status === 'rejected';
              return (
                <div
                  key={app.id}
                  className="rounded-[14px] border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#CBD5E1]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProfile(app.applicantId);
                        }}
                        className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#CBD5E1] text-[13px] font-semibold text-[#0F172A] cursor-pointer"
                        title={`Open ${app.applicantName}'s profile`}
                      >
                        {app.applicantAvatarUrl ? (
                          <img
                            src={app.applicantAvatarUrl}
                            alt={app.applicantName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          app.applicantInitials
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenProfile(app.applicantId);
                            }}
                            className="truncate text-left font-display text-[15px] font-semibold text-[#1F2937] underline-offset-2 hover:text-[#0F172A] hover:underline cursor-pointer"
                          >
                            {app.applicantName}
                          </button>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isHired
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : isRejected
                                  ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                  : 'bg-[#F1F5F9] text-[#0F172A]'
                            }`}
                          >
                            {isHired
                              ? 'Hired'
                              : isRejected
                                ? 'Rejected'
                                : 'Pending'}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[#6B7280]">
                          <span className="font-mono font-medium text-[#0F172A]">
                            ID: {app.applicantCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Applied {app.appliedAgo}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isUpdating || isHired}
                        onClick={() => onUpdateStatus(job.id, app.id, 'hired')}
                        className={`inline-flex h-[34px] items-center gap-1.5 rounded-[9px] px-3 text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                          isHired
                            ? 'border border-[#16A34A] bg-[#DCFCE7] text-[#15803D] cursor-default'
                            : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                        }`}
                      >
                        <UserCheck size={14} />
                        <span>{isHired ? 'Hired' : 'Hire'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isUpdating || isRejected}
                        onClick={() =>
                          onUpdateStatus(job.id, app.id, 'rejected')
                        }
                        className={`inline-flex h-[34px] items-center gap-1.5 rounded-[9px] border px-3 text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                          isRejected
                            ? 'border-[#DC2626] bg-[#FEE2E2] text-[#B91C1C] cursor-default'
                            : 'border-[#FECACA] bg-white text-[#DC2626] hover:bg-[#FEE2E2]'
                        }`}
                      >
                        <UserX size={14} />
                        <span>{isRejected ? 'Rejected' : 'Reject'}</span>
                      </button>
                    </div>
                  </div>

                  {app.coverNote && (
                    <p className="mt-3 rounded-[10px] bg-[#F8FAFC] px-3 py-2 text-[12.5px] leading-relaxed text-[#374151]">
                      {app.coverNote}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {app.cvUrl && isSafeClientCvUrl(app.cvUrl) ? (
                      <button
                        type="button"
                        onClick={() => handleOpenCv(app.cvUrl!, app.cvName)}
                        className="inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-[#F5F3FF] px-3 text-[12px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        <Download size={13} className="text-[#0F172A]" />
                        <span className="max-w-[260px] truncate">
                          {app.cvName || 'View / Download CV'}
                        </span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[12px] text-[#6B7280]">
                        <FileText size={13} />
                        <span>No CV attached</span>
                      </span>
                    )}
                    {app.portfolioUrl && /^https?:\/\//i.test(app.portfolioUrl) && (
                      <a
                        href={app.portfolioUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white px-3 text-[12px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
                      >
                        <Globe size={13} className="text-[#0F172A]" />
                        <span>Portfolio link</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex justify-end border-t border-[#E2E8F0] bg-white px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] rounded-[10px] border border-[#0F172A] bg-white px-5 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

/* 5. Passport Verification Modal */
interface PassportVerifyModalProps {
  open: boolean;
  profile: UserProfile;
  onClose: () => void;
  onCopied: () => void;
  onGoToBilling?: () => void;
  onPreviewVerification?: (passportId: string) => void;
}

export const PassportVerifyModal: React.FC<PassportVerifyModalProps> = ({
  open,
  profile,
  onClose,
  onCopied,
  onGoToBilling,
  onPreviewVerification,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const isVerified = hasActivePassport(profile);
  const verifyUrl =
    isVerified && profile.passportId
      ? `${window.location.origin}/?verify=${encodeURIComponent(profile.passportId)}`
      : '';

  const handleCopy = async () => {
    if (!verifyUrl) return;
    try {
      await navigator.clipboard.writeText(verifyUrl);
    } catch {
      // Clipboard API fallback ignored cleanly
    }
    setCopied(true);
    onCopied();
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/30 p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-[16px] border border-[#E2E8F0] bg-white p-6"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[18px] font-semibold text-[#0F172A]">
            E-Passport verification link
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {isVerified ? (
          <>
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px] leading-relaxed text-[#4B5563]">
              <span>Share this credential link to confirm</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F2937]">
                <span>{profile.fullName}</span>
                <AccountBadges
                  isOwner={Boolean(profile.isOwner)}
                  isManager={Boolean(profile.isManager)}
                  isAdmin={Boolean(profile.isAdmin)}
                  isInstructor={Boolean(profile.isInstructor)}
                  isVerified={isVerified}
                  passportType={isVerified ? profile.passportType : undefined}
                  hasSilverPassport={profile.hasSilverPassport}
                  hasGoldenPassport={profile.hasGoldenPassport}
                  size="sm"
                />
              </span>
              <span>
                {profile.passportId ? `(${profile.passportId}) ` : ''}identity and credentials.
              </span>
            </p>

            <div className="mt-4 flex items-center gap-2 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-[#1F2937]">
                {verifyUrl}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-[32px] shrink-0 items-center gap-1.5 rounded-[8px] bg-[#0F172A] px-3 text-[12px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {onPreviewVerification && profile.passportId && (
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPreviewVerification(profile.passportId);
                  }}
                  className="h-[34px] rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-[12px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Open verification view
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="mt-3 flex items-start gap-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <ShieldAlert
                size={18}
                className="mt-0.5 shrink-0 text-[#0F172A]"
              />
              <p className="text-[13px] leading-relaxed text-[#4B5563]">
                This account does not have an active E-Passport yet. Purchase an E-Passport in{' '}
                <span className="font-semibold text-[#1F2937]">Finance</span>{' '}
                to become <span className="font-semibold text-[#166534]">Verified</span>, receive a Passport No., and unlock{' '}
                <span className="font-semibold text-[#1F2937]">Available</span>{' '}
                and <span className="font-semibold text-[#1F2937]">Hiring</span>{' '}
                status options.
              </p>
            </div>

            {onGoToBilling && (
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-4 text-[12px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToBilling();
                  }}
                  className="h-[36px] rounded-[10px] bg-[#0F172A] px-4 text-[12px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                >
                  Go to Finance
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const COMMUNITY_CATEGORIES: CommunityCategory[] = [
  'Frontend',
  'Systems & Cloud',
  'Security',
  'Design',
  'AI & Data',
  'General',
];

async function uploadCommunityImageFile(
  file: File,
  onDone: (url: string) => void
) {
  try {
    const uploadedUrl = await uploadMediaFile(file, 'communities');
    onDone(uploadedUrl);
  } catch {
    // Fallback to resized Data URL only if Storage bucket fails
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onDone(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }
}

/* 6a. Create / Edit Community Modal */
interface CreateCommunityModalProps {
  open: boolean;
  currentUser: UserProfile;
  availablePeople: SupporterItem[];
  editingCommunity?: CommunityGroup | null;
  onClose: () => void;
  onCreate: (data: {
    name: string;
    category: CommunityCategory | string;
    description: string;
    avatarUrl?: string;
    bannerUrl?: string;
    inviteOnly: boolean;
    initialMembers: CommunityMember[];
  }) => void;
  onUpdate?: (
    groupId: string,
    updates: Partial<
      Pick<
        CommunityGroup,
        | 'name'
        | 'category'
        | 'description'
        | 'avatarUrl'
        | 'bannerUrl'
        | 'inviteOnly'
      >
    >
  ) => void;
}

export const CreateCommunityModal: React.FC<CreateCommunityModalProps> = ({
  open,
  currentUser,
  availablePeople,
  editingCommunity = null,
  onClose,
  onCreate,
  onUpdate,
}) => {
  const isEditing = Boolean(editingCommunity);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined);
  const [bannerUrl, setBannerUrl] = useState<string | undefined>(undefined);
  const [inviteOnly, setInviteOnly] = useState(false);
  const [selectedPeople, setSelectedPeople] = useState<CommunityMember[]>([]);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [formError, setFormError] = useState('');
  const [cropState, setCropState] = useState<{
    file: File;
    target: 'avatar' | 'banner';
  } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  useEffect(() => {
    if (open) {
      if (editingCommunity) {
        setName(editingCommunity.name);
        setCategory(editingCommunity.category);
        setDescription(editingCommunity.description);
        setAvatarUrl(editingCommunity.avatarUrl);
        setBannerUrl(editingCommunity.bannerUrl);
        setInviteOnly(Boolean(editingCommunity.inviteOnly));
      } else {
        setName('');
        setCategory('');
        setDescription('');
        setAvatarUrl(undefined);
        setBannerUrl(undefined);
        setInviteOnly(false);
      }
      setSelectedPeople([]);
      setPeopleSearch('');
      setFormError('');
      setCropState(null);
      setUploadingImage(false);
    }
  }, [open, editingCommunity]);

  if (!open) return null;

  const uniqueDirectory = availablePeople.filter(
    (person, idx, arr) =>
      person.name.trim().toLowerCase() !==
        currentUser.fullName.trim().toLowerCase() &&
      arr.findIndex(
        (p) => p.name.trim().toLowerCase() === person.name.trim().toLowerCase()
      ) === idx
  );

  const filteredDirectory = uniqueDirectory.filter((p) => {
    const q = peopleSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.role.toLowerCase().includes(q) ||
      p.guild.toLowerCase().includes(q)
    );
  });

  const togglePerson = (person: SupporterItem) => {
    setSelectedPeople((prev) => {
      const exists = prev.some((m) => m.id === person.id);
      if (exists) return prev.filter((m) => m.id !== person.id);
      return [
        ...prev,
        {
          id: person.id,
          name: person.name,
          initials: person.initials,
          role: person.role,
        },
      ];
    });
  };

  const initialsPreview =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'CM';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Please enter a community name.');
      return;
    }
    const cleanCategory = category.trim() || 'General';
    setFormError('');
    if (isEditing && editingCommunity && onUpdate) {
      onUpdate(editingCommunity.id, {
        name: name.trim(),
        category: cleanCategory,
        description:
          description.trim() || 'Community workspace for focused collaboration.',
        avatarUrl,
        bannerUrl,
        inviteOnly,
      });
      onClose();
      return;
    }
    onCreate({
      name: name.trim(),
      category: cleanCategory,
      description:
        description.trim() || 'Community workspace for focused collaboration.',
      avatarUrl,
      bannerUrl,
      inviteOnly,
      initialMembers: selectedPeople,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/30 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? 'Edit community' : 'Create community'}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[18px] font-semibold text-[#0F172A]">
            {isEditing ? 'Edit community' : 'Create community'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          onKeyDown={preventEnterInputSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {/* Banner + Profile Pic Upload Preview */}
            <div>
              <div className="relative h-[90px] w-full overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-[#F1F5F9]">
                {bannerUrl && (
                  <img
                    src={bannerUrl}
                    alt="Community banner preview"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>

              <div className="-mt-7 flex flex-wrap items-end justify-between gap-3 px-3">
                <div className="relative z-10 flex h-[56px] w-[56px] items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-[#CBD5E1] font-display text-[16px] font-semibold text-[#0F172A] shadow-sm">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Community profile preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initialsPreview
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3">
                  <label className="inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white px-3 text-[12px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer">
                    <ImagePlus size={13} />
                    <span>Profile photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (file.type === 'image/gif') {
                          void uploadCommunityImageFile(file, setAvatarUrl);
                        } else {
                          setCropState({file, target: 'avatar'});
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  <label className="inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white px-3 text-[12px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer">
                    <ImagePlus size={13} />
                    <span>Banner</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (file.type === 'image/gif') {
                          void uploadCommunityImageFile(file, setBannerUrl);
                        } else {
                          setCropState({file, target: 'banner'});
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Community name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Distributed Systems Lab"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[14px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Category
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Type any category (e.g. Web3, Design)"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] bg-white px-3 text-[13px] font-medium text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Information
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What this community focuses on, guidelines, and topics..."
                className="mt-1 w-full rounded-[12px] border border-[#E2E8F0] p-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            {/* Public vs Locked Community Tick Choice */}
            <div>
              <span className="block text-[12px] font-semibold text-[#4B5563]">
                Community privacy (choose one)
              </span>
              <div className="mt-1.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!inviteOnly}
                  onClick={() => setInviteOnly(false)}
                  className={`flex items-start justify-between gap-2.5 rounded-[12px] border p-3 text-left transition-colors cursor-pointer ${
                    !inviteOnly
                      ? 'border-[#0F172A] bg-[#F8FAFC]'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0F172A]">
                      <Globe size={14} className="shrink-0" />
                      <span>Public community</span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-[#64748B]">
                      Anyone can discover and join directly.
                    </p>
                  </div>
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      !inviteOnly
                        ? 'border-[#0F172A] bg-[#0F172A] text-white'
                        : 'border-[#CBD5E1] bg-white'
                    }`}
                  >
                    {!inviteOnly && <Check size={12} strokeWidth={3} />}
                  </span>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={inviteOnly}
                  onClick={() => setInviteOnly(true)}
                  className={`flex items-start justify-between gap-2.5 rounded-[12px] border p-3 text-left transition-colors cursor-pointer ${
                    inviteOnly
                      ? 'border-[#0F172A] bg-[#F8FAFC]'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0F172A]">
                      <Lock size={14} className="shrink-0" />
                      <span>Locked community</span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-[#64748B]">
                      Only people added by you can join.
                    </p>
                  </div>
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      inviteOnly
                        ? 'border-[#0F172A] bg-[#0F172A] text-white'
                        : 'border-[#CBD5E1] bg-white'
                    }`}
                  >
                    {inviteOnly && <Check size={12} strokeWidth={3} />}
                  </span>
                </button>
              </div>
            </div>

            {formError && (
              <p className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] font-medium text-[#DC2626]">
                {formError}
              </p>
            )}

            {/* Add initial people (only on create) */}
            {!isEditing && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[12px] font-semibold text-[#4B5563]">
                  Add people ({selectedPeople.length} selected)
                </label>
              </div>
              <input
                type="text"
                value={peopleSearch}
                onChange={(e) => setPeopleSearch(e.target.value)}
                placeholder="Search people to add..."
                className="mt-1.5 h-[34px] w-full rounded-[10px] border border-[#E2E8F0] px-3 text-[12px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
              <div className="mt-2 max-h-[150px] space-y-1.5 overflow-y-auto rounded-[12px] border border-[#E2E8F0] p-2">
                {filteredDirectory.slice(0, 12).map((person) => {
                  const selected = selectedPeople.some((m) => m.id === person.id);
                  return (
                    <div
                      key={person.id}
                      className="flex items-center justify-between gap-2 rounded-[9px] px-2 py-1.5 hover:bg-[#F8FAFC]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#CBD5E1] text-[10px] font-semibold text-[#0F172A]">
                          {person.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-[12px] font-semibold text-[#1F2937]">
                            {person.name}
                          </div>
                          <div className="truncate text-[11px] text-[#6B7280]">
                            {person.role}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => togglePerson(person)}
                        className={`inline-flex h-[28px] shrink-0 items-center gap-1 rounded-[8px] px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#F1F5F9] text-[#0F172A]'
                            : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                        }`}
                      >
                        {selected ? (
                          <>
                            <Check size={12} />
                            <span>Added</span>
                          </>
                        ) : (
                          <>
                            <UserPlus size={12} />
                            <span>Add</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="h-[38px] rounded-[10px] border border-[#0F172A] bg-white px-[18px] text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-[38px] rounded-[10px] bg-[#0F172A] px-[18px] text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
            >
              {isEditing ? 'Save changes' : 'Create community'}
            </button>
          </div>
        </form>
      </div>
      <ImageCropModal
        file={cropState?.file ?? null}
        shape={cropState?.target === 'avatar' ? 'circle' : 'rect'}
        aspect={cropState?.target === 'avatar' ? 1 : 3.4}
        title={
          cropState?.target === 'avatar'
            ? 'Adjust community photo'
            : 'Adjust community banner'
        }
        saving={uploadingImage}
        onCancel={() => setCropState(null)}
        onConfirm={async (croppedFile) => {
          if (!cropState) return;
          setUploadingImage(true);
          try {
            await uploadCommunityImageFile(
              croppedFile,
              cropState.target === 'avatar' ? setAvatarUrl : setBannerUrl
            );
          } finally {
            setUploadingImage(false);
            setCropState(null);
          }
        }}
      />
    </div>
  );
};

/* 6b. Community Detail Modal (Chat [max 5 messages] + Info + Owner Settings) */
interface CommunityDetailModalProps {
  group: CommunityGroup | null;
  initialTab?: 'chat' | 'info' | 'settings';
  currentUser: UserProfile;
  availablePeople: SupporterItem[];
  onClose: () => void;
  onJoinCommunity: (groupId: string) => void;
  onLeaveCommunity: (groupId: string) => void;
  onSendMessage: (groupId: string, text: string) => void;
  onEditMessage?: (groupId: string, messageId: string, text: string) => void;
  onDeleteMessage?: (groupId: string, messageId: string) => void;
  onAddMember: (groupId: string, member: CommunityMember) => void;
  onRemoveMember: (groupId: string, memberId: string) => void;
  onUpdateCommunity: (
    groupId: string,
    updates: Partial<
      Pick<
        CommunityGroup,
        | 'name'
        | 'category'
        | 'description'
        | 'avatarUrl'
        | 'bannerUrl'
        | 'inviteOnly'
        | 'allowMessageDeletion'
        | 'ownerId'
      >
    >
  ) => void;
  onDeleteCommunity?: (groupId: string) => void;
  onChatViewed?: (groupId: string) => void;
}

export const CommunityDetailModal: React.FC<CommunityDetailModalProps> = ({
  group,
  initialTab = 'chat',
  currentUser,
  availablePeople,
  onClose,
  onJoinCommunity,
  onLeaveCommunity,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onAddMember,
  onRemoveMember,
  onUpdateCommunity,
  onDeleteCommunity,
  onChatViewed,
}) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'info' | 'settings'>(
    initialTab
  );
  const [draftMessage, setDraftMessage] = useState('');
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<string>('Frontend');
  const [editDescription, setEditDescription] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | undefined>(
    undefined
  );
  const [editBannerUrl, setEditBannerUrl] = useState<string | undefined>(
    undefined
  );
  const [editInviteOnly, setEditInviteOnly] = useState(false);
  const [editAllowMessageDeletion, setEditAllowMessageDeletion] = useState(true);
  const [editOwnerId, setEditOwnerId] = useState('');
  const [cropState, setCropState] = useState<{
    file: File;
    target: 'avatar' | 'banner';
  } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
    caption: string;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    messageId: string;
    x: number;
    y: number;
  } | null>(null);
  const [hiddenMessageIds, setHiddenMessageIds] = useState<Set<string>>(() => {
    try {
      const key = `kevord_comm_hidden_msgs_v1:${currentUser.id || currentUser.passportId || 'anon'}`;
      const raw = localStorage.getItem(key);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
    } catch {
      return new Set();
    }
  });
  const [confirmMsgDelete, setConfirmMsgDelete] = useState<{
    groupId: string;
    messageId: string;
    mode: 'everyone' | 'me';
  } | null>(null);
  const [reportingMsg, setReportingMsg] = useState<{
    id: string;
    senderName: string;
    text: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('Spam or misleading content');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [reactionsByMsg, setReactionsByMsg] = useState<
    Record<string, Record<string, string[]>>
  >({});
  const [reactionPicker, setReactionPicker] = useState<{
    messageId: string;
    x: number;
    y: number;
  } | null>(null);
  const reactionPickerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const currentUserId = currentUser.id || currentUser.passportId;
  const isAccountOwner = Boolean(currentUser.isOwner);
  const isAdmin = Boolean(currentUser.isOwner || currentUser.isAdmin);

  useEffect(() => {
    try {
      const key = `kevord_comm_hidden_msgs_v1:${currentUserId || 'anon'}`;
      const raw = localStorage.getItem(key);
      if (!raw) {
        setHiddenMessageIds(new Set());
        return;
      }
      const parsed = JSON.parse(raw);
      setHiddenMessageIds(
        new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [])
      );
    } catch {
      setHiddenMessageIds(new Set());
    }
  }, [currentUserId]);

  const hideMessageForMe = (messageId: string) => {
    setHiddenMessageIds((prev) => {
      const next = new Set(prev);
      next.add(messageId);
      try {
        const key = `kevord_comm_hidden_msgs_v1:${currentUserId || 'anon'}`;
        localStorage.setItem(key, JSON.stringify(Array.from(next)));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!group?.id) {
      setReactionsByMsg({});
      setReactionPicker(null);
      return;
    }
    try {
      const key = `kevord_comm_reactions_v1:${group.id}`;
      const raw = localStorage.getItem(key);
      if (!raw) {
        setReactionsByMsg({});
        return;
      }
      const parsed = JSON.parse(raw);
      setReactionsByMsg(
        parsed && typeof parsed === 'object'
          ? (parsed as Record<string, Record<string, string[]>>)
          : {}
      );
    } catch {
      setReactionsByMsg({});
    }
    setReactionPicker(null);
  }, [group?.id]);

  useEffect(() => {
    if (!reactionPicker) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        reactionPickerRef.current &&
        !reactionPickerRef.current.contains(e.target as Node)
      ) {
        setReactionPicker(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReactionPicker(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [reactionPicker]);

  const toggleCommReaction = (messageId: string, emoji: string) => {
    if (!group?.id) return;
    const actor = currentUserId || 'me';
    setReactionsByMsg((prev) => {
      const msgMap = {...(prev[messageId] ?? {})};
      const users = Array.isArray(msgMap[emoji]) ? [...msgMap[emoji]] : [];
      const existingIdx = users.indexOf(actor);
      if (existingIdx >= 0) {
        users.splice(existingIdx, 1);
      } else {
        users.push(actor);
      }
      if (users.length === 0) {
        delete msgMap[emoji];
      } else {
        msgMap[emoji] = users;
      }
      const next: Record<string, Record<string, string[]>> = {...prev};
      if (Object.keys(msgMap).length === 0) {
        delete next[messageId];
      } else {
        next[messageId] = msgMap;
      }
      try {
        localStorage.setItem(
          `kevord_comm_reactions_v1:${group.id}`,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
    setReactionPicker(null);
  };

  const syncedOpenRef = useRef<{groupId: string; tab: 'chat' | 'info' | 'settings'} | null>(null);

  useEffect(() => {
    if (!group) {
      syncedOpenRef.current = null;
      return;
    }
    const isOwner = group.ownerId === currentUserId;
    const canManage = isOwner || isAdmin;
    const canChat =
      isOwner || isAdmin || group.members.some((m) => m.id === currentUserId);
    const resolvedTab =
      initialTab === 'settings' && !canManage
        ? canChat
          ? 'chat'
          : 'info'
        : initialTab;
    setActiveTab(resolvedTab);
    syncedOpenRef.current = {groupId: group.id, tab: resolvedTab};
    setDraftMessage('');
    setMemberSearch('');
    setEditName(group.name);
    setEditCategory(group.category);
    setEditDescription(group.description);
    setEditAvatarUrl(group.avatarUrl);
    setEditBannerUrl(group.bannerUrl);
    setEditInviteOnly(group.inviteOnly);
    setEditAllowMessageDeletion(group.allowMessageDeletion !== false);
    setEditOwnerId(group.ownerId);
    setContextMenu(null);
    if (resolvedTab === 'chat') {
      onChatViewed?.(group.id);
    }
  }, [group?.id, initialTab, currentUserId, isAdmin, onChatViewed]);

  useEffect(() => {
    setEditAllowMessageDeletion(group?.allowMessageDeletion !== false);
  }, [group?.allowMessageDeletion]);

  useEffect(() => {
    if (!contextMenu) return;
    const closeMenu = () => setContextMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', closeMenu);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', closeMenu);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (
      group &&
      activeTab === 'chat' &&
      syncedOpenRef.current?.groupId === group.id
    ) {
      messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
      if (syncedOpenRef.current.tab === 'chat') {
        onChatViewed?.(group.id);
      }
    }
  }, [activeTab, group?.id, group?.messages.length, onChatViewed]);

  if (!group) return null;

  const isOwner = group.ownerId === currentUserId;
  const canManage = isOwner || isAdmin;
  const isMember =
    isOwner || group.members.some((m) => m.id === currentUserId);
  const canChat = isMember || isAdmin;
  const safeBannerUrl = getSafeImageUrl(group.bannerUrl);
  const safeAvatarUrl = getSafeImageUrl(group.avatarUrl);

  const uniqueDirectory = availablePeople.filter(
    (person, idx, arr) =>
      arr.findIndex(
        (p) => p.name.trim().toLowerCase() === person.name.trim().toLowerCase()
      ) === idx
  );

  const filteredDirectory = uniqueDirectory.filter((p) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.role.toLowerCase().includes(q) ||
      p.guild.toLowerCase().includes(q)
    );
  });

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draftMessage.trim();
    if (!text || !canChat) return;
    onSendMessage(group.id, text);
    setDraftMessage('');
  };

  const handleSettingsSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !editName.trim()) return;
    onUpdateCommunity(group.id, {
      name: editName.trim(),
      category: editCategory,
      description: editDescription.trim() || group.description,
      avatarUrl: editAvatarUrl,
      bannerUrl: editBannerUrl,
      inviteOnly: editInviteOnly,
      allowMessageDeletion: editAllowMessageDeletion,
      ...(isAccountOwner && editOwnerId && editOwnerId !== group.ownerId
        ? {ownerId: editOwnerId}
        : {}),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/35 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={group.name}
        className="flex h-[min(680px,86vh)] max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        {/* Full-Width Edge-to-Edge Banner */}
        <div
          className={`relative h-[104px] w-full shrink-0 overflow-hidden border-b border-[#E2E8F0]/70 ${
            safeBannerUrl
              ? 'bg-[#F1F5F9]'
              : group.shadeVariant === 1
                ? 'bg-gradient-to-br from-[#E2E8F0] via-[#CBD5E1] to-[#A78BFA]/70'
                : group.shadeVariant === 2
                  ? 'bg-gradient-to-br from-[#F5F3FF] via-[#F1F5F9] to-[#E2E8F0]'
                  : 'bg-gradient-to-br from-[#F1F5F9] via-[#E2E8F0] to-[#CBD5E1]'
          }`}
        >
          {safeBannerUrl ? (
            <button
              type="button"
              onClick={() =>
                setLightboxImage({
                  src: safeBannerUrl,
                  alt: `${group.name} banner`,
                  caption: `${group.name} — Banner`,
                })
              }
              title="View full banner"
              aria-label={`View ${group.name} banner`}
              className="block h-full w-full cursor-zoom-in"
            >
              <img
                src={safeBannerUrl}
                alt={`${group.name} banner`}
                className="h-full w-full object-cover"
              />
            </button>
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 420 110"
              className="pointer-events-none h-full w-full opacity-55"
              fill="none"
              preserveAspectRatio="none"
            >
              <path
                d="M0 36 Q105 10 210 36 T420 36"
                stroke="#FFFFFF"
                strokeWidth="1.4"
              />
              <path
                d="M0 68 Q105 42 210 68 T420 68"
                stroke="#FFFFFF"
                strokeWidth="1.1"
              />
              <circle
                cx="352"
                cy="48"
                r="32"
                stroke="#FFFFFF"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
            </svg>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close community modal"
            className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#1F2937] shadow-sm hover:bg-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Overlapping 68px Community Profile Pic + Name/Owner + Modal Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-6 py-3">
          <div className="flex min-w-0 items-center gap-3.5">
            {safeAvatarUrl ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({
                    src: safeAvatarUrl,
                    alt: `${group.name} profile image`,
                    caption: group.name,
                  })
                }
                title="View profile image"
                aria-label={`View ${group.name} profile image`}
                className="relative z-10 -mt-10 flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3.5px] border-white bg-[#CBD5E1] shadow-md cursor-zoom-in"
              >
                <img
                  src={safeAvatarUrl}
                  alt={group.name}
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <div className="relative z-10 -mt-10 flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3.5px] border-white bg-[#CBD5E1] font-display text-[20px] font-semibold text-[#0F172A] shadow-md">
                {group.initials}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate font-display text-[17px] font-semibold text-[#1F2937]">
                  {group.name}
                </h2>
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                  {group.category}
                </span>
              </div>
              <p className="mt-0.5 text-[12px] text-[#6B7280] tabular-nums">
                Owner: {group.ownerName} · {formatCompactCount(group.members.length)}{' '}
                {group.members.length === 1 ? 'member' : 'members'}
              </p>
            </div>
          </div>

          {/* Modal Tabs */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('chat');
                if (syncedOpenRef.current?.groupId === group.id) {
                  syncedOpenRef.current.tab = 'chat';
                }
                onChatViewed?.(group.id);
              }}
              className={`inline-flex h-[32px] items-center gap-1.5 rounded-[9px] px-3 text-[12px] font-semibold transition-colors cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
              }`}
            >
              <MessageCircle size={13} />
              <span>Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('info')}
              className={`inline-flex h-[32px] items-center gap-1.5 rounded-[9px] px-3 text-[12px] font-semibold transition-colors cursor-pointer ${
                activeTab === 'info'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
              }`}
            >
              <Info size={13} />
              <span>Info</span>
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`inline-flex h-[32px] items-center gap-1.5 rounded-[9px] px-3 text-[12px] font-semibold transition-colors cursor-pointer ${
                  activeTab === 'settings'
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
                }`}
              >
                <Settings size={13} />
                <span>Settings</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Body */}
        {activeTab === 'chat' && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#FAFAFD]">
            {/* Messages Feed (flex-1 spacer pushes all messages down to the bottom above the typing bar) */}
            <div
              className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-5 sm:px-6"
              onScroll={() => {
                if (contextMenu) setContextMenu(null);
                if (reactionPicker) setReactionPicker(null);
              }}
            >
              {group.messages.filter((m) => !hiddenMessageIds.has(m.id)).length === 0 ? (
                <div className="my-auto flex flex-col items-center justify-center text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F1F5F9] text-[#0F172A]">
                    <MessageCircle size={22} />
                  </div>
                  <p className="mt-3 font-display text-[14px] font-semibold text-[#1F2937]">
                    No messages yet
                  </p>
                  <p className="mt-1 max-w-[260px] text-[12px] text-[#6B7280]">
                    Say hello to start a conversation with {group.name}.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex-1" aria-hidden="true" />
                  {group.messages
                    .filter((m) => !hiddenMessageIds.has(m.id))
                    .map((msg) => {
                    const isMine = msg.senderId === currentUserId;
                    const canEditThisMsg = Boolean(onEditMessage) && isMine;
                    const canDeleteThisMsg =
                      Boolean(onDeleteMessage) &&
                      group.allowMessageDeletion !== false &&
                      (isMine || canManage);
                    const isEditing = editingMessageId === msg.id;
                    const openMenuAt = (clientX: number, clientY: number) => {
                      const menuWidth = 188;
                      const menuHeight = 164;
                      const x = Math.min(clientX, window.innerWidth - menuWidth - 8);
                      const y = Math.min(clientY, window.innerHeight - menuHeight - 8);
                      setContextMenu({
                        messageId: msg.id,
                        x: Math.max(8, x),
                        y: Math.max(8, y),
                      });
                    };
                    return (
                      <div
                        key={msg.id}
                        data-allow-context-menu="true"
                        onContextMenu={(e) => {
                          e.preventDefault();
                          openMenuAt(e.clientX, e.clientY);
                        }}
                        className={`group animate-chat-pop flex shrink-0 items-end gap-2 ${
                          isMine
                            ? 'origin-bottom-right flex-row-reverse'
                            : 'origin-bottom-left'
                        }`}
                      >
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              openMenuAt(
                                isMine ? rect.right - 188 : rect.left,
                                rect.bottom + 4
                              );
                            }}
                            title="Message options"
                            aria-label="Message options"
                            aria-expanded={contextMenu?.messageId === msg.id}
                            className={`mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                              contextMenu?.messageId === msg.id
                                ? 'bg-[#E2E8F0] text-[#0F172A] opacity-100'
                                : 'text-[#64748B] opacity-65 hover:bg-[#F1F5F9] hover:text-[#0F172A] hover:opacity-100'
                            }`}
                          >
                            <MoreVertical size={14.5} />
                          </button>
                        )}

                        <div
                          title={msg.senderName}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold shadow-xs ${
                            isMine
                              ? 'bg-[#0F172A] text-white'
                              : 'bg-[#E2E8F0] text-[#0F172A]'
                          }`}
                        >
                          {msg.senderInitials}
                        </div>

                        {isEditing ? (
                          <div className="flex w-full max-w-[78%] flex-col gap-1.5 rounded-[14px] border border-[#CBD5E1] bg-white p-2.5 shadow-xs">
                            <textarea
                              rows={2}
                              autoFocus
                              value={editingDraft}
                              onChange={(e) => setEditingDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  const clean = editingDraft.trim();
                                  if (clean && onEditMessage) {
                                    onEditMessage(group.id, msg.id, clean);
                                    setEditingMessageId(null);
                                    setEditingDraft('');
                                  }
                                } else if (e.key === 'Escape') {
                                  setEditingMessageId(null);
                                  setEditingDraft('');
                                }
                              }}
                              className="w-full resize-none rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[13px] text-[#1F2937] outline-none focus:border-[#0F172A] focus:bg-white"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMessageId(null);
                                  setEditingDraft('');
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 text-[11.5px] font-medium text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
                              >
                                <X size={12} />
                                <span>Cancel</span>
                              </button>
                              <button
                                type="button"
                                disabled={!editingDraft.trim()}
                                onClick={() => {
                                  const clean = editingDraft.trim();
                                  if (clean && onEditMessage) {
                                    onEditMessage(group.id, msg.id, clean);
                                    setEditingMessageId(null);
                                    setEditingDraft('');
                                  }
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-[8px] bg-[#0F172A] px-2.5 text-[11.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-45 cursor-pointer"
                              >
                                <Check size={12} />
                                <span>Save</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex max-w-[78%] flex-col">
                            <div
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                setContextMenu(null);
                                const rect = e.currentTarget.getBoundingClientRect();
                                const pickerWidth = 264;
                                const pickerHeight = 46;
                                const desiredX = isMine
                                  ? rect.right - pickerWidth
                                  : rect.left;
                                const x = Math.max(
                                  8,
                                  Math.min(desiredX, window.innerWidth - pickerWidth - 8)
                                );
                                const y = Math.max(
                                  8,
                                  rect.top - pickerHeight - 6 > 8
                                    ? rect.top - pickerHeight - 6
                                    : rect.bottom + 6
                                );
                                setReactionPicker({messageId: msg.id, x, y});
                              }}
                              title="Double-click to react"
                              className={`cursor-pointer rounded-[16px] px-4 py-2.5 shadow-xs ${
                                isMine
                                  ? 'rounded-br-[4px] bg-gradient-to-br from-[#0F172A] to-[#1E293B] text-white'
                                  : 'rounded-bl-[4px] border border-[#E2E8F0] bg-white text-[#1F2937]'
                              }`}
                            >
                              <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[13px] leading-[1.45]">
                                {msg.text}
                              </p>
                              {msg.editedAt && (
                                <span
                                  className={`mt-0.5 block text-[10px] ${
                                    isMine ? 'text-white/75' : 'text-[#9CA3AF]'
                                  }`}
                                >
                                  edited
                                </span>
                              )}
                            </div>
                            {reactionsByMsg[msg.id] &&
                              Object.keys(reactionsByMsg[msg.id]).length > 0 && (
                                <div
                                  className={`mt-1 flex flex-wrap gap-1 px-1 ${
                                    isMine ? 'justify-end' : 'justify-start'
                                  }`}
                                >
                                  {Object.entries(reactionsByMsg[msg.id]).map(
                                    ([rawKey, users]) => {
                                      const rxId = normalizeReactionId(rawKey);
                                      const reactedByMe = users.includes(
                                        currentUserId || 'me'
                                      );
                                      return (
                                        <button
                                          key={rawKey}
                                          type="button"
                                          onClick={() => toggleCommReaction(msg.id, rawKey)}
                                          title={rxId ? REACTION_BY_ID[rxId].label : rawKey}
                                          className={`inline-flex items-center gap-1 rounded-full border py-0.5 pl-1 pr-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                                            reactedByMe
                                              ? 'border-[#0F172A]/25 bg-[#F1F5F9] text-[#0F172A]'
                                              : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                                          }`}
                                        >
                                          {rxId ? (
                                            <ReactionIcon id={rxId} size={16} />
                                          ) : (
                                            <span>{rawKey}</span>
                                          )}
                                          <span className="tabular-nums text-[10.5px]">
                                            {users.length}
                                          </span>
                                        </button>
                                      );
                                    }
                                  )}
                                </div>
                              )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {reactionPicker && (
              <div
                ref={reactionPickerRef}
                style={{top: reactionPicker.y, left: reactionPicker.x}}
                className="fixed z-[120]"
              >
                <ReactionPickerBar
                  size={32}
                  selectedIds={
                    new Set(
                      Object.entries(reactionsByMsg[reactionPicker.messageId] ?? {})
                        .filter(([, users]) => users.includes(currentUserId || 'me'))
                        .map(([k]) => normalizeReactionId(k) ?? k)
                    )
                  }
                  onSelect={(rxId) =>
                    toggleCommReaction(reactionPicker.messageId, rxId)
                  }
                />
              </div>
            )}

            {contextMenu && (
              <div
                role="menu"
                onClick={(e) => e.stopPropagation()}
                style={{top: contextMenu.y, left: contextMenu.x}}
                className="fixed z-[110] w-[188px] rounded-[12px] border border-[#E2E8F0] bg-white p-1 shadow-lg"
              >
                {(() => {
                  const target = group.messages.find((m) => m.id === contextMenu.messageId);
                  if (!target) return null;
                  const canEditTarget =
                    Boolean(onEditMessage) && target.senderId === currentUserId;
                  const canDeleteTarget =
                    Boolean(onDeleteMessage) &&
                    group.allowMessageDeletion !== false &&
                    (target.senderId === currentUserId || canManage);
                  return (
                    <>
                      {canEditTarget && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setContextMenu(null);
                            setEditingMessageId(target.id);
                            setEditingDraft(target.text);
                          }}
                          className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                        >
                          <Pencil size={14} className="text-[#475569]" />
                          <span>Edit</span>
                        </button>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          const targetId = target.id;
                          setContextMenu(null);
                          setConfirmMsgDelete({
                            groupId: group.id,
                            messageId: targetId,
                            mode: 'me',
                          });
                        }}
                        className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        <EyeOff size={14} className="text-[#475569]" />
                        <span>Delete for me</span>
                      </button>
                      {canDeleteTarget && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            const targetId = target.id;
                            setContextMenu(null);
                            setConfirmMsgDelete({
                              groupId: group.id,
                              messageId: targetId,
                              mode: 'everyone',
                            });
                          }}
                          className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] font-medium text-[#DC2626] transition-colors hover:bg-[#FEE2E2] cursor-pointer"
                        >
                          <Trash2 size={14} />
                          <span>Delete</span>
                        </button>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setContextMenu(null);
                          setReportingMsg({
                            id: target.id,
                            senderName: target.senderName,
                            text: target.text,
                          });
                          setReportReason('Spam or misleading content');
                          setReportDetails('');
                          setReportSubmitted(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] font-medium text-[#B45309] transition-colors hover:bg-[#FFFBEB] cursor-pointer"
                      >
                        <Flag size={14} />
                        <span>Report</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            )}

            {canChat ? (
              <form
                onSubmit={handleChatSubmit}
                className="border-t border-[#E2E8F0] bg-white px-5 py-3.5 sm:px-6"
              >
                <div className="flex items-end gap-2 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 pl-4 transition-colors focus-within:border-[#0F172A] focus-within:bg-white">
                  <textarea
                    rows={1}
                    value={draftMessage}
                    onChange={(e) => setDraftMessage(e.target.value)}
                    onKeyDown={(e) => handleDesktopEnterToSend(e, setDraftMessage)}
                    placeholder="Write a message to the community..."
                    className="max-h-24 min-h-[34px] min-w-0 flex-1 resize-none bg-transparent py-1.5 text-[13px] leading-[1.4] text-[#1F2937] placeholder:text-[#757575] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!draftMessage.trim()}
                    className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:bg-[#CBD5E1] cursor-pointer whitespace-nowrap"
                  >
                    <Send size={13} />
                    <span>Send</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
                <p className="text-[12px] text-[#4B5563]">
                  {group.inviteOnly
                    ? 'Invite-only community. Only people added by the owner can join and chat.'
                    : 'Join this community to send messages.'}
                </p>
                {!group.inviteOnly && (
                  <button
                    type="button"
                    onClick={() => onJoinCommunity(group.id)}
                    className="h-[34px] rounded-[10px] bg-[#0F172A] px-4 text-[12px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                  >
                    Join community
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'info' && (
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div>
              <h3 className="font-display text-[14px] font-semibold text-[#0F172A]">
                About this community
              </h3>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#1F2937]">
                {group.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                  Category
                </div>
                <div className="mt-1 text-[13px] font-semibold text-[#0F172A]">
                  {group.category}
                </div>
              </div>
              <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                  Access
                </div>
                <div className="mt-1 text-[13px] font-semibold text-[#1F2937]">
                  {group.inviteOnly ? 'Invite only' : 'Open to join'}
                </div>
              </div>
              <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                  Owner
                </div>
                <div className="mt-1 truncate text-[13px] font-semibold text-[#1F2937]">
                  {group.ownerName}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <Users size={15} className="text-[#0F172A]" />
                <h3 className="font-display text-[14px] font-semibold text-[#0F172A]">
                  Members ({formatCompactCount(group.members.length)})
                </h3>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {group.members.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E2E8F0] bg-white px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#CBD5E1] text-[11px] font-semibold text-[#0F172A]">
                        {member.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-[#1F2937]">
                          {member.name}
                        </div>
                        {member.role && (
                          <div className="truncate text-[11px] text-[#6B7280]">
                            {member.role}
                          </div>
                        )}
                      </div>
                    </div>
                    {member.id === group.ownerId && (
                      <span className="shrink-0 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                        Owner
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4">
              {isMember && !isOwner && (
                <button
                  type="button"
                  onClick={() => onLeaveCommunity(group.id)}
                  className="h-[36px] rounded-[10px] border border-[#FECACA] bg-white px-4 text-[13px] font-semibold text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                >
                  Leave community
                </button>
              )}
              {!isMember && !group.inviteOnly && (
                <button
                  type="button"
                  onClick={() => onJoinCommunity(group.id)}
                  className="h-[36px] rounded-[10px] bg-[#0F172A] px-5 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                >
                  Join community
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === 'settings' && canManage && (
          <form
            onSubmit={handleSettingsSave}
            onKeyDown={preventEnterInputSubmit}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* Invite-only access toggle */}
              <label className="flex items-start justify-between gap-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 cursor-pointer">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0F172A]">
                    <Lock size={14} className="text-[#0F172A]" />
                    <span>Invite-only community (no self-join)</span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#6B7280]">
                    When enabled, no one can join this community on their own—only people you add below can join.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={editInviteOnly}
                  onChange={(e) => {
                    const nextVal = e.target.checked;
                    setEditInviteOnly(nextVal);
                    onUpdateCommunity(group.id, {inviteOnly: nextVal});
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#0F172A]"
                />
              </label>

              {/* Message deletion toggle */}
              <label className="flex items-start justify-between gap-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 cursor-pointer">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0F172A]">
                    <Trash2 size={14} className="text-[#0F172A]" />
                    <span>Allow message deletion</span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#6B7280]">
                    When enabled, members can delete their messages (and admins can moderate) for everyone in this community. Turn off to disable message deletion.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={editAllowMessageDeletion}
                  onChange={(e) => {
                    const nextVal = e.target.checked;
                    setEditAllowMessageDeletion(nextVal);
                    onUpdateCommunity(group.id, {
                      allowMessageDeletion: nextVal,
                    });
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#0F172A]"
                />
              </label>

              {/* Add & Manage People */}
              <div>
                <h3 className="font-display text-[14px] font-semibold text-[#0F172A]">
                  Add people to community
                </h3>
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search people by name or role..."
                  className="mt-2 h-[36px] w-full rounded-[10px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
                <div className="mt-2 max-h-[175px] space-y-1.5 overflow-y-auto rounded-[12px] border border-[#E2E8F0] p-2">
                  {filteredDirectory.map((person) => {
                    const alreadyIn = group.members.some(
                      (m) =>
                        m.id === person.id ||
                        m.name.trim().toLowerCase() ===
                          person.name.trim().toLowerCase()
                    );
                    const isPersonOwner = person.id === group.ownerId;
                    return (
                      <div
                        key={person.id}
                        className="flex items-center justify-between gap-2 rounded-[9px] px-2 py-1.5 hover:bg-[#F8FAFC]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#CBD5E1] text-[10px] font-semibold text-[#0F172A]">
                            {person.initials}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-semibold text-[#1F2937]">
                              {person.name}
                            </div>
                            <div className="truncate text-[11px] text-[#6B7280]">
                              {person.role}
                            </div>
                          </div>
                        </div>

                        {isPersonOwner ? (
                          <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                            Owner
                          </span>
                        ) : alreadyIn ? (
                          <button
                            type="button"
                            onClick={() => onRemoveMember(group.id, person.id)}
                            className="inline-flex h-[28px] shrink-0 items-center gap-1 rounded-[8px] bg-[#F1F5F9] px-2.5 text-[11px] font-semibold text-[#0F172A] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                          >
                            <UserMinus size={12} />
                            <span>Remove</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onAddMember(group.id, {
                                id: person.id,
                                name: person.name,
                                initials: person.initials,
                                role: person.role,
                              })
                            }
                            className="inline-flex h-[28px] shrink-0 items-center gap-1 rounded-[8px] bg-[#0F172A] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                          >
                            <UserPlus size={12} />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Edit Profile Pic, Banner, Name, Category & Info */}
              <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
                <h3 className="font-display text-[14px] font-semibold text-[#0F172A]">
                  Community details
                </h3>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white px-3 text-[12px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer">
                    <ImagePlus size={13} />
                    <span>Change profile pic</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (file.type === 'image/gif') {
                          void uploadCommunityImageFile(file, setEditAvatarUrl);
                        } else {
                          setCropState({file, target: 'avatar'});
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  <label className="inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white px-3 text-[12px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer">
                    <ImagePlus size={13} />
                    <span>Change banner</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (file.type === 'image/gif') {
                          void uploadCommunityImageFile(file, setEditBannerUrl);
                        } else {
                          setCropState({file, target: 'banner'});
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[12px] font-semibold text-[#4B5563]">
                      Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="mt-1 h-[36px] w-full rounded-[10px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-[#4B5563]">
                      Category
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      placeholder="Type any category"
                      className="mt-1 h-[36px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] font-medium text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-[#4B5563]">
                    Information
                  </label>
                  <textarea
                    rows={2}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] p-2.5 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                {isAccountOwner && (
                  <div>
                    <label className="block text-[12px] font-semibold text-[#4B5563]">
                      Community owner (Owner only)
                    </label>
                    <div className="relative mt-1">
                      <select
                        value={editOwnerId}
                        onChange={(e) => setEditOwnerId(e.target.value)}
                        className="h-[36px] w-full appearance-none rounded-[10px] border border-[#E2E8F0] bg-white pr-9 pl-3 text-[13px] font-medium text-[#1F2937] focus:border-[#0F172A] focus:outline-none cursor-pointer"
                      >
                        {uniqueDirectory.map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        size={14}
                        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[#6B7280]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
              {onDeleteCommunity ? (
                <button
                  type="button"
                  onClick={() => onDeleteCommunity(group.id)}
                  className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] border border-[#FECACA] bg-white px-3.5 text-[12px] font-semibold text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>Delete community</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-[36px] rounded-[10px] border border-[#0F172A] bg-white px-4 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="h-[36px] rounded-[10px] bg-[#0F172A] px-4 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                >
                  Save changes
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
      <ImageCropModal
        file={cropState?.file ?? null}
        shape={cropState?.target === 'avatar' ? 'circle' : 'rect'}
        aspect={cropState?.target === 'avatar' ? 1 : 3.4}
        title={
          cropState?.target === 'avatar'
            ? 'Adjust community photo'
            : 'Adjust community banner'
        }
        saving={uploadingImage}
        onCancel={() => setCropState(null)}
        onConfirm={async (croppedFile) => {
          if (!cropState) return;
          setUploadingImage(true);
          try {
            await uploadCommunityImageFile(
              croppedFile,
              cropState.target === 'avatar' ? setEditAvatarUrl : setEditBannerUrl
            );
          } finally {
            setUploadingImage(false);
            setCropState(null);
          }
        }}
      />
      <ImageLightbox
        src={lightboxImage?.src}
        alt={lightboxImage?.alt ?? ''}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmMsgDelete)}
        title={
          confirmMsgDelete?.mode === 'me'
            ? 'Delete message for you?'
            : 'Delete message?'
        }
        message={
          confirmMsgDelete?.mode === 'me'
            ? 'This message will be hidden from your chat view only. Other members will still see it.'
            : 'This message will be permanently deleted for everyone in this community.'
        }
        confirmLabel="Confirm delete"
        onCancel={() => setConfirmMsgDelete(null)}
        onConfirm={() => {
          if (!confirmMsgDelete) return;
          const {groupId, messageId, mode} = confirmMsgDelete;
          setConfirmMsgDelete(null);
          if (mode === 'me') {
            hideMessageForMe(messageId);
          } else {
            onDeleteMessage?.(groupId, messageId);
          }
        }}
      />

      {reportingMsg && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setReportingMsg(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Report community message"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[16px] border border-[#E2E8F0] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Report message
              </h2>
              <button
                type="button"
                onClick={() => setReportingMsg(null)}
                aria-label="Close report dialog"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-1 text-[12px] text-[#64748B]">
              From <strong className="text-[#0F172A]">{reportingMsg.senderName}</strong>
            </p>
            <p className="mt-2 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#475569] line-clamp-2">
              “{reportingMsg.text}”
            </p>
            {reportSubmitted ? (
              <p className="mt-4 rounded-[10px] bg-[#DCFCE7] px-3.5 py-2.5 text-[13px] font-semibold text-[#166534]">
                Report submitted. Thank you for helping keep Kevord safe.
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setReportSubmitted(true);
                  setTimeout(() => {
                    setReportingMsg(null);
                    setReportSubmitted(false);
                    setReportReason('Spam or misleading content');
                    setReportDetails('');
                  }, 600);
                }}
                className="mt-4 space-y-3.5"
              >
                <div>
                  <label className="block text-[12px] font-semibold text-[#475569]">
                    Reason
                  </label>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="mt-1 h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  >
                    <option value="Spam or misleading content">Spam or misleading content</option>
                    <option value="Harassment or abusive behavior">Harassment or abusive behavior</option>
                    <option value="Inappropriate or unsafe material">Inappropriate or unsafe material</option>
                    <option value="Scam or impersonation">Scam or impersonation</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#475569]">
                    Additional details (optional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Share context to help our moderation team review this message..."
                    className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] p-3 text-[13px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setReportingMsg(null)}
                    className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-4 text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-[36px] rounded-[10px] bg-[#B91C1C] px-4 text-[13px] font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
                  >
                    Submit report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* 7. Job Details Modal */
interface JobDetailsModalProps {
  job: JobItem | null;
  canApply: boolean;
  isOwnJob?: boolean;
  isVerified: boolean;
  isEmployerPassport?: boolean;
  isHiring: boolean;
  onClose: () => void;
  onApply: (job: JobItem) => void;
}

export const JobDetailsModal: React.FC<JobDetailsModalProps> = ({
  job,
  canApply,
  isOwnJob = false,
  isVerified,
  isEmployerPassport = false,
  isHiring,
  onClose,
  onApply,
}) => {
  const [logoPreviewOpen, setLogoPreviewOpen] = useState(false);

  if (!job) return null;

  const safeLogoUrl = getSafeImageUrl(job.companyLogoUrl);
  const companyInitials = job.company
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'CO';

  const effectivelyCanApply = !isOwnJob && canApply;
  const blockedMessage = isOwnJob
    ? 'Locked — you cannot apply to an opportunity you posted.'
    : isEmployerPassport
      ? 'Golden E-Passport holders can only post jobs and hire people. Add a Silver E-Passport to apply.'
      : isHiring
        ? 'Switch your status to Available or Default in Edit profile to apply for opportunities.'
        : !isVerified
          ? 'Get the Silver E-Passport in the E-Passport tab before applying for opportunities.'
          : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/30 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={job.title}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
          <div className="flex min-w-0 items-start gap-3.5">
            {safeLogoUrl ? (
              <button
                type="button"
                onClick={() => setLogoPreviewOpen(true)}
                title="View company logo"
                aria-label={`View ${job.company} logo`}
                className="flex h-[48px] w-[48px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] cursor-zoom-in"
              >
                <img
                  src={safeLogoUrl}
                  alt={`${job.company} logo`}
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <div className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[12px] border border-[#E2E8F0] bg-[#F1F5F9] font-display text-[15px] font-semibold text-[#0F172A]">
                {companyInitials}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-[19px] font-semibold text-[#1F2937]">
                {job.title}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] font-medium text-[#6B7280]">
                <span className="inline-flex items-center gap-1 text-[#0F172A]">
                  <Building2 size={13} className="text-[#0F172A]" />
                  {job.company}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin size={13} className="text-[#0F172A]" />
                  {job.country}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={13} className="text-[#0F172A]" />
                  {job.postedAgo}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Details Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Key Facts Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                Compensation
              </div>
              <div className="mt-1 font-display text-[15px] font-semibold text-[#0F172A] tabular-nums">
                {job.rateLabel}
              </div>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                Pricing type
              </div>
              <div className="mt-1 text-[13px] font-semibold text-[#1F2937]">
                {job.pricingType}
              </div>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                Work mode
              </div>
              <div className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold text-[#1F2937]">
                <Globe size={13} className="text-[#0F172A]" />
                <span>{job.isRemote ? 'Remote' : 'On-site'}</span>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                {job.duration ? 'Duration' : 'Level'}
              </div>
              <div className="mt-1 text-[13px] font-semibold text-[#1F2937]">
                {job.duration || job.experienceLevel || 'Flexible'}
              </div>
            </div>

            {typeof job.positions === 'number' && job.positions > 0 && (
              <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                <div className="text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                  Open positions
                </div>
                <div className="mt-1 text-[13px] font-semibold text-[#0F172A] tabular-nums">
                  {job.positions} {job.positions === 1 ? 'position' : 'positions'}
                </div>
              </div>
            )}
          </div>

          {/* Skills / Tags */}
          <div>
            <h3 className="text-[12px] font-semibold tracking-[0.04em] text-[#0F172A] uppercase">
              Skills & tags
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {job.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-[#F1F5F9] px-3 py-1 text-[12px] font-semibold text-[#0F172A]"
                >
                  {tag}
                </span>
              ))}
              {job.experienceLevel && (
                <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-[12px] font-medium text-[#4B5563]">
                  {job.experienceLevel}
                </span>
              )}
            </div>
          </div>

          {/* Overview */}
          <div>
            <h3 className="font-display text-[14px] font-semibold text-[#0F172A]">
              Role overview
            </h3>
            <p className="mt-1.5 text-[14px] leading-[1.55] text-[#1F2937]">
              {job.description ||
                `${job.company} is looking for a skilled contributor to deliver "${job.title}". Review scope and submit your E-Passport application.`}
            </p>
          </div>

          {/* Responsibilities */}
          {job.responsibilities && job.responsibilities.length > 0 && (
            <div>
              <h3 className="font-display text-[14px] font-semibold text-[#0F172A]">
                Key responsibilities
              </h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-[1.5] text-[#374151]">
                {job.responsibilities.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Requirements */}
          {job.requirements && job.requirements.length > 0 && (
            <div>
              <h3 className="font-display text-[14px] font-semibold text-[#0F172A]">
                Requirements
              </h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-[1.5] text-[#374151]">
                {job.requirements.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {!job.applied && blockedMessage && (
            <div className="flex items-center gap-2 rounded-[12px] border border-[#E2E8F0] bg-[#F1F5F9]/70 px-3.5 py-2.5 text-[12px] text-[#0F172A]">
              <ShieldAlert size={15} className="shrink-0 text-[#0F172A]" />
              <span>{blockedMessage}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-[38px] rounded-[10px] border border-[#0F172A] bg-white px-[18px] text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!job.applied && !effectivelyCanApply}
            onClick={() => {
              onClose();
              onApply(job);
            }}
            className={`inline-flex h-[38px] items-center gap-1.5 rounded-[10px] px-[18px] text-[13px] font-semibold transition-colors ${
              isOwnJob
                ? 'border border-[#E2E8F0] bg-[#F3F4F6] text-[#6B7280] cursor-not-allowed'
                : job.applied
                  ? 'border border-[#0F172A] bg-white text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer'
                  : effectivelyCanApply
                    ? 'bg-[#0F172A] text-white hover:bg-[#1E293B] cursor-pointer'
                    : 'border border-[#E2E8F0] bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
            }`}
          >
            {(isOwnJob || (!job.applied && !effectivelyCanApply)) && <Lock size={13} />}
            <span>
              {isOwnJob
                ? 'Locked · Your job'
                : job.applied
                  ? 'Applied'
                  : 'Apply'}
            </span>
          </button>
        </div>
      </div>
      {logoPreviewOpen && safeLogoUrl && (
        <ImageLightbox
          src={safeLogoUrl}
          alt={`${job.company} logo`}
          caption={job.company}
          onClose={() => setLogoPreviewOpen(false)}
        />
      )}
    </div>
  );
};

/* 8. Add / Edit Job Modal */
interface AddJobModalProps {
  open: boolean;
  defaultCompany: string;
  editingJob?: JobItem | null;
  onClose: () => void;
  onAddJob: (job: Omit<JobItem, 'id' | 'postedAgo'>) => void;
  onUpdateJob?: (jobId: string, updates: Omit<JobItem, 'id' | 'postedAgo'>) => void;
}

export const AddJobModal: React.FC<AddJobModalProps> = ({
  open,
  defaultCompany,
  editingJob,
  onClose,
  onAddJob,
  onUpdateJob,
}) => {
  const isEditMode = Boolean(editingJob);
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState(defaultCompany);
  const [companyLogoUrl, setCompanyLogoUrl] = useState<string | undefined>(undefined);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [country, setCountry] = useState('Pakistan');
  const [pricingType, setPricingType] = useState<'Fixed price' | 'Hourly'>(
    'Fixed price'
  );
  const [rateLabel, setRateLabel] = useState('PKR 50,000');
  const [isRemote, setIsRemote] = useState(true);
  const [duration, setDuration] = useState('2 weeks');
  const [experienceLevel, setExperienceLevel] = useState('Mid–Senior');
  const [positions, setPositions] = useState('1');
  const [tagsText, setTagsText] = useState('Frontend, TypeScript');
  const [description, setDescription] = useState('');
  const [responsibilitiesText, setResponsibilitiesText] = useState('');
  const [requirementsText, setRequirementsText] = useState('');

  useEffect(() => {
    if (open) {
      if (editingJob) {
        setTitle(editingJob.title);
        setCompany(editingJob.company || defaultCompany || '');
        setCompanyLogoUrl(editingJob.companyLogoUrl);
        setUploadingLogo(false);
        setLogoError('');
        setCountry(editingJob.country || 'Pakistan');
        setPricingType(editingJob.pricingType || 'Fixed price');
        setRateLabel(editingJob.rateLabel || 'PKR 50,000');
        setIsRemote(Boolean(editingJob.isRemote));
        setDuration(editingJob.duration || '');
        setExperienceLevel(editingJob.experienceLevel || '');
        setPositions(
          typeof editingJob.positions === 'number' && editingJob.positions > 0
            ? String(editingJob.positions)
            : '1'
        );
        setTagsText((editingJob.tags ?? []).join(', '));
        setDescription(editingJob.description || '');
        setResponsibilitiesText((editingJob.responsibilities ?? []).join('\n'));
        setRequirementsText((editingJob.requirements ?? []).join('\n'));
      } else {
        setTitle('');
        setCompany(defaultCompany || '');
        setCompanyLogoUrl(undefined);
        setUploadingLogo(false);
        setLogoError('');
        setCountry('Pakistan');
        setPricingType('Fixed price');
        setRateLabel('PKR 50,000');
        setIsRemote(true);
        setDuration('2 weeks');
        setExperienceLevel('Mid–Senior');
        setPositions('1');
        setTagsText('Frontend, TypeScript');
        setDescription('');
        setResponsibilitiesText('');
        setRequirementsText('');
      }
    }
  }, [open, defaultCompany, editingJob]);

  if (!open) return null;

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_BANNER_MIME_TYPES.includes(file.type.toLowerCase())) {
      setLogoError('Company logo must be a PNG, JPEG, WebP, or GIF image.');
      return;
    }
    if (file.size > MAX_BANNER_FILE_BYTES) {
      setLogoError('Company logo must be 3 MB or smaller.');
      return;
    }
    setUploadingLogo(true);
    setLogoError('');
    try {
      const uploaded = await uploadMediaFile(file, 'opportunities');
      setCompanyLogoUrl(uploaded);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setCompanyLogoUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || uploadingLogo) return;

    const parsedTags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (isRemote && !parsedTags.some((t) => t.toLowerCase() === 'remote')) {
      parsedTags.unshift('Remote');
    }

    const responsibilities = responsibilitiesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const requirements = requirementsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const parsedPositions = Number.parseInt(positions, 10);
    const cleanPositions =
      Number.isFinite(parsedPositions) && parsedPositions > 0
        ? Math.min(500, parsedPositions)
        : 1;

    const payload: Omit<JobItem, 'id' | 'postedAgo'> = {
      title: title.trim(),
      company: company.trim() || 'Kevord Partner',
      companyLogoUrl: getSafeImageUrl(companyLogoUrl),
      country: country.trim() || 'Pakistan',
      rateLabel: rateLabel.trim() || 'PKR 50,000',
      tags: parsedTags.length > 0 ? parsedTags : [pricingType],
      isRemote,
      pricingType,
      matchesSkills: true,
      duration: duration.trim() || undefined,
      experienceLevel: experienceLevel.trim() || undefined,
      positions: cleanPositions,
      description: description.trim() || undefined,
      responsibilities: responsibilities.length > 0 ? responsibilities : undefined,
      requirements: requirements.length > 0 ? requirements : undefined,
    };

    if (isEditMode && editingJob && onUpdateJob) {
      onUpdateJob(editingJob.id, payload);
    } else {
      onAddJob(payload);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/30 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditMode ? 'Edit opportunity' : 'Add opportunity'}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[18px] font-semibold text-[#0F172A]">
            {isEditMode ? 'Edit opportunity' : 'Post an opportunity'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          onKeyDown={preventEnterInputSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Opportunity heading
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Senior React Performance Consultant"
                className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[14px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            {/* Company Logo Upload */}
            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Company logo
              </label>
              <div className="mt-1.5 flex items-center gap-3.5 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white font-display text-[15px] font-semibold text-[#0F172A]">
                  {getSafeImageUrl(companyLogoUrl) ? (
                    <img
                      src={getSafeImageUrl(companyLogoUrl)!}
                      alt="Company logo preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    (company.trim().slice(0, 2) || 'CO').toUpperCase()
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white px-3 text-[12px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer">
                    <ImagePlus size={13} />
                    <span>
                      {uploadingLogo
                        ? 'Uploading...'
                        : companyLogoUrl
                          ? 'Change logo'
                          : 'Upload logo'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      disabled={uploadingLogo}
                      onChange={(e) => void handleLogoFileChange(e)}
                    />
                  </label>
                  {companyLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setCompanyLogoUrl(undefined)}
                      className="inline-flex h-[32px] items-center gap-1 rounded-[9px] border border-[#E2E8F0] bg-white px-2.5 text-[12px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <X size={13} />
                      <span>Remove</span>
                    </button>
                  )}
                  <p className="w-full text-[11px] text-[#64748B]">
                    PNG, JPEG, WebP, or GIF up to 3 MB.
                  </p>
                </div>
              </div>
              {logoError && (
                <p className="mt-1 text-[11.5px] font-medium text-[#DC2626]">
                  {logoError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Company
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Company name"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[14px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Country / Location
                </label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="e.g. Pakistan"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[14px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Pricing type
                </label>
                <div className="relative mt-1">
                  <select
                    value={pricingType}
                    onChange={(e) =>
                      setPricingType(
                        e.target.value as 'Fixed price' | 'Hourly'
                      )
                    }
                    className="h-[38px] w-full appearance-none rounded-[12px] border border-[#E2E8F0] bg-white pr-9 pl-3 text-[13px] font-medium text-[#1F2937] focus:border-[#0F172A] focus:outline-none cursor-pointer"
                  >
                    <option value="Fixed price">Fixed price</option>
                    <option value="Hourly">Hourly</option>
                  </select>
                  <ChevronDown
                    size={15}
                    className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[#6B7280]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Rate
                </label>
                <input
                  type="text"
                  value={rateLabel}
                  onChange={(e) => setRateLabel(e.target.value)}
                  placeholder="PKR 50,000 or PKR 3,500 / hour"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Duration
                </label>
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  placeholder="e.g. 2 weeks"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Experience level
                </label>
                <input
                  type="text"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  placeholder="e.g. Mid–Senior"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Positions
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  value={positions}
                  onChange={(e) => setPositions(e.target.value)}
                  placeholder="e.g. 3, 4, 5..."
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] tabular-nums focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-[13px] font-medium text-[#1F2937] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRemote}
                    onChange={(e) => setIsRemote(e.target.checked)}
                    className="h-4 w-4 accent-[#0F172A]"
                  />
                  <span>Remote friendly</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Skills & tags (comma-separated)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Frontend, TypeScript, React"
                className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Role overview
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the project scope, deliverables, and team context..."
                className="mt-1 w-full rounded-[12px] border border-[#E2E8F0] p-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Responsibilities (one per line, optional)
              </label>
              <textarea
                rows={2}
                value={responsibilitiesText}
                onChange={(e) => setResponsibilitiesText(e.target.value)}
                placeholder="Audit existing API endpoints&#10;Deliver performance benchmarks"
                className="mt-1 w-full rounded-[12px] border border-[#E2E8F0] p-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Requirements (one per line, optional)
              </label>
              <textarea
                rows={2}
                value={requirementsText}
                onChange={(e) => setRequirementsText(e.target.value)}
                placeholder="3+ years TypeScript experience&#10;Verified Kevord E-Passport"
                className="mt-1 w-full rounded-[12px] border border-[#E2E8F0] p-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="h-[38px] rounded-[10px] border border-[#0F172A] bg-white px-[18px] text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-[38px] rounded-[10px] bg-[#0F172A] px-[18px] text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
            >
              {isEditMode ? 'Save changes' : 'Post opportunity'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 9. Create / Edit Course Modal */
interface CreateCourseModalProps {
  open: boolean;
  defaultInstructor: string;
  editingCourse?: CourseItem | null;
  onClose: () => void;
  onCreate: (data: {
    title: string;
    instructor: string;
    category: Exclude<CourseCategory, 'All' | 'Enrolled'> | string;
    level: CourseItem['level'];
    totalSeats: number | null;
    price: number;
    description?: string;
    benefits?: string;
    duration?: string;
    startDate?: string;
    endDate?: string;
    dailyTime?: string;
    imageUrl?: string;
    meetingLink?: string;
    bannerUrl?: string;
  }) => void;
  onUpdate?: (
    courseId: string,
    updates: Partial<CourseItem> & {totalSeats?: number | null}
  ) => void;
}

const CREATE_COURSE_CATEGORIES: Exclude<CourseCategory, 'All' | 'Enrolled'>[] = [
  'Frontend',
  'Cloud',
  'Security',
  'Systems',
];

const COURSE_LEVELS: CourseItem['level'][] = [
  'Beginner',
  'Intermediate',
  'Advanced',
];

export const CreateCourseModal: React.FC<CreateCourseModalProps> = ({
  open,
  defaultInstructor,
  editingCourse = null,
  onClose,
  onCreate,
  onUpdate,
}) => {
  const isEditing = Boolean(editingCourse);
  const [title, setTitle] = useState('');
  const [instructor, setInstructor] = useState(defaultInstructor);
  const [category, setCategory] = useState<string>('Frontend');
  const [level, setLevel] = useState<CourseItem['level']>('Intermediate');
  const [description, setDescription] = useState('');
  const [benefits, setBenefits] = useState('');
  const [duration, setDuration] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [dailyTime, setDailyTime] = useState('');
  const [totalSeats, setTotalSeats] = useState('');
  const [price, setPrice] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [bannerUrl, setBannerUrl] = useState<string | undefined>(undefined);
  const [cropState, setCropState] = useState<{
    file: File;
    target: 'banner' | 'image';
  } | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [formError, setFormError] = useState('');

  const parseCoursePrice = (raw: string): number => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return 0;
    const parsed = Number.parseInt(digits, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.min(10000000, parsed);
  };

  useEffect(() => {
    if (open) {
      if (editingCourse) {
        setTitle(editingCourse.title);
        setInstructor(editingCourse.instructor);
        setCategory(editingCourse.category);
        setLevel(editingCourse.level);
        setDescription(editingCourse.description ?? '');
        setBenefits(editingCourse.benefits ?? '');
        setDuration(editingCourse.duration ?? '');
        setStartDate(editingCourse.startDate ?? '');
        setEndDate(editingCourse.endDate ?? '');
        setDailyTime(editingCourse.dailyTime ?? '');
        setTotalSeats(
          editingCourse.seatsLeft === null || editingCourse.seatsLeft === undefined
            ? ''
            : String(editingCourse.seatsLeft)
        );
        setPrice(editingCourse.price ? String(editingCourse.price) : '');
        setMeetingLink(editingCourse.meetingLink ?? '');
        setImageUrl(editingCourse.imageUrl);
        setBannerUrl(editingCourse.bannerUrl);
      } else {
        setTitle('');
        setInstructor(defaultInstructor || '');
        setCategory('');
        setLevel('Intermediate');
        setDescription('');
        setBenefits('');
        setDuration('');
        setStartDate('');
        setEndDate('');
        setDailyTime('');
        setTotalSeats('');
        setPrice('');
        setMeetingLink('');
        setImageUrl(undefined);
        setBannerUrl(undefined);
      }
      setCropState(null);
      setUploadingMedia(false);
      setFormError('');
    }
  }, [open, defaultInstructor, editingCourse]);

  if (!open) return null;

  const uploadCourseMediaFile = async (file: File, target: 'banner' | 'image') => {
    if (file.size > MAX_BANNER_FILE_BYTES) {
      setFormError('Image must be 3 MB or smaller.');
      return;
    }
    setUploadingMedia(true);
    setFormError('');
    try {
      const uploaded = await uploadMediaFile(file, 'courses');
      if (target === 'banner') setBannerUrl(uploaded);
      else setImageUrl(uploaded);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          if (target === 'banner') setBannerUrl(reader.result);
          else setImageUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setUploadingMedia(false);
      setCropState(null);
    }
  };

  const handleMediaChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'banner' | 'image'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_BANNER_MIME_TYPES.includes(file.type.toLowerCase())) {
      setFormError('Images must be PNG, JPEG, WebP, or GIF.');
      return;
    }
    setFormError('');
    if (file.type === 'image/gif') {
      void uploadCourseMediaFile(file, target);
      return;
    }
    setCropState({file, target});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingMedia) return;
    if (title.trim().length < 3) {
      setFormError('Course name must be at least 3 characters.');
      return;
    }

    let seatsValue: number | null = null;
    if (totalSeats.trim() !== '') {
      const parsedSeats = Number(totalSeats.trim());
      if (!Number.isInteger(parsedSeats) || parsedSeats < 0 || parsedSeats > 5000) {
        setFormError('Remaining seats must be a whole number (0–5000), or leave empty for unlimited.');
        return;
      }
      seatsValue = parsedSeats;
    }

    if (startDate && endDate && endDate < startDate) {
      setFormError('End date cannot be earlier than start date.');
      return;
    }

    const meetingCheck = normalizeGoogleMeetLink(meetingLink);
    if (!meetingCheck.valid) {
      setFormError(meetingCheck.error || 'Enter a valid Google Meet link.');
      return;
    }

    const priceNum = parseCoursePrice(price);
    const cleanCategory = category.trim() || 'General';
    setFormError('');

    if (isEditing && editingCourse && onUpdate) {
      onUpdate(editingCourse.id, {
        title: title.trim(),
        instructor: instructor.trim() || defaultInstructor || 'Kevord Instructor',
        category: cleanCategory,
        level,
        seatsLeft: seatsValue,
        totalSeats: seatsValue,
        price: priceNum,
        description: description.trim() || undefined,
        benefits: benefits.trim() || undefined,
        duration: duration.trim() || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        dailyTime: dailyTime || undefined,
        imageUrl: getSafeImageUrl(imageUrl),
        bannerUrl: getSafeImageUrl(bannerUrl),
        meetingLink: meetingCheck.value ?? undefined,
      });
      onClose();
      return;
    }

    onCreate({
      title: title.trim(),
      instructor: instructor.trim() || defaultInstructor || 'Kevord Instructor',
      category: cleanCategory,
      level,
      totalSeats: seatsValue,
      price: priceNum,
      description: description.trim() || undefined,
      benefits: benefits.trim() || undefined,
      duration: duration.trim() || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      dailyTime: dailyTime || undefined,
      imageUrl: getSafeImageUrl(imageUrl),
      meetingLink: meetingCheck.value ?? undefined,
      bannerUrl: getSafeImageUrl(bannerUrl),
    });
    onClose();
  };

  const safeBannerPreview = getSafeImageUrl(bannerUrl);
  const safeImagePreview = getSafeImageUrl(imageUrl);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/30 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? 'Edit course' : 'Create course'}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[18px] font-semibold text-[#0F172A]">
            {isEditing ? 'Edit course' : 'Create a course'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          onKeyDown={preventEnterInputSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {/* Course Banner + Course Picture Uploads */}
            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Course banner & picture
              </label>
              <div className="relative mt-1.5 h-[104px] w-full overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-[#F1F5F9]">
                {safeBannerPreview ? (
                  <img
                    src={safeBannerPreview}
                    alt="Course banner preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[12px] font-medium text-[#64748B]">
                    Course banner preview
                  </div>
                )}
                <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
                  <label className="inline-flex h-[30px] items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-white/95 px-2.5 text-[11.5px] font-semibold text-[#0F172A] shadow-sm hover:bg-white cursor-pointer">
                    <ImagePlus size={13} />
                    <span>
                      {uploadingMedia
                        ? 'Uploading...'
                        : safeBannerPreview
                          ? 'Change banner'
                          : 'Upload banner'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      disabled={uploadingMedia}
                      onChange={(e) => handleMediaChange(e, 'banner')}
                    />
                  </label>
                  {safeBannerPreview && (
                    <button
                      type="button"
                      disabled={uploadingMedia}
                      onClick={() => setBannerUrl(undefined)}
                      aria-label="Remove banner"
                      className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-white/95 text-[#4B5563] shadow-sm hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="-mt-7 flex flex-wrap items-end gap-3 px-3">
                <div className="relative z-10 flex h-[60px] w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] border-[3px] border-white bg-[#CBD5E1] font-display text-[13px] font-semibold text-[#0F172A] shadow-md">
                  {safeImagePreview ? (
                    <img
                      src={safeImagePreview}
                      alt="Course picture preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>IMG</span>
                  )}
                </div>
                <div className="flex items-center gap-2 pb-1">
                  <label className="inline-flex h-[30px] items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 text-[11.5px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer">
                    <ImagePlus size={13} />
                    <span>{safeImagePreview ? 'Change picture' : 'Course picture'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      disabled={uploadingMedia}
                      onChange={(e) => handleMediaChange(e, 'image')}
                    />
                  </label>
                  {safeImagePreview && (
                    <button
                      type="button"
                      onClick={() => setImageUrl(undefined)}
                      className="inline-flex h-[30px] items-center rounded-[8px] border border-[#E2E8F0] bg-white px-2 text-[11.5px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Course name
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Distributed Systems Architecture"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13.5px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Instructor name
                </label>
                <input
                  type="text"
                  required
                  value={instructor}
                  onChange={(e) => setInstructor(e.target.value)}
                  placeholder="Instructor full name"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13.5px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Category
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g. Frontend, Design, AI"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] bg-white px-3 text-[13px] font-medium text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Difficulty level
                </label>
                <div className="relative mt-1">
                  <select
                    value={level}
                    onChange={(e) =>
                      setLevel(e.target.value as CourseItem['level'])
                    }
                    className="h-[38px] w-full appearance-none rounded-[12px] border border-[#E2E8F0] bg-white pr-9 pl-3 text-[13px] font-medium text-[#1F2937] focus:border-[#0F172A] focus:outline-none cursor-pointer"
                  >
                    {COURSE_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={15}
                    className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[#6B7280]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What learners will build, topics covered, and prerequisites..."
                className="mt-1 w-full rounded-[12px] border border-[#E2E8F0] p-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Benefits (one per line or summary)
              </label>
              <textarea
                rows={2}
                value={benefits}
                onChange={(e) => setBenefits(e.target.value)}
                placeholder="Live Q&A sessions&#10;Certificate of completion&#10;Hands-on portfolio project"
                className="mt-1 w-full rounded-[12px] border border-[#E2E8F0] p-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            {/* Duration, Fee, Remaining Seats */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Duration
                </label>
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  placeholder="e.g. 6 weeks"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Course fee (PKR)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="Free"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] tabular-nums focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Seats remaining
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={totalSeats}
                  onChange={(e) => setTotalSeats(e.target.value)}
                  placeholder="Unlimited"
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] tabular-nums focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            {/* Start Date, End Date & Daily Class Time */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Start date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  End date
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#4B5563]">
                  Daily class time
                </label>
                <input
                  type="time"
                  value={dailyTime}
                  onChange={(e) => setDailyTime(e.target.value)}
                  className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#4B5563]">
                Daily Google Meet link (optional)
              </label>
              <input
                type="text"
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="https://meet.google.com/abc-defg-hij"
                className="mt-1 h-[38px] w-full rounded-[12px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#6B7280]">
                You can update this Meet link and remaining seats daily whenever a class is scheduled.
              </p>
            </div>

            {formError && (
              <p className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] font-medium text-[#DC2626]">
                {formError}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2.5 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="h-[38px] rounded-[10px] border border-[#0F172A] bg-white px-[18px] text-[13px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploadingMedia}
              className="h-[38px] rounded-[10px] bg-[#0F172A] px-[18px] text-[13px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
            >
              {isEditing ? 'Save changes' : 'Publish course'}
            </button>
          </div>
        </form>
      </div>
      <ImageCropModal
        file={cropState?.file ?? null}
        shape={cropState?.target === 'image' ? 'circle' : 'rect'}
        aspect={cropState?.target === 'image' ? 1 : 3.4}
        title={
          cropState?.target === 'image'
            ? 'Adjust course picture'
            : 'Adjust course banner'
        }
        saving={uploadingMedia}
        onCancel={() => setCropState(null)}
        onConfirm={(croppedFile) =>
          uploadCourseMediaFile(croppedFile, cropState?.target ?? 'banner')
        }
      />
    </div>
  );
};

/* 10. Admin Course Management Modal (Owner + Instant Enrollments) */
export interface AdminDirectoryPerson {
  id: string;
  name: string;
  initials: string;
  role?: string;
}

interface ManageCourseAdminModalProps {
  course: CourseItem | null;
  people: AdminDirectoryPerson[];
  canChangeOwner?: boolean;
  onClose: () => void;
  onUpdateOwner: (
    courseId: string,
    creatorId: string,
    syncInstructor: boolean
  ) => Promise<void> | void;
  onAddUser: (courseId: string, userId: string) => Promise<void> | void;
  onRemoveUser: (courseId: string, userId: string) => Promise<void> | void;
}

export const ManageCourseAdminModal: React.FC<ManageCourseAdminModalProps> = ({
  course,
  people,
  canChangeOwner = true,
  onClose,
  onUpdateOwner,
  onAddUser,
  onRemoveUser,
}) => {
  const [selectedOwnerId, setSelectedOwnerId] = useState('');
  const [syncInstructor, setSyncInstructor] = useState(true);
  const [memberSearch, setMemberSearch] = useState('');
  const [savingOwner, setSavingOwner] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!course) return;
    setSelectedOwnerId(course.creatorId || people[0]?.id || '');
    setSyncInstructor(true);
    setMemberSearch('');
    setSavingOwner(false);
    setBusyUserId(null);
  }, [course?.id]);

  if (!course) return null;

  const enrolledSet = new Set((course.enrolledUsers ?? []).map((u) => u.id));
  const query = memberSearch.trim().toLowerCase();
  const filteredPeople = people.filter(
    (person) =>
      !query ||
      person.name.toLowerCase().includes(query) ||
      (person.role ?? '').toLowerCase().includes(query)
  );

  const handleSaveOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOwnerId || savingOwner) return;
    setSavingOwner(true);
    try {
      await onUpdateOwner(course.id, selectedOwnerId, syncInstructor);
    } finally {
      setSavingOwner(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Manage ${course.title}`}
        className="w-full max-w-[540px] max-h-[90vh] overflow-y-auto rounded-[16px] border border-[#E2E8F0] bg-white p-6"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F1F5F9] text-[#0F172A]">
              <UserCog size={18} />
            </div>
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Manage course
              </h2>
              <p className="text-[12px] text-[#6B7280] line-clamp-1">
                {course.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close manage course modal"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Owner assignment section (Owner/Admin only) */}
        {canChangeOwner && (
          <form
            onSubmit={handleSaveOwner}
            onKeyDown={preventEnterInputSubmit}
            className="mt-5 space-y-3 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="course-owner-select"
                className="flex items-center gap-1.5 text-[12px] font-semibold text-[#0F172A]"
              >
                <Crown size={14} className="text-[#0F172A]" />
                <span>Course owner</span>
              </label>
              {course.ownerName && (
                <span className="text-[11px] font-medium text-[#6B7280]">
                  Current: {course.ownerName}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <select
                  id="course-owner-select"
                  value={selectedOwnerId}
                  onChange={(e) => setSelectedOwnerId(e.target.value)}
                  className="h-[38px] w-full appearance-none rounded-[10px] border border-[#E2E8F0] bg-white px-3 pr-8 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                >
                  {people.length === 0 ? (
                    <option value="">No users available</option>
                  ) : (
                    people.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.name}
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown
                  size={15}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280]"
                />
              </div>

              <button
                type="submit"
                disabled={!selectedOwnerId || savingOwner}
                className="h-[38px] shrink-0 rounded-[10px] bg-[#0F172A] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer"
              >
                {savingOwner ? 'Saving...' : 'Change owner'}
              </button>
            </div>

            <label className="flex items-center gap-2 text-[12px] text-[#4B5563] cursor-pointer">
              <input
                type="checkbox"
                checked={syncInstructor}
                onChange={(e) => setSyncInstructor(e.target.checked)}
                className="h-4 w-4 accent-[#0F172A]"
              />
              <span>Update displayed instructor name to new owner</span>
            </label>
          </form>
        )}

        {/* Instant learner enrollment management */}
        <div className="mt-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-[14px] font-semibold text-[#0F172A]">
              Course learners
            </h3>
            <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A] tabular-nums">
              {course.enrolledUsers?.length ?? 0} enrolled ·{' '}
              {course.seatsLeft === null
                ? 'Unlimited seats'
                : `${course.seatsLeft} seats left`}
            </span>
          </div>

          <input
            type="text"
            value={memberSearch}
            onChange={(e) => setMemberSearch(e.target.value)}
            placeholder="Search users to add or remove..."
            className="h-[36px] w-full rounded-[10px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
          />

          <div className="max-h-[230px] space-y-1.5 overflow-y-auto rounded-[12px] border border-[#E2E8F0] p-2">
            {filteredPeople.length === 0 ? (
              <p className="py-5 text-center text-[12px] text-[#6B7280]">
                No matching members found.
              </p>
            ) : (
              filteredPeople.map((person) => {
                const isCourseCreator = Boolean(
                  course.creatorId && person.id === course.creatorId
                );
                const isEnrolled = enrolledSet.has(person.id);
                const busy = busyUserId === person.id;
                return (
                  <div
                    key={person.id}
                    className="flex items-center justify-between gap-2 rounded-[9px] px-2.5 py-2 hover:bg-[#F8FAFC]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#CBD5E1] text-[11px] font-semibold text-[#0F172A]">
                        {person.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-[#1F2937]">
                          {person.name}
                        </div>
                        {person.role && (
                          <div className="truncate text-[11px] text-[#6B7280]">
                            {person.role}
                          </div>
                        )}
                      </div>
                    </div>

                    {isCourseCreator ? (
                      <span className="inline-flex h-[30px] shrink-0 items-center rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[11px] font-semibold text-[#0F172A]">
                        Course owner
                      </span>
                    ) : isEnrolled ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusyUserId(person.id);
                          try {
                            await onRemoveUser(course.id, person.id);
                          } finally {
                            setBusyUserId(null);
                          }
                        }}
                        className="inline-flex h-[30px] shrink-0 items-center gap-1 rounded-[8px] bg-[#F1F5F9] px-3 text-[11.5px] font-semibold text-[#0F172A] hover:bg-[#FEE2E2] hover:text-[#DC2626] disabled:opacity-60 cursor-pointer"
                      >
                        <UserMinus size={12} />
                        <span>{busy ? 'Removing...' : 'Remove'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusyUserId(person.id);
                          try {
                            await onAddUser(course.id, person.id);
                          } finally {
                            setBusyUserId(null);
                          }
                        }}
                        className="inline-flex h-[30px] shrink-0 items-center gap-1 rounded-[8px] bg-[#0F172A] px-3 text-[11.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
                      >
                        <UserPlus size={12} />
                        <span>{busy ? 'Adding...' : 'Add'}</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* 11. Admin Manage Other User's Supporters Modal (Instant Connect / Remove) */
interface AdminManageSupportersModalProps {
  targetUser: AdminDirectoryPerson | null;
  people: AdminDirectoryPerson[];
  supporterIds: string[];
  loading: boolean;
  onClose: () => void;
  onAddSupporter: (userId: string, targetUserId: string) => Promise<void> | void;
  onRemoveSupporter: (
    userId: string,
    targetUserId: string
  ) => Promise<void> | void;
}

export const AdminManageSupportersModal: React.FC<
  AdminManageSupportersModalProps
> = ({
  targetUser,
  people,
  supporterIds,
  loading,
  onClose,
  onAddSupporter,
  onRemoveSupporter,
}) => {
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setSearch('');
    setBusyId(null);
  }, [targetUser?.id]);

  if (!targetUser) return null;

  const connectedSet = new Set(supporterIds);
  const query = search.trim().toLowerCase();
  const candidates = people
    .filter((p) => p.id !== targetUser.id)
    .filter(
      (p) =>
        !query ||
        p.name.toLowerCase().includes(query) ||
        (p.role ?? '').toLowerCase().includes(query)
    );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Manage supporters for ${targetUser.name}`}
        className="w-full max-w-[520px] max-h-[90vh] overflow-y-auto rounded-[16px] border border-[#E2E8F0] bg-white p-6"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F1F5F9] text-[#0F172A]">
              <Users size={18} />
            </div>
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Manage supporters
              </h2>
              <p className="text-[12px] text-[#6B7280]">
                Instant supporter connections for {targetUser.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close manage supporters modal"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#4B5563]">
            <BadgeCheck size={14} className="text-[#0F172A]" />
            <span>Changes apply immediately without pending approval</span>
          </span>
          <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A] tabular-nums">
            {supporterIds.length} connected
          </span>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search members by name or role..."
          className="mt-3 h-[38px] w-full rounded-[10px] border border-[#E2E8F0] px-3 text-[13px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
        />

        <div className="mt-3 max-h-[300px] space-y-1.5 overflow-y-auto rounded-[12px] border border-[#E2E8F0] p-2">
          {loading ? (
            <p className="py-8 text-center text-[12.5px] text-[#6B7280]">
              Loading supporter connections...
            </p>
          ) : candidates.length === 0 ? (
            <p className="py-8 text-center text-[12.5px] text-[#6B7280]">
              No matching users found.
            </p>
          ) : (
            candidates.map((person) => {
              const connected = connectedSet.has(person.id);
              const busy = busyId === person.id;
              return (
                <div
                  key={person.id}
                  className="flex items-center justify-between gap-2 rounded-[9px] px-2.5 py-2 hover:bg-[#F8FAFC]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#CBD5E1] text-[11px] font-semibold text-[#0F172A]">
                      {person.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-[#1F2937]">
                        {person.name}
                      </div>
                      {person.role && (
                        <div className="truncate text-[11px] text-[#6B7280]">
                          {person.role}
                        </div>
                      )}
                    </div>
                  </div>

                  {connected ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusyId(person.id);
                        try {
                          await onRemoveSupporter(targetUser.id, person.id);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="inline-flex h-[30px] shrink-0 items-center gap-1 rounded-[8px] bg-[#F1F5F9] px-3 text-[11.5px] font-semibold text-[#0F172A] hover:bg-[#FEE2E2] hover:text-[#DC2626] disabled:opacity-60 cursor-pointer"
                    >
                      <UserMinus size={12} />
                      <span>{busy ? 'Removing...' : 'Remove'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusyId(person.id);
                        try {
                          await onAddSupporter(targetUser.id, person.id);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="inline-flex h-[30px] shrink-0 items-center gap-1 rounded-[8px] bg-[#0F172A] px-3 text-[11.5px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
                    >
                      <UserPlus size={12} />
                      <span>{busy ? 'Adding...' : 'Add'}</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

