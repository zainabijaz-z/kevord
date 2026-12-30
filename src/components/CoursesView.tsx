import React, {useEffect, useRef, useState} from 'react';
import {
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Flag,
  ImagePlus,
  MoreVertical,
  Pencil,
  Plus,
  Share2,
  Trash2,
  UserCog,
  Video,
  X,
} from 'lucide-react';
import type {CourseCategory, CourseItem} from '../types';
import {uploadMediaFile} from '../services/storageService';
import {ImageCropModal} from './ImageCropModal';
import {ImageLightbox} from './ImageLightbox';
import {normalizeGoogleMeetLink} from '../utils/meetingLink';
import {
  ALLOWED_BANNER_MIME_TYPES,
  getSafeImageUrl,
  MAX_BANNER_FILE_BYTES,
} from '../utils/safeImageUrl';
import {formatCompactCount} from '../utils/formatCount';
import {buildCoursePath} from '../utils/seoRouter';

interface CoursesViewProps {
  courses: CourseItem[];
  selectedCategory: CourseCategory;
  isAdmin?: boolean;
  isOwner?: boolean;
  isInstructor?: boolean;
  canCreateCourse?: boolean;
  needsVerificationToCreate?: boolean;
  currentUserId?: string;
  onCategoryChange: (category: CourseCategory) => void;
  onToggleEnroll: (courseId: string) => void;
  onOpenCreateCourse: () => void;
  onEditCourse?: (course: CourseItem) => void;
  onGoToBilling?: () => void;
  onDeleteCourse?: (courseId: string) => void;
  onManageCourse?: (course: CourseItem) => void;
  onUpdateMeetingLink?: (
    courseId: string,
    meetingLink: string
  ) => Promise<void> | void;
  onUpdateBanner?: (
    courseId: string,
    bannerUrl: string
  ) => Promise<void> | void;
  onOpenCourseDetail?: (course: CourseItem) => void;
  onReportCourse?: (courseId: string, reason: string, details: string) => void;
  onNotify?: (message: string, tone?: 'default' | 'success') => void;
}

const REPORT_REASONS = [
  'Spam or misleading content',
  'Harassment or abusive behavior',
  'Inappropriate or unsafe material',
  'Impersonation or scam',
  'Other',
];

const CATEGORIES: CourseCategory[] = [
  'All',
  'Enrolled',
  'My courses',
];

const SHADE_CLASSES: Record<0 | 1 | 2, string> = {
  0: 'bg-[#E2E8F0]',
  1: 'bg-[#CBD5E1]',
  2: 'bg-[#F1F5F9]',
};

