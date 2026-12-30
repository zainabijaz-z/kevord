import React from 'react';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Plus,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import type {JobFilter, JobItem, UserProfile} from '../types';
import {
  hasActivePassport,
  hasEmployerPassport,
  hasTalentPassport,
  resolveProfileBadge,
} from '../utils/profileBadge';

interface JobsViewProps {
  jobs: JobItem[];
  profile: UserProfile;
  activeFilter: JobFilter;
  onFilterChange: (filter: JobFilter) => void;
  onApplyJob: (job: JobItem) => void;
  onShowDetails: (job: JobItem) => void;
  onOpenAddJob: () => void;
  onDeleteJob: (jobId: string) => void;
  onViewApplicants?: (job: JobItem) => void;
  onGoToBilling?: () => void;
}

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
  onDeleteJob,
  onViewApplicants,
  onGoToBilling,
}) => {
  const isOwnerRole = Boolean(profile.isOwner);
  const isVerified = hasActivePassport(profile);
  const isTalent = hasTalentPassport(profile);
  const isEmployer = hasEmployerPassport(profile);
  const badge = resolveProfileBadge(profile.badge, isVerified);
  const isHiring = isEmployer || isOwnerRole;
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
                  ? 'bg-[#6D28D9] text-white'
                  : 'bg-[#EDE9FE] text-[#6D28D9] hover:bg-[#DDD6FE]'
              }`}
            >
              {filter}
            </button>
          );
        })}
      </div>

      {/* Verification reminder when applicant profile lacks a Silver E-Passport */}
      {!isOwnerRole && !isTalent && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#DDD6FE] bg-[#EDE9FE]/70 px-4 py-3 text-[13px] text-[#4C1D95]">
          <div className="flex items-center gap-2.5">
            <ShieldAlert size={16} className="shrink-0 text-[#6D28D9]" />
            <span>
              {isEmployer
                ? 'Your Golden E-Passport allows posting jobs and hiring talent. Add a Silver E-Passport to apply to opportunities.'
                : 'You can browse all opportunities freely. Get the Silver E-Passport to apply and get hired.'}
            </span>
          </div>
          {onGoToBilling && (
            <button
              type="button"
              onClick={onGoToBilling}
              className="shrink-0 rounded-[9px] bg-[#6D28D9] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#5B21B6] cursor-pointer whitespace-nowrap"
            >
              Get E-Passport
            </button>
          )}
        </div>
      )}

      {/* Opportunity Cards Grid */}
      {filteredJobs.length === 0 ? (
        <div
          className="rounded-[16px] border border-[#E7E6EB] bg-white p-8 text-center"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          <p className="text-[14px] text-[#6B7280]">
            {jobs.length === 0
              ? 'No opportunities have been posted yet.'
              : `No opportunities match the "${activeFilter}" filter.`}
          </p>
          {jobs.length === 0 ? (
            isHiring ? (
              <button
                type="button"
                onClick={onOpenAddJob}
                className="mt-3 rounded-[10px] bg-[#6D28D9] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#5B21B6] cursor-pointer"
              >
                Post first opportunity
              </button>
            ) : null
          ) : (
            <button
              type="button"
              onClick={() => onFilterChange('All')}
              className="mt-3 rounded-[10px] bg-[#6D28D9] px-[18px] py-2 text-[13px] font-semibold text-white hover:bg-[#5B21B6] cursor-pointer"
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
            const applyBlockedReason = isOwnJob
              ? 'Locked — you cannot apply to an opportunity you posted'
              : isEmployer && !isTalent
                ? 'Golden E-Passport holders can only post jobs and hire people. Add a Silver E-Passport to apply.'
                : !isTalent
                  ? 'Silver E-Passport is required to apply for opportunities'
                  : !isApplicantBadge
                    ? 'Switch your status to Available or Default in Edit profile to apply'
                    : undefined;

            return (
              <article
                key={job.id}
                className="group flex flex-col justify-between overflow-hidden rounded-[18px] border border-[#E7E6EB] bg-white transition-all duration-150 hover:border-[#C4B5FD]"
                style={{boxShadow: 'var(--shadow-card)'}}
              >
                <div className="p-5 sm:p-6">
                  {/* Card Header: Company Badge + Title/Meta + Prominent Compensation */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <div className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[12px] border border-[#DDD6FE] bg-[#EDE9FE] font-display text-[15px] font-semibold text-[#4C1D95]">
                        {getCompanyInitials(job.company)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className="font-display text-[16px] font-semibold leading-snug text-[#1F2937] transition-colors group-hover:text-[#4C1D95]">
                          {job.title}
                        </h2>
                        <p className="mt-0.5 truncate text-[12px] font-medium text-[#6B7280]">
                          {job.company} · {job.country}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 font-display text-[16px] font-semibold leading-tight text-[#4C1D95] tabular-nums">
                      {job.rateLabel}
                    </div>
                  </div>

                  {/* Quick Key Specs Row */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[#4B5563]">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={13} className="text-[#6D28D9]" />
                      <span>{job.isRemote ? 'Remote' : 'On-site'}</span>
                    </span>
                    {job.duration && (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={13} className="text-[#6D28D9]" />
                        <span>{job.duration}</span>
                      </span>
                    )}
                    {job.experienceLevel && (
                      <span className="inline-flex items-center gap-1.5">
                        <Briefcase size={13} className="text-[#6D28D9]" />
                        <span>{job.experienceLevel}</span>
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
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E6EB] bg-white px-5 py-3.5 sm:px-6">
                  <span className="text-[12px] font-medium text-[#6B7280]">
                    Posted {job.postedAgo}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDeleteJob(job.id)}
                        aria-label="Delete opportunity"
                        title="Delete opportunity"
                        className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[#E7E6EB] bg-white text-[#6B7280] transition-colors duration-150 hover:border-[#FECACA] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}

                    {canViewApplicants && onViewApplicants && (
                      <button
                        type="button"
                        onClick={() => onViewApplicants(job)}
                        className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] border border-[#6D28D9] bg-[#EDE9FE] px-3.5 text-[13px] font-semibold text-[#4C1D95] transition-colors duration-150 hover:bg-[#DDD6FE] cursor-pointer whitespace-nowrap"
                      >
                        <Users size={14} className="text-[#6D28D9]" />
                        <span>Applicants</span>
                        {typeof job.applicantsCount === 'number' &&
                          job.applicantsCount > 0 && (
                            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#6D28D9] px-1.5 text-[11px] font-semibold text-white tabular-nums">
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
                      className="h-[36px] rounded-[10px] border border-[#DDD6FE] bg-white px-3.5 text-[13px] font-semibold text-[#4C1D95] transition-colors duration-150 hover:bg-[#EDE9FE] cursor-pointer whitespace-nowrap"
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
                                : 'border border-[#6D28D9] bg-white text-[#6D28D9] hover:bg-[#EDE9FE] cursor-pointer'
                            : canApplyThisJob
                              ? 'bg-[#6D28D9] text-white hover:bg-[#5B21B6] cursor-pointer'
                              : 'border border-[#E7E6EB] bg-[#F3F4F6] text-[#9CA3AF] cursor-not-allowed'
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
                      <span className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] border border-[#E7E6EB] bg-[#F3F4F6] px-[14px] text-[13px] font-semibold text-[#6B7280] whitespace-nowrap">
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

      {/* Floating Action Button: bottom right just like Home feed */}
      {isHiring && (
        <button
          type="button"
          onClick={onOpenAddJob}
          aria-label="Add opportunity"
          title="Add opportunity"
          className="fixed right-7 bottom-7 z-30 flex h-[48px] w-[48px] items-center justify-center rounded-full bg-[#6D28D9] text-white transition-transform duration-150 hover:scale-[1.04] hover:bg-[#5B21B6] cursor-pointer"
          style={{boxShadow: 'var(--shadow-fab)'}}
        >
          <Plus size={22} strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
};


