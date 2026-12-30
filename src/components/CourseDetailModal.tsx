import React, {useEffect, useState} from 'react';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Pencil,
  Video,
  X,
} from 'lucide-react';
import type {CourseItem} from '../types';
import {normalizeGoogleMeetLink} from '../utils/meetingLink';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {ImageLightbox} from './ImageLightbox';

interface CourseDetailModalProps {
  course: CourseItem | null;
  currentUserId?: string;
  isOwner?: boolean;
  onClose: () => void;
  onToggleEnroll: (courseId: string) => void;
  onEditCourse?: (course: CourseItem) => void;
  onUpdateMeetingLink?: (
    courseId: string,
    meetingLink: string
  ) => Promise<void> | void;
}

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

export const CourseDetailModal: React.FC<CourseDetailModalProps> = ({
  course,
  currentUserId = '',
  isOwner = false,
  onClose,
  onToggleEnroll,
  onEditCourse,
  onUpdateMeetingLink,
}) => {
  const [copied, setCopied] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
    caption: string;
  } | null>(null);
  const [editingMeet, setEditingMeet] = useState(false);
  const [meetDraft, setMeetDraft] = useState('');
  const [meetError, setMeetError] = useState('');
  const [savingMeet, setSavingMeet] = useState(false);

  useEffect(() => {
    setEditingMeet(false);
    setMeetDraft(course?.meetingLink ?? '');
    setMeetError('');
  }, [course?.id, course?.meetingLink]);

  if (!course) return null;

  const isCourseCreator = Boolean(currentUserId && course.creatorId === currentUserId);
  const canManageMeet = Boolean((isCourseCreator || isOwner) && onUpdateMeetingLink);
  const safeBannerUrl = getSafeImageUrl(course.bannerUrl);
  const safeImageUrl =
    getSafeImageUrl(course.imageUrl) || getSafeImageUrl(course.creatorAvatarUrl);
  const safeMeetUrl = course.meetingLink
    ? normalizeGoogleMeetLink(course.meetingLink).value
    : null;
  const isFull = course.seatsLeft === 0 && !course.enrolled;
  const coursePrice = Math.max(0, Number(course.price) || 0);
  const benefitLines = course.benefits
    ? course.benefits
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

  const handleCopyUrl = () => {
    void navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleSaveMeet = async () => {
    if (!onUpdateMeetingLink || savingMeet) return;
    const check = normalizeGoogleMeetLink(meetDraft);
    if (!check.valid) {
      setMeetError(check.error || 'Enter a valid Google Meet link.');
      return;
    }
    setSavingMeet(true);
    setMeetError('');
    try {
      await onUpdateMeetingLink(course.id, check.value ?? '');
      setEditingMeet(false);
    } catch (err) {
      setMeetError(
        err instanceof Error ? err.message : 'Could not update Google Meet link.'
      );
    } finally {
      setSavingMeet(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="course-detail-title"
        className="flex max-h-[90vh] w-full max-w-[640px] flex-col overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`relative h-[164px] w-full shrink-0 overflow-hidden border-b border-[#E2E8F0] ${SHADE_CLASSES[course.shadeVariant]}`}
        >
          {safeBannerUrl && (
            <button
              type="button"
              onClick={() =>
                setLightboxImage({
                  src: safeBannerUrl,
                  alt: `${course.title} banner`,
                  caption: `${course.title} — Banner`,
                })
              }
              title="View full banner"
              aria-label={`View ${course.title} banner`}
              className="block h-full w-full cursor-zoom-in"
            >
              <img
                src={safeBannerUrl}
                alt={`${course.title} banner`}
                className="h-full w-full object-cover"
              />
            </button>
          )}
          <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
            {(isCourseCreator || isOwner) && onEditCourse && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditCourse(course);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white/95 px-2.5 text-[11.5px] font-semibold text-[#0F172A] shadow-sm hover:bg-white cursor-pointer"
              >
                <Pencil size={13} />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white/95 px-2.5 text-[11.5px] font-semibold text-[#0F172A] shadow-sm hover:bg-white cursor-pointer"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? 'Copied URL' : 'Share URL'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close course details"
              className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-[#E2E8F0] bg-white/95 text-[#4B5563] shadow-sm hover:bg-white hover:text-[#1F2937] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            {safeImageUrl ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({
                    src: safeImageUrl,
                    alt: course.title,
                    caption: course.title,
                  })
                }
                title="View full image"
                aria-label={`View ${course.title} image`}
                className="relative z-10 -mt-10 flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border-[3.5px] border-white bg-[#CBD5E1] shadow-md cursor-zoom-in"
              >
                <img
                  src={safeImageUrl}
                  alt={course.title}
                  className="h-full w-full object-cover"
                />
              </button>
            ) : null}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0F172A]">
                  {course.category}
                </span>
                <span className="rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#4B5563]">
                  {course.level}
                </span>
                <span className="rounded-full bg-[#F8FAFC] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0F172A] tabular-nums">
                  {course.seatsLeft === null
                    ? 'Unlimited seats'
                    : `${course.seatsLeft} seats left`}
                </span>
                {course.duration && (
                  <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11.5px] font-medium text-[#475569]">
                    {course.duration}
                  </span>
                )}
              </div>
              <h1
                id="course-detail-title"
                className="font-display mt-2 text-[21px] font-semibold leading-snug text-[#1F2937]"
              >
                {course.title}
              </h1>
              <p className="mt-1 text-[13.5px] text-[#6B7280]">
                Instructor: <span className="font-medium text-[#374151]">{course.instructor}</span>
              </p>
            </div>
          </div>

          {(course.startDate || course.endDate || course.dailyTime) && (
            <div className="grid grid-cols-1 gap-2.5 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  <Calendar size={12} className="text-[#0F172A]" />
                  <span>Start date</span>
                </div>
                <div className="mt-1 text-[13px] font-semibold text-[#0F172A]">
                  {course.startDate ? formatShortDate(course.startDate) : 'TBD'}
                </div>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  <Calendar size={12} className="text-[#0F172A]" />
                  <span>End date</span>
                </div>
                <div className="mt-1 text-[13px] font-semibold text-[#0F172A]">
                  {course.endDate ? formatShortDate(course.endDate) : 'TBD'}
                </div>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  <Clock size={12} className="text-[#0F172A]" />
                  <span>Daily time</span>
                </div>
                <div className="mt-1 text-[13px] font-semibold text-[#0F172A]">
                  {course.dailyTime ? formatDailyTime(course.dailyTime) : 'TBD'}
                </div>
              </div>
            </div>
          )}

          <div className="rounded-[12px] border border-[#E2E8F0] bg-white p-3.5 text-[13.5px] leading-[1.55] text-[#374151]">
            <h3 className="mb-1 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#64748B]">
              Description
            </h3>
            {course.description ||
              `Structured live cohort covering ${course.category} foundations and real-world implementation at the ${course.level} level, taught by ${course.instructor}.`}
          </div>

          {benefitLines.length > 0 && (
            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#64748B]">
                Course benefits
              </h3>
              <ul className="space-y-1.5 text-[13px] text-[#1E293B]">
                {benefitLines.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check size={14} className="mt-0.5 shrink-0 text-[#1E3A8A]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(course.enrolled || isCourseCreator || isOwner) && (
            <div className="space-y-2.5 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[#0F172A]">
                  Daily Live Class (Google Meet)
                </span>
                {canManageMeet && !editingMeet && (
                  <button
                    type="button"
                    onClick={() => {
                      setMeetDraft(course.meetingLink ?? '');
                      setMeetError('');
                      setEditingMeet(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-[7px] border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <Pencil size={11} />
                    <span>{safeMeetUrl ? 'Update link' : 'Add Meet link'}</span>
                  </button>
                )}
              </div>

              {editingMeet ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={meetDraft}
                    onChange={(e) => {
                      setMeetDraft(e.target.value);
                      if (meetError) setMeetError('');
                    }}
                    placeholder="https://meet.google.com/abc-defg-hij"
                    className="h-[36px] w-full rounded-[9px] border border-[#E2E8F0] bg-white px-3 text-[12.5px] text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  />
                  {meetError && (
                    <p className="text-[11.5px] font-medium text-[#DC2626]">{meetError}</p>
                  )}
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      disabled={savingMeet}
                      onClick={() => setEditingMeet(false)}
                      className="h-[30px] rounded-[8px] border border-[#E2E8F0] bg-white px-3 text-[11.5px] font-semibold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingMeet}
                      onClick={() => void handleSaveMeet()}
                      className="h-[30px] rounded-[8px] bg-[#0F172A] px-3 text-[11.5px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                    >
                      {savingMeet ? 'Saving...' : 'Save link'}
                    </button>
                  </div>
                </div>
              ) : safeMeetUrl ? (
                <a
                  href={safeMeetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-[38px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#1E3A8A] px-4 text-[13px] font-semibold text-white hover:bg-[#0F172A]"
                >
                  <Video size={15} />
                  <span>Join Google Meet Session</span>
                  <ExternalLink size={13} />
                </a>
              ) : (
                <p className="text-[12px] text-[#64748B]">
                  No Google Meet link has been posted for today&apos;s session yet.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-5 py-4 sm:px-6">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
              Course fee
            </div>
            <div className="font-display text-[20px] font-semibold text-[#0F172A] tabular-nums">
              {coursePrice === 0 ? 'Free' : `PKR ${coursePrice.toLocaleString()}`}
            </div>
          </div>

          {isCourseCreator ? (
            <span className="inline-flex h-[40px] items-center rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-4 text-[13px] font-semibold text-[#0F172A]">
              Your course
            </span>
          ) : course.enrolled ? (
            <span className="inline-flex h-[40px] items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] bg-[#F1F5F9] px-4 text-[13px] font-semibold text-[#0F172A]">
              <Check size={15} />
              <span>Enrolled</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={isFull}
              onClick={() => onToggleEnroll(course.id)}
              className={`h-[40px] rounded-[10px] px-5 text-[13.5px] font-semibold transition-colors ${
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

      <ImageLightbox
        src={lightboxImage?.src}
        alt={lightboxImage?.alt ?? ''}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