function formatShortDate(isoDate?: string): string {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDailyTime(time?: string): string {
  if (!time) return '';
  const [hStr, mStr] = time.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export const CoursesView: React.FC<CoursesViewProps> = ({
  courses,
  selectedCategory,
  isAdmin = false,
  isOwner = false,
  isInstructor = false,
  canCreateCourse = true,
  currentUserId = '',
  onCategoryChange,
  onToggleEnroll,
  onOpenCreateCourse,
  onEditCourse,
  onDeleteCourse,
  onManageCourse,
  onUpdateMeetingLink,
  onUpdateBanner,
  onOpenCourseDetail,
  onReportCourse,
  onNotify,
}) => {
  const allowCreate = canCreateCourse !== false;

  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkError, setLinkError] = useState('');
  const [savingLink, setSavingLink] = useState(false);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [reportingCourse, setReportingCourse] = useState<CourseItem | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const [uploadingBannerCourseId, setUploadingBannerCourseId] = useState<string | null>(null);
  const [bannerErrorByCourse, setBannerErrorByCourse] = useState<Record<string, string>>({});
  const [bannerCropState, setBannerCropState] = useState<{
    courseId: string;
    file: File;
  } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
    caption: string;
  } | null>(null);
  const bannerTargetCourseIdRef = useRef<string | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuId(null);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenuId]);

  const handleShareCourse = async (course: CourseItem) => {
    setOpenMenuId(null);
    const path = buildCoursePath(course.id, course.title);
    const url = `${window.location.origin}${path}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        onNotify?.('Course link copied to clipboard', 'success');
      } else {
        onNotify?.(`Course link ready: ${url}`);
      }
    } catch {
      onNotify?.('Could not copy course link');
    }
  };

  const handleSubmitCourseReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingCourse) return;
    onReportCourse?.(reportingCourse.id, reportReason, reportDetails.trim());
    if (!onReportCourse) {
      onNotify?.(`Report submitted for "${reportingCourse.title}"`, 'success');
    }
    setReportingCourse(null);
    setReportReason(REPORT_REASONS[0]);
    setReportDetails('');
  };

  const enrolledCount = courses.filter((c) => Boolean(c.enrolled)).length;

  const myCoursesCount = courses.filter(
    (c) => Boolean(currentUserId && c.creatorId === currentUserId)
  ).length;

  const visibleCourses =
    selectedCategory === 'All'
      ? courses
      : selectedCategory === 'Enrolled'
        ? courses.filter((c) => Boolean(c.enrolled))
        : selectedCategory === 'My courses'
          ? courses.filter(
              (c) => Boolean(currentUserId && c.creatorId === currentUserId)
            )
          : courses;

  const startEditingLink = (course: CourseItem) => {
    setEditingCourseId(course.id);
    setLinkDraft(course.meetingLink ?? '');
    setLinkError('');
  };

  const cancelEditingLink = () => {
    setEditingCourseId(null);
    setLinkDraft('');
    setLinkError('');
  };

  const saveMeetingLink = async (courseId: string) => {
    if (!onUpdateMeetingLink || savingLink) return;
    const validation = normalizeGoogleMeetLink(linkDraft);
    if (!validation.valid) {
      setLinkError(validation.error || 'Enter a valid Google Meet link.');
      return;
    }
    setSavingLink(true);
    setLinkError('');
    try {
      await onUpdateMeetingLink(courseId, validation.value ?? '');
      setEditingCourseId(null);
      setLinkDraft('');
    } catch (err) {
      setLinkError(
        err instanceof Error ? err.message : 'Could not update Google Meet link.'
      );
    } finally {
      setSavingLink(false);
    }
  };

  const triggerBannerUpload = (courseId: string) => {
    bannerTargetCourseIdRef.current = courseId;
    if (bannerFileInputRef.current) {
      bannerFileInputRef.current.value = '';
      bannerFileInputRef.current.click();
    }
  };

  const uploadCourseBanner = async (courseId: string, file: File) => {
    if (!onUpdateBanner) return;
    if (file.size > MAX_BANNER_FILE_BYTES) {
      setBannerErrorByCourse((prev) => ({
        ...prev,
        [courseId]: 'Banner must be 3 MB or smaller.',
      }));
      return;
    }

    setUploadingBannerCourseId(courseId);
    setBannerErrorByCourse((prev) => {
      const next = {...prev};
      delete next[courseId];
      return next;
    });
    try {
      const uploadedUrl = await uploadMediaFile(file, 'courses');
      await onUpdateBanner(courseId, uploadedUrl);
    } catch (err) {
      setBannerErrorByCourse((prev) => ({
        ...prev,
        [courseId]:
          err instanceof Error ? err.message : 'Could not upload course banner.',
      }));
    } finally {
      setUploadingBannerCourseId(null);
      setBannerCropState(null);
      bannerTargetCourseIdRef.current = null;
    }
  };

  const handleBannerFileSelected = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    const courseId = bannerTargetCourseIdRef.current;
    e.target.value = '';
    if (!file || !courseId || !onUpdateBanner) return;

    if (!ALLOWED_BANNER_MIME_TYPES.includes(file.type.toLowerCase())) {
      setBannerErrorByCourse((prev) => ({
        ...prev,
        [courseId]: 'Use a PNG, JPEG, WebP, or GIF image.',
      }));
      return;
    }

    if (file.type === 'image/gif') {
      void uploadCourseBanner(courseId, file);
      return;
    }
    setBannerCropState({courseId, file});
  };

  const handleRemoveBanner = async (courseId: string) => {
    if (!onUpdateBanner || uploadingBannerCourseId === courseId) return;
    setUploadingBannerCourseId(courseId);
    setBannerErrorByCourse((prev) => {
      const next = {...prev};
      delete next[courseId];
      return next;
    });
    try {
      await onUpdateBanner(courseId, '');
    } catch (err) {
      setBannerErrorByCourse((prev) => ({
        ...prev,
        [courseId]:
          err instanceof Error ? err.message : 'Could not remove course banner.',
      }));
    } finally {
      setUploadingBannerCourseId(null);
    }
  };

  return (
    <div className="relative space-y-5">
      <input
        ref={bannerFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => void handleBannerFileSelected(e)}
      />

      {/* Filter pills (desktop > 700px; mobile <= 700px uses TopBar Filter) */}
      <div className="hidden min-[701px]:flex flex-wrap items-center gap-2">
        {CATEGORIES.map((category) => {
          const active = selectedCategory === category;
          const showCount =
            (category === 'Enrolled' && enrolledCount > 0) ||
            (category === 'My courses' && myCoursesCount > 0);
          const countValue =
            category === 'Enrolled' ? enrolledCount : myCoursesCount;
          return (
            <button
              key={category}
              type="button"
              onClick={() => onCategoryChange(category)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
              }`}
            >
              <span>{category}</span>
              {showCount && (
                <span
                  className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums ${
                    active ? 'bg-white/25 text-white' : 'bg-[#0F172A] text-white'
                  }`}
                >
                  {formatCompactCount(countValue)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {visibleCourses.length === 0 ? (
        <div
          className="rounded-[16px] border border-[#E2E8F0] bg-white p-8 text-center"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          <p className="text-[14px] text-[#6B7280]">
            {courses.length === 0
              ? 'No courses have been created yet. Publish the first course for learners.'
              : selectedCategory === 'Enrolled'
                ? "You haven't enrolled in any courses yet."
                : selectedCategory === 'My courses'
                  ? "You haven't created any courses yet."
                  : `No courses match the "${selectedCategory}" category.`}
          </p>
          <div className="mt-3 flex justify-center gap-2.5">
            {courses.length === 0 ? (
              <button
                type="button"
                onClick={onOpenCreateCourse}
                className="rounded-[10px] bg-[#0F172A] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
              >
                Create first course
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onCategoryChange('All')}
                className="rounded-[10px] bg-[#0F172A] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
              >
                Show all courses
              </button>
            )}
          </div>
        </div>
      ) : (
        /* 3-column Course Grid */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleCourses.map((course) => {
            const isCourseCreator = Boolean(
              currentUserId && course.creatorId === currentUserId
            );
            const canEditMeetingLink = Boolean(
              (isCourseCreator || isOwner) && onUpdateMeetingLink
            );
            const canEditBanner = Boolean(
              (isCourseCreator || isOwner) && onUpdateBanner
            );
            const canEditCourse = Boolean(
              (isCourseCreator || isOwner || isAdmin) && onEditCourse
            );
            const canViewMeetingSection = Boolean(
              course.enrolled || isCourseCreator || isOwner
            );
            const canManageCourse = Boolean(
              (isOwner || isAdmin || (isInstructor && isCourseCreator)) &&
                onManageCourse
            );
            const safeMeetUrl = course.meetingLink
              ? normalizeGoogleMeetLink(course.meetingLink).value
              : null;
            const safeBannerUrl = getSafeImageUrl(course.bannerUrl);
            const safeCourseImageUrl =
              getSafeImageUrl(course.imageUrl) ||
              getSafeImageUrl(course.creatorAvatarUrl);
            const creatorInitials =
              course.creatorInitials ||
              (course.instructor || course.ownerName || 'K')
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0]?.toUpperCase() || '')
                .join('') ||
              'K';
            const isUploadingBanner = uploadingBannerCourseId === course.id;
            const bannerError = bannerErrorByCourse[course.id];
            const isEditing = editingCourseId === course.id;
            const isFull = course.seatsLeft === 0 && !course.enrolled;
            const coursePrice = Math.max(0, Number(course.price) || 0);
            const hasSchedule = Boolean(
              course.startDate || course.endDate || course.dailyTime
            );

            const isMenuOpen = openMenuId === course.id;
            const canDeleteCourse = Boolean((isAdmin || isCourseCreator || isOwner) && onDeleteCourse);

            return (
              <article
                key={course.id}
                className="relative flex flex-col justify-between rounded-[16px] border border-[#E2E8F0] bg-white"
                style={{boxShadow: 'var(--shadow-card)'}}
              >
                {/* Full-width edge-to-edge banner (click to view full image only) */}
                <div className="relative">
                  <div
                    className={`relative h-[108px] w-full shrink-0 overflow-hidden rounded-t-[15px] border-b border-[#E2E8F0]/70 ${SHADE_CLASSES[course.shadeVariant]}`}
                  >
                    {safeBannerUrl && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxImage({
                            src: safeBannerUrl,
                            alt: `${course.title} banner`,
                            caption: `${course.title} — Banner`,
                          });
                        }}
                        title="View course banner"
                        aria-label={`View ${course.title} banner`}
                        className="block h-full w-full cursor-zoom-in"
                      >
                        <img
                          src={safeBannerUrl}
                          alt={`${course.title} banner`}
                          decoding="sync"
                          className="h-full w-full object-cover object-center transition-transform duration-200 hover:scale-[1.02]"
                        />
                      </button>
                    )}
                    {canEditBanner && (
                      <div className="absolute top-2 right-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isUploadingBanner}
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerBannerUpload(course.id);
                          }}
                          title={safeBannerUrl ? 'Change banner' : 'Upload banner'}
                          aria-label={safeBannerUrl ? 'Change course banner' : 'Upload course banner'}
                          className="inline-flex h-[28px] items-center gap-1 rounded-[8px] border border-[#E2E8F0] bg-white/92 px-2 text-[11px] font-semibold text-[#0F172A] shadow-sm transition-colors hover:bg-white disabled:opacity-60 cursor-pointer"
                        >
                          <ImagePlus size={12} />
                          <span>
                            {isUploadingBanner
                              ? 'Uploading...'
                              : safeBannerUrl
                                ? 'Change'
                                : 'Banner'}
                          </span>
                        </button>
                        {safeBannerUrl && (
                          <button
                            type="button"
                            disabled={isUploadingBanner}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleRemoveBanner(course.id);
                            }}
                            title="Remove banner"
                            aria-label="Remove course banner"
                            className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-white/92 text-[#4B5563] shadow-sm transition-colors hover:border-[#FECACA] hover:bg-[#FEE2E2] hover:text-[#DC2626] disabled:opacity-60 cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {bannerError && (
                  <p className="border-b border-[#FECACA] bg-[#FEF2F2] px-4 py-1.5 text-[11px] font-medium text-[#DC2626]">
                    {bannerError}
                  </p>
                )}

                <div className="flex flex-1 flex-col justify-between">
                  <div className="px-4 pb-4">
                    {/* Overlapping Course Image (clickable to view full image only) + Category + Three-dots menu */}
                    <div className="pointer-events-none relative z-20 -mt-7 mb-2.5 flex items-center justify-between gap-2.5">
                      {safeCourseImageUrl ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLightboxImage({
                              src: safeCourseImageUrl,
                              alt: course.title,
                              caption: course.title,
                            });
                          }}
                          title="View course image"
                          aria-label={`View ${course.title} image`}
                          className="pointer-events-auto flex h-[54px] w-[54px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border-[3px] border-white bg-[#CBD5E1] shadow-sm cursor-zoom-in"
                        >
                          <img
                            src={safeCourseImageUrl}
                            alt={course.title}
                            decoding="sync"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ) : (
                        <div className="pointer-events-auto flex h-[54px] w-[54px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border-[3px] border-white bg-[#CBD5E1] font-display text-[16px] font-semibold text-[#0F172A] shadow-sm">
                          {creatorInitials}
                        </div>
                      )}

                      <div className="pointer-events-auto mt-7 flex items-center gap-1.5">
                        <span className="max-w-[140px] truncate rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                          {course.category}
                        </span>
                        <div
                          ref={isMenuOpen ? menuContainerRef : undefined}
                          className="relative shrink-0"
                        >
                          <button
                            type="button"
                            aria-label={`More options for ${course.title}`}
                            aria-expanded={isMenuOpen}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuId((prev) =>
                                prev === course.id ? null : course.id
                              );
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                          >
                            <MoreVertical size={16} />
                          </button>

                          {isMenuOpen && (
                            <div
                              role="menu"
                              className="absolute top-9 right-0 z-40 w-[196px] overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white py-1 shadow-xl"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => void handleShareCourse(course)}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#1E293B] hover:bg-[#F8FAFC] cursor-pointer"
                              >
                                <Share2 size={14} className="text-[#475569]" />
                                <span>Share course link</span>
                              </button>

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setReportingCourse(course);
                                }}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#1E293B] hover:bg-[#F8FAFC] cursor-pointer"
                              >
                                <Flag size={14} className="text-[#475569]" />
                                <span>Report course</span>
                              </button>

                              {(canEditCourse || canDeleteCourse) && (
                                <>
                                  <div className="my-1 border-t border-[#E2E8F0]" />
                                  {canEditCourse && onEditCourse && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        onEditCourse(course);
                                      }}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                                    >
                                      <Pencil size={14} className="text-[#0F172A]" />
                                      <span>Edit course</span>
                                    </button>
                                  )}
                                  {canDeleteCourse && onDeleteCourse && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        onDeleteCourse(course.id);
                                      }}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                                    >
                                      <Trash2 size={14} />
                                      <span>Delete course</span>
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {onOpenCourseDetail ? (
                      <button
                        type="button"
                        onClick={() => onOpenCourseDetail(course)}
                        className="font-display text-left text-[15px] font-semibold leading-snug text-[#1F2937] hover:text-[#0F172A] transition-colors cursor-pointer"
                      >
                        {course.title}
                      </button>
                    ) : (
                      <h2 className="font-display text-[15px] font-semibold leading-snug text-[#1F2937]">
                        {course.title}
                      </h2>
                    )}
                    <p className="mt-1 text-[12px] text-[#6B7280]">
                      Instructor: {course.instructor}
                    </p>

                    {course.description && (
                      <p className="mt-2 line-clamp-2 text-[12px] leading-[1.45] text-[#475569]">
                        {course.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#F1F5F9] px-3 py-0.5 text-[12px] font-semibold text-[#0F172A] whitespace-nowrap">
                        {course.level}
                      </span>
                      <span className="rounded-full bg-[#F1F5F9] px-3 py-0.5 text-[12px] font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {course.seatsLeft === null
                          ? 'Unlimited seats'
                          : `${course.seatsLeft} seats left`}
                      </span>
                      {course.duration && (
                        <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11.5px] font-medium text-[#475569] whitespace-nowrap">
                          {course.duration}
                        </span>
                      )}
                    </div>

                    {hasSchedule && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#64748B]">
                        {(course.startDate || course.endDate) && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={12} className="text-[#0F172A]" />
                            <span>
                              {course.startDate ? formatShortDate(course.startDate) : 'TBD'}
                              {course.endDate ? ` → ${formatShortDate(course.endDate)}` : ''}
                            </span>
                          </span>
                        )}
                        {course.dailyTime && (
                          <span className="inline-flex items-center gap-1">
                            <Clock size={12} className="text-[#0F172A]" />
                            <span>{formatDailyTime(course.dailyTime)}</span>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Google Meet live session button & creator daily editor */}
                    {canViewMeetingSection && (
                      <div className="mt-3.5 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                        {isEditing ? (
                          <div className="space-y-2">
                            <label className="block text-[11px] font-semibold text-[#0F172A]">
                              Daily Google Meet link
                            </label>
                            <input
                              type="text"
                              value={linkDraft}
                              onChange={(e) => {
                                setLinkDraft(e.target.value);
                                if (linkError) setLinkError('');
                              }}
                              placeholder="https://meet.google.com/abc-defg-hij"
                              className="h-[34px] w-full rounded-[9px] border border-[#E2E8F0] bg-white px-2.5 text-[12px] text-[#1F2937] focus:border-[#0F172A] focus:outline-none"
                            />
                            {linkError && (
                              <p className="text-[11px] font-medium text-[#DC2626]">
                                {linkError}
                              </p>
                            )}
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={savingLink}
                                onClick={cancelEditingLink}
                                className="inline-flex h-[28px] items-center gap-1 rounded-[7px] border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                              >
                                <X size={12} />
                                <span>Cancel</span>
                              </button>
                              <button
                                type="button"
                                disabled={savingLink}
                                onClick={() => void saveMeetingLink(course.id)}
                                className="inline-flex h-[28px] items-center gap-1 rounded-[7px] bg-[#0F172A] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
                              >
                                <Check size={12} />
                                <span>{savingLink ? 'Saving...' : 'Save'}</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            {safeMeetUrl ? (
                              <a
                                href={safeMeetUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-[32px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[#1E3A8A] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#0F172A] whitespace-nowrap"
                              >
                                <Video size={14} className="shrink-0" />
                                <span className="truncate">Join Google Meet</span>
                                <ExternalLink size={12} className="shrink-0 opacity-85" />
                              </a>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="inline-flex h-[32px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-white px-3 text-[12px] font-semibold text-[#9CA3AF] cursor-not-allowed whitespace-nowrap"
                              >
                                <Video size={14} className="shrink-0" />
                                <span className="truncate">No Meet link yet</span>
                              </button>
                            )}

                            {canEditMeetingLink && (
                              <button
                                type="button"
                                onClick={() => startEditingLink(course)}
                                title={safeMeetUrl ? 'Update daily Google Meet link' : 'Add daily Google Meet link'}
                                aria-label={safeMeetUrl ? 'Update daily Google Meet link' : 'Add daily Google Meet link'}
                                className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 text-[11.5px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                              >
                                <Pencil size={12} />
                                <span>{safeMeetUrl ? 'Meet' : 'Add'}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] px-4 py-3.5">
                    <span className="font-display text-[16px] font-semibold text-[#0F172A] tabular-nums">
                      {coursePrice === 0 ? 'Free' : `PKR ${coursePrice.toLocaleString()}`}
                    </span>
                    <div className="flex items-center gap-2">
                      {canManageCourse && onManageCourse && (
                        <button
                          type="button"
                          onClick={() => onManageCourse(course)}
                          aria-label={`Manage ${course.title}`}
                          title="Manage course learners"
                          className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                        >
                          <UserCog size={15} />
                        </button>
                      )}
                      {isCourseCreator ? (
                        <span className="inline-flex h-[36px] items-center rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12px] font-semibold text-[#0F172A] whitespace-nowrap">
                          Your course
                        </span>
                      ) : course.enrolled ? (
                        <span className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] bg-[#F1F5F9] px-3.5 text-[12.5px] font-semibold text-[#0F172A] whitespace-nowrap">
                          <Check size={14} />
                          <span>Enrolled</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isFull}
                          onClick={() => onToggleEnroll(course.id)}
                          className={`h-[36px] rounded-[10px] px-[16px] text-[13px] font-semibold transition-colors duration-150 whitespace-nowrap ${
                            isFull
                              ? 'border border-[#E2E8F0] bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
                              : 'bg-[#0F172A] text-white hover:bg-[#1E293B] cursor-pointer'
                          }`}
                        >
                          {isFull
                            ? 'Full'
                            : coursePrice > 0
                              ? `Enroll · PKR ${coursePrice.toLocaleString()}`
                              : 'Enroll Free'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Floating Action Button: open to everyone to create courses */}
      {allowCreate && (
        <button
          type="button"
          onClick={onOpenCreateCourse}
          aria-label="Create course"
          title="Create course"
          className="fixed right-7 bottom-7 z-30 flex h-[48px] w-[48px] items-center justify-center rounded-full bg-[#0F172A] text-white transition-transform duration-150 hover:scale-[1.04] hover:bg-[#1E293B] cursor-pointer"
          style={{boxShadow: 'var(--shadow-fab)'}}
        >
          <Plus size={22} strokeWidth={2.5} />
        </button>
      )}

      <ImageCropModal
        file={bannerCropState?.file ?? null}
        shape="rect"
        aspect={3.4}
        title="Adjust course banner"
        saving={uploadingBannerCourseId !== null}
        onCancel={() => {
          setBannerCropState(null);
          bannerTargetCourseIdRef.current = null;
        }}
        onConfirm={(croppedFile) => {
          if (bannerCropState) {
            return uploadCourseBanner(bannerCropState.courseId, croppedFile);
          }
        }}
      />

      {reportingCourse && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setReportingCourse(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Report ${reportingCourse.title}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[16px] border border-[#E2E8F0] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Report course
              </h2>
              <button
                type="button"
                onClick={() => setReportingCourse(null)}
                aria-label="Close report dialog"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-1 text-[12.5px] text-[#64748B]">
              Reporting <strong className="text-[#0F172A]">{reportingCourse.title}</strong>
            </p>
            <form onSubmit={handleSubmitCourseReport} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-[12px] font-semibold text-[#475569]">
                  Reason
                </label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="mt-1 h-[38px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                >
                  {REPORT_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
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
                  placeholder="Share context to help our moderation team review this report..."
                  className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] p-3 text-[13px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReportingCourse(null)}
                  className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-4 text-[13px] font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-[36px] rounded-[10px] bg-[#0F172A] px-4 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                >
                  Submit report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ImageLightbox
        src={lightboxImage?.src}
        alt={lightboxImage?.alt ?? ''}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
