import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Crown,
  History,
  IdCard,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import type {
  OwnerDirectoryEntry,
  PassportRequestRecord,
  PassportRequestStatus,
} from '../types';
import {AccountBadges} from './AccountBadge';
import {formatPkDateTime, formatPkr} from '../utils/pakistanLocale';

type RequestFilter = 'all' | 'action' | 'pending' | 'confirmed' | 'cancelled';
type PassportTypeFilter = 'all' | 'talent' | 'employer';

interface OwnerPassportRequestsPanelProps {
  requests: PassportRequestRecord[];
  owners: OwnerDirectoryEntry[];
  loading?: boolean;
  compact?: boolean;
  busyRequestId?: string | null;
  onAcceptClick: (request: PassportRequestRecord) => void;
  onConfirmClick: (request: PassportRequestRecord) => Promise<void> | void;
  onCancelClick: (request: PassportRequestRecord) => Promise<void> | void;
  onRefresh?: () => Promise<void> | void;
  onExpandView?: () => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  return formatPkDateTime(iso);
}

function isSafeQrSrc(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getStatusPillMeta(status: PassportRequestStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'requested':
      return {
        label: 'New',
        classes: 'border-[#E2E8F0] bg-[#F1F5F9] text-[#0F172A]',
      };
    case 'pending':
      return {
        label: 'Pending',
        classes: 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]',
      };
    case 'payment_submitted':
      return {
        label: 'Paid',
        classes: 'border-[#BFDBFE] bg-[#DBEAFE] text-[#1E40AF]',
      };
    case 'confirmed':
      return {
        label: 'Confirmed',
        classes: 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        classes: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
      };
    default:
      return {
        label: 'Closed',
        classes: 'border-[#E5E7EB] bg-[#F3F4F6] text-[#4B5563]',
      };
  }
}

function getHistoryDotClass(event: string): string {
  if (event === 'confirmed') return 'bg-[#16A34A]';
  if (event === 'cancelled' || event === 'rejected') return 'bg-[#DC2626]';
  if (event === 'payment_submitted') return 'bg-[#2563EB]';
  if (event === 'accepted') return 'bg-[#D97706]';
  return 'bg-[#0F172A]';
}

