import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Check,
  Crown,
  GraduationCap,
  HelpCircle,
  IdCard,
  MoreHorizontal,
  Plus,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import type {UserPassportType} from '../types';

export type AssignableBadgeKey =
  | 'owner'
  | 'manager'
  | 'admin'
  | 'instructor'
  | 'verified'
  | 'talent'
  | 'employer';

export interface AccountBadgeEditorConfig {
  canEditOwner?: boolean;
  canEditManager?: boolean;
  canEditAdmin?: boolean;
  canEditInstructor?: boolean;
  canEditVerified?: boolean;
  disableOwnerRemoval?: boolean;
  disableManagerRemoval?: boolean;
  loading?: boolean;
  onToggleBadge: (badge: AssignableBadgeKey) => Promise<void> | void;
}

interface AccountBadgesProps {
  isOwner?: boolean;
  isManager?: boolean;
  isAdmin?: boolean;
  isInstructor?: boolean;
  isVerified?: boolean;
  passportType?: UserPassportType;
  hasSilverPassport?: boolean;
  hasGoldenPassport?: boolean;
  showUnverified?: boolean;
  size?: 'xs' | 'sm' | 'md';
  surface?: 'light' | 'passport';
  showOwnerBadge?: boolean;
  className?: string;
  editable?: AccountBadgeEditorConfig;
}

interface BadgeEntry {
  key: 'owner' | 'manager' | 'admin' | 'instructor' | 'talent' | 'employer' | 'unknown';
  label: string;
  zIndexClass: string;
  icon: React.ComponentType<{size?: number; strokeWidth?: number; className?: string}>;
  circleClassLight: string;
  circleClassPassport: string;
  dropdownBadgeClass: string;
  selectedRowClass: string;
}

const BADGE_CONFIG: Record<BadgeEntry['key'], BadgeEntry> = {
  owner: {
    key: 'owner',
    label: 'Owner',
    zIndexClass: 'z-[4]',
    icon: Crown,
    circleClassLight: 'border-[#67E8F9] bg-[#ECFEFF] text-[#0E7490]',
    circleClassPassport: 'border-[#67E8F9] bg-[#ECFEFF] text-[#0E7490]',
    dropdownBadgeClass: 'border-[#67E8F9] bg-[#ECFEFF] text-[#0E7490]',
    selectedRowClass: 'border-[#22D3EE] bg-[#ECFEFF] text-[#0E7490]',
  },
  manager: {
    key: 'manager',
    label: 'Manager',
    zIndexClass: 'z-[3]',
    icon: UserCog,
    circleClassLight: 'border-[#6EE7B7] bg-[#ECFDF5] text-[#059669]',
    circleClassPassport: 'border-[#6EE7B7] bg-[#ECFDF5] text-[#059669]',
    dropdownBadgeClass: 'border-[#6EE7B7] bg-[#ECFDF5] text-[#059669]',
    selectedRowClass: 'border-[#34D399] bg-[#ECFDF5] text-[#047857]',
  },
  admin: {
    key: 'admin',
    label: 'Admin',
    zIndexClass: 'z-[3]',
    icon: ShieldCheck,
    circleClassLight: 'border-[#C4B5FD] bg-[#F5F3FF] text-[#6D28D9]',
    circleClassPassport: 'border-[#C4B5FD] bg-[#F5F3FF] text-[#6D28D9]',
    dropdownBadgeClass: 'border-[#C4B5FD] bg-[#F5F3FF] text-[#6D28D9]',
    selectedRowClass: 'border-[#A78BFA] bg-[#F5F3FF] text-[#5B21B6]',
  },
  instructor: {
    key: 'instructor',
    label: 'Instructor',
    zIndexClass: 'z-[3]',
    icon: GraduationCap,
    circleClassLight: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]',
    circleClassPassport: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]',
    dropdownBadgeClass: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]',
    selectedRowClass: 'border-[#A78BFA] bg-[#F1F5F9] text-[#0F172A]',
  },
  employer: {
    key: 'employer',
    label: 'Golden E-Passport',
    zIndexClass: 'z-[2]',
    icon: IdCard,
    circleClassLight: 'border-[#FCD34D] bg-[#FEF3C7] text-[#B45309]',
    circleClassPassport: 'border-[#FCD34D] bg-[#FEF3C7] text-[#B45309]',
    dropdownBadgeClass: 'border-[#FCD34D] bg-[#FEF3C7] text-[#B45309]',
    selectedRowClass: 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]',
  },
  talent: {
    key: 'talent',
    label: 'Silver E-Passport',
    zIndexClass: 'z-[2]',
    icon: IdCard,
    circleClassLight: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]',
    circleClassPassport: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]',
    dropdownBadgeClass: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]',
    selectedRowClass: 'border-[#94A3B8] bg-[#F1F5F9] text-[#334155]',
  },
  unknown: {
    key: 'unknown',
    label: 'Unknown',
    zIndexClass: 'z-[1]',
    icon: HelpCircle,
    circleClassLight: 'border-[#D1D5DB] bg-[#F3F4F6] text-[#6B7280]',
    circleClassPassport: 'border-[#D1D5DB] bg-[#F3F4F6] text-[#6B7280]',
    dropdownBadgeClass: 'border-[#D1D5DB] bg-[#F3F4F6] text-[#6B7280]',
    selectedRowClass: 'border-[#9CA3AF] bg-[#F3F4F6] text-[#4B5563]',
  },
};

