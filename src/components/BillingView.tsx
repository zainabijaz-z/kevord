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
    () =>
      passportRequests.filter(
        (r) => r.requesterId === currentUserId || !profile.isOwner
      ),
    [passportRequests, currentUserId, profile.isOwner]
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

  const isOwnerOrManager = Boolean(profile.isOwner || profile.isManager);

  return (
    <div className="space-y-4">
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
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <ClipboardCheck size={14} className="text-[#1E3A8A]" />
                <span>Manage Requests</span>
              </button>
            )}
            {onOpenUpdates && (
              <button
                type="button"
                onClick={onOpenUpdates}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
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
          className="flex flex-col items-center justify-center rounded-[18px] border border-[#E2E8F0] bg-white px-6 py-16 text-center"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-[#F5F3FF] text-[#7C3AED]">
            <IdCard size={26} strokeWidth={1.8} />
          </div>
          <h2 className="mt-4 font-display text-[17px] font-semibold text-[#0F172A]">
            No verified E-Passport yet
          </h2>
          <p className="mt-1.5 max-w-[380px] text-[13px] leading-relaxed text-[#64748B]">
            Only your verified E-Passport appears in My E-Passport. Once verified, your active Silver or Golden E-Passport will show here.
          </p>
          {onOpenPlans && (
            <button
              type="button"
              onClick={onOpenPlans}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#0F172A] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B] cursor-pointer"
            >
              <IdCard size={15} />
              <span>View Silver & Golden E-Passports</span>
            </button>
          )}
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-4 ${
            displayedPlans.length > 1 ? 'md:grid-cols-2' : 'max-w-[560px]'
          }`}
        >
          {displayedPlans.map((plan) => {
            const isGoldenPlan = plan.type === 'employer';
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
                  'Post jobs and hire talent',
                ]
              : [
                  'Silver E-Passport badge on your profile',
                  'Apply & get hired for opportunities',
                  'Full community, course & profile access',
                ];

            return (
              <article
                key={plan.type}
                className={`flex flex-col justify-between rounded-[18px] border p-6 transition-colors ${
                  verifiedOnly
                    ? 'min-h-[340px]'
                    : 'h-[480px] md:h-[calc(100vh-64px)] md:min-h-[480px]'
                } ${
                  isGoldenPlan
                    ? isCurrentlyOwned
                      ? 'border-[#F59E0B] bg-[#FFFBEB]'
                      : 'border-[#FCD34D] bg-[#FFFDF5]'
                    : isCurrentlyOwned
                      ? 'border-[#64748B] bg-[#F8FAFC]'
                      : 'border-[#CBD5E1] bg-white'
                }`}
                style={{boxShadow: 'var(--shadow-card)'}}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border ${
                          isGoldenPlan
                            ? 'border-[#FCD34D] bg-[#FEF3C7] text-[#B45309]'
                            : 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        <IdCard size={21} strokeWidth={1.9} />
                      </div>
                      <div>
                        <h2
                          className={`font-display text-[17px] font-semibold leading-tight ${
                            isGoldenPlan ? 'text-[#92400E]' : 'text-[#1E293B]'
                          }`}
                        >
                          {plan.label}
                        </h2>
                        <p
                          className={`mt-0.5 font-semibold tabular-nums ${
                            verifiedOnly ? 'text-[13px]' : 'text-[18px]'
                          } ${
                            isGoldenPlan ? 'text-[#B45309]' : 'text-[#334155]'
                          }`}
                        >
                          {verifiedOnly ? 'Verified' : formatPkr(plan.pricePkr)}
                        </p>
                      </div>
                    </div>

                    {isCurrentlyOwned && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold ${
                          isGoldenPlan
                            ? 'bg-[#D97706] text-white'
                            : 'bg-[#475569] text-white'
                        }`}
                      >
                        <ShieldCheck size={12} />
                        <span>Active</span>
                      </span>
                    )}
                  </div>

                  <p className="mt-4 text-[13px] leading-relaxed text-[#4B5563]">
                    {plan.description}
                  </p>

                  <ul className="mt-5 space-y-2.5">
                    {perks.map((perk) => (
                      <li
                        key={perk}
                        className="flex items-center gap-2 text-[13px] text-[#374151]"
                      >
                        <CheckCircle2
                          size={15}
                          className={`shrink-0 ${
                            isGoldenPlan ? 'text-[#D97706]' : 'text-[#64748B]'
                          }`}
                        />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 border-t border-[#E2E8F0] pt-4">
                  {isCurrentlyOwned ? (
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="font-semibold text-[#1F2937]">
                        Passport ID
                      </span>
                      <span
                        className={`font-mono font-semibold ${
                          isGoldenPlan ? 'text-[#92400E]' : 'text-[#334155]'
                        }`}
                      >
                        {profile.passportId || 'ACTIVE'}
                      </span>
                    </div>
                  ) : activeReqForPlan?.status === 'pending' ? (
                    <button
                      type="button"
                      onClick={() => onOpenPassportPayment?.(activeReqForPlan)}
                      className="flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#D97706] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#B45309] cursor-pointer"
                    >
                      <QrCode size={15} />
                      <span>Pending · Pay via Raast</span>
                    </button>
                  ) : activeReqForPlan?.status === 'requested' ? (
                    <button
                      type="button"
                      disabled
                      className="flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F1F5F9] px-4 text-[13px] font-semibold text-[#0F172A] cursor-not-allowed"
                    >
                      <Clock size={15} />
                      <span>Requested · Awaiting Owner</span>
                    </button>
                  ) : activeReqForPlan?.status === 'payment_submitted' ? (
                    <button
                      type="button"
                      onClick={() => onOpenPassportPayment?.(activeReqForPlan)}
                      className="flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#BFDBFE] bg-[#DBEAFE] px-4 text-[13px] font-semibold text-[#1E40AF] cursor-pointer"
                    >
                      <ShieldCheck size={15} />
                      <span>Payment sent · Awaiting Confirm</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={Boolean(isSubmitting)}
                      onClick={() => void onRequestPassport?.(plan.type)}
                      className={`flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] px-4 text-[13px] font-semibold text-white transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer ${
                        isGoldenPlan
                          ? 'bg-[#D97706] hover:bg-[#B45309]'
                          : 'bg-[#475569] hover:bg-[#334155]'
                      }`}
                    >
                      <Send size={14} />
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
