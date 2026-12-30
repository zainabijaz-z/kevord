import React, {useLayoutEffect, useRef, useState} from 'react';
import {FileText, IdCard, MapPin, User} from 'lucide-react';
import type {UserProfile} from '../types';
import {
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

interface PassportCardProps {
  profile: UserProfile;
  onVerifyClick: () => void;
  compact?: boolean;
  className?: string;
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
}

const INTRO_LINE_CLAMP_CLASSES: Record<number, string> = {
  1: 'line-clamp-1',
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  4: 'line-clamp-4',
  5: 'line-clamp-5',
  6: 'line-clamp-6',
  7: 'line-clamp-[7]',
  8: 'line-clamp-[8]',
  9: 'line-clamp-[9]',
  10: 'line-clamp-[10]',
  11: 'line-clamp-[11]',
  12: 'line-clamp-[12]',
  13: 'line-clamp-[13]',
  14: 'line-clamp-[14]',
  15: 'line-clamp-[15]',
  16: 'line-clamp-[16]',
};

export const PassportCard: React.FC<PassportCardProps> = ({
  profile,
  onVerifyClick,
  compact = false,
  className = '',
  onAdminUpdateBadges,
  updatingBadges = false,
}) => {
  const isVerified = hasActivePassport(profile);
  const passportType = getPassportType(profile);
  const hasSilver = hasSilverPassport(profile);
  const hasGolden = hasGoldenPassport(profile);
  const gatedBadge = resolveProfileBadge(profile.badge, isVerified);
  const badgeMeta = getStatusCircleMeta(gatedBadge, profile.isOnline);
  const badgeEditorConfig: AccountBadgeEditorConfig | undefined =
    onAdminUpdateBadges && profile.id && profile.isOwner
      ? {
          canEditOwner: true,
          canEditManager: true,
          canEditAdmin: true,
          canEditInstructor: true,
          canEditVerified: true,
          disableOwnerRemoval: Boolean(profile.isOwner),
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
  const [introLines, setIntroLines] = useState<number>(compact ? 2 : 10);
  const introSlotRef = useRef<HTMLDivElement>(null);
  const introTextRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    if (compact) {
      setIntroLines(2);
      return;
    }
    const slotEl = introSlotRef.current;
    const textEl = introTextRef.current;
    if (!slotEl || !textEl) return;

    const recomputeLines = () => {
      const availableHeight = slotEl.clientHeight;
      if (availableHeight <= 0) return;
      const computedStyle = window.getComputedStyle(textEl);
      const parsedLineHeight = parseFloat(computedStyle.lineHeight);
      const lineHeight =
        Number.isFinite(parsedLineHeight) && parsedLineHeight > 0
          ? parsedLineHeight
          : 18;
      const fittingLines = Math.max(
        1,
        Math.min(16, Math.floor((availableHeight + 1) / lineHeight))
      );
      setIntroLines((prev) => (prev === fittingLines ? prev : fittingLines));
    };

    recomputeLines();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(recomputeLines);
    observer.observe(slotEl);
    return () => observer.disconnect();
  }, [compact, profile.about]);

  const introClampClass =
    INTRO_LINE_CLAMP_CLASSES[introLines] ?? 'line-clamp-[16]';

  return (
    <section
      aria-label="Kevord E-Passport"
      className={`relative flex min-h-0 flex-col overflow-hidden rounded-[18px] border border-[#E2E8F0] bg-[#F8FAFC] text-[#1F2937] select-none ${className}`}
      style={{boxShadow: 'var(--shadow-card)'}}
    >
      {/* Muted Lavender Passport Header Banner with Custom Image or Guilloché Security Waves */}
      <div
        className={`relative w-full shrink-0 overflow-hidden border-b border-[#E2E8F0] bg-[#F1F5F9] ${
          compact
            ? 'h-[82px] px-3.5'
            : 'h-[116px] px-4 [@media(min-height:800px)]:h-[126px] [@media(min-height:900px)]:h-[136px] [@media(max-height:720px)]:h-[80px]'
        }`}
      >
        {profile.bannerUrl ? (
          <img
            src={profile.bannerUrl}
            alt={`${profile.fullName} banner`}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 300 100"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-65"
            fill="none"
            preserveAspectRatio="none"
          >
            <path
              d="M0 34 Q75 12 150 34 T300 34"
              stroke="#CBD5E1"
              strokeWidth="1.2"
            />
            <path
              d="M0 54 Q75 32 150 54 T300 54"
              stroke="#CBD5E1"
              strokeWidth="1.1"
            />
            <path
              d="M0 74 Q75 52 150 74 T300 74"
              stroke="#E2E8F0"
              strokeWidth="1"
            />
            <circle
              cx="248"
              cy="48"
              r="34"
              stroke="#CBD5E1"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx="248"
              cy="48"
              r="22"
              stroke="#CBD5E1"
              strokeWidth="1"
            />
          </svg>
        )}
      </div>

      {/* Seam Row: Profile Avatar + Carved Status Circle (left) + Verified/Unverified Pill (right) */}
      <div
        className={`relative z-10 flex shrink-0 items-center justify-between ${
          compact
            ? '-mt-7 px-3.5'
            : '-mt-10 px-4 [@media(min-height:820px)]:-mt-11 [@media(max-height:720px)]:-mt-7'
        }`}
      >
        <div className="relative inline-flex shrink-0">
          <div
            className={`flex items-center justify-center overflow-hidden rounded-full border-[3px] border-[#F8FAFC] bg-[#CBD5E1] font-display font-semibold text-[#0F172A] ${
              compact
                ? 'h-[58px] w-[58px] text-[18px]'
                : 'h-[76px] w-[76px] text-[23px] [@media(min-height:820px)]:h-[84px] [@media(min-height:820px)]:w-[84px] [@media(min-height:820px)]:text-[25px] [@media(max-height:720px)]:h-[56px] [@media(max-height:720px)]:w-[56px] [@media(max-height:720px)]:text-[18px]'
            }`}
          >
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.fullName}
                className="h-full w-full object-cover"
              />
            ) : (
              profile.initials
            )}
          </div>
          <span
            title={badgeMeta.meaning}
            aria-label={badgeMeta.meaning}
            className={`absolute -right-0.5 -bottom-0.5 rounded-full border-[#F8FAFC] ${
              compact
                ? 'h-[18px] w-[18px] border-[3.5px]'
                : 'h-[23px] w-[23px] border-[4px] [@media(max-height:720px)]:h-[18px] [@media(max-height:720px)]:w-[18px] [@media(max-height:720px)]:border-[3.5px]'
            } ${badgeMeta.dotClass}`}
          />
        </div>

        <AccountBadges
          isOwner={Boolean(profile.isOwner)}
          isManager={Boolean(profile.isManager)}
          isAdmin={Boolean(profile.isAdmin)}
          isInstructor={Boolean(profile.isInstructor)}
          isVerified={isVerified}
          passportType={passportType}
          hasSilverPassport={hasSilver}
          hasGoldenPassport={hasGolden}
          size={compact ? 'sm' : 'md'}
          editable={badgeEditorConfig}
        />
      </div>

      {/* Passport Biodata Body: fields grow taller and fill card smoothly with consistent spacing */}
      <div
        className={`relative z-10 flex min-h-0 flex-1 flex-col ${
          compact
            ? 'gap-2.5 p-3.5 pt-3'
            : 'gap-3 p-4 pt-4 [@media(min-height:820px)]:gap-3.5 [@media(min-height:820px)]:p-4 [@media(min-height:820px)]:pt-4 [@media(max-height:720px)]:gap-2 [@media(max-height:720px)]:p-3 [@media(max-height:720px)]:pt-2.5'
        }`}
      >
        {/* Ordered Passport Fields: 1. Passport Holder, 2. Passport No., 3. Issued In, 4. Intro */}
        <div
          className={`flex min-h-0 flex-1 flex-col ${
            compact
              ? 'gap-2'
              : 'gap-2.5 [@media(min-height:820px)]:gap-3 [@media(max-height:720px)]:gap-1.5'
          }`}
        >
          {/* 1. PASSPORT HOLDER */}
          <div className="shrink-0 rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-3 [@media(min-height:800px)]:py-3.5 [@media(max-height:720px)]:py-2">
            <div className="flex items-center gap-1.5 text-[9.5px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              <User size={11} className="text-[#0F172A]" />
              <span>PASSPORT HOLDER</span>
            </div>
            <p
              className={`mt-2 truncate font-display font-semibold text-[#1F2937] [@media(max-height:720px)]:mt-1 ${
                compact ? 'text-[14px]' : 'text-[15px]'
              }`}
            >
              {profile.fullName}
            </p>
          </div>

          {/* 2. PASSPORT NO. */}
          <div className="shrink-0 rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-3 [@media(min-height:800px)]:py-3.5 [@media(max-height:720px)]:py-2">
            <div className="flex items-center gap-1.5 text-[9.5px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              <IdCard size={11} className="text-[#0F172A]" />
              <span>PASSPORT NO.</span>
            </div>
            <p
              className={`mt-2 truncate font-display font-semibold tracking-[0.08em] text-[#1F2937] tabular-nums [@media(max-height:720px)]:mt-1 ${
                compact ? 'text-[13.5px]' : 'text-[14px]'
              }`}
            >
              {isVerified && profile.passportId
                ? profile.passportId
                : 'Not activated'}
            </p>
          </div>

          {/* 3. ISSUED IN */}
          <div className="shrink-0 rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-3 [@media(min-height:800px)]:py-3.5 [@media(max-height:720px)]:py-2">
            <div className="flex items-center gap-1.5 text-[9.5px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              <MapPin size={11} className="text-[#0F172A]" />
              <span>ISSUED IN</span>
            </div>
            <p
              className={`mt-2 truncate font-display font-semibold text-[#1F2937] [@media(max-height:720px)]:mt-1 ${
                compact ? 'text-[14px]' : 'text-[15px]'
              }`}
            >
              {profile.location || 'Not specified'}
            </p>
          </div>

          {/* 4. INTRODUCTION: expands cleanly to fit bio and shrinks + truncates with "..." when height is tight */}
          <div
            className={`flex min-h-[54px] flex-1 flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 ${
              compact
                ? 'py-2.5'
                : 'py-3 [@media(min-height:800px)]:py-3.5 [@media(max-height:720px)]:py-2'
            }`}
          >
            <div className="flex shrink-0 items-center gap-1.5 text-[9.5px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              <FileText size={11} className="text-[#0F172A]" />
              <span>INTRODUCTION</span>
            </div>
            <div
              ref={introSlotRef}
              className="mt-2 min-h-0 flex-1 overflow-hidden [@media(max-height:720px)]:mt-1"
            >
              <p
                ref={introTextRef}
                className={`leading-[1.5] text-[#4B5563] ${
                  compact ? 'text-[11.5px]' : 'text-[12px]'
                } ${introClampClass}`}
              >
                {profile.about || 'No introduction added yet.'}
              </p>
            </div>
          </div>
        </div>

        {/* Verification Link Action */}
        <button
          type="button"
          onClick={onVerifyClick}
          className={`flex w-full shrink-0 items-center justify-center rounded-[10px] bg-[#0F172A] px-4 font-semibold text-white transition-colors duration-150 hover:bg-[#1E293B] cursor-pointer whitespace-nowrap ${
            compact
              ? 'h-[38px] text-[12px]'
              : 'h-[46px] text-[13px] [@media(min-height:820px)]:h-[48px] [@media(max-height:720px)]:h-[38px]'
          }`}
        >
          Verification link
        </button>
      </div>
    </section>
  );
};
