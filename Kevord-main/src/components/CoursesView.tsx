import React, {useRef, useState} from 'react';
import {
  Check,
  ExternalLink,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
  UserCog,
  Video,
  X,
} from 'lucide-react';
import type {CourseCategory, CourseItem} from '../types';
import {uploadMediaFile} from '../services/storageService';
import {ImageCropModal} from './ImageCropModal';
import {normalizeGoogleMeetLink} from '../utils/meetingLink';
import {
  ALLOWED_BANNER_MIME_TYPES,
  getSafeImageUrl,
  MAX_BANNER_FILE_BYTES,
} from '../utils/safeImageUrl';
import {formatCompactCount} from '../utils/formatCount';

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
}

const CATEGORIES: CourseCategory[] = [
  'All',
  'Enrolled',
  'Frontend',
  'Cloud',
  'Security',
  'Systems',
];

const SHADE_CLASSES: Record<0 | 1 | 2, string> = {
  0: 'bg-[#DDD6FE]',
  1: 'bg-[#C4B5FD]',
  2: 'bg-[#EDE9FE]',
};

export const CoursesView: React.FC<CoursesViewProps> = ({
  courses,
  selectedCategory,
  isAdmin = false,
  isOwner = false,
  isInstructor = false,
  canCreateCourse,
  needsVerificationToCreate = false,
  currentUserId = '',
  onCategoryChange,
  onToggleEnroll,
  onOpenCreateCourse,
  onGoToBilling,
  onDeleteCourse,
  onManageCourse,
  onUpdateMeetingLink,
  onUpdateBanner,
  onOpenCourseDetail,
}) => {
  const allowCreate =
    canCreateCourse !== undefined
      ? canCreateCourse
      : Boolean(isOwner || isInstructor);

  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkError, setLinkError] = useState('');
  const [savingLink, setSavingLink] = useState(false);

  const [uploadingBannerCourseId, setUploadingBannerCourseId] = useState<string | null>(null);
  const [bannerErrorByCourse, setBannerErrorByCourse] = useState<Record<string, string>>({});
  const [bannerCropState, setBannerCropState] = useState<{
    courseId: string;
    file: File;
  } | null>(null);
  const bannerTargetCourseIdRef = useRef<string | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);

  const enrolledCount = courses.filter((c) => Boolean(c.enrolled)).length;

  const visibleCourses =
    selectedCategory === 'All'
      ? courses
      : selectedCategory === 'Enrolled'
        ? courses.filter((c) => Boolean(c.enrolled))
        : courses.filter((c) => c.category === selectedCategory);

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
          const showCount = category === 'Enrolled' && enrolledCount > 0;
          return (
            <button
              key={category}
              type="button"
              onClick={() => onCategoryChange(category)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#6D28D9] text-white'
                  : 'bg-[#EDE9FE] text-[#6D28D9] hover:bg-[#DDD6FE]'
              }`}
            >
              <span>{category}</span>
              {showCount && (
                <span
                  className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums ${
                    active ? 'bg-white/25 text-white' : 'bg-[#6D28D9] text-white'
                  }`}
                >
                  {formatCompactCount(enrolledCount)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {needsVerificationToCreate && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#DDD6FE] bg-[#F8F7FC] px-4 py-3 text-[13px] text-[#4C1D95]">
          <span>
            Only Instructors or Owners can publish new courses.
          </span>
        </div>
      )}

      {visibleCourses.length === 0 ? (
        <div
          className="rounded-[16px] border border-[#E7E6EB] bg-white p-8 text-center"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          <p className="text-[14px] text-[#6B7280]">
            {courses.length === 0
              ? allowCreate
                ? 'No courses have been created yet. Publish the first course for learners.'
                : 'No courses are available yet. Courses published by Instructors or Owners will appear here.'
              : selectedCategory === 'Enrolled'
                ? "You haven't enrolled in any courses yet."
                : `No courses match the "${selectedCategory}" category.`}
          </p>
          <div className="mt-3 flex justify-center gap-2.5">
            {courses.length === 0 ? (
              allowCreate ? (
                <button
                  type="button"
                  onClick={onOpenCreateCourse}
                  className="rounded-[10px] bg-[#6D28D9] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#5B21B6] cursor-pointer"
                >
                  Create first course
                </button>
              ) : null
            ) : (
              <button
                type="button"
                onClick={() => onCategoryChange('All')}
                className="rounded-[10px] bg-[#6D28D9] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#5B21B6] cursor-pointer"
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
            const safeCreatorAvatarUrl = getSafeImageUrl(course.creatorAvatarUrl);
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

            return (
              <article
                key={course.id}
                className="flex flex-col justify-between overflow-hidden rounded-[16px] border border-[#E7E6EB] bg-white"
                style={{boxShadow: 'var(--shadow-card)'}}
              >
                {/* Full-width edge-to-edge banner with optional creator/owner upload control */}
                <div className="relative">
                  <div
                    className={`relative h-[108px] w-full shrink-0 overflow-hidden border-b border-[#E7E6EB]/70 ${SHADE_CLASSES[course.shadeVariant]}`}
                  >
                    {safeBannerUrl && (
                      <img
                        src={safeBannerUrl}
                        alt={`${course.title} banner`}
                        decoding="sync"
                        className="h-full w-full object-cover object-center"
                      />
                    )}
                    {canEditBanner && (
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isUploadingBanner}
                        onClick={() => triggerBannerUpload(course.id)}
                        title={safeBannerUrl ? 'Change banner' : 'Upload banner'}
                        aria-label={safeBannerUrl ? 'Change course banner' : 'Upload course banner'}
                        className="inline-flex h-[28px] items-center gap-1 rounded-[8px] border border-[#E7E6EB] bg-white/92 px-2 text-[11px] font-semibold text-[#4C1D95] shadow-sm transition-colors hover:bg-white disabled:opacity-60 cursor-pointer"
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
                          onClick={() => void handleRemoveBanner(course.id)}
                          title="Remove banner"
                          aria-label="Remove course banner"
                          className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[8px] border border-[#E7E6EB] bg-white/92 text-[#4B5563] shadow-sm transition-colors hover:border-[#FECACA] hover:bg-[#FEE2E2] hover:text-[#DC2626] disabled:opacity-60 cursor-pointer"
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
                    {/* Overlapping Instructor / Creator Profile Pic */}
                    <div className="relative z-10 -mt-7 mb-2.5 flex items-center gap-2.5">
                      <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-white bg-[#C4B5FD] font-display text-[16px] font-semibold text-[#4C1D95] shadow-sm">
                        {safeCreatorAvatarUrl ? (
                          <img
                            src={safeCreatorAvatarUrl}
                            alt={course.instructor}
                            decoding="sync"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          creatorInitials
                        )}
                      </div>
                    </div>

                    {onOpenCourseDetail ? (
                      <button
                        type="button"
                        onClick={() => onOpenCourseDetail(course)}
                        className="font-display text-left text-[15px] font-semibold leading-snug text-[#1F2937] hover:text-[#6D28D9] transition-colors cursor-pointer"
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
                    {course.ownerName && course.ownerName !== course.instructor && (
                      <p className="mt-0.5 text-[11.5px] text-[#6B7280]">
                        Owner: {course.ownerName}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#EDE9FE] px-3 py-0.5 text-[12px] font-semibold text-[#4C1D95] whitespace-nowrap">
                        {course.level}
                      </span>
                      <span className="rounded-full bg-[#EDE9FE] px-3 py-0.5 text-[12px] font-semibold text-[#4C1D95] tabular-nums whitespace-nowrap">
                        {course.seatsLeft === null
                          ? 'Unlimited seats'
                          : `${course.seatsLeft} seats left`}
                      </span>
                    </div>

                    {/* Google Meet live session button & owner/creator editor */}
                    {canViewMeetingSection && (
                      <div className="mt-3.5 rounded-[12px] border border-[#E7E6EB] bg-[#F8F7FC] p-2.5">
                        {isEditing ? (
                          <div className="space-y-2">
                            <label className="block text-[11px] font-semibold text-[#4C1D95]">
                              Google Meet link
                            </label>
                            <input
                              type="text"
                              value={linkDraft}
                              onChange={(e) => {
                                setLinkDraft(e.target.value);
                                if (linkError) setLinkError('');
                              }}
                              placeholder="https://meet.google.com/abc-defg-hij"
                              className="h-[34px] w-full rounded-[9px] border border-[#DDD6FE] bg-white px-2.5 text-[12px] text-[#1F2937] focus:border-[#6D28D9] focus:outline-none"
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
                                className="inline-flex h-[28px] items-center gap-1 rounded-[7px] border border-[#E7E6EB] bg-white px-2.5 text-[11px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                              >
                                <X size={12} />
                                <span>Cancel</span>
                              </button>
                              <button
                                type="button"
                                disabled={savingLink}
                                onClick={() => void saveMeetingLink(course.id)}
                                className="inline-flex h-[28px] items-center gap-1 rounded-[7px] bg-[#6D28D9] px-2.5 text-[11px] font-semibold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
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
                                className="inline-flex h-[32px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[#4338CA] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#3730A3] whitespace-nowrap"
                              >
                                <Video size={14} className="shrink-0" />
                                <span className="truncate">Join Google Meet</span>
                                <ExternalLink size={12} className="shrink-0 opacity-85" />
                              </a>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="inline-flex h-[32px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-[#E7E6EB] bg-white px-3 text-[12px] font-semibold text-[#9CA3AF] cursor-not-allowed whitespace-nowrap"
                              >
                                <Video size={14} className="shrink-0" />
                                <span className="truncate">No Meet link yet</span>
                              </button>
                            )}

                            {canEditMeetingLink && (
                              <button
                                type="button"
                                onClick={() => startEditingLink(course)}
                                title={safeMeetUrl ? 'Edit Google Meet link' : 'Add Google Meet link'}
                                aria-label={safeMeetUrl ? 'Edit Google Meet link' : 'Add Google Meet link'}
                                className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-[8px] border border-[#DDD6FE] bg-white px-2.5 text-[11.5px] font-semibold text-[#4C1D95] transition-colors hover:bg-[#EDE9FE] cursor-pointer"
                              >
                                <Pencil size={12} />
                                <span>{safeMeetUrl ? 'Edit' : 'Add'}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-[#E7E6EB] px-4 py-3.5">
                    <span className="font-display text-[16px] font-semibold text-[#4C1D95] tabular-nums">
                      {coursePrice === 0 ? 'Free' : `PKR ${coursePrice.toLocaleString()}`}
                    </span>
                    <div className="flex items-center gap-2">
                      {canManageCourse && onManageCourse && (
                        <button
                          type="button"
                          onClick={() => onManageCourse(course)}
                          aria-label={`Manage ${course.title}`}
                          title="Manage course learners"
                          className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#DDD6FE] bg-white text-[#4C1D95] transition-colors hover:bg-[#EDE9FE] cursor-pointer"
                        >
                          <UserCog size={15} />
                        </button>
                      )}
                      {isAdmin && onDeleteCourse && (
                        <button
                          type="button"
                          onClick={() => onDeleteCourse(course.id)}
                          aria-label={`Delete ${course.title}`}
                          title="Delete course"
                          className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#E7E6EB] bg-white text-[#6B7280] transition-colors hover:border-[#FECACA] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                      {isCourseCreator ? (
                        <span className="inline-flex h-[36px] items-center rounded-[10px] border border-[#DDD6FE] bg-[#F8F7FC] px-3.5 text-[12.5px] font-semibold text-[#4C1D95] whitespace-nowrap">
                          Your course
                        </span>
                      ) : course.enrolled ? (
                        <span className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] border border-[#C4B5FD] bg-[#EDE9FE] px-3.5 text-[12.5px] font-semibold text-[#4C1D95] whitespace-nowrap">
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
                              ? 'border border-[#E7E6EB] bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
                              : 'bg-[#6D28D9] text-white hover:bg-[#5B21B6] cursor-pointer'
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

      {/* Floating Action Button: Verified Owner & Instructor course creation */}
      {allowCreate && (
        <button
          type="button"
          onClick={onOpenCreateCourse}
          aria-label="Create course"
          title="Create course"
          className="fixed right-7 bottom-7 z-30 flex h-[48px] w-[48px] items-center justify-center rounded-full bg-[#6D28D9] text-white transition-transform duration-150 hover:scale-[1.04] hover:bg-[#5B21B6] cursor-pointer"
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
    </div>
  );
};
