import React, {useMemo} from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  IdCard,
  QrCode,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type {
  BillingState,
  JobItem,
  PassportPlanInfo,
  PassportRequestRecord,
  PassportType,
  PendingWorkItem,
  UserProfile,
} from '../types';
import {DEFAULT_PASSPORT_PLANS} from '../services/passportRequestService';
import {hasGoldenPassport, hasSilverPassport} from '../utils/profileBadge';

interface BillingViewProps {
  billing: BillingState;
  profile: UserProfile;
  passportPrice: number;
  purchasingPassport?: boolean;
  passportPlans?: Record<PassportType, PassportPlanInfo>;
  passportRequests?: PassportRequestRecord[];
  submittingPassportType?: PassportType | null;
  pendingWorkItems?: PendingWorkItem[];
  activeJobs: UserProfile['activeJobsSummary'];
  appliedJobs: JobItem[];
  verifiedOnly?: boolean;
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
  onSelectPayoutMethod?: (method: string) => void;
  onPurchasePassport: () => Promise<void> | void;
  onRequestPassport?: (passportType: PassportType) => Promise<void> | void;
  onOpenPassportPayment?: (request: PassportRequestRecord) => void;
  onOpenPassportQr?: () => void;
  onOpenPassportVerify?: () => void;
  onBrowseOpportunities?: () => void;
  onOpenRequests?: () => void;
  onOpenUpdates?: () => void;
  onOpenPlans?: () => void;
}

function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `PKR ${safe.toLocaleString()}`;
}

