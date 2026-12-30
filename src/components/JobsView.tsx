import React, {useEffect, useRef, useState} from 'react';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Flag,
  Lock,
  MapPin,
  MoreVertical,
  Pencil,
  Plus,
  Share2,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {JobFilter, JobItem, UserProfile} from '../types';
import {
  hasActivePassport,
  hasEmployerPassport,
  hasTalentPassport,
  resolveProfileBadge,
} from '../utils/profileBadge';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {buildOpportunityPath} from '../utils/seoRouter';
import {ImageLightbox} from './ImageLightbox';

interface JobsViewProps {
  jobs: JobItem[];
  profile: UserProfile;
  activeFilter: JobFilter;
  onFilterChange: (filter: JobFilter) => void;
  onApplyJob: (job: JobItem) => void;
  onShowDetails: (job: JobItem) => void;
  onOpenAddJob: () => void;
  onEditJob?: (job: JobItem) => void;
  onDeleteJob: (jobId: string) => void;
  onReportJob?: (jobId: string, reason: string, details: string) => void;
  onViewApplicants?: (job: JobItem) => void;
  onGoToBilling?: () => void;
  onNotify?: (message: string, tone?: 'default' | 'success') => void;
}

const REPORT_REASONS = [
  'Spam or misleading listing',
  'Scam or fraudulent job',
  'Inappropriate or unsafe content',
  'Impersonation',
  'Other',
];

const JOB_FILTERS: JobFilter[] = [
  'All',
  'Remote',
  'Fixed price',
  'Hourly',
];