const MORE_BADGE_STYLE = {
  icon: MoreHorizontal,
  circleClassLight: 'border-[#D1D5DB] bg-[#F3F4F6] text-[#4B5563]',
  circleClassPassport: 'border-[#D1D5DB] bg-[#F3F4F6] text-[#4B5563]',
};

const STACK_Z_INDEX_CLASSES = ['z-[4]', 'z-[3]', 'z-[2]', 'z-[1]'] as const;

const ASSIGNABLE_BADGES: Array<BadgeEntry & {key: AssignableBadgeKey}> = [
  BADGE_CONFIG.owner as BadgeEntry & {key: 'owner'},
  BADGE_CONFIG.manager as BadgeEntry & {key: 'manager'},
  BADGE_CONFIG.admin as BadgeEntry & {key: 'admin'},
  BADGE_CONFIG.instructor as BadgeEntry & {key: 'instructor'},
  BADGE_CONFIG.employer as BadgeEntry & {key: 'employer'},
  BADGE_CONFIG.talent as BadgeEntry & {key: 'talent'},
];

const SIZE_CLASSES = {
  xs: {
    box: 'h-[22px] w-[22px] rounded-full',
    overlap: '-ml-[5px]',
    icon: 11,
    ringWidth: 'ring-[1.5px]',
  },
  sm: {
    box: 'h-6 w-6 rounded-full',
    overlap: '-ml-[6px]',
    icon: 13,
    ringWidth: 'ring-2',
  },
  md: {
    box: 'h-8 w-8 rounded-full',
    overlap: '-ml-[9px]',
    icon: 15,
    ringWidth: 'ring-2',
  },
} as const;

