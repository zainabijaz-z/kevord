import React, {useState} from 'react';
import {Check, Copy, ExternalLink, Video, X} from 'lucide-react';
import type {CourseItem} from '../types';
import {normalizeGoogleMeetLink} from '../utils/meetingLink';
import {getSafeImageUrl} from '../utils/safeImageUrl';

interface CourseDetailModalProps {
  course: CourseItem | null;
  currentUserId?: string;
  onClose: () => void;
  onToggleEnroll: (courseId: string) => void;
}

const SHADE_CLASSES: Record<0 | 1 | 2, string> = {
  0: 'bg-[#DDD6FE]',
  1: 'bg-[#C4B5FD]',
  2: 'bg-[#EDE9FE]',
};

export const CourseDetailModal: React.FC<CourseDetailModalProps> = ({
  course,
  currentUserId = '',
  onClose,
  onToggleEnroll,
}) => {
  const [copied, setCopied] = useState(false);

  if (!course) return null;

  const isCourseCreator = Boolean(currentUserId && course.creatorId === currentUserId);
  const safeBannerUrl = getSafeImageUrl(course.bannerUrl);
  const safeMeetUrl = course.meetingLink
    ? normalizeGoogleMeetLink(course.meetingLink).value
    : null;
  const isFull = course.seatsLeft === 0 && !course.enrolled;
  const coursePrice = Math.max(0, Number(course.price) || 0);

  const handleCopyUrl = () => {
    void navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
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
        className="w-full max-w-[600px] overflow-hidden rounded-[18px] border border-[#E7E6EB] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`relative h-[156px] w-full overflow-hidden border-b border-[#E7E6EB] ${SHADE_CLASSES[course.shadeVariant]}`}
        >
          {safeBannerUrl && (
            <img
              src={safeBannerUrl}
              alt={`${course.title} banner`}
              className="h-full w-full object-cover"
            />
          )}
          <div className="absolute top-3 right-3 flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[#E7E6EB] bg-white/95 px-2.5 text-[11.5px] font-semibold text-[#4C1D95] shadow-sm hover:bg-white cursor-pointer"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? 'Copied URL' : 'Share URL'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close course details"
              className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-[#E7E6EB] bg-white/95 text-[#4B5563] shadow-sm hover:bg-white hover:text-[#1F2937] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#4C1D95]">
                {course.category}
              </span>
              <span className="rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#4B5563]">
                {course.level}
              </span>
              <span className="rounded-full bg-[#F8F7FC] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#6B7280] tabular-nums">
                {course.seatsLeft === null
                  ? 'Unlimited seats'
                  : `${course.seatsLeft} seats left`}
              </span>
            </div>
            <h1
              id="course-detail-title"
              className="font-display mt-2.5 text-[22px] font-semibold leading-snug text-[#1F2937]"
            >
              {course.title}
            </h1>
            <p className="mt-1 text-[13.5px] text-[#6B7280]">
              Instructor: <span className="font-medium text-[#374151]">{course.instructor}</span>
              {course.ownerName && course.ownerName !== course.instructor && (
                <>
                  {' '}
                  · Owner: <span className="font-medium text-[#374151]">{course.ownerName}</span>
                </>
              )}
            </p>
          </div>

          <div className="rounded-[12px] border border-[#E7E6EB] bg-[#F8F7FC] p-3.5 text-[13px] text-[#374151]">
            Structured live cohort covering <strong>{course.category}</strong> foundations and
            real-world implementation at the <strong>{course.level}</strong> level, taught by{' '}
            <strong>{course.instructor}</strong>.
          </div>

          {(course.enrolled || isCourseCreator) && safeMeetUrl && (
            <a
              href={safeMeetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-[38px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#4338CA] px-4 text-[13px] font-semibold text-white hover:bg-[#3730A3]"
            >
              <Video size={15} />
              <span>Join Google Meet Session</span>
              <ExternalLink size={13} />
            </a>
          )}

          <div className="flex items-center justify-between gap-3 border-t border-[#E7E6EB] pt-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                Tuition
              </div>
              <div className="font-display text-[20px] font-semibold text-[#4C1D95] tabular-nums">
                {coursePrice === 0 ? 'Free' : `PKR ${coursePrice.toLocaleString()}`}
              </div>
            </div>

            {isCourseCreator ? (
              <span className="inline-flex h-[40px] items-center rounded-[10px] border border-[#DDD6FE] bg-[#F8F7FC] px-4 text-[13px] font-semibold text-[#4C1D95]">
                Your course
              </span>
            ) : course.enrolled ? (
              <span className="inline-flex h-[40px] items-center gap-1.5 rounded-[10px] border border-[#C4B5FD] bg-[#EDE9FE] px-4 text-[13px] font-semibold text-[#4C1D95]">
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
    </div>
  );
};