function getCompanyInitials(company: string): string {
  const parts = company.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export const JobsView: React.FC<JobsViewProps> = ({
  jobs,
  profile,
  activeFilter,
  onFilterChange,
  onApplyJob,
  onShowDetails,
  onOpenAddJob,
  onEditJob,
  onDeleteJob,
  onReportJob,
  onViewApplicants,
  onGoToBilling,
  onNotify,
}) => {
  const [logoLightbox, setLogoLightbox] = useState<{
    src: string;
    alt: string;
    caption: string;
  } | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [reportingJob, setReportingJob] = useState<JobItem | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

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

  const handleShareJob = async (job: JobItem) => {
    setOpenMenuId(null);
    const path = buildOpportunityPath(job.id, job.title);
    const url = `${window.location.origin}${path}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        onNotify?.('Opportunity link copied to clipboard', 'success');
      } else {
        onNotify?.(`Opportunity link ready: ${url}`);
      }
    } catch {
      onNotify?.('Could not copy opportunity link');
    }
  };

  const handleSubmitJobReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingJob) return;
    onReportJob?.(reportingJob.id, reportReason, reportDetails.trim());
    if (!onReportJob) {
      onNotify?.(`Report submitted for "${reportingJob.title}"`, 'success');
    }
    setReportingJob(null);
    setReportReason(REPORT_REASONS[0]);
    setReportDetails('');
  };

  const isOwnerRole = Boolean(profile.isOwner);
  const isVerified = hasActivePassport(profile);
  const isTalent = hasTalentPassport(profile);
  const isEmployer = hasEmployerPassport(profile);
  const badge = resolveProfileBadge(profile.badge, isVerified);
  const isApplicantBadge =
    isOwnerRole || isTalent || (!isEmployer && (badge === 'none' || badge === 'available'));
  const canApply = isOwnerRole || isTalent;

  const filteredJobs = jobs.filter((job) => {
    if (activeFilter === 'Remote') return job.isRemote;
    if (activeFilter === 'Fixed price') return job.pricingType === 'Fixed price';
    if (activeFilter === 'Hourly') return job.pricingType === 'Hourly';
    return true;
  });

  return (
    <div className="relative space-y-5">
      {/* Filter pills (desktop > 700px; mobile <= 700px uses TopBar Filter) */}
      <div className="hidden min-[701px]:flex flex-wrap items-center gap-2">
        {JOB_FILTERS.map((filter) => {
          const active = activeFilter === filter;
          return (
            <button
              key={filter}
              type="button"
              onClick={() => onFilterChange(filter)}
              className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
              }`}
            >
              {filter}
            </button>
          );
        })}
      </div>

      {/* Verification reminder when applicant profile lacks a Silver E-Passport */}
      {!isOwnerRole && !isTalent && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#E2E8F0] bg-[#F1F5F9]/70 px-4 py-3 text-[13px] text-[#0F172A]">
          <div className="flex items-center gap-2.5">
            <ShieldAlert size={16} className="shrink-0 text-[#0F172A]" />
            <span>
              {isEmployer
                ? 'Your Golden E-Passport allows posting jobs and hiring talent. Add a Silver E-Passport to apply to opportunities.'
                : 'You can browse and publish opportunities freely. Get the Silver E-Passport to apply and get hired.'}
            </span>
          </div>
          {onGoToBilling && (
            <button
              type="button"
              onClick={onGoToBilling}
              className="shrink-0 rounded-[9px] bg-[#0F172A] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
            >
              Get E-Passport
            </button>
          )}
        </div>
      )}

      {/* Opportunity Cards Grid */}
      {filteredJobs.length === 0 ? (
        <div
          className="rounded-[16px] border border-[#E2E8F0] bg-white p-8 text-center"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          <p className="text-[14px] text-[#6B7280]">
            {jobs.length === 0
              ? 'No opportunities have been posted yet.'
              : `No opportunities match the "${activeFilter}" filter.`}
          </p>
          {jobs.length === 0 ? (
            <button
              type="button"
              onClick={onOpenAddJob}
              className="mt-3 rounded-[10px] bg-[#0F172A] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
            >
              Post first opportunity
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onFilterChange('All')}
              className="mt-3 rounded-[10px] bg-[#0F172A] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
            >
              Show all opportunities
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredJobs.map((job) => {
            const currentActorId = profile.id || profile.passportId;
            const isOwnJob = Boolean(
              job.postedById && job.postedById === currentActorId
            );
            const canDelete = isOwnJob || isOwnerRole;
            const canViewApplicants = isOwnJob && !job.applied;
            const canApplyThisJob = !isOwnJob && canApply;
            const safeLogoUrl = getSafeImageUrl(job.companyLogoUrl);
            const applyBlockedReason = isOwnJob
              ? 'Locked — you cannot apply to an opportunity you posted'
              : isEmployer && !isTalent
                ? 'Golden E-Passport holders can only post jobs and hire people. Add a Silver E-Passport to apply.'
                : !isTalent
                  ? 'Silver E-Passport is required to apply for opportunities'
                  : !isApplicantBadge
                    ? 'Switch your status to Available or Default in Edit profile to apply'
                    : undefined;

            const isMenuOpen = openMenuId === job.id;
            const canEdit = isOwnJob || isOwnerRole;

            return (
              <article
                key={job.id}
                className="group relative flex flex-col justify-between rounded-[18px] border border-[#E2E8F0] bg-white transition-all duration-150 hover:border-[#CBD5E1]"
                style={{boxShadow: 'var(--shadow-card)'}}
              >
                <div className="p-5 sm:p-6">
                  {/* Card Header: Company Logo + Title/Meta + Rate & Three-dots menu */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      {safeLogoUrl ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLogoLightbox({
                              src: safeLogoUrl,
                              alt: `${job.company} logo`,
                              caption: job.company,
                            });
                          }}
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
                          {getCompanyInitials(job.company)}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <h2 className="font-display text-[16px] font-semibold leading-snug text-[#1F2937] transition-colors group-hover:text-[#0F172A]">
                          {job.title}
                        </h2>
                        <p className="mt-0.5 truncate text-[12px] font-medium text-[#6B7280]">
                          {job.company} · {job.country}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <div className="font-display text-[16px] font-semibold leading-tight text-[#0F172A] tabular-nums">
                        {job.rateLabel}
                      </div>
                      <div
                        ref={isMenuOpen ? menuContainerRef : undefined}
                        className="relative shrink-0"
                      >
                        <button
                          type="button"
                          aria-label={`More options for ${job.title}`}
                          aria-expanded={isMenuOpen}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId((prev) =>
                              prev === job.id ? null : job.id
                            );
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                        >
                          <MoreVertical size={16} />
                        </button>

                        {isMenuOpen && (
                          <div
                            role="menu"
                            className="absolute top-9 right-0 z-40 w-[205px] overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white py-1 shadow-xl"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => void handleShareJob(job)}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#1E293B] hover:bg-[#F8FAFC] cursor-pointer"
                            >
                              <Share2 size={14} className="text-[#475569]" />
                              <span>Share link</span>
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                setReportingJob(job);
                              }}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#1E293B] hover:bg-[#F8FAFC] cursor-pointer"
                            >
                              <Flag size={14} className="text-[#475569]" />
                              <span>Report opportunity</span>
                            </button>

                            {(canEdit || canDelete) && (
                              <>
                                <div className="my-1 border-t border-[#E2E8F0]" />
                                {canEdit && onEditJob && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onEditJob(job);
                                    }}
                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                                  >
                                    <Pencil size={14} className="text-[#0F172A]" />
                                    <span>Edit opportunity</span>
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onDeleteJob(job.id);
                                    }}
                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                                  >
                                    <Trash2 size={14} />
                                    <span>Delete opportunity</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick Key Specs Row */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[#4B5563]">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={13} className="text-[#0F172A]" />
                      <span>{job.isRemote ? 'Remote' : 'On-site'}</span>
                    </span>
                    {job.duration && (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={13} className="text-[#0F172A]" />
                        <span>{job.duration}</span>
                      </span>
                    )}
                    {job.experienceLevel && (
                      <span className="inline-flex items-center gap-1.5">
                        <Briefcase size={13} className="text-[#0F172A]" />
                        <span>{job.experienceLevel}</span>
                      </span>
                    )}
                    {typeof job.positions === 'number' && job.positions > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0F172A] tabular-nums">
                        <Users size={12} className="text-[#0F172A]" />
                        <span>
                          {job.positions} {job.positions === 1 ? 'position' : 'positions'}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* 5-line Clamped Description */}
                  {job.description && (
                    <p className="mt-3.5 line-clamp-5 break-words [overflow-wrap:anywhere] text-[13px] leading-[1.52] text-[#4B5563]">
                      {job.description}
                    </p>
                  )}
                </div>

                {/* Hairline Footer Divider + Timestamp & Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-5 py-3.5 sm:px-6">
                  <span className="text-[12px] font-medium text-[#6B7280]">
                    Posted {job.postedAgo}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">

                    {canViewApplicants && onViewApplicants && (
                      <button
                        type="button"
                        onClick={() => onViewApplicants(job)}
                        className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] border border-[#0F172A] bg-[#F1F5F9] px-3.5 text-[13px] font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#E2E8F0] cursor-pointer whitespace-nowrap"
                      >
                        <Users size={14} className="text-[#0F172A]" />
                        <span>Applicants</span>
                        {typeof job.applicantsCount === 'number' &&
                          job.applicantsCount > 0 && (
                            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0F172A] px-1.5 text-[11px] font-semibold text-white tabular-nums">
                              {job.applicantsCount > 999
                                ? '999+'
                                : job.applicantsCount}
                            </span>
                          )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onShowDetails(job)}
                      className="h-[36px] rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 text-[13px] font-semibold text-[#0F172A] transition-colors duration-150 hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
                    >
                      Show details
                    </button>

                    {!isOwnJob && (
                      <button
                        type="button"
                        disabled={!job.applied && !canApplyThisJob}
                        title={
                          job.applied
                            ? job.myApplicationStatus === 'hired'
                              ? 'Hired'
                              : job.myApplicationStatus === 'rejected'
                                ? 'Application rejected'
                                : 'Applied'
                            : applyBlockedReason
                        }
                        onClick={() => onApplyJob(job)}
                        className={`inline-flex h-[36px] items-center gap-1.5 rounded-[10px] px-[18px] text-[13px] font-semibold transition-colors duration-150 whitespace-nowrap ${
                          job.applied
                            ? job.myApplicationStatus === 'hired'
                              ? 'border border-[#16A34A] bg-[#DCFCE7] text-[#15803D] hover:bg-[#BBF7D0] cursor-pointer'
                              : job.myApplicationStatus === 'rejected'
                                ? 'border border-[#DC2626] bg-[#FEE2E2] text-[#B91C1C] hover:bg-[#FECACA] cursor-pointer'
                                : 'border border-[#0F172A] bg-white text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer'
                            : canApplyThisJob
                              ? 'bg-[#0F172A] text-white hover:bg-[#1E293B] cursor-pointer'
                              : 'border border-[#E2E8F0] bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
                        }`}
                      >
                        {job.applied ? (
                          <CheckCircle2 size={14} />
                        ) : !canApplyThisJob ? (
                          <Lock size={13} />
                        ) : null}
                        <span>
                          {job.applied
                            ? job.myApplicationStatus === 'hired'
                              ? 'Hired'
                              : job.myApplicationStatus === 'rejected'
                                ? 'Rejected'
                                : 'Applied'
                            : 'Apply'}
                        </span>
                      </button>
                    )}

                    {isOwnJob && !onViewApplicants && (
                      <span className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] border border-[#E2E8F0] bg-[#F3F4F6] px-[14px] text-[13px] font-semibold text-[#6B7280] whitespace-nowrap">
                        <Lock size={13} />
                        <span>Your job</span>
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Floating Action Button: open to everyone to post an opportunity */}
      <button
        type="button"
        onClick={onOpenAddJob}
        aria-label="Add opportunity"
        title="Add opportunity"
        className="fixed right-7 bottom-7 z-30 flex h-[48px] w-[48px] items-center justify-center rounded-full bg-[#0F172A] text-white transition-transform duration-150 hover:scale-[1.04] hover:bg-[#1E293B] cursor-pointer"
        style={{boxShadow: 'var(--shadow-fab)'}}
      >
        <Plus size={22} strokeWidth={2.5} />
      </button>

      {reportingJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setReportingJob(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Report ${reportingJob.title}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[16px] border border-[#E2E8F0] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Report opportunity
              </h2>
              <button
                type="button"
                onClick={() => setReportingJob(null)}
                aria-label="Close report dialog"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-1 text-[12.5px] text-[#64748B]">
              Reporting <strong className="text-[#0F172A]">{reportingJob.title}</strong>
            </p>
            <form onSubmit={handleSubmitJobReport} className="mt-4 space-y-3.5">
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
                  onClick={() => setReportingJob(null)}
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
        src={logoLightbox?.src}
        alt={logoLightbox?.alt ?? ''}
        caption={logoLightbox?.caption}
        onClose={() => setLogoLightbox(null)}
      />
    </div>
  );
};
