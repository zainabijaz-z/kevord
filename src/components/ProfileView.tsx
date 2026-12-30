import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Gem,
  IdCard,
  ImagePlus,
  Link2,
  MapPin,
  MessageCircle,
  Pencil,
  Play,
  Plus,
  Repeat2,
  Send,
  ThumbsUp,
  Trash2,
  User,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  CertificateItem,
  EducationItem,
  ExperienceItem,
  FeedPost,
  PortfolioLinkItem,
  ProfileBadge,
  ProjectItem,
  SkillItem,
  SupporterRelationshipStatus,
  UserProfile,
} from '../types';
import {formatCompactCount} from '../utils/formatCount';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {
  formatExperiencePeriod,
  getExperienceDurationLabel,
  isExperienceCurrent,
} from '../utils/experience';
import {
  PROFILE_BADGE_META,
  PROFILE_BADGE_OPTIONS,
  getPassportType,
  getStatusCircleMeta,
  hasActivePassport,
  hasGoldenPassport,
  hasSilverPassport,
  resolveProfileBadge,
} from '../utils/profileBadge';
import {
  AccountBadges,
  type AccountBadgeEditorConfig,
} from './AccountBadge';
import {
  CertificateModal,
  CertificatePickerModal,
} from './CertificateModal';
import {
  ExperienceModal,
  ExperiencePickerModal,
} from './ExperienceModal';
import {
  EducationModal,
  EducationPickerModal,
  PortfolioModal,
  PortfolioPickerModal,
  ProjectModal,
  ProjectPickerModal,
  SkillsModal,
} from './ProfileSectionModals';
import {ImageCropModal} from './ImageCropModal';
import {ImageLightbox} from './ImageLightbox';
import {ProfilePhotoModal} from './ProfilePhotoModal';
import {uploadMediaFile} from '../services/storageService';

interface ProfileViewProps {
  profile: UserProfile;
  isOwnProfile?: boolean;
  currentUserIsOwner?: boolean;
  currentUserIsActualOwner?: boolean;
  currentUserIsAdmin?: boolean;
  onBack?: () => void;
  isSupporter?: boolean;
  supporterStatus?: SupporterRelationshipStatus;
  onToggleSupporter?: () => void;
  onRespondSupporter?: (action: 'accept' | 'decline') => void;
  onOpenVentChat?: () => void;
  onEditProfile: () => void;
  onEditIntro?: () => void;
  onUpdateBanner?: (bannerUrl: string) => Promise<void> | void;
  onUpdateAvatar?: (avatarUrl: string) => Promise<void> | void;
  onUpdateAbout?: (about: string) => Promise<void> | void;
  onUpdateBadge?: (badge: ProfileBadge) => Promise<void> | void;
  onSaveExperienceList?: (
    nextExperience: ExperienceItem[],
    toastMessage: string
  ) => Promise<void> | void;
  onSaveCertificateList?: (
    nextCertificates: CertificateItem[],
    addedSkillNames: string[],
    toastMessage: string
  ) => Promise<void> | void;
  onSaveProjectList?: (
    nextProjects: ProjectItem[],
    addedSkillNames: string[],
    toastMessage: string
  ) => Promise<void> | void;
  onSaveSkillsList?: (
    nextSkills: SkillItem[],
    toastMessage: string
  ) => Promise<void> | void;
  onSaveEducationList?: (
    nextEducation: EducationItem[],
    toastMessage: string
  ) => Promise<void> | void;
  onSavePortfolioList?: (
    nextLinks: PortfolioLinkItem[],
    toastMessage: string
  ) => Promise<void> | void;
  onVerifyPassport: () => void;
  onDeleteUser?: (userId: string) => Promise<void> | void;
  deletingUser?: boolean;
  onAdminUpdateBadges?: (
    userId: string,
    badges: {
      isOwner?: boolean;
      isManager?: boolean;
      isAdmin?: boolean;
      isInstructor?: boolean;
      isVerified?: boolean;
      passportType?: 'talent' | 'employer' | 'both' | null;
      hasSilverPassport?: boolean;
      hasGoldenPassport?: boolean;
    }
  ) => Promise<void> | void;
  updatingBadges?: boolean;
  onAdminManageSupporters?: (user: {
    id: string;
    name: string;
    initials: string;
    role?: string;
  }) => void;
  initialSection?: 'overview' | 'portfolio' | 'activity';
  recentPosts?: FeedPost[];
  allPosts?: FeedPost[];
  onAddExperience?: () => void;
  onEditExperience?: () => void;
  onCreatePost?: () => void;
  onOpenPost?: (postId: string) => void;
  onToggleLike?: (postId: string) => void;
  onToggleRepost?: (postId: string) => void;
  onShareToVent?: (post: FeedPost) => void;
}

function getOrgInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'AX';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  isOwnProfile = true,
  currentUserIsOwner = false,
  currentUserIsActualOwner,
  currentUserIsAdmin = false,
  onBack,
  isSupporter = false,
  supporterStatus,
  onToggleSupporter,
  onRespondSupporter,
  onOpenVentChat,
  onEditProfile,
  onEditIntro,
  onUpdateBanner,
  onUpdateAvatar,
  onUpdateAbout,
  onUpdateBadge,
  onSaveExperienceList,
  onSaveCertificateList,
  onSaveProjectList,
  onSaveSkillsList,
  onSaveEducationList,
  onSavePortfolioList,
  onVerifyPassport,
  onDeleteUser,
  deletingUser = false,
  onAdminUpdateBadges,
  updatingBadges = false,
  onAdminManageSupporters,
  initialSection,
  recentPosts = [],
  allPosts = [],
  onAddExperience,
  onEditExperience,
  onCreatePost,
  onOpenPost,
  onToggleLike,
  onToggleRepost,
  onShareToVent,
}) => {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [bannerMenuOpen, setBannerMenuOpen] = useState(false);
  const [bannerCropFile, setBannerCropFile] = useState<File | null>(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [editAboutOpen, setEditAboutOpen] = useState(false);
  const [aboutDraft, setAboutDraft] = useState('');
  const [savingAbout, setSavingAbout] = useState(false);
  const [aboutError, setAboutError] = useState('');
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const [aboutOverflowing, setAboutOverflowing] = useState(false);
  const aboutTextRef = useRef<HTMLParagraphElement>(null);
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [editingExpItem, setEditingExpItem] = useState<ExperienceItem | null>(
    null
  );
  const [expPickerOpen, setExpPickerOpen] = useState(false);
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [editingCertItem, setEditingCertItem] =
    useState<CertificateItem | null>(null);
  const [certPickerOpen, setCertPickerOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProjectItem, setEditingProjectItem] =
    useState<ProjectItem | null>(null);
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [eduModalOpen, setEduModalOpen] = useState(false);
  const [editingEduItem, setEditingEduItem] = useState<EducationItem | null>(
    null
  );
  const [eduPickerOpen, setEduPickerOpen] = useState(false);
  const [skillsModalOpen, setSkillsModalOpen] = useState(false);
  const [skillsModalMode, setSkillsModalMode] = useState<'add' | 'edit'>('add');
  const [portfolioModalOpen, setPortfolioModalOpen] = useState(false);
  const [editingPortfolioItem, setEditingPortfolioItem] =
    useState<PortfolioLinkItem | null>(null);
  const [portfolioPickerOpen, setPortfolioPickerOpen] = useState(false);
  const [activePortfolioLogoMenuId, setActivePortfolioLogoMenuId] = useState<
    string | null
  >(null);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [savingStatusBadge, setSavingStatusBadge] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const [expandedSectionPage, setExpandedSectionPage] = useState<
    'experience' | 'certificates' | 'projects' | 'skills' | 'education' | null
  >(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const bannerMenuRef = useRef<HTMLDivElement>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
    caption: string;
  } | null>(null);
  const [expandedExpIds, setExpandedExpIds] = useState<Set<string>>(new Set());
  const [expandedExpSkillIds, setExpandedExpSkillIds] = useState<Set<string>>(
    new Set()
  );
  const [activityTab, setActivityTab] = useState<
    'posts' | 'comments' | 'images' | 'videos'
  >('posts');
  const [activityShowAll, setActivityShowAll] = useState(false);
  const activityScrollRef = useRef<HTMLDivElement>(null);
  const portfolioSectionRef = useRef<HTMLElement>(null);
  const activitySectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (initialSection === 'portfolio') {
      portfolioSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    } else if (initialSection === 'activity') {
      activitySectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  }, [initialSection]);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const deletePopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setConfirmDeleteOpen(false);
    setExpandedSectionPage(null);
    setActivePortfolioLogoMenuId(null);
    setStatusMenuOpen(false);
    setPhotoModalOpen(false);
    setAboutExpanded(false);
  }, [profile.id]);

  useEffect(() => {
    const el = aboutTextRef.current;
    if (!el || !profile.about) {
      setAboutOverflowing(false);
      return;
    }
    const checkOverflow = () => {
      if (!aboutTextRef.current || aboutExpanded) return;
      setAboutOverflowing(
        aboutTextRef.current.scrollHeight > aboutTextRef.current.clientHeight + 2
      );
    };
    checkOverflow();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(checkOverflow)
        : null;
    ro?.observe(el);
    window.addEventListener('resize', checkOverflow);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', checkOverflow);
    };
  }, [profile.about, aboutExpanded]);

  useEffect(() => {
    if (!statusMenuOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (
        statusMenuRef.current &&
        !statusMenuRef.current.contains(event.target as Node)
      ) {
        setStatusMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStatusMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [statusMenuOpen]);

  useEffect(() => {
    if (!activePortfolioLogoMenuId) return;
    const handleOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-portfolio-logo-menu]')) return;
      setActivePortfolioLogoMenuId(null);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActivePortfolioLogoMenuId(null);
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [activePortfolioLogoMenuId]);

  useEffect(() => {
    if (!confirmDeleteOpen) return;
    const handleOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        deleteTriggerRef.current?.contains(target) ||
        deletePopoverRef.current?.contains(target)
      ) {
        return;
      }
      setConfirmDeleteOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirmDeleteOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [confirmDeleteOpen]);

  useEffect(() => {
    if (!bannerMenuOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (
        bannerMenuRef.current &&
        !bannerMenuRef.current.contains(event.target as Node)
      ) {
        setBannerMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setBannerMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [bannerMenuOpen]);

  const commitBannerUpload = async (file: File) => {
    if (!onUpdateBanner) return;
    setUploadingBanner(true);
    try {
      const uploadedUrl = await uploadMediaFile(file, 'banners');
      await onUpdateBanner(uploadedUrl);
    } finally {
      setUploadingBanner(false);
      setBannerCropFile(null);
    }
  };

  const handleBannerFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setBannerMenuOpen(false);
    if (!file) return;
    if (file.type === 'image/gif') {
      void commitBannerUpload(file);
      return;
    }
    setBannerCropFile(file);
  };

  const effectiveSupporterStatus: SupporterRelationshipStatus =
    supporterStatus ?? (isSupporter ? 'accepted' : 'none');
  const isVerified = hasActivePassport(profile);
  const hasSilver = hasSilverPassport(profile);
  const hasGolden = hasGoldenPassport(profile);
  const passportType = getPassportType(profile);
  const gatedBadge = resolveProfileBadge(profile.badge, isVerified);
  const badgeMeta = getStatusCircleMeta(gatedBadge, profile.isOnline);
  const supporterLabel = (() => {
    if (
      typeof profile.supportersCount === 'number' &&
      Number.isFinite(profile.supportersCount)
    ) {
      const count = Math.max(0, Math.floor(profile.supportersCount));
      return `${formatCompactCount(count)} ${
        count === 1 ? 'supporter' : 'supporters'
      }`;
    }
    const raw = profile.connectionsLabel
      .replace(/connections|peers/i, 'supporters')
      .trim();
    const match = raw.match(/^([\d,]+)(\+?)\s*(.*)$/);
    if (match) {
      const parsed = Number(match[1].replace(/,/g, ''));
      if (Number.isFinite(parsed)) {
        const suffix = match[3] || (parsed === 1 ? 'supporter' : 'supporters');
        return `${formatCompactCount(parsed)}${match[2]} ${suffix}`.trim();
      }
    }
    return raw;
  })();
  const projects = profile.projects ?? [];
  const educationList = profile.education ?? [];

  const openExpandedSection = (
    section: 'experience' | 'certificates' | 'projects' | 'skills' | 'education'
  ) => {
    setExpandedSectionPage(section);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const openAddExperience = () => {
    if (onSaveExperienceList) {
      setEditingExpItem(null);
      setExpModalOpen(true);
    } else if (onAddExperience) {
      onAddExperience();
    } else {
      onEditProfile();
    }
  };

  const openEditExperience = () => {
    if (onSaveExperienceList) {
      if (profile.experience.length === 1) {
        setEditingExpItem(profile.experience[0]);
        setExpModalOpen(true);
      } else {
        setExpPickerOpen(true);
      }
    } else if (onEditExperience) {
      onEditExperience();
    } else {
      onEditProfile();
    }
  };

  const openAddCertificate = () => {
    if (onSaveCertificateList) {
      setEditingCertItem(null);
      setCertModalOpen(true);
    } else {
      onEditProfile();
    }
  };

  const openEditCertificate = () => {
    if (onSaveCertificateList) {
      if (profile.certificates.length === 1) {
        setEditingCertItem(profile.certificates[0]);
        setCertModalOpen(true);
      } else {
        setCertPickerOpen(true);
      }
    } else {
      onEditProfile();
    }
  };

  const openAddProject = () => {
    if (onSaveProjectList) {
      setEditingProjectItem(null);
      setProjectModalOpen(true);
    } else {
      onEditProfile();
    }
  };

  const openEditProject = () => {
    if (onSaveProjectList) {
      if (projects.length === 1) {
        setEditingProjectItem(projects[0]);
        setProjectModalOpen(true);
      } else {
        setProjectPickerOpen(true);
      }
    } else {
      onEditProfile();
    }
  };

  const openAddSkills = () => {
    if (onSaveSkillsList) {
      setSkillsModalMode('add');
      setSkillsModalOpen(true);
    } else {
      onEditProfile();
    }
  };

  const openEditSkills = () => {
    if (onSaveSkillsList) {
      setSkillsModalMode('edit');
      setSkillsModalOpen(true);
    } else {
      onEditProfile();
    }
  };

  const openAddEducation = () => {
    if (onSaveEducationList) {
      setEditingEduItem(null);
      setEduModalOpen(true);
    } else {
      onEditProfile();
    }
  };

  const openEditEducation = () => {
    if (onSaveEducationList) {
      if (educationList.length === 1) {
        setEditingEduItem(educationList[0]);
        setEduModalOpen(true);
      } else {
        setEduPickerOpen(true);
      }
    } else {
      onEditProfile();
    }
  };

  const renderExperienceRow = (exp: ExperienceItem) => {
    const isCurrent = isExperienceCurrent(exp);
    const periodText = formatExperiencePeriod(exp);
    const durationLabel = getExperienceDurationLabel(exp);
    const logoUrl = getSafeImageUrl(exp.companyLogoUrl);
    const desc = exp.description?.trim() ?? '';
    const isDescExpanded = expandedExpIds.has(exp.id);
    const shouldClampDesc = desc.length > 165;
    const skillsList = (exp.skills ?? []).filter(Boolean);
    const isSkillsExpanded = expandedExpSkillIds.has(exp.id);
    const visibleSkills = isSkillsExpanded
      ? skillsList
      : skillsList.slice(0, 2);
    const hiddenSkillsCount = skillsList.length - visibleSkills.length;

    return (
      <div
        key={exp.id}
        className="flex items-start gap-3.5 py-4 first:pt-2.5 last:pb-1"
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] font-display text-[13px] font-bold text-[#0F172A]">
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

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <h4 className="text-[15px] font-semibold leading-snug text-[#0F172A]">
                {exp.role}
              </h4>
              <p className="mt-0.5 text-[13.5px] font-normal text-[#1E293B]">
                {exp.company}
                {exp.employmentType ? ` · ${exp.employmentType}` : ''}
              </p>
            </div>
            {isCurrent && (
              <span className="shrink-0 rounded-md bg-[#E2E8F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]">
                Present
              </span>
            )}
          </div>

          {(periodText || durationLabel) && (
            <p className="mt-0.5 text-[12.5px] text-[#64748B] tabular-nums">
              {periodText}
              {periodText && durationLabel
                ? ` · ${durationLabel}`
                : durationLabel || ''}
            </p>
          )}

          {(exp.location || exp.locationType) && (
            <p className="mt-0.5 text-[12.5px] text-[#64748B]">
              {[exp.location, exp.locationType].filter(Boolean).join(' · ')}
            </p>
          )}

          {desc && (
            <p className="mt-2.5 whitespace-pre-line text-[13.5px] leading-[1.5] text-[#334155]">
              {shouldClampDesc && !isDescExpanded ? (
                <>
                  {desc.slice(0, 165).trimEnd()}…{' '}
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedExpIds((prev) => {
                        const next = new Set(prev);
                        next.add(exp.id);
                        return next;
                      })
                    }
                    className="font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    more
                  </button>
                </>
              ) : (
                <>
                  {desc}
                  {shouldClampDesc && (
                    <>
                      {' '}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedExpIds((prev) => {
                            const next = new Set(prev);
                            next.delete(exp.id);
                            return next;
                          })
                        }
                        className="font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        less
                      </button>
                    </>
                  )}
                </>
              )}
            </p>
          )}

          {skillsList.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (skillsList.length <= 2) return;
                setExpandedExpSkillIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(exp.id)) next.delete(exp.id);
                  else next.add(exp.id);
                  return next;
                });
              }}
              className={`mt-2.5 flex items-center gap-1.5 text-left text-[12.5px] font-semibold text-[#0F172A] ${
                skillsList.length > 2
                  ? 'hover:text-[#2563EB] cursor-pointer'
                  : 'cursor-default'
              }`}
            >
              <Gem size={13} className="shrink-0 text-[#475569]" />
              <span>
                {visibleSkills.join(', ')}
                {hiddenSkillsCount > 0
                  ? ` and +${hiddenSkillsCount} skill${hiddenSkillsCount === 1 ? '' : 's'}`
                  : ''}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderCertificateRow = (cert: CertificateItem) => {
    const certLogoUrl = getSafeImageUrl(cert.issuerLogoUrl);
    const hasSafeCredUrl =
      typeof cert.credentialUrl === 'string' &&
      /^https?:\/\/.+/i.test(cert.credentialUrl.trim());
    const expLabel = cert.expirationYear
      ? `Expires ${[cert.expirationMonth?.slice(0, 3), cert.expirationYear]
          .filter(Boolean)
          .join(' ')}`
      : '';
    const certSkills = (cert.skills ?? []).filter(Boolean);
    const certMedia = cert.media ?? [];

    return (
      <div
        key={cert.id}
        className="flex items-start gap-3.5 py-4 first:pt-2.5 last:pb-1"
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] font-display text-[13px] font-bold text-[#0F172A]">
          {certLogoUrl ? (
            <img
              src={certLogoUrl}
              alt={`${cert.issuer} logo`}
              className="h-full w-full object-contain p-0.5"
            />
          ) : (
            getOrgInitials(cert.issuer)
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="min-w-0">
            <h4 className="text-[15px] font-semibold leading-snug text-[#0F172A]">
              {cert.title}
            </h4>
            <p className="mt-0.5 text-[13.5px] text-[#1E293B]">
              {cert.issuer}
            </p>
          </div>

          <p className="mt-0.5 text-[12.5px] text-[#64748B] tabular-nums">
            {cert.date ? `Issued ${cert.date}` : ''}
            {cert.date && expLabel ? ` · ${expLabel}` : expLabel}
          </p>

          {cert.credentialId && (
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Credential ID {cert.credentialId}
            </p>
          )}

          {hasSafeCredUrl && (
            <a
              href={cert.credentialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex h-[30px] items-center gap-1.5 rounded-full border border-[#64748B] bg-white px-3 text-[12px] font-semibold text-[#334155] transition-colors hover:border-[#0F172A] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <span>Show credential</span>
              <ExternalLink size={12} />
            </a>
          )}

          {certSkills.length > 0 && (
            <p className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0F172A]">
              <Gem size={13} className="shrink-0 text-[#475569]" />
              <span>{certSkills.join(', ')}</span>
            </p>
          )}

          {certMedia.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {certMedia.map((m) => {
                const safeImg =
                  m.type === 'image' ? getSafeImageUrl(m.url) : undefined;
                const isSafeLink = /^https?:\/\/.+/i.test(m.url);
                if (safeImg) {
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setLightboxImage({
                          src: safeImg,
                          alt: m.title,
                          caption: m.title,
                        })
                      }
                      className="group flex items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-1 pr-2.5 text-left transition-colors hover:border-[#CBD5E1] cursor-pointer"
                    >
                      <img
                        src={safeImg}
                        alt={m.title}
                        className="h-9 w-12 rounded-[5px] object-cover"
                      />
                      <span className="max-w-[140px] truncate text-[12px] font-medium text-[#334155] group-hover:text-[#0F172A]">
                        {m.title}
                      </span>
                    </button>
                  );
                }
                if (isSafeLink) {
                  return (
                    <a
                      key={m.id}
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[12px] font-medium text-[#0F172A] hover:border-[#CBD5E1]"
                    >
                      {m.type === 'link' ? (
                        <Link2 size={13} className="text-[#475569]" />
                      ) : (
                        <FileText size={13} className="text-[#475569]" />
                      )}
                      <span className="max-w-[160px] truncate">{m.title}</span>
                    </a>
                  );
                }
                return null;
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderProjectCard = (project: ProjectItem) => {
    const projectMedia = project.media ?? [];
    return (
      <div
        key={project.id}
        className="flex flex-col justify-between rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-display text-[14px] font-semibold leading-snug text-[#0F172A]">
              {project.title}
            </h4>
            {project.period && (
              <span className="shrink-0 text-[11px] font-medium text-[#6B7280] tabular-nums">
                {project.period}
              </span>
            )}
          </div>
          {project.summary && (
            <p className="mt-1.5 whitespace-pre-line text-[12.5px] leading-[1.5] text-[#475569]">
              {project.summary}
            </p>
          )}
          {projectMedia.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {projectMedia.map((m) => {
                const safeImg =
                  m.type === 'image' ? getSafeImageUrl(m.url) : undefined;
                const isSafeLink = /^https?:\/\/.+/i.test(m.url);
                if (safeImg) {
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setLightboxImage({
                          src: safeImg,
                          alt: m.title,
                          caption: m.title,
                        })
                      }
                      className="group flex items-center gap-2 rounded-[8px] border border-[#E2E8F0] bg-white p-1 pr-2.5 text-left transition-colors hover:border-[#CBD5E1] cursor-pointer"
                    >
                      <img
                        src={safeImg}
                        alt={m.title}
                        className="h-9 w-12 rounded-[5px] object-cover"
                      />
                      <span className="max-w-[140px] truncate text-[12px] font-medium text-[#334155] group-hover:text-[#0F172A]">
                        {m.title}
                      </span>
                    </button>
                  );
                }
                if (isSafeLink) {
                  return (
                    <a
                      key={m.id}
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#0F172A] hover:border-[#CBD5E1]"
                    >
                      {m.type === 'link' ? (
                        <Link2 size={13} className="text-[#475569]" />
                      ) : (
                        <FileText size={13} className="text-[#475569]" />
                      )}
                      <span className="max-w-[160px] truncate">{m.title}</span>
                    </a>
                  );
                }
                return null;
              })}
            </div>
          )}
        </div>
        {project.stack.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {project.stack.map((tech) => (
              <span
                key={tech}
                className="rounded-full bg-white border border-[#E2E8F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A]"
              >
                {tech}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderSkillChip = (skill: SkillItem) => (
    <span
      key={skill.name}
      title={
        skill.learnedVerified
          ? `Learned Verified${skill.verifiedBy ? ` by ${skill.verifiedBy}` : ''}`
          : undefined
      }
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium whitespace-nowrap ${
        skill.learnedVerified
          ? 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
          : 'bg-[#F1F5F9] text-[#0F172A]'
      }`}
    >
      <span>{skill.name}</span>
      {skill.learnedVerified && (
        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#15803D]">
          <BadgeCheck size={11} />
          <span>Learned Verified</span>
        </span>
      )}
    </span>
  );

  const renderEducationRow = (edu: EducationItem) => {
    const schoolLogoUrl = getSafeImageUrl(edu.schoolLogoUrl);
    const degreeLine = [edu.degree, edu.fieldOfStudy]
      .map((s) => s?.trim())
      .filter(Boolean)
      .join(', ');
    return (
      <div
        key={edu.id}
        className="flex items-start gap-3.5 py-4 first:pt-2.5 last:pb-1"
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] font-display text-[13px] font-bold text-[#0F172A]">
          {schoolLogoUrl ? (
            <img
              src={schoolLogoUrl}
              alt={`${edu.institution} logo`}
              className="h-full w-full object-contain p-0.5"
            />
          ) : (
            getOrgInitials(edu.institution)
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-[15px] font-semibold leading-snug text-[#0F172A]">
            {edu.institution}
          </h4>
          {degreeLine && (
            <p className="mt-0.5 text-[13.5px] text-[#1E293B]">{degreeLine}</p>
          )}
          {edu.period && (
            <p className="mt-0.5 text-[12.5px] text-[#64748B] tabular-nums">
              {edu.period}
            </p>
          )}
        </div>
      </div>
    );
  };

  const hasActualOwnerBadge = Boolean(currentUserIsActualOwner);
  const badgeEditorConfig: AccountBadgeEditorConfig | undefined =
    onAdminUpdateBadges &&
    profile.id &&
    ((isOwnProfile && (currentUserIsOwner || hasActualOwnerBadge)) ||
      (!isOwnProfile &&
        (hasActualOwnerBadge ||
          ((currentUserIsOwner || currentUserIsAdmin) && !profile.isOwner))))
      ? {
          canEditOwner: hasActualOwnerBadge,
          canEditManager: currentUserIsOwner,
          canEditAdmin: currentUserIsOwner,
          canEditInstructor: currentUserIsOwner,
          canEditVerified:
            hasActualOwnerBadge ||
            ((currentUserIsOwner || currentUserIsAdmin) && !profile.isOwner),
          disableOwnerRemoval: Boolean(isOwnProfile && profile.isOwner),
          disableManagerRemoval: Boolean(
            isOwnProfile && !hasActualOwnerBadge && profile.isManager
          ),
          loading: updatingBadges,
          onToggleBadge: (badge) => {
            if (badge === 'owner') {
              return onAdminUpdateBadges(profile.id!, {
                isOwner: !profile.isOwner,
              });
            }
            if (badge === 'manager') {
              return onAdminUpdateBadges(profile.id!, {
                isManager: !profile.isManager,
              });
            }
            if (badge === 'admin') {
              return onAdminUpdateBadges(profile.id!, {
                isAdmin: !profile.isAdmin,
              });
            }
            if (badge === 'instructor') {
              return onAdminUpdateBadges(profile.id!, {
                isInstructor: !profile.isInstructor,
              });
            }
            if (badge === 'employer') {
              return onAdminUpdateBadges(profile.id!, {
                hasGoldenPassport: !hasGolden,
              });
            }
            if (badge === 'talent') {
              return onAdminUpdateBadges(profile.id!, {
                hasSilverPassport: !hasSilver,
              });
            }
            return onAdminUpdateBadges(profile.id!, {
              hasSilverPassport: !hasSilver,
            });
          },
        }
      : undefined;

  const sharedModals = (
    <>
      <ImageLightbox
        src={lightboxImage?.src}
        alt={lightboxImage?.alt ?? ''}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />

      <ProfilePhotoModal
        open={photoModalOpen && isOwnProfile}
        profile={profile}
        onClose={() => setPhotoModalOpen(false)}
        onUpdateAvatar={onUpdateAvatar}
        onUpdateBadge={onUpdateBadge}
      />

      <ImageCropModal
        file={bannerCropFile}
        shape="rect"
        aspect={4}
        maxOutputWidth={1584}
        maxOutputHeight={396}
        title="Adjust profile banner"
        subtitle="Recommended dimensions: 1584 × 396 px (aspect ratio 4:1)."
        saving={uploadingBanner}
        onCancel={() => setBannerCropFile(null)}
        onConfirm={(croppedFile) => commitBannerUpload(croppedFile)}
      />

      {editAboutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[1px]"
          onClick={() => {
            if (!savingAbout) setEditAboutOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit introduction"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-[600px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
            style={{boxShadow: 'var(--shadow-passport)'}}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
              <h2 className="font-display text-[20px] font-semibold text-[#0F172A]">
                Edit introduction
              </h2>
              <button
                type="button"
                disabled={savingAbout}
                onClick={() => setEditAboutOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!onUpdateAbout) return;
                setSavingAbout(true);
                setAboutError('');
                void Promise.resolve(onUpdateAbout(aboutDraft.trim()))
                  .then(() => {
                    setEditAboutOpen(false);
                  })
                  .catch((err) => {
                    setAboutError(
                      err instanceof Error
                        ? err.message
                        : 'Unable to save introduction.'
                    );
                  })
                  .finally(() => {
                    setSavingAbout(false);
                  });
              }}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="space-y-2 px-6 py-5">
                <label
                  htmlFor="profile-about-editor"
                  className="block text-[13px] font-medium text-[#334155]"
                >
                  You can write about your years of experience, industry, or skills.
                </label>
                <textarea
                  id="profile-about-editor"
                  value={aboutDraft}
                  onChange={(e) => setAboutDraft(e.target.value)}
                  rows={7}
                  maxLength={2600}
                  autoFocus
                  placeholder="Share a short introduction about yourself..."
                  className="w-full resize-y rounded-[8px] border border-[#64748B] bg-white px-3.5 py-2.5 text-[14px] leading-relaxed text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                />
                <div className="flex items-center justify-between text-[12px] text-[#64748B]">
                  <span>{aboutError ? '' : 'Keep it concise and clear.'}</span>
                  <span className="tabular-nums">{aboutDraft.length}/2,600</span>
                </div>
                {aboutError && (
                  <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] font-medium text-[#B91C1C]">
                    {aboutError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
                <button
                  type="submit"
                  disabled={savingAbout}
                  className="inline-flex h-[36px] min-w-[78px] items-center justify-center rounded-full bg-[#0A66C2] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#004182] disabled:opacity-60 cursor-pointer"
                >
                  {savingAbout ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {onSaveExperienceList && (
        <>
          <ExperienceModal
            open={expModalOpen}
            initialItem={editingExpItem}
            existingExperience={profile.experience}
            onClose={() => {
              setExpModalOpen(false);
              setEditingExpItem(null);
            }}
            onSave={onSaveExperienceList}
          />
          <ExperiencePickerModal
            open={expPickerOpen}
            items={profile.experience}
            onClose={() => setExpPickerOpen(false)}
            onSelect={(item) => {
              setEditingExpItem(item);
              setExpModalOpen(true);
            }}
            onAddNew={() => {
              setEditingExpItem(null);
              setExpModalOpen(true);
            }}
          />
        </>
      )}

      {onSaveCertificateList && (
        <>
          <CertificateModal
            open={certModalOpen}
            initialItem={editingCertItem}
            existingCertificates={profile.certificates}
            onClose={() => {
              setCertModalOpen(false);
              setEditingCertItem(null);
            }}
            onSave={onSaveCertificateList}
          />
          <CertificatePickerModal
            open={certPickerOpen}
            items={profile.certificates}
            onClose={() => setCertPickerOpen(false)}
            onSelect={(item) => {
              setEditingCertItem(item);
              setCertModalOpen(true);
            }}
            onAddNew={() => {
              setEditingCertItem(null);
              setCertModalOpen(true);
            }}
          />
        </>
      )}

      {onSaveProjectList && (
        <>
          <ProjectModal
            open={projectModalOpen}
            initialItem={editingProjectItem}
            existingProjects={projects}
            onClose={() => {
              setProjectModalOpen(false);
              setEditingProjectItem(null);
            }}
            onSave={onSaveProjectList}
          />
          <ProjectPickerModal
            open={projectPickerOpen}
            items={projects}
            onClose={() => setProjectPickerOpen(false)}
            onSelect={(item) => {
              setEditingProjectItem(item);
              setProjectModalOpen(true);
            }}
            onAddNew={() => {
              setEditingProjectItem(null);
              setProjectModalOpen(true);
            }}
          />
        </>
      )}

      {onSaveEducationList && (
        <>
          <EducationModal
            open={eduModalOpen}
            initialItem={editingEduItem}
            existingEducation={educationList}
            onClose={() => {
              setEduModalOpen(false);
              setEditingEduItem(null);
            }}
            onSave={onSaveEducationList}
          />
          <EducationPickerModal
            open={eduPickerOpen}
            items={educationList}
            onClose={() => setEduPickerOpen(false)}
            onSelect={(item) => {
              setEditingEduItem(item);
              setEduModalOpen(true);
            }}
            onAddNew={() => {
              setEditingEduItem(null);
              setEduModalOpen(true);
            }}
          />
        </>
      )}

      {onSaveSkillsList && (
        <SkillsModal
          open={skillsModalOpen}
          mode={skillsModalMode}
          existingSkills={profile.skills}
          onClose={() => setSkillsModalOpen(false)}
          onSave={onSaveSkillsList}
        />
      )}

      {onSavePortfolioList && (
        <>
          <PortfolioModal
            open={portfolioModalOpen}
            initialItem={editingPortfolioItem}
            existingLinks={profile.portfolioLinks ?? []}
            onClose={() => {
              setPortfolioModalOpen(false);
              setEditingPortfolioItem(null);
            }}
            onSave={onSavePortfolioList}
          />
          <PortfolioPickerModal
            open={portfolioPickerOpen}
            items={profile.portfolioLinks ?? []}
            onClose={() => setPortfolioPickerOpen(false)}
            onSelect={(item) => {
              setEditingPortfolioItem(item);
              setPortfolioModalOpen(true);
            }}
            onAddNew={() => {
              setEditingPortfolioItem(null);
              setPortfolioModalOpen(true);
            }}
          />
        </>
      )}
    </>
  );

  if (expandedSectionPage) {
    const meta = {
      experience: {
        title: 'Experience',
        count: profile.experience.length,
        onAdd: openAddExperience,
        onEdit: openEditExperience,
        addLabel: 'Add experience',
        editLabel: 'Edit experience',
      },
      certificates: {
        title: 'Certificates',
        count: profile.certificates.length,
        onAdd: openAddCertificate,
        onEdit: openEditCertificate,
        addLabel: 'Add certification',
        editLabel: 'Edit certifications',
      },
      projects: {
        title: 'Projects',
        count: projects.length,
        onAdd: openAddProject,
        onEdit: openEditProject,
        addLabel: 'Add project',
        editLabel: 'Edit projects',
      },
      skills: {
        title: 'Skills',
        count: profile.skills.length,
        onAdd: openAddSkills,
        onEdit: openEditSkills,
        addLabel: 'Add skill',
        editLabel: 'Edit skills',
      },
      education: {
        title: 'Education',
        count: educationList.length,
        onAdd: openAddEducation,
        onEdit: openEditEducation,
        addLabel: 'Add education',
        editLabel: 'Edit education',
      },
    }[expandedSectionPage];

    return (
      <div className="w-full space-y-4">
        <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setExpandedSectionPage(null)}
                aria-label="Back to profile"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
              >
                <ArrowLeft size={17} />
              </button>
              <h2 className="truncate font-display text-[20px] font-semibold text-[#0F172A]">
                {meta.title}
              </h2>
            </div>
            {isOwnProfile && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={meta.onAdd}
                  aria-label={meta.addLabel}
                  title={meta.addLabel}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                >
                  <Plus size={20} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  onClick={meta.onEdit}
                  aria-label={meta.editLabel}
                  title={meta.editLabel}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                >
                  <Pencil size={16} strokeWidth={2} />
                </button>
              </div>
            )}
          </div>

          <div className="mt-3">
            {expandedSectionPage === 'experience' &&
              (profile.experience.length === 0 ? (
                <p className="py-6 text-center text-[13.5px] text-[#64748B]">
                  No experience added yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {profile.experience.map(renderExperienceRow)}
                </div>
              ))}

            {expandedSectionPage === 'certificates' &&
              (profile.certificates.length === 0 ? (
                <p className="py-6 text-center text-[13.5px] text-[#64748B]">
                  No certificates added yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {profile.certificates.map(renderCertificateRow)}
                </div>
              ))}

            {expandedSectionPage === 'projects' &&
              (projects.length === 0 ? (
                <p className="py-6 text-center text-[13.5px] text-[#64748B]">
                  No projects added yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 pt-2 md:grid-cols-2">
                  {projects.map(renderProjectCard)}
                </div>
              ))}

            {expandedSectionPage === 'skills' &&
              (profile.skills.length === 0 ? (
                <p className="py-6 text-center text-[13.5px] text-[#64748B]">
                  No skills added yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 pt-2">
                  {profile.skills.map(renderSkillChip)}
                </div>
              ))}

            {expandedSectionPage === 'education' &&
              (educationList.length === 0 ? (
                <p className="py-6 text-center text-[13.5px] text-[#64748B]">
                  No education details added yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {educationList.map(renderEducationRow)}
                </div>
              ))}
          </div>
        </section>

        {sharedModals}
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      {!isOwnProfile && onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-[36px] items-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 text-[13px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>Back</span>
        </button>
      )}

      {/* Full E-Passport Styled Profile Document */}
      <article
        aria-label="Profile E-Passport"
        className="overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-[#F8FAFC]"
        style={{boxShadow: 'var(--shadow-card)'}}
      >
        {/* Top Banner (Custom Image 4:1 / 1584x396 or Guilloché Security Wave) */}
        <div
          className={`relative w-full border-b border-[#E2E8F0] bg-[#F1F5F9] px-6 pt-4 ${
            profile.bannerUrl ? 'aspect-[4/1] min-h-[112px]' : 'h-[108px]'
          }`}
        >
          <div className="absolute inset-0 overflow-hidden">
            {profile.bannerUrl ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({
                    src: profile.bannerUrl!,
                    alt: `${profile.fullName} banner`,
                    caption: `${profile.fullName} — Banner`,
                  })
                }
                title="View full banner"
                aria-label={`View ${profile.fullName} banner`}
                className="absolute inset-0 h-full w-full cursor-zoom-in"
              >
                <img
                  src={profile.bannerUrl}
                  alt={`${profile.fullName} banner`}
                  decoding="sync"
                  className="h-full w-full object-cover object-center"
                />
              </button>
            ) : (
              <svg
                aria-hidden="true"
                viewBox="0 0 800 120"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-65"
                fill="none"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 38 Q160 12 320 38 T640 38 T800 38"
                  stroke="#CBD5E1"
                  strokeWidth="1.3"
                />
                <path
                  d="M0 60 Q160 34 320 60 T640 60 T800 60"
                  stroke="#CBD5E1"
                  strokeWidth="1.15"
                />
                <path
                  d="M0 82 Q160 56 320 82 T640 82 T800 82"
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
                <circle
                  cx="700"
                  cy="56"
                  r="42"
                  stroke="#CBD5E1"
                  strokeWidth="1.1"
                  strokeDasharray="4 3"
                />
                <circle cx="700" cy="56" r="27" stroke="#CBD5E1" strokeWidth="1" />
              </svg>
            )}
          </div>

          {/* Top-right banner controls */}
          {isOwnProfile ? (
            <div
              ref={bannerMenuRef}
              className="relative z-10 flex items-center justify-end"
            >
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                onChange={handleBannerFilePick}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingBanner}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!onUpdateBanner) {
                    onEditProfile();
                    return;
                  }
                  if (profile.bannerUrl) {
                    setBannerMenuOpen((prev) => !prev);
                  } else {
                    bannerInputRef.current?.click();
                  }
                }}
                title="Change banner"
                aria-label="Change banner"
                className="flex h-[34px] w-[34px] items-center justify-center rounded-full border border-[#E2E8F0] bg-white/95 text-[#0F172A] shadow-sm transition-colors hover:bg-white disabled:opacity-60 cursor-pointer"
              >
                <Pencil size={15} />
              </button>

              {bannerMenuOpen && (
                <div
                  role="menu"
                  aria-label="Banner options"
                  className="absolute top-10 right-0 w-[176px] rounded-[12px] border border-[#E2E8F0] bg-white p-1.5 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setBannerMenuOpen(false);
                      bannerInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <ImagePlus size={15} className="text-[#475569]" />
                    <span>Upload new banner</span>
                  </button>
                  {profile.bannerUrl && (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={uploadingBanner}
                      onClick={() => {
                        setBannerMenuOpen(false);
                        void onUpdateBanner?.('');
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2] disabled:opacity-60 cursor-pointer"
                    >
                      <Trash2 size={15} />
                      <span>Remove banner</span>
                    </button>
                  )}
                  <p className="border-t border-[#F1F5F9] px-2.5 pt-1.5 pb-1 text-[10.5px] text-[#64748B]">
                    Recommended: 1584 × 396 px (4:1)
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="relative z-10 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onVerifyPassport}
                title="Verification link"
                aria-label="Verification link"
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:bg-[#F8FAFC] cursor-pointer"
              >
                <Link2 size={16} />
              </button>

              {effectiveSupporterStatus === 'accepted' && onOpenVentChat && (
                <button
                  type="button"
                  onClick={onOpenVentChat}
                  title={`Message ${profile.fullName} in Vent`}
                  aria-label={`Message ${profile.fullName} in Vent`}
                  className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <MessageCircle size={16} />
                </button>
              )}

              {effectiveSupporterStatus === 'pending_received' &&
              onRespondSupporter ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRespondSupporter('accept')}
                    className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                  >
                    <Check size={14} />
                    <span>Accept request</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondSupporter('decline')}
                    className="inline-flex h-[36px] items-center gap-1 rounded-[10px] border border-[#FECACA] bg-white px-3 text-[12px] font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2] cursor-pointer whitespace-nowrap"
                  >
                    <X size={14} />
                    <span>Decline</span>
                  </button>
                </div>
              ) : (
                onToggleSupporter && (
                  <button
                    type="button"
                    onClick={onToggleSupporter}
                    className={`inline-flex h-[36px] items-center gap-1.5 rounded-[10px] px-3.5 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      effectiveSupporterStatus === 'accepted'
                        ? 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#FEE2E2] hover:text-[#DC2626]'
                        : effectiveSupporterStatus === 'pending_sent'
                          ? 'border border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#FEE2E2] hover:text-[#DC2626]'
                          : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                    }`}
                  >
                    {effectiveSupporterStatus === 'accepted' ? (
                      <>
                        <UserMinus size={14} />
                        <span>Remove</span>
                      </>
                    ) : effectiveSupporterStatus === 'pending_sent' ? (
                      <>
                        <Clock size={14} />
                        <span>Cancel request</span>
                      </>
                    ) : (
                      <>
                        <UserPlus size={14} />
                        <span>Add</span>
                      </>
                    )}
                  </button>
                )
              )}
              {(currentUserIsOwner || currentUserIsAdmin) &&
                onAdminManageSupporters &&
                profile.id && (
                  <button
                    type="button"
                    onClick={() =>
                      onAdminManageSupporters({
                        id: profile.id!,
                        name: profile.fullName,
                        initials: profile.initials,
                        role: profile.passportRole || profile.headline,
                      })
                    }
                    title={`Manage supporters for ${profile.fullName}`}
                    aria-label={`Manage supporters for ${profile.fullName}`}
                    className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <UserCog size={15} />
                  </button>
                )}
              {currentUserIsOwner &&
                !profile.isOwner &&
                onDeleteUser &&
                profile.id && (
                  <button
                    ref={deleteTriggerRef}
                    type="button"
                    disabled={deletingUser}
                    onClick={() => setConfirmDeleteOpen((prev) => !prev)}
                    title="Delete user account"
                    aria-label="Delete user account"
                    className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#FECACA] bg-white text-[#DC2626] transition-colors hover:bg-[#FEE2E2] disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
            </div>
          )}
        </div>

        {/* Seam Row: Half-Overlapping Avatar with Carved Status Circle (left) + Icon Badges (right) */}
        <div className="relative z-10 -mt-[66px] sm:-mt-[76px] flex flex-wrap items-end justify-between gap-3 px-6">
          <div className="relative inline-flex shrink-0">
            {isOwnProfile ? (
              <button
                type="button"
                onClick={() => setPhotoModalOpen(true)}
                title={
                  profile.avatarUrl
                    ? 'Manage profile photo and status'
                    : 'Add profile photo'
                }
                aria-label={
                  profile.avatarUrl
                    ? 'Manage profile photo and status'
                    : 'Add profile photo'
                }
                className="group relative flex h-[132px] w-[132px] sm:h-[152px] sm:w-[152px] items-center justify-center overflow-hidden rounded-full border-4 border-white bg-[#CBD5E1] shadow-sm font-display text-[38px] sm:text-[44px] font-semibold text-[#0F172A] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0F172A]/25"
              >
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.fullName}
                    className="h-full w-full rounded-full object-cover transition-transform group-hover:scale-[1.03]"
                  />
                ) : (
                  <>
                    <span className="transition-opacity group-hover:opacity-35">
                      {profile.initials}
                    </span>
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#0F172A]/0 text-white opacity-0 transition-all group-hover:bg-[#0F172A]/55 group-hover:opacity-100">
                      <Camera size={22} />
                      <span className="text-[11px] font-semibold">Add photo</span>
                    </span>
                  </>
                )}
              </button>
            ) : profile.avatarUrl ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({
                    src: profile.avatarUrl!,
                    alt: profile.fullName,
                    caption: profile.fullName,
                  })
                }
                title="View profile picture"
                aria-label={`View ${profile.fullName} profile picture`}
                className="flex h-[132px] w-[132px] sm:h-[152px] sm:w-[152px] items-center justify-center overflow-hidden rounded-full border-4 border-white bg-[#CBD5E1] shadow-sm cursor-zoom-in"
              >
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-full w-full rounded-full object-cover"
                />
              </button>
            ) : (
              <div className="flex h-[132px] w-[132px] sm:h-[152px] sm:w-[152px] items-center justify-center overflow-hidden rounded-full border-4 border-white bg-[#CBD5E1] shadow-sm font-display text-[38px] sm:text-[44px] font-semibold text-[#0F172A]">
                {profile.initials}
              </div>
            )}
            {isOwnProfile && onUpdateBadge ? (
              <div ref={statusMenuRef} className="absolute right-1.5 bottom-1.5 sm:right-2 sm:bottom-2 z-30">
                <button
                  type="button"
                  disabled={savingStatusBadge}
                  onClick={(e) => {
                    e.stopPropagation();
                    setStatusMenuOpen((prev) => !prev);
                  }}
                  title={`${badgeMeta.meaning} — Click to change status color`}
                  aria-label={`${badgeMeta.meaning} — Click to change status color`}
                  aria-haspopup="listbox"
                  aria-expanded={statusMenuOpen}
                  className={`block h-[26px] w-[26px] sm:h-[28px] sm:w-[28px] rounded-full border-[4px] border-white transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[#0F172A]/25 disabled:opacity-70 cursor-pointer ${badgeMeta.dotClass}`}
                />

                {statusMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Choose status badge color"
                    className="absolute top-9 left-0 z-40 w-[212px] rounded-[12px] border border-[#E2E8F0] bg-white p-1.5 shadow-lg"
                  >
                    <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                      Status mode
                    </p>
                    {PROFILE_BADGE_OPTIONS.map((optionKey) => {
                      const meta = PROFILE_BADGE_META[optionKey];
                      const isSelected = gatedBadge === optionKey;
                      const subtitle =
                        optionKey === 'none'
                          ? 'Default · Green'
                          : optionKey === 'available'
                            ? 'Blue'
                            : 'Golden';
                      return (
                        <button
                          key={optionKey}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={savingStatusBadge}
                          onClick={async () => {
                            if (optionKey === gatedBadge) {
                              setStatusMenuOpen(false);
                              return;
                            }
                            setSavingStatusBadge(true);
                            try {
                              await onUpdateBadge(optionKey);
                              setStatusMenuOpen(false);
                            } finally {
                              setSavingStatusBadge(false);
                            }
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left transition-colors cursor-pointer disabled:opacity-60 ${
                            isSelected
                              ? 'bg-[#F1F5F9] text-[#0F172A]'
                              : 'text-[#1E293B] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              aria-hidden="true"
                              className={`h-3.5 w-3.5 shrink-0 rounded-full border border-black/10 ${meta.dotClass}`}
                            />
                            <span className="min-w-0">
                              <span className="block truncate text-[12.5px] font-semibold leading-tight">
                                {meta.label}
                              </span>
                              <span className="block truncate text-[10.5px] leading-tight text-[#64748B]">
                                {subtitle}
                              </span>
                            </span>
                          </span>
                          {isSelected && (
                            <Check size={14} className="shrink-0 text-[#0F172A]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <span
                title={badgeMeta.meaning}
                aria-label={badgeMeta.meaning}
                className={`absolute right-1.5 bottom-1.5 sm:right-2 sm:bottom-2 h-[26px] w-[26px] sm:h-[28px] sm:w-[28px] rounded-full border-[4px] border-white ${badgeMeta.dotClass}`}
              />
            )}
          </div>

          <div className="flex items-center gap-2 pt-2 sm:pt-0">
            <AccountBadges
              isOwner={Boolean(profile.isOwner)}
              isManager={Boolean(profile.isManager)}
              isAdmin={Boolean(profile.isAdmin)}
              isInstructor={Boolean(profile.isInstructor)}
              isVerified={isVerified}
              passportType={passportType}
              hasSilverPassport={hasSilver}
              hasGoldenPassport={hasGolden}
              size="md"
              editable={badgeEditorConfig}
            />
            {isOwnProfile && (
              <>
                <button
                  type="button"
                  onClick={onVerifyPassport}
                  title="Verification link"
                  aria-label="Verification link"
                  className="flex h-[36px] w-[36px] items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                >
                  <Link2 size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => (onEditIntro ? onEditIntro() : onEditProfile())}
                  title="Edit intro"
                  aria-label="Edit intro"
                  className="flex h-[36px] w-[36px] items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                >
                  <Pencil size={17} />
                </button>
              </>
            )}
          </div>
        </div>

        {confirmDeleteOpen &&
          !isOwnProfile &&
          currentUserIsOwner &&
          !profile.isOwner &&
          onDeleteUser &&
          profile.id && (
          <div
            ref={deletePopoverRef}
            className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 sm:mx-6"
          >
            <p className="text-[12.5px] font-medium text-[#991B1B]">
              Permanently delete <span className="font-semibold">{profile.fullName}</span> and all of their posts, communities, and data?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setConfirmDeleteOpen(false)}
                className="h-[32px] rounded-[8px] border border-[#E2E8F0] bg-white px-3 text-[12px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => void onDeleteUser(profile.id!)}
                className="h-[32px] rounded-[8px] bg-[#DC2626] px-3 text-[12px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
              >
                {deletingUser ? 'Deleting...' : 'Confirm delete'}
              </button>
            </div>
          </div>
        )}

        {/* Passport Biodata & Vertical Dossier Stack */}
        <div className="space-y-4 p-5 sm:p-6 pt-4">
          {/* Passport Identity Fields Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <User size={12} className="text-[#0F172A]" />
                <span>PASSPORT HOLDER</span>
              </div>
              <p className="mt-1 font-display text-[16px] font-semibold text-[#1F2937]">
                {profile.fullName}
                {profile.additionalName ? (
                  <span className="ml-1.5 text-[13px] font-normal text-[#64748B]">
                    ({profile.additionalName})
                  </span>
                ) : null}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <IdCard size={12} className="text-[#0F172A]" />
                <span>PASSPORT NO.</span>
              </div>
              <p className="mt-1 font-display text-[15px] font-semibold tracking-[0.08em] text-[#1F2937] tabular-nums">
                {isVerified && profile.passportId
                  ? profile.passportId
                  : 'Not activated'}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <MapPin size={12} className="text-[#0F172A]" />
                <span>ISSUED IN</span>
              </div>
              <p className="mt-1 font-display text-[14px] font-medium text-[#1F2937]">
                {profile.location || 'Not specified'}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                <Users size={12} className="text-[#0F172A]" />
                <span>SUPPORTERS</span>
              </div>
              <p className="mt-1 font-display text-[14px] font-medium text-[#1F2937]">
                {supporterLabel}
              </p>
            </div>
          </div>

          {/* Role Line inside Passport */}
          <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-4 py-3">
            <p className="text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              SPECIALTY
            </p>
            <p className="mt-0.5 text-[14px] font-medium text-[#1F2937]">
              {profile.headline &&
              profile.headline.trim().toLowerCase() !== 'axion member' &&
              profile.headline.trim().toLowerCase() !== 'kevord member'
                ? profile.headline
                : 'Not specified'}
            </p>
          </div>

          {/* 1. Introduction */}
          <section className="rounded-[14px] border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Introduction
              </h3>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => {
                    if (!onUpdateAbout) {
                      onEditProfile();
                      return;
                    }
                    setAboutDraft(profile.about ?? '');
                    setAboutError('');
                    setEditAboutOpen(true);
                  }}
                  aria-label="Edit introduction"
                  title="Edit introduction"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                >
                  <Pencil size={15} strokeWidth={2} />
                </button>
              )}
            </div>
            <div className="mt-2.5">
              <p
                ref={aboutTextRef}
                className={`whitespace-pre-line text-[14px] leading-[1.55] text-[#1F2937] ${
                  !aboutExpanded && profile.about ? 'line-clamp-2' : ''
                }`}
              >
                {profile.about || 'No introduction added yet.'}
              </p>
              {profile.about && (aboutOverflowing || aboutExpanded) && (
                <button
                  type="button"
                  onClick={() => setAboutExpanded((prev) => !prev)}
                  className="mt-1.5 text-[13px] font-semibold text-[#64748B] transition-colors hover:text-[#0F172A] cursor-pointer"
                >
                  {aboutExpanded ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>
          </section>

          {/* 2. Experience */}
          <section className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white">
            <div className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                  Experience
                </h3>
                {isOwnProfile && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={openAddExperience}
                      aria-label="Add experience"
                      title="Add experience"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Plus size={19} strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={openEditExperience}
                      aria-label="Edit experience"
                      title="Edit experience"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Pencil size={15} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>
              {profile.experience.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#6B7280]">
                  No experience added yet.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-[#E2E8F0]">
                  {profile.experience.slice(0, 2).map(renderExperienceRow)}
                </div>
              )}
            </div>
            {profile.experience.length > 2 && (
              <button
                type="button"
                onClick={() => openExpandedSection('experience')}
                className="flex w-full items-center justify-center gap-1.5 border-t border-[#E2E8F0] py-3 text-[13px] font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
              >
                <span>Show more</span>
                <ArrowRight size={14} />
              </button>
            )}
          </section>

          {/* 3. Certificates (under Experience, issuer logo left, count top right, no Verified text) */}
          <section className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white">
            <div className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                  Certificates
                </h3>
                {isOwnProfile && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={openAddCertificate}
                      aria-label="Add certification"
                      title="Add certification"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Plus size={19} strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={openEditCertificate}
                      aria-label="Edit certifications"
                      title="Edit certifications"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Pencil size={15} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>
              {profile.certificates.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#6B7280]">
                  No certificates added yet.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-[#E2E8F0]">
                  {profile.certificates.slice(0, 2).map(renderCertificateRow)}
                </div>
              )}
            </div>
            {profile.certificates.length > 2 && (
              <button
                type="button"
                onClick={() => openExpandedSection('certificates')}
                className="flex w-full items-center justify-center gap-1.5 border-t border-[#E2E8F0] py-3 text-[13px] font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
              >
                <span>Show more</span>
                <ArrowRight size={14} />
              </button>
            )}
          </section>

          {/* 4. Projects (under Certificates, count top right) */}
          <section className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white">
            <div className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                  Projects
                </h3>
                {isOwnProfile && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={openAddProject}
                      aria-label="Add project"
                      title="Add project"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Plus size={19} strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={openEditProject}
                      aria-label="Edit projects"
                      title="Edit projects"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Pencil size={15} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>
              {projects.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#6B7280]">
                  No projects added yet.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {projects.slice(0, 2).map(renderProjectCard)}
                </div>
              )}
            </div>
            {projects.length > 2 && (
              <button
                type="button"
                onClick={() => openExpandedSection('projects')}
                className="flex w-full items-center justify-center gap-1.5 border-t border-[#E2E8F0] py-3 text-[13px] font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
              >
                <span>Show more</span>
                <ArrowRight size={14} />
              </button>
            )}
          </section>

          {/* 5. Skills (under Projects, total count on top right, names only on chips) */}
          <section className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white">
            <div className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                  Skills
                </h3>
                {isOwnProfile && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={openAddSkills}
                      aria-label="Add skill"
                      title="Add skill"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Plus size={19} strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={openEditSkills}
                      aria-label="Edit skills"
                      title="Edit skills"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Pencil size={15} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>
              {profile.skills.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#64748B]">
                  No skills added yet.
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {profile.skills.slice(0, 5).map(renderSkillChip)}
                </div>
              )}
            </div>
            {profile.skills.length > 5 && (
              <button
                type="button"
                onClick={() => openExpandedSection('skills')}
                className="flex w-full items-center justify-center gap-1.5 border-t border-[#E2E8F0] py-3 text-[13px] font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
              >
                <span>Show all skills</span>
                <ArrowRight size={14} />
              </button>
            )}
          </section>

          {/* 6. Education */}
          <section className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white">
            <div className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                  Education
                </h3>
                {isOwnProfile && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={openAddEducation}
                      aria-label="Add education"
                      title="Add education"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Plus size={19} strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={openEditEducation}
                      aria-label="Edit education"
                      title="Edit education"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                    >
                      <Pencil size={15} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>
              {educationList.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#64748B]">
                  No education details added yet.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-[#E2E8F0]">
                  {educationList.slice(0, 2).map(renderEducationRow)}
                </div>
              )}
            </div>
            {educationList.length > 2 && (
              <button
                type="button"
                onClick={() => openExpandedSection('education')}
                className="flex w-full items-center justify-center gap-1.5 border-t border-[#E2E8F0] py-3 text-[13px] font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
              >
                <span>Show more</span>
                <ArrowRight size={14} />
              </button>
            )}
          </section>

          {/* 7. Portfolio */}
          <section
            ref={portfolioSectionRef}
            className="rounded-[14px] border border-[#E2E8F0] bg-white p-5"
          >
            {(() => {
              const portfolioItems = (profile.portfolioLinks ?? []).filter(
                (lnk) =>
                  typeof lnk?.url === 'string' &&
                  /^https?:\/\//i.test(lnk.url.trim())
              );
              const openAddPortfolio = () => {
                if (onSavePortfolioList) {
                  setEditingPortfolioItem(null);
                  setPortfolioModalOpen(true);
                } else {
                  onEditProfile();
                }
              };
              const openEditPortfolio = () => {
                if (onSavePortfolioList) {
                  if (portfolioItems.length === 0) {
                    setEditingPortfolioItem(null);
                    setPortfolioModalOpen(true);
                  } else if (portfolioItems.length === 1) {
                    setEditingPortfolioItem(portfolioItems[0]);
                    setPortfolioModalOpen(true);
                  } else {
                    setPortfolioPickerOpen(true);
                  }
                } else {
                  onEditProfile();
                }
              };

              return (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                      Portfolio
                    </h3>
                    {isOwnProfile && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={openAddPortfolio}
                          aria-label="Add portfolio link"
                          title="Add portfolio link"
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                        >
                          <Plus size={19} strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          onClick={openEditPortfolio}
                          aria-label="Edit portfolio"
                          title="Edit portfolio"
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                        >
                          <Pencil size={15} strokeWidth={2} />
                        </button>
                      </div>
                    )}
                  </div>

                  {portfolioItems.length === 0 ? (
                    <p className="mt-3 text-[13px] text-[#64748B]">
                      No portfolio links added yet.
                    </p>
                  ) : (
                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      {portfolioItems.map((lnk) => {
                        const logoUrl = getSafeImageUrl(lnk.logoUrl);
                        const isMenuOpen = activePortfolioLogoMenuId === lnk.id;
                        let displayHost = lnk.url;
                        try {
                          displayHost = new URL(lnk.url).hostname.replace(
                            /^www\./i,
                            ''
                          );
                        } catch {
                          displayHost = lnk.url;
                        }
                        return (
                          <div
                            key={lnk.id}
                            className="relative flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 transition-colors hover:border-[#CBD5E1] hover:bg-white"
                          >
                            <div
                              data-portfolio-logo-menu
                              className="relative shrink-0"
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActivePortfolioLogoMenuId((prev) =>
                                    prev === lnk.id ? null : lnk.id
                                  );
                                }}
                                title="Click to open the link"
                                aria-label={`Options for ${lnk.label}`}
                                className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-[9px] border border-[#E2E8F0] bg-white font-display text-[12px] font-bold text-[#0F172A] transition-shadow hover:ring-2 hover:ring-[#0A66C2]/30 cursor-pointer"
                              >
                                {logoUrl ? (
                                  <img
                                    src={logoUrl}
                                    alt={`${lnk.label} logo`}
                                    className="h-full w-full object-contain p-0.5"
                                  />
                                ) : (
                                  <Link2 size={18} className="text-[#475569]" />
                                )}
                              </button>

                              {isMenuOpen && (
                                <div
                                  role="menu"
                                  className="absolute top-14 left-0 z-30 w-[164px] rounded-[10px] border border-[#E2E8F0] bg-white p-1 shadow-lg"
                                >
                                  <a
                                    href={lnk.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    role="menuitem"
                                    onClick={() =>
                                      setActivePortfolioLogoMenuId(null)
                                    }
                                    className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-2 text-[12.5px] font-semibold text-[#0A66C2] transition-colors hover:bg-[#EFF6FF]"
                                  >
                                    <ExternalLink size={14} />
                                    <span>Open the link</span>
                                  </a>
                                </div>
                              )}
                            </div>

                            <a
                              href={lnk.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-w-0 flex-1"
                            >
                              <p className="truncate text-[14px] font-semibold text-[#0F172A] hover:text-[#0A66C2]">
                                {lnk.label}
                              </p>
                              <p className="mt-0.5 truncate text-[12px] text-[#64748B]">
                                {displayHost}
                              </p>
                            </a>

                            <a
                              href={lnk.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${lnk.label} in a new tab`}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0A66C2]"
                            >
                              <ExternalLink size={15} />
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
          </section>

          {/* 8. Activity (Strictly only this profile user's own posts and comments) */}
          {(() => {
            const belongsToProfile = (author: {
              authorId?: string;
              authorName: string;
            }) => {
              if (profile.id && author.authorId) {
                return author.authorId === profile.id;
              }
              return (
                author.authorName.trim().toLowerCase() ===
                profile.fullName.trim().toLowerCase()
              );
            };
            const ownPosts = recentPosts.filter(belongsToProfile);
            const commentSourcePosts = allPosts.length > 0 ? allPosts : ownPosts;
            const userComments = commentSourcePosts.flatMap((p) =>
              p.comments
                .filter(belongsToProfile)
                .map((c) => ({
                  id: `${p.id}-${c.id}`,
                  postId: p.id,
                  postBody: p.body,
                  postAuthor: p.authorName,
                  text: c.text,
                  dateLabel: c.timeAgo || 'Recent',
                }))
            );
            const imagePosts = ownPosts.filter(
              (p) => p.media?.type === 'image' && Boolean(p.media.url)
            );
            const videoPosts = ownPosts.filter(
              (p) => p.media?.type === 'video' && Boolean(p.media.url)
            );
            const shownPosts =
              activityTab === 'images'
                ? imagePosts
                : activityTab === 'videos'
                  ? videoPosts
                  : ownPosts;
            const safeProfileAvatar = getSafeImageUrl(profile.avatarUrl);
            const profileRoleLine = (profile.headline || '').trim();

            const scrollActivity = (direction: 'left' | 'right') => {
              const el = activityScrollRef.current;
              if (!el) return;
              el.scrollBy({
                left: direction === 'right' ? 330 : -330,
                behavior: 'smooth',
              });
            };

            const activityTabs: {
              id: 'posts' | 'comments' | 'images' | 'videos';
              label: string;
            }[] = [
              {id: 'posts', label: 'Posts'},
              {id: 'images', label: 'Images'},
              {id: 'videos', label: 'Videos'},
              {id: 'comments', label: 'Comments'},
            ];

            const activeItemCount =
              activityTab === 'comments' ? userComments.length : shownPosts.length;

            return (
              <section
                ref={activitySectionRef}
                className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
              >
                <div className="p-5 pb-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
                        Activity
                      </h3>
                      <p className="mt-0.5 text-[13px] font-semibold text-[#2563EB] tabular-nums">
                        {formatCompactCount(profile.supportersCount ?? 0)} supporter
                        {(profile.supportersCount ?? 0) === 1 ? '' : 's'}
                      </p>
                    </div>
                    {isOwnProfile && (
                      <div className="flex items-center gap-2">
                        {onCreatePost && (
                          <button
                            type="button"
                            onClick={onCreatePost}
                            className="inline-flex h-8 items-center rounded-full border border-[#2563EB] bg-white px-3.5 text-[12.5px] font-semibold text-[#2563EB] transition-colors hover:bg-[#EFF6FF] cursor-pointer"
                          >
                            Create a post
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onEditProfile}
                          aria-label="Edit profile activity"
                          title="Edit profile"
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Filter pills */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {activityTabs.map((tab) => {
                      const active = activityTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActivityTab(tab.id)}
                          className={`inline-flex h-8 items-center rounded-full border px-3.5 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'border-[#059669] bg-[#059669] text-white'
                              : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Content Area */}
                  {activityTab === 'comments' ? (
                    userComments.length === 0 ? (
                      <p className="mt-4 text-[13px] text-[#64748B]">
                        Comments posted by {profile.firstName || 'this member'} will appear here.
                      </p>
                    ) : (
                      <div
                        className={`mt-4 ${
                          activityShowAll
                            ? 'grid grid-cols-1 gap-3.5 sm:grid-cols-2'
                            : 'flex gap-3.5 overflow-x-auto pb-1 scroll-smooth'
                        }`}
                      >
                        {userComments.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onOpenPost?.(item.postId)}
                            className={`flex flex-col rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-left transition-colors hover:border-[#CBD5E1] hover:bg-white cursor-pointer ${
                              activityShowAll
                                ? 'w-full'
                                : 'w-[280px] shrink-0 sm:w-[300px]'
                            }`}
                          >
                            <span className="text-[11px] font-medium text-[#64748B]">
                              Commented on {item.postAuthor}&rsquo;s post · {item.dateLabel}
                            </span>
                            <p className="mt-1.5 line-clamp-3 text-[13px] font-medium text-[#0F172A]">
                              &ldquo;{item.text}&rdquo;
                            </p>
                            {item.postBody && (
                              <p className="mt-2 line-clamp-1 border-t border-[#E2E8F0] pt-2 text-[11.5px] text-[#64748B]">
                                {item.postBody}
                              </p>
                            )}
                          </button>
                        ))}
                      </div>
                    )
                  ) : shownPosts.length === 0 ? (
                    <p className="mt-4 text-[13px] text-[#64748B]">
                      {activityTab === 'images'
                        ? `Posts with images by ${profile.firstName || 'this member'} will appear here.`
                        : activityTab === 'videos'
                          ? `Posts with videos by ${profile.firstName || 'this member'} will appear here.`
                          : `Recent posts shared by ${profile.firstName || 'this member'} will appear here.`}
                    </p>
                  ) : (
                    <div className="relative mt-4">
                      {!activityShowAll && shownPosts.length > 2 && (
                        <>
                          <button
                            type="button"
                            onClick={() => scrollActivity('left')}
                            aria-label="Scroll activity left"
                            className="hidden sm:flex absolute left-1.5 top-1/2 z-10 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/95 text-[#0F172A] shadow-md transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <ChevronLeft size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={() => scrollActivity('right')}
                            aria-label="Scroll activity right"
                            className="hidden sm:flex absolute right-1.5 top-1/2 z-10 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/95 text-[#0F172A] shadow-md transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <ChevronRight size={18} />
                          </button>
                        </>
                      )}

                      <div
                        ref={activityScrollRef}
                        className={
                          activityShowAll
                            ? 'grid grid-cols-1 gap-3.5 sm:grid-cols-2'
                            : 'flex gap-3.5 overflow-x-auto pb-1 scroll-smooth'
                        }
                      >
                        {shownPosts.map((post) => {
                          const postMediaUrl = getSafeImageUrl(post.media?.url);
                          const truncated = post.body.length > 96;
                          return (
                            <article
                              key={post.id}
                              className={`flex flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white ${
                                activityShowAll
                                  ? 'w-full'
                                  : 'w-[285px] shrink-0 sm:w-[316px]'
                              }`}
                            >
                              {/* Card header */}
                              <div className="flex items-start justify-between gap-2 px-3.5 pt-3.5">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#CBD5E1] text-[12px] font-semibold text-[#0F172A]">
                                    {safeProfileAvatar ? (
                                      <img
                                        src={safeProfileAvatar}
                                        alt={profile.fullName}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      profile.initials
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate text-[13.5px] font-bold leading-tight text-[#0F172A]">
                                      {post.authorName}
                                    </p>
                                    <p className="mt-0.5 truncate text-[11.5px] text-[#64748B]">
                                      {post.dateLabel || 'Recent'}
                                      {profileRoleLine ? ` · ${profileRoleLine}` : ` · ${post.tag}`}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {/* Post body snippet */}
                              {post.body && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPost?.(post.id)}
                                  className="px-3.5 pt-2.5 pb-2.5 text-left text-[13px] leading-[1.45] text-[#1E293B] cursor-pointer"
                                >
                                  <span className="line-clamp-2 font-medium">
                                    {truncated ? `${post.body.slice(0, 96).trimEnd()}… ` : post.body}
                                    {truncated && (
                                      <span className="font-normal text-[#64748B] hover:text-[#0F172A]">
                                        more
                                      </span>
                                    )}
                                  </span>
                                </button>
                              )}

                              {/* Post media */}
                              {postMediaUrl && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPost?.(post.id)}
                                  className="relative mt-auto block w-full overflow-hidden bg-[#0F172A] cursor-pointer"
                                >
                                  {post.media?.type === 'image' ? (
                                    <img
                                      src={postMediaUrl}
                                      alt={post.media.name || 'Post attachment'}
                                      className="block max-h-[260px] w-full bg-[#F8FAFC] object-contain transition-transform duration-200 hover:scale-[1.01]"
                                    />
                                  ) : (
                                    <div className="relative h-[200px] w-full bg-black">
                                      <video
                                        src={postMediaUrl}
                                        muted
                                        playsInline
                                        preload="metadata"
                                        className="pointer-events-none block h-full w-full object-contain"
                                      />
                                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5 text-[10.5px] font-semibold text-white">
                                        <Play size={10} fill="currentColor" />
                                        <span>Video</span>
                                      </span>
                                    </div>
                                  )}
                                </button>
                              )}

                              {/* Action row (plain Like, Comment, Repost, Share to Vent) */}
                              <div className="mt-auto flex items-center gap-3 px-3 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => onToggleLike?.(post.id)}
                                  aria-label={post.likedByMe ? 'Unlike post' : 'Like post'}
                                  className={`inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium tabular-nums transition-colors cursor-pointer ${
                                    post.likedByMe
                                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                                      : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                                  }`}
                                >
                                  <ThumbsUp
                                    size={15}
                                    strokeWidth={1.85}
                                    fill={post.likedByMe ? 'currentColor' : 'none'}
                                  />
                                  {post.likes > 0 && (
                                    <span>{formatCompactCount(post.likes)}</span>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onOpenPost?.(post.id)}
                                  aria-label="Comment on post"
                                  className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium text-[#475569] tabular-nums transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                                >
                                  <MessageCircle size={15} strokeWidth={1.85} />
                                  {post.commentsCount > 0 && (
                                    <span>{formatCompactCount(post.commentsCount)}</span>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onToggleRepost?.(post.id)}
                                  aria-label={post.sharedByMe ? 'Undo repost' : 'Repost'}
                                  className={`inline-flex h-7 items-center rounded-md px-1.5 transition-colors cursor-pointer ${
                                    post.sharedByMe
                                      ? 'text-[#2563EB]'
                                      : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                                  }`}
                                >
                                  <Repeat2 size={16} strokeWidth={1.85} />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onShareToVent?.(post)}
                                  aria-label="Share post to Vent chat"
                                  className="inline-flex h-7 items-center rounded-md px-1.5 text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                                >
                                  <Send size={14} strokeWidth={1.85} />
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {activeItemCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setActivityShowAll((prev) => !prev)}
                    className="flex w-full items-center justify-center gap-1.5 border-t border-[#E2E8F0] py-3 text-[13px] font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] cursor-pointer"
                  >
                    <span>{activityShowAll ? 'Show carousel' : 'Show all'}</span>
                    <ArrowRight size={14} />
                  </button>
                )}
              </section>
            );
          })()}
        </div>
      </article>

      {sharedModals}
    </div>
  );
};