export const OwnerPassportRequestsPanel: React.FC<OwnerPassportRequestsPanelProps> = ({
  requests,
  owners,
  loading = false,
  busyRequestId = null,
  onAcceptClick,
  onConfirmClick,
  onCancelClick,
  onRefresh,
}) => {
  const [filter, setFilter] = useState<RequestFilter>('all');
  const [typeFilter, setTypeFilter] = useState<PassportTypeFilter>('all');
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterView, setFilterView] = useState<'main' | 'people'>('main');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [qrModalRequest, setQrModalRequest] = useState<PassportRequestRecord | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Set<string>>(
    () => new Set()
  );

  const filterRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filterOpen && !alertsOpen && !qrModalRequest) return;
    const handleOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (filterOpen && filterRef.current && !filterRef.current.contains(target)) {
        setFilterOpen(false);
      }
      if (alertsOpen && alertsRef.current && !alertsRef.current.contains(target)) {
        setAlertsOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFilterOpen(false);
        setAlertsOpen(false);
        setQrModalRequest(null);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [filterOpen, alertsOpen, qrModalRequest]);

  const toggleHistory = (id: string) => {
    setExpandedHistoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Merge directory owners with any owner referenced on requests so historical records remain selectable
  const allOwners = useMemo(() => {
    const map = new Map<string, OwnerDirectoryEntry>();
    for (const owner of owners) {
      map.set(owner.id, owner);
    }
    for (const req of requests) {
      if (req.acceptedByOwnerId && !map.has(req.acceptedByOwnerId)) {
        const name = req.acceptedByOwnerName || 'Staff';
        const parts = name.trim().split(/\s+/).filter(Boolean);
        map.set(req.acceptedByOwnerId, {
          id: req.acceptedByOwnerId,
          fullName: name,
          initials:
            parts.length >= 2
              ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
              : name.slice(0, 2).toUpperCase(),
          headline: 'Team',
          isOnline: false,
        });
      }
      if (req.confirmedByOwnerId && !map.has(req.confirmedByOwnerId)) {
        const name = req.confirmedByOwnerName || 'Staff';
        const parts = name.trim().split(/\s+/).filter(Boolean);
        map.set(req.confirmedByOwnerId, {
          id: req.confirmedByOwnerId,
          fullName: name,
          initials:
            parts.length >= 2
              ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
              : name.slice(0, 2).toUpperCase(),
          headline: 'Team',
          isOnline: false,
        });
      }
    }
    return Array.from(map.values());
  }, [owners, requests]);

  const selectedOwner = useMemo(
    () => (selectedOwnerId ? allOwners.find((o) => o.id === selectedOwnerId) ?? null : null),
    [allOwners, selectedOwnerId]
  );

  const ownerStats = useMemo(() => {
    const stats = new Map<string, {pending: number; confirmed: number}>();
    for (const req of requests) {
      const ownerId = req.acceptedByOwnerId || req.confirmedByOwnerId;
      if (!ownerId) continue;
      const entry = stats.get(ownerId) ?? {pending: 0, confirmed: 0};
      if (req.status === 'pending' || req.status === 'payment_submitted') {
        entry.pending += 1;
      } else if (req.status === 'confirmed') {
        entry.confirmed += 1;
      }
      stats.set(ownerId, entry);
      if (
        req.confirmedByOwnerId &&
        req.confirmedByOwnerId !== req.acceptedByOwnerId &&
        req.status === 'confirmed'
      ) {
        const confirmEntry = stats.get(req.confirmedByOwnerId) ?? {
          pending: 0,
          confirmed: 0,
        };
        confirmEntry.confirmed += 1;
        stats.set(req.confirmedByOwnerId, confirmEntry);
      }
    }
    return stats;
  }, [requests]);

  const counts = useMemo(() => {
    let action = 0;
    let pending = 0;
    let confirmed = 0;
    let cancelled = 0;
    for (const req of requests) {
      if (req.status === 'requested' || req.status === 'payment_submitted') {
        action += 1;
      } else if (req.status === 'pending') {
        pending += 1;
      } else if (req.status === 'confirmed') {
        confirmed += 1;
      } else if (req.status === 'cancelled') {
        cancelled += 1;
      }
    }
    return {all: requests.length, action, pending, confirmed, cancelled};
  }, [requests]);

  const actionRequests = useMemo(
    () =>
      requests.filter(
        (r) => r.status === 'requested' || r.status === 'payment_submitted'
      ),
    [requests]
  );

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((req) => {
      if (selectedOwnerId) {
        const matchesOwner =
          req.acceptedByOwnerId === selectedOwnerId ||
          req.confirmedByOwnerId === selectedOwnerId;
        if (!matchesOwner) return false;
      }
      if (filter === 'action') {
        if (req.status !== 'requested' && req.status !== 'payment_submitted') {
          return false;
        }
      } else if (filter === 'pending') {
        if (selectedOwnerId) {
          if (req.status !== 'pending' && req.status !== 'payment_submitted') {
            return false;
          }
        } else if (req.status !== 'pending') {
          return false;
        }
      } else if (filter === 'confirmed') {
        if (req.status !== 'confirmed') return false;
      } else if (filter === 'cancelled') {
        if (req.status !== 'cancelled') return false;
      }
      if (typeFilter !== 'all' && req.passportType !== typeFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          req.requesterName,
          req.passportType === 'employer' ? 'golden e-passport' : 'silver e-passport',
          req.acceptedByOwnerName ?? '',
          req.confirmedByOwnerName ?? '',
          req.raastNumber ?? '',
          req.payerAccountName ?? '',
          req.payerAccountNumber ?? '',
          req.issuedPassportId ?? '',
          req.status,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [requests, selectedOwnerId, filter, typeFilter, searchQuery]);

  const activeFilterCount =
    (filter !== 'all' ? 1 : 0) +
    (typeFilter !== 'all' ? 1 : 0) +
    (selectedOwnerId ? 1 : 0);

  const filterOptions: {id: RequestFilter; label: string; count: number}[] = [
    {id: 'all', label: 'All', count: counts.all},
    {id: 'action', label: 'Action needed', count: counts.action},
    {id: 'pending', label: 'Pending', count: counts.pending},
    {id: 'confirmed', label: 'Confirmed', count: counts.confirmed},
    {id: 'cancelled', label: 'Cancelled', count: counts.cancelled},
  ];

  const resetAllFilters = () => {
    setFilter('all');
    setTypeFilter('all');
    setSelectedOwnerId(null);
    setFilterView('main');
  };

  return (
    <div className="space-y-3">
      {/* Toolbar: Search + Filter Button (with Owners drill-down) + Notification Bell */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Search Input */}
        <div className="relative min-w-[200px] flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6B7280]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search user, owner, manager, Raast number, or passport..."
            className="h-[40px] w-full rounded-[12px] border border-[#E2E8F0] bg-white pr-8 pl-9 text-[13px] text-[#1F2937] placeholder:text-[#9CA3AF] focus:border-[#0F172A] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="absolute top-1/2 right-2.5 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#1F2937] cursor-pointer"
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Filter Button & Popover (contains Status filters, Type filters, and Owners option) */}
        <div className="relative shrink-0" ref={filterRef}>
          <button
            type="button"
            onClick={() => {
              setFilterOpen((prev) => {
                const next = !prev;
                if (next) setFilterView('main');
                return next;
              });
              setAlertsOpen(false);
            }}
            className={`inline-flex h-[40px] items-center gap-2 rounded-[12px] border px-3.5 text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              filterOpen || activeFilterCount > 0
                ? 'border-[#0F172A] bg-[#F1F5F9] text-[#0F172A]'
                : 'border-[#E2E8F0] bg-white text-[#374151] hover:border-[#E2E8F0] hover:text-[#0F172A]'
            }`}
          >
            <SlidersHorizontal size={15} />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0F172A] px-1.5 text-[10.5px] font-semibold text-white tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          {filterOpen && (
            <div
              className="absolute right-0 z-40 mt-2 w-[290px] rounded-[16px] border border-[#E2E8F0] bg-white p-3.5"
              style={{boxShadow: 'var(--shadow-card)'}}
            >
              {filterView === 'main' ? (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[13.5px] font-semibold text-[#1F2937]">
                      Filter Requests
                    </span>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={resetAllFilters}
                        className="text-[11.5px] font-semibold text-[#0F172A] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Status filters */}
                  <div>
                    <div className="mb-1.5 text-[10.5px] font-semibold tracking-[0.05em] text-[#6B7280] uppercase">
                      Status
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {filterOptions.map((opt) => {
                        const active = filter === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setFilter(opt.id)}
                            className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#0F172A] text-white'
                                : 'bg-[#F8FAFC] text-[#374151] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                            }`}
                          >
                            <span>{opt.label}</span>
                            {opt.count > 0 && (
                              <span
                                className={`text-[10px] tabular-nums ${
                                  active ? 'text-white/80' : 'text-[#6B7280]'
                                }`}
                              >
                                {opt.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Passport type filters */}
                  <div className="border-t border-[#E2E8F0] pt-3">
                    <div className="mb-1.5 text-[10.5px] font-semibold tracking-[0.05em] text-[#6B7280] uppercase">
                      E-Passport Type
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        {id: 'all' as PassportTypeFilter, label: 'All types'},
                        {id: 'talent' as PassportTypeFilter, label: 'Silver'},
                        {id: 'employer' as PassportTypeFilter, label: 'Golden'},
                      ].map((opt) => {
                        const active = typeFilter === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setTypeFilter(opt.id)}
                            className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? opt.id === 'employer'
                                  ? 'bg-[#D97706] text-white'
                                  : opt.id === 'talent'
                                    ? 'bg-[#475569] text-white'
                                    : 'bg-[#0F172A] text-white'
                                : 'bg-[#F8FAFC] text-[#374151] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                            }`}
                          >
                            {opt.id !== 'all' && <IdCard size={11} />}
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* People option (Owners & Managers) */}
                  <div className="border-t border-[#E2E8F0] pt-3">
                    <button
                      type="button"
                      onClick={() => setFilterView('people')}
                      className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F5F3FF] px-3 py-2 text-left transition-colors hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      <span className="flex items-center gap-2 text-[12.5px] font-semibold text-[#0F172A]">
                        <Users size={14} className="text-[#0F172A]" />
                        <span>People</span>
                      </span>
                      <span className="text-[11px] font-semibold text-[#0F172A] tabular-nums">
                        {selectedOwner ? selectedOwner.fullName : `${allOwners.length} ›`}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setFilterView('main')}
                      className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#1F2937] hover:text-[#0F172A] cursor-pointer"
                    >
                      <ChevronLeft size={14} />
                      <span>People ({allOwners.length})</span>
                    </button>
                    {selectedOwnerId && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOwnerId(null);
                          setFilterOpen(false);
                        }}
                        className="text-[11.5px] font-semibold text-[#0F172A] hover:underline cursor-pointer"
                      >
                        Show all
                      </button>
                    )}
                  </div>

                  {allOwners.length === 0 ? (
                    <p className="py-4 text-center text-[12px] text-[#6B7280]">
                      No owners or managers found.
                    </p>
                  ) : (
                    <div className="max-h-[260px] space-y-1.5 overflow-y-auto">
                      {allOwners.map((person) => {
                        const st = ownerStats.get(person.id) ?? {
                          pending: 0,
                          confirmed: 0,
                        };
                        const isSelected = selectedOwnerId === person.id;
                        const isOnlyManager =
                          Boolean(person.isManager) && !person.isOwner;
                        return (
                          <button
                            key={person.id}
                            type="button"
                            onClick={() => {
                              setSelectedOwnerId(isSelected ? null : person.id);
                              setFilter('all');
                              setFilterOpen(false);
                            }}
                            className={`flex w-full items-center gap-2.5 rounded-[10px] border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-[#0F172A] bg-[#F5F3FF]'
                                : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1] hover:bg-[#F5F3FF]/60'
                            }`}
                          >
                            <div
                              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${
                                isOnlyManager
                                  ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#047857]'
                                  : 'border-[#67E8F9] bg-[#ECFEFF] text-[#0E7490]'
                              }`}
                            >
                              {person.avatarUrl ? (
                                <img
                                  src={person.avatarUrl}
                                  alt={person.fullName}
                                  className="h-full w-full rounded-full object-cover"
                                />
                              ) : (
                                person.initials
                              )}
                              <span
                                className={`absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-white ${
                                  person.isOnline ? 'bg-[#22C55E]' : 'bg-[#9CA3AF]'
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-[12.5px] font-semibold text-[#1F2937]">
                                  {person.fullName}
                                </span>
                                <AccountBadges
                                  isOwner={Boolean(person.isOwner)}
                                  isManager={Boolean(person.isManager)}
                                  isAdmin={Boolean(person.isAdmin)}
                                  isInstructor={Boolean(person.isInstructor)}
                                  isVerified={Boolean(
                                    person.isVerified ||
                                      person.hasSilverPassport ||
                                      person.hasGoldenPassport
                                  )}
                                  passportType={person.passportType}
                                  hasSilverPassport={person.hasSilverPassport}
                                  hasGoldenPassport={person.hasGoldenPassport}
                                  size="xs"
                                />
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-[10.5px] text-[#6B7280] tabular-nums">
                                <span>{st.pending} pending</span>
                                <span>·</span>
                                <span>{st.confirmed} confirmed</span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Refresh Button */}
        {onRefresh && (
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            title="Refresh requests"
            aria-label="Refresh E-Passport requests"
            className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[12px] border border-[#E2E8F0] bg-white text-[#4B5563] transition-colors hover:text-[#0F172A] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        )}

        {/* E-Passport Request Notification Bell Button */}
        <div className="relative shrink-0" ref={alertsRef}>
          <button
            type="button"
            onClick={() => {
              setAlertsOpen((prev) => !prev);
              setFilterOpen(false);
            }}
            aria-label="E-Passport request notifications"
            className={`relative flex h-[40px] w-[40px] items-center justify-center rounded-[12px] border bg-white text-[#4B5563] transition-colors cursor-pointer ${
              alertsOpen
                ? 'border-[#0F172A] text-[#0F172A]'
                : 'border-[#E2E8F0] hover:border-[#E2E8F0] hover:text-[#0F172A]'
            }`}
          >
            <Bell size={16} strokeWidth={1.9} />
            {actionRequests.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#DC2626] px-1 py-0.5 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums">
                {actionRequests.length}
              </span>
            )}
          </button>

          {alertsOpen && (
            <div
              className="absolute right-0 z-40 mt-2 w-[290px] rounded-[16px] border border-[#E2E8F0] bg-white p-3.5"
              style={{boxShadow: 'var(--shadow-card)'}}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-display text-[13.5px] font-semibold text-[#1F2937]">
                  Pending Actions ({actionRequests.length})
                </span>
                {actionRequests.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOwnerId(null);
                      setFilter('action');
                      setAlertsOpen(false);
                    }}
                    className="text-[11.5px] font-semibold text-[#0F172A] hover:underline cursor-pointer"
                  >
                    View all
                  </button>
                )}
              </div>
              {actionRequests.length === 0 ? (
                <p className="py-4 text-center text-[12px] text-[#6B7280]">
                  All E-Passport requests are up to date.
                </p>
              ) : (
                <div className="max-h-[240px] divide-y divide-[#E2E8F0] overflow-y-auto">
                  {actionRequests.map((req) => (
                    <button
                      key={req.id}
                      type="button"
                      onClick={() => {
                        setSelectedOwnerId(null);
                        setFilter('all');
                        setSearchQuery(req.requesterName);
                        setAlertsOpen(false);
                      }}
                      className="flex w-full items-start gap-2.5 py-2 text-left transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          req.status === 'payment_submitted'
                            ? 'bg-[#2563EB]'
                            : 'bg-[#D97706]'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-medium text-[#1F2937]">
                          {req.requesterName} ·{' '}
                          {req.passportType === 'employer' ? 'Golden' : 'Silver'}
                        </p>
                        <p className="text-[10.5px] text-[#6B7280]">
                          {req.status === 'payment_submitted'
                            ? 'Payment submitted — ready to confirm'
                            : 'New request — awaiting Raast details'}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Category Row directly under Search */}
      <div className="flex flex-wrap items-center gap-2">
        {filterOptions.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
              }`}
            >
              <span>{opt.label}</span>
              {opt.count > 0 && (
                <span
                  className={`rounded-full px-1.5 text-[10.5px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white/75 text-[#0F172A]'
                  }`}
                >
                  {opt.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Person (Owner/Manager) Filter Banner */}
      {selectedOwner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#E2E8F0] bg-[#F5F3FF] px-3.5 py-2">
          <div className="flex items-center gap-2 text-[12.5px] text-[#0F172A]">
            <Users size={14} className="text-[#0F172A]" />
            <span>
              Viewing users handled by{' '}
              <strong className="font-semibold">{selectedOwner.fullName}</strong>{' '}
              ({filteredRequests.length})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {(['all', 'pending', 'confirmed', 'cancelled'] as RequestFilter[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-[7px] px-2 py-1 text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                  filter === tab
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-white/80 text-[#0F172A] hover:bg-white'
                }`}
              >
                {tab}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setSelectedOwnerId(null);
                setFilter('all');
              }}
              className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-[#0F172A] hover:bg-white cursor-pointer"
              aria-label="Clear people filter"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Compact Horizontal Request Rows */}
      <div className="space-y-2">
        {loading && requests.length === 0 ? (
          <div
            className="min-h-[84px] rounded-[12px] border border-[#E2E8F0] bg-white"
            aria-hidden="true"
          />
        ) : filteredRequests.length === 0 ? (
          <div className="rounded-[12px] border border-[#E2E8F0] bg-white p-6 text-center text-[13px] text-[#6B7280]">
            {requests.length === 0
              ? 'No E-Passport requests have been submitted yet.'
              : 'No E-Passport requests match your current search or filter.'}
          </div>
        ) : (
          filteredRequests.map((req) => {
            const isGolden = req.passportType === 'employer';
            const statusMeta = getStatusPillMeta(req.status);
            const isBusy = busyRequestId === req.id;
            const historyExpanded = expandedHistoryIds.has(req.id);
            const safeQrUrl = isSafeQrSrc(req.raastQrUrl) ? req.raastQrUrl : '';

            return (
              <article
                key={req.id}
                className="overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white transition-colors hover:border-[#CBD5E1]"
                style={{boxShadow: 'var(--shadow-card)'}}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                  {/* Left: Avatar + Name + Badge + Price */}
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-[11px] font-semibold text-[#0F172A]">
                      {req.requesterInitials}
                    </div>
                    <span className="truncate text-[13px] font-semibold text-[#1F2937]">
                      {req.requesterName}
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${
                        isGolden
                          ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
                          : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]'
                      }`}
                    >
                      <IdCard size={11} />
                      <span>
                        {isGolden ? 'Golden E-Passport' : 'Silver E-Passport'}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] font-semibold text-[#0F172A] tabular-nums">
                      {formatPkr(req.amountPkr)}
                    </span>
                  </div>

                  {/* Middle: Owner Raast + QR Thumbnail + User Submitted Details + Issued ID */}
                  <div className="flex min-w-0 flex-wrap items-center gap-2 text-[11.5px] text-[#4B5563]">
                    {req.acceptedByOwnerName && (
                      <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#67E8F9] bg-[#ECFEFF] px-2 py-0.5 text-[11px] font-medium text-[#0E7490]">
                        <Crown size={10} className="text-[#0891B2]" />
                        <span>{req.acceptedByOwnerName}</span>
                      </span>
                    )}
                    {req.raastNumber && (
                      <span className="rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#0F172A]">
                        Owner Raast: {req.raastNumber}
                      </span>
                    )}
                    {safeQrUrl && (
                      <button
                        type="button"
                        onClick={() => setQrModalRequest(req)}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                        title="View QR code sent by Owner"
                      >
                        <img
                          src={safeQrUrl}
                          alt="Owner Raast QR"
                          className="h-4 w-4 rounded-[3px] object-cover"
                        />
                        <span>QR</span>
                      </button>
                    )}
                    {(req.payerAccountName || req.payerAccountNumber) && (
                      <span className="rounded-[6px] border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#1E3A8A]">
                        User: {req.payerAccountName || '—'} ·{' '}
                        <span className="font-mono">{req.payerAccountNumber || '—'}</span>
                      </span>
                    )}
                    {req.status === 'confirmed' && req.issuedPassportId && (
                      <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#166534]">
                        <ShieldCheck size={11} />
                        <span>{req.issuedPassportId}</span>
                      </span>
                    )}
                  </div>

                  {/* Right: Status + History + Action */}
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`rounded-[6px] border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${statusMeta.classes}`}
                    >
                      {statusMeta.label}
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleHistory(req.id)}
                      className="inline-flex h-[28px] items-center gap-1 rounded-[7px] border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px] font-semibold text-[#6B7280] transition-colors hover:text-[#0F172A] cursor-pointer whitespace-nowrap"
                    >
                      <History size={11} />
                      <span>{req.history.length}</span>
                      {historyExpanded ? (
                        <ChevronUp size={11} />
                      ) : (
                        <ChevronDown size={11} />
                      )}
                    </button>

                    {req.status === 'requested' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onAcceptClick(req)}
                        className="inline-flex h-[28px] items-center gap-1 rounded-[7px] bg-[#0F172A] px-2.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        <Send size={11} />
                        <span>Accept</span>
                      </button>
                    )}

                    {req.status === 'pending' && (
                      <button
                        type="button"
                        disabled
                        className="inline-flex h-[28px] items-center gap-1 rounded-[7px] border border-[#FDE68A] bg-[#FEF3C7] px-2.5 text-[11.5px] font-semibold text-[#92400E] cursor-not-allowed whitespace-nowrap"
                      >
                        <Clock size={11} />
                        <span>Pending</span>
                      </button>
                    )}

                    {req.status === 'payment_submitted' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onConfirmClick(req)}
                        className="inline-flex h-[28px] items-center gap-1 rounded-[7px] bg-[#16A34A] px-2.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#15803D] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 size={12} />
                        <span>{isBusy ? '...' : 'Confirm'}</span>
                      </button>
                    )}

                    {req.status === 'confirmed' && (
                      <span className="inline-flex h-[28px] items-center gap-1 rounded-[7px] border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 text-[11.5px] font-semibold text-[#166534] whitespace-nowrap">
                        <CheckCircle2 size={12} />
                        <span>Confirmed</span>
                      </span>
                    )}

                    {req.status === 'cancelled' && (
                      <span className="inline-flex h-[28px] items-center gap-1 rounded-[7px] border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-[11.5px] font-semibold text-[#991B1B] whitespace-nowrap">
                        <X size={12} />
                        <span>Cancelled</span>
                      </span>
                    )}

                    {(req.status === 'requested' ||
                      req.status === 'pending' ||
                      req.status === 'payment_submitted') &&
                      (confirmCancelId === req.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setConfirmCancelId(null);
                              await onCancelClick(req);
                            }}
                            className="inline-flex h-[28px] items-center gap-1 rounded-[7px] bg-[#DC2626] px-2.5 text-[11px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                          >
                            <span>Confirm cancel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="inline-flex h-[28px] items-center rounded-[7px] border border-[#E2E8F0] bg-white px-2 text-[11px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer whitespace-nowrap"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmCancelId(req.id)}
                          className="inline-flex h-[28px] items-center gap-1 rounded-[7px] border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-[11.5px] font-semibold text-[#991B1B] transition-colors hover:bg-[#FEE2E2] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          <X size={11} />
                          <span>Cancel</span>
                        </button>
                      ))}
                  </div>
                </div>

                {/* Expandable Details + History Timeline */}
                {historyExpanded && (
                  <div className="space-y-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                    {(req.raastNumber || safeQrUrl || req.payerAccountName || req.payerAccountNumber) && (
                      <div className="flex flex-wrap items-start gap-4 rounded-[10px] border border-[#E2E8F0] bg-white p-3 text-[11.5px]">
                        {safeQrUrl && (
                          <img
                            src={safeQrUrl}
                            alt="Owner Raast QR code"
                            className="h-20 w-20 shrink-0 rounded-[8px] border border-[#E2E8F0] bg-white object-contain p-1"
                          />
                        )}
                        <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <div className="text-[10px] font-semibold tracking-[0.05em] text-[#6B7280] uppercase">
                              Reviewer Provided
                            </div>
                            <div className="mt-0.5 font-semibold text-[#0E7490]">
                              {req.acceptedByOwnerName || '—'}
                            </div>
                            <div className="font-mono text-[#1F2937]">
                              {req.raastNumber || 'No Raast number'}
                            </div>
                            {!safeQrUrl && req.raastNumber && (
                              <div className="text-[10.5px] text-[#6B7280]">
                                No QR image attached
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="text-[10px] font-semibold tracking-[0.05em] text-[#6B7280] uppercase">
                              User Submitted
                            </div>
                            <div className="mt-0.5 font-semibold text-[#1E3A8A]">
                              {req.payerAccountName || 'Not submitted yet'}
                            </div>
                            <div className="font-mono text-[#1F2937]">
                              {req.payerAccountNumber || '—'}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      {req.history.map((entry, idx) => (
                        <div
                          key={`${req.id}-hist-${idx}`}
                          className="flex items-start gap-2 text-[11px]"
                        >
                          <span
                            className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${getHistoryDotClass(
                              entry.event
                            )}`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span className="font-semibold text-[#1F2937] capitalize">
                                {entry.event.replace('_', ' ')}
                              </span>
                              <span className="text-[10px] text-[#6B7280] tabular-nums">
                                {formatDateTime(entry.at)}
                              </span>
                            </div>
                            <p className="text-[#4B5563]">
                              {entry.actorName}: {entry.note}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Inline QR Preview Modal */}
      {qrModalRequest && isSafeQrSrc(qrModalRequest.raastQrUrl) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/35 p-4"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setQrModalRequest(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Owner Raast QR code"
            className="w-full max-w-xs rounded-[16px] border border-[#E2E8F0] bg-white p-4 text-center"
            style={{boxShadow: 'var(--shadow-passport)'}}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1F2937]">
                <QrCode size={15} className="text-[#0891B2]" />
                <span>Raast QR Code</span>
              </div>
              <button
                type="button"
                onClick={() => setQrModalRequest(null)}
                aria-label="Close"
                className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[#4B5563] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
            <img
              src={qrModalRequest.raastQrUrl}
              alt="Owner Raast QR code"
              className="mx-auto h-52 w-52 rounded-[10px] border border-[#E2E8F0] bg-white object-contain p-1.5"
            />
            <p className="mt-2.5 text-[12px] font-semibold text-[#0E7490]">
              {qrModalRequest.acceptedByOwnerName || 'Owner'}
            </p>
            <p className="font-mono text-[12px] text-[#1F2937]">
              {qrModalRequest.raastNumber}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