export const AccountBadges: React.FC<AccountBadgesProps> = ({
  isOwner = false,
  isManager = false,
  isAdmin = false,
  isInstructor = false,
  isVerified = false,
  passportType,
  hasSilverPassport,
  hasGoldenPassport,
  size = 'sm',
  surface = 'light',
  showOwnerBadge = false,
  className = '',
  editable,
}) => {
  const showGolden =
    typeof hasGoldenPassport === 'boolean'
      ? hasGoldenPassport
      : passportType === 'both' || passportType === 'employer';
  const showSilver =
    typeof hasSilverPassport === 'boolean'
      ? hasSilverPassport
      : passportType === 'both' ||
        passportType === 'talent' ||
        (!showGolden && Boolean(isVerified));
  const {box, overlap, icon, ringWidth} = SIZE_CLASSES[size];

  const displayOwner = Boolean(showOwnerBadge && isOwner);

  // Exact top-to-bottom priority stack: Owner (only when explicitly enabled on KEVORD Official) -> Manager -> Admin -> Instructor -> Golden E-Passport -> Silver E-Passport -> Unknown (no passport)
  const badgesTopDown: BadgeEntry[] = [];
  if (displayOwner) {
    badgesTopDown.push(BADGE_CONFIG.owner);
  }
  if (isManager) {
    badgesTopDown.push(BADGE_CONFIG.manager);
  }
  if (isAdmin && !displayOwner) {
    badgesTopDown.push(BADGE_CONFIG.admin);
  }
  if (isInstructor) {
    badgesTopDown.push(BADGE_CONFIG.instructor);
  }
  if (showGolden) {
    badgesTopDown.push(BADGE_CONFIG.employer);
  }
  if (showSilver) {
    badgesTopDown.push(BADGE_CONFIG.talent);
  }
  if (!showGolden && !showSilver) {
    badgesTopDown.push(BADGE_CONFIG.unknown);
  }

  const visibleAssignableBadges = showOwnerBadge
    ? ASSIGNABLE_BADGES
    : ASSIGNABLE_BADGES.filter((b) => b.key !== 'owner');

  const canEditAny = Boolean(
    editable &&
      ((showOwnerBadge && editable.canEditOwner) ||
        editable.canEditManager ||
        editable.canEditAdmin ||
        editable.canEditInstructor ||
        editable.canEditVerified)
  );

  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [coords, setCoords] = useState<{top: number; left: number; placeAbove: boolean}>({
    top: 0,
    left: 0,
    placeAbove: false,
  });

  const triggerRef = useRef<HTMLSpanElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const pinnedRef = useRef(false);

  useEffect(() => {
    pinnedRef.current = pinned || editMode;
  }, [pinned, editMode]);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeMenu = useCallback(() => {
    clearCloseTimer();
    pinnedRef.current = false;
    setOpen(false);
    setPinned(false);
    setEditMode(false);
  }, [clearCloseTimer]);

  const updateCoords = useCallback(
    (isEditing = editMode) => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const menuWidth = isEditing ? 186 : 164;
      const itemCount = isEditing ? visibleAssignableBadges.length : badgesTopDown.length;
      const estimatedHeight = 40 + itemCount * 34;
      const spaceBelow = window.innerHeight - rect.bottom;
      const placeAbove =
        spaceBelow < estimatedHeight + 16 && rect.top > estimatedHeight + 16;
      const rawLeft = rect.left + rect.width / 2 - menuWidth / 2;
      const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rawLeft));
      const top = placeAbove ? rect.top - 6 : rect.bottom + 6;
      setCoords({top, left, placeAbove});
    },
    [badgesTopDown.length, editMode, visibleAssignableBadges.length]
  );

  const openMenu = useCallback(() => {
    clearCloseTimer();
    updateCoords(editMode);
    setOpen(true);
  }, [clearCloseTimer, editMode, updateCoords]);

  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    if (pinnedRef.current) return;
    closeTimerRef.current = window.setTimeout(() => {
      if (!pinnedRef.current) {
        setOpen(false);
        setEditMode(false);
      }
    }, 130);
  }, [clearCloseTimer]);

  useEffect(() => {
    if (!open) return;
    updateCoords(editMode);
    const handleReposition = () => updateCoords(editMode);
    const handleOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popupRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu();
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu();
    };

    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [closeMenu, editMode, open, updateCoords]);

  useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  if (badgesTopDown.length === 0) {
    return null;
  }

  // Display at most 4 circles left-to-right with the #1 badge (e.g. Owner) on the very left and on top.
  // When there are 4 or more badges, show the first 3 badges + a '...' overflow circle as the 4th on the right.
  const hasOverflow = badgesTopDown.length >= 4;
  const visibleBadges: Array<BadgeEntry | {key: 'more'}> = hasOverflow
    ? [badgesTopDown[0], badgesTopDown[1], badgesTopDown[2], {key: 'more'}]
    : badgesTopDown.slice(0, 3);
  const ringClass =
    surface === 'passport' ? `${ringWidth} ring-[#F8FAFC]` : `${ringWidth} ring-white`;
  const ariaSummary = badgesTopDown.map((b) => b.label).join(', ');

  const isBadgeActive = (key: AssignableBadgeKey) => {
    if (key === 'owner') return Boolean(isOwner);
    if (key === 'manager') return Boolean(isManager);
    if (key === 'admin') return Boolean(isAdmin);
    if (key === 'instructor') return Boolean(isInstructor);
    if (key === 'employer') return Boolean(showGolden);
    if (key === 'talent' || key === 'verified') {
      return Boolean(showSilver);
    }
    return false;
  };

  const canToggleBadge = (key: AssignableBadgeKey) => {
    if (!editable) return false;
    if (key === 'owner') {
      if (!editable.canEditOwner) return false;
      if (isOwner && editable.disableOwnerRemoval) return false;
      return true;
    }
    if (key === 'manager') {
      if (!editable.canEditManager) return false;
      if (isManager && editable.disableManagerRemoval) return false;
      return true;
    }
    if (key === 'admin') {
      return Boolean(editable.canEditAdmin);
    }
    if (key === 'instructor') {
      return Boolean(editable.canEditInstructor);
    }
    return Boolean(editable.canEditVerified);
  };

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={0}
        role="button"
        aria-label={`Account badges: ${ariaSummary}`}
        aria-expanded={open}
        onMouseEnter={openMenu}
        onMouseLeave={scheduleClose}
        onFocus={openMenu}
        onBlur={(e) => {
          if (pinnedRef.current) return;
          if (e.relatedTarget && popupRef.current?.contains(e.relatedTarget as Node)) {
            return;
          }
          scheduleClose();
        }}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          clearCloseTimer();
          if (open && pinned) {
            closeMenu();
          } else {
            pinnedRef.current = true;
            setPinned(true);
            openMenu();
          }
        }}
        className={`relative isolate z-0 inline-flex shrink-0 cursor-pointer items-center focus:outline-none ${className}`}
      >
        {visibleBadges.map((badge, index) => {
          const zIndexClass = STACK_Z_INDEX_CLASSES[index] ?? 'z-[1]';
          if (badge.key === 'more') {
            const MoreIcon = MORE_BADGE_STYLE.icon;
            const colorClass =
              surface === 'passport'
                ? MORE_BADGE_STYLE.circleClassPassport
                : MORE_BADGE_STYLE.circleClassLight;
            return (
              <span
                key="more"
                aria-hidden="true"
                className={`relative inline-flex items-center justify-center border ${box} ${zIndexClass} ${ringClass} ${colorClass} ${
                  index > 0 ? overlap : ''
                }`}
              >
                <MoreIcon size={icon} strokeWidth={2.2} />
              </span>
            );
          }

          const Icon = badge.icon;
          const colorClass =
            surface === 'passport' ? badge.circleClassPassport : badge.circleClassLight;
          return (
            <span
              key={badge.key}
              className={`relative inline-flex items-center justify-center border ${box} ${zIndexClass} ${ringClass} ${colorClass} ${
                index > 0 ? overlap : ''
              }`}
            >
              <Icon size={icon} strokeWidth={2.2} />
            </span>
          );
        })}
      </span>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popupRef}
            role={editMode ? 'dialog' : 'tooltip'}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleClose}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform: coords.placeAbove ? 'translateY(-100%)' : undefined,
              boxShadow: 'var(--shadow-passport)',
            }}
            className={`z-[90] rounded-[12px] border border-[#E2E8F0] bg-white p-1.5 text-[#1F2937] ${
              editMode ? 'w-[186px]' : 'w-[164px]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 px-2 py-1">
              <span className="text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                {editMode ? 'Edit badges' : 'Badges'}
              </span>
              {canEditAny && (
                <button
                  type="button"
                  title={editMode ? 'Done editing badges' : 'Give or remove badges'}
                  aria-label={
                    editMode ? 'Done editing badges' : 'Give or remove badges'
                  }
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    clearCloseTimer();
                    pinnedRef.current = true;
                    setPinned(true);
                    setEditMode((prev) => !prev);
                  }}
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-[6px] border transition-colors cursor-pointer ${
                    editMode
                      ? 'border-[#0F172A] bg-[#0F172A] text-white'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {editMode ? (
                    <Check size={11} strokeWidth={2.6} />
                  ) : (
                    <Plus size={12} strokeWidth={2.4} />
                  )}
                </button>
              )}
            </div>

            {editMode && canEditAny ? (
              <div className="mt-0.5 space-y-1">
                {visibleAssignableBadges.map((badge) => {
                  const Icon = badge.icon;
                  const active = isBadgeActive(badge.key);
                  const allowed = canToggleBadge(badge.key);
                  const busy = Boolean(editable?.loading);
                  return (
                    <button
                      key={badge.key}
                      type="button"
                      disabled={!allowed || busy}
                      title={
                        !allowed
                          ? badge.key === 'owner' &&
                            isOwner &&
                            editable?.disableOwnerRemoval
                            ? 'Cannot remove your own Owner badge'
                            : badge.key === 'manager' &&
                                isManager &&
                                editable?.disableManagerRemoval
                              ? 'Cannot remove your own Manager badge'
                              : 'Only Owners can manage this badge'
                          : active
                            ? `Remove ${badge.label} badge`
                            : `Give ${badge.label} badge`
                      }
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!allowed || busy) return;
                        void editable?.onToggleBadge(badge.key);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-[8px] border px-2 py-1.5 text-left text-[12px] font-semibold transition-colors ${
                        active
                          ? badge.selectedRowClass
                          : 'border-[#E2E8F0] bg-white text-[#374151] hover:bg-[#F8FAFC]'
                      } ${
                        !allowed || busy
                          ? 'cursor-not-allowed opacity-55'
                          : 'cursor-pointer'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${badge.dropdownBadgeClass}`}
                        >
                          <Icon
                            size={11}
                            strokeWidth={2.2}
                          />
                        </span>
                        <span className="truncate">{badge.label}</span>
                      </span>
                      <span
                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          active
                            ? 'border-current bg-white/80 text-current'
                            : 'border-[#D1D5DB] bg-transparent text-transparent'
                        }`}
                      >
                        <Check size={10} strokeWidth={2.75} />
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1">
                {badgesTopDown.map((badge) => {
                  const Icon = badge.icon;
                  return (
                    <div
                      key={badge.key}
                      className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-[12px] font-semibold text-[#1F2937]"
                    >
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${badge.dropdownBadgeClass}`}
                      >
                        <Icon
                          size={11}
                          strokeWidth={2.2}
                        />
                      </span>
                      <span className="truncate">{badge.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