export const BillingView: React.FC<BillingViewProps> = ({
  profile,
  passportPrice,
  passportPlans = DEFAULT_PASSPORT_PLANS,
  passportRequests = [],
  submittingPassportType = null,
  verifiedOnly = false,
  onRequestPassport,
  onOpenPassportPayment,
  onOpenRequests,
  onOpenUpdates,
  onOpenPlans,
}) => {
  const hasSilver = hasSilverPassport(profile);
  const hasGolden = hasGoldenPassport(profile);
  const currentUserId = profile.id || profile.passportId;

  const myRequests = useMemo(
    () => passportRequests.filter((r) => r.requesterId === currentUserId),
    [passportRequests, currentUserId]
  );

  // Left card: Silver E-Passport, Right card: Golden E-Passport
  const planList: PassportPlanInfo[] = [
    passportPlans.talent ?? {
      ...DEFAULT_PASSPORT_PLANS.talent,
      pricePkr: passportPrice || DEFAULT_PASSPORT_PLANS.talent.pricePkr,
    },
    passportPlans.employer ?? DEFAULT_PASSPORT_PLANS.employer,
  ];

  // In "My E-Passport" (verifiedOnly=true), show ONLY verified passports.
  // In sidebar "E-Passport" (verifiedOnly=false), show BOTH Silver & Golden plans.
  const displayedPlans = verifiedOnly
    ? planList.filter((plan) =>
        plan.type === 'employer' ? hasGolden : hasSilver
      )
    : planList;

  const isOwnerOrManager = Boolean(
    profile.isOwner || profile.isOfficialOwner || profile.isManager || profile.isAdmin
  );

  return (
    <div className={`mx-auto space-y-5 ${displayedPlans.length > 1 ? 'max-w-[780px]' : 'max-w-[400px]'}`}>
      {!verifiedOnly && isOwnerOrManager && (onOpenRequests || onOpenUpdates) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-5 py-3.5">
          <div>
            <div className="font-display text-[14px] font-semibold text-[#0F172A]">
              Owner Governance Tools
            </div>
            <div className="text-[12px] text-[#64748B]">
              Review incoming E-Passport applications or manage platform releases.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenRequests && (
              <button
                type="button"
                onClick={onOpenRequests}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                <ClipboardCheck size={14} className="text-[#1E3A8A]" />
                <span>Manage Requests</span>
              </button>
            )}
            {onOpenUpdates && (
              <button
                type="button"
                onClick={onOpenUpdates}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                <History size={14} className="text-[#1E3A8A]" />
                <span>Release Updates</span>
              </button>
            )}
          </div>
        </div>
      )}

      {verifiedOnly && displayedPlans.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white px-6 py-14 text-center"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F5F3FF] text-[#7C3AED]">
            <IdCard size={24} strokeWidth={1.8} />
          </div>
          <h2 className="mt-4 font-display text-[16px] font-semibold text-[#0F172A]">
            No verified E-Passport yet
          </h2>
          <p className="mt-1.5 max-w-[340px] text-[13px] leading-relaxed text-[#64748B]">
            Only your verified E-Passport appears in My E-Passport. Once verified, your active Silver or Golden E-Passport will show here.
          </p>
          {onOpenPlans && (
            <button
              type="button"
              onClick={onOpenPlans}
              className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-[#0F172A] px-4 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
            >
              <IdCard size={15} />
              <span>View Silver & Golden E-Passports</span>
            </button>
          )}
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-5 ${
            displayedPlans.length > 1 ? 'md:grid-cols-2' : ''
          }`}
        >
          {displayedPlans.map((plan) => {
            const isGoldenPlan = plan.type === 'employer';
            const tone = isGoldenPlan ? 'golden' : 'silver';
            const isCurrentlyOwned = isGoldenPlan ? hasGolden : hasSilver;
            const activeReqForPlan = myRequests.find(
              (r) =>
                r.passportType === plan.type &&
                (r.status === 'requested' ||
                  r.status === 'pending' ||
                  r.status === 'payment_submitted')
            );
            const isSubmitting = submittingPassportType === plan.type;

            const perks = isGoldenPlan
              ? [
                  'Golden E-Passport badge on your profile',
                  'Post jobs and hire verified talent',
                ]
              : [
                  'Silver E-Passport badge on your profile',
                  'Apply and get hired for opportunities',
                  'Full community, course & profile access',
                ];

            return (
              <article
                key={plan.type}
                className={`epassport-card epassport-card--${tone} ${
                  isCurrentlyOwned ? `epassport-card--${tone}-owned` : ''
                } flex flex-col justify-between hover:-translate-y-0.5`}
                style={{boxShadow: 'var(--shadow-card)'}}
              >
                {/* Credential Header Band */}
                <div>
                  <div className={`epassport-head--${tone} relative overflow-hidden px-5 pt-4 pb-4`}>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 360 120"
                      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.18]"
                      fill="none"
                      preserveAspectRatio="none"
                    >
                      <path
                        d="M-20 88 C60 40, 140 120, 220 68 C290 24, 330 62, 380 32"
                        className={`epassport-line--${tone}`}
                        strokeWidth="1.2"
                      />
                      <path
                        d="M-20 104 C70 58, 150 132, 240 82 C305 46, 340 76, 385 50"
                        className={`epassport-line--${tone}`}
                        strokeWidth="0.9"
                      />
                      <circle
                        cx="316"
                        cy="36"
                        r="38"
                        className={`epassport-line--${tone}`}
                        strokeWidth="0.9"
                        strokeDasharray="3 3"
                      />
                    </svg>

                    <div className="relative flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`epassport-emblem--${tone} flex h-10 w-10 shrink-0 items-center justify-center rounded-xl`}
                        >
                          <IdCard size={20} strokeWidth={1.85} />
                        </div>
                        <div className="min-w-0">
                          <h2
                            className={`epassport-title--${tone} truncate font-display text-[15.5px] font-bold tracking-[-0.01em]`}
                          >
                            {plan.label}
                          </h2>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] font-medium">
                            <span className={`epassport-price--${tone} tabular-nums font-semibold`}>
                              {verifiedOnly ? 'Verified Credential' : formatPkr(plan.pricePkr)}
                            </span>
                            {isCurrentlyOwned && (
                              <>
                                <span className={`epassport-status--${tone} opacity-50`} aria-hidden="true">·</span>
                                <span className={`epassport-status--${tone} inline-flex items-center gap-1 font-semibold`}>
                                  <ShieldCheck size={12} />
                                  Active
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Credential Body */}
                  <div className="px-5 pt-4 pb-4">
                    <p className="epassport-muted text-[12.5px] leading-relaxed">
                      {plan.description}
                    </p>

                    <ul className="mt-3.5 space-y-2">
                      {perks.map((perk) => (
                        <li
                          key={perk}
                          className="epassport-perk flex items-start gap-2 text-[12.5px] leading-snug"
                        >
                          <CheckCircle2
                            size={14}
                            className={`epassport-check--${tone} mt-0.5 shrink-0`}
                          />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Credential Footer Action */}
                <div className={`epassport-divider--${tone} px-5 py-3.5`}>
                  {isCurrentlyOwned ? (
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="epassport-muted font-medium">
                        Passport ID
                      </span>
                      <span
                        className={`epassport-title--${tone} font-mono font-semibold tracking-wide tabular-nums`}
                      >
                        {profile.passportId || 'ACTIVE'}
                      </span>
                    </div>
                  ) : activeReqForPlan?.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => onOpenPassportPayment?.(activeReqForPlan)}
                      className={`epassport-cta--${tone} flex h-[38px] w-full items-center justify-center gap-2 rounded-[9px] px-4 text-[12.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer`}
                    >
                      <QrCode size={14} />
                      <span>Pending · Pay via Raast</span>
                    </button>
                  ) : activeReqForPlan?.status === 'requested' ? (
                    <button
                      type="button"
                      disabled
                      className="flex h-[38px] w-full items-center justify-center gap-2 rounded-[9px] border border-[#E2E8F0] bg-[#F1F5F9] px-4 text-[12.5px] font-medium text-[#0F172A] cursor-not-allowed whitespace-nowrap"
                    >
                      <Clock size={14} />
                      <span>Requested · Awaiting Owner</span>
                    </button>
                  ) : activeReqForPlan?.status === 'payment_submitted' ? (
                    <button
                      type="button"
                      onClick={() => onOpenPassportPayment?.(activeReqForPlan)}
                      className="flex h-[38px] w-full items-center justify-center gap-2 rounded-[9px] border border-[#BFDBFE] bg-[#DBEAFE] px-4 text-[12.5px] font-semibold text-[#1E40AF] cursor-pointer whitespace-nowrap"
                    >
                      <ShieldCheck size={14} />
                      <span>Payment sent · Awaiting Confirm</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={Boolean(isSubmitting)}
                      onClick={() => void onRequestPassport?.(plan.type)}
                      className={`epassport-cta--${tone} flex h-[38px] w-full items-center justify-center gap-2 rounded-[9px] px-4 text-[12.5px] font-semibold transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer`}
                    >
                      <Send size={13} />
                      <span>
                        {isSubmitting
                          ? 'Submitting request...'
                          : `Request ${plan.shortLabel}`}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
