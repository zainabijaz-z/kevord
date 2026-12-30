import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Bookmark,
  Building2,
  CalendarDays,
  CheckCircle2,
  IdCard,
  Loader2,
  MapPin,
  Medal,
  Plus,
  Repeat2,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  createEcosystemRecord,
  updateEcosystemRecord,
} from '../services/ecosystemService';
import type {EcosystemRecord, NavTab, UserProfile} from '../types';
import {hasActivePassport, hasGoldenPassport, hasSilverPassport} from '../utils/profileBadge';

interface SharedSavedProps {
  savedIds: Set<string>;
  onToggleSave: (item: {
    targetId: string;
    targetType: string;
    title: string;
    subtitle: string;
    routeTab: NavTab;
  }) => void;
  onNotify?: (message: string) => void;
}

/* --------------------------------- EVENTS --------------------------------- */
export const EventsView: React.FC<
  SharedSavedProps & {
    profile: UserProfile;
    events: EcosystemRecord[];
    loading?: boolean;
    onEventsChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  }
> = ({
  profile,
  events,
  loading = false,
  savedIds,
  onEventsChange,
  onToggleSave,
  onNotify,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const userId = profile.id || 'demo-self';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateLabel.trim()) return;
    setSubmitting(true);
    try {
      const record = await createEcosystemRecord('event', {
        title: title.trim(),
        status: 'upcoming',
        payload: {
          hostName: profile.fullName || 'KEVORD Member',
          dateLabel: dateLabel.trim(),
          location: location.trim() || 'Online Livestream',
          description: description.trim(),
          attendeeIds: [userId],
          official: Boolean(profile.isOwner || profile.isAdmin),
        },
      });
      onEventsChange((prev) => [record, ...prev]);
      setTitle('');
      setDateLabel('');
      setLocation('');
      setDescription('');
      setShowCreate(false);
      onNotify?.('Event published.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not publish event.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRsvp = async (ev: EcosystemRecord) => {
    const existing = Array.isArray(ev.payload?.attendeeIds)
      ? [...(ev.payload.attendeeIds as string[])]
      : [];
    const going = existing.includes(userId);
    const nextAttendees = going
      ? existing.filter((id) => id !== userId)
      : [...existing, userId];
    try {
      const updated = await updateEcosystemRecord('event', ev.id, {
        payload: {...ev.payload, attendeeIds: nextAttendees},
      });
      onEventsChange((prev) => prev.map((x) => (x.id === ev.id ? updated : x)));
      onNotify?.(going ? 'RSVP cancelled.' : 'You are registered for this event.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-tight text-[#0F172A]">
            Events
          </h1>
          <p className="mt-1 text-[13.5px] text-[#64748B]">
            Official KEVORD workshops, community sessions, and networking meetups.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg bg-[#0F172A] px-3.5 text-[13px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
        >
          <Plus size={15} />
          <span>Host Event</span>
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[#CBD5E1] bg-white p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Create Event
            </h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event title"
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
            <input
              type="text"
              required
              value={dateLabel}
              onChange={(e) => setDateLabel(e.target.value)}
              placeholder="Date & time"
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
          </div>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location or livestream URL"
            className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
          />
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Agenda and attendee notes..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px]"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 size={14} className="animate-spin" />}
              <span>Publish Event</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-14 text-[13px] text-[#64748B]">
          <Loader2 size={18} className="mr-2 animate-spin" /> Loading events...
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center text-[13.5px] text-[#64748B]">
          No upcoming events scheduled yet.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((ev) => {
            const attendees = Array.isArray(ev.payload?.attendeeIds)
              ? (ev.payload.attendeeIds as string[])
              : [];
            const going = attendees.includes(userId);
            const saved = savedIds.has(ev.id);
            return (
              <div
                key={ev.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1E3A8A] uppercase tracking-wide">
                      <CalendarDays size={12} />
                      {ev.payload?.official ? 'Official Event' : 'Community Event'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleSave({
                          targetId: ev.id,
                          targetType: 'Event',
                          title: ev.title,
                          subtitle: String(ev.payload?.dateLabel ?? 'Upcoming'),
                          routeTab: 'events',
                        })
                      }
                      className={`rounded-md p-1.5 cursor-pointer ${
                        saved
                          ? 'bg-[#EFF6FF] text-[#1E3A8A]'
                          : 'text-[#64748B] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <Bookmark size={15} className={saved ? 'fill-current' : ''} />
                    </button>
                  </div>
                  <h3 className="mt-2 font-display text-[16px] font-semibold text-[#0F172A]">
                    {ev.title}
                  </h3>
                  <div className="mt-1.5 flex flex-wrap gap-3 text-[12px] text-[#475569]">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays size={12} />
                      {String(ev.payload?.dateLabel ?? 'TBD')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} />
                      {String(ev.payload?.location ?? 'Online')}
                    </span>
                  </div>
                  {Boolean(ev.payload?.description) && (
                    <p className="mt-2 text-[13px] leading-relaxed text-[#475569]">
                      {String(ev.payload.description)}
                    </p>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#F1F5F9] pt-3">
                  <span className="text-[12px] text-[#64748B] tabular-nums">
                    {attendees.length} attending
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRsvp(ev)}
                    className={`h-8 rounded-lg px-3 text-[12.5px] font-medium cursor-pointer ${
                      going
                        ? 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]'
                        : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                    }`}
                  >
                    {going ? 'Registered' : 'RSVP'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ----------------------------- SKILL EXCHANGE ----------------------------- */
export const SkillExchangeView: React.FC<{
  profile: UserProfile;
  exchanges: EcosystemRecord[];
  loading?: boolean;
  onExchangesChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onNotify?: (message: string) => void;
}> = ({profile, exchanges, loading = false, onExchangesChange, onNotify}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [offering, setOffering] = useState('');
  const [seeking, setSeeking] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offering.trim() || !seeking.trim()) return;
    setSubmitting(true);
    try {
      const record = await createEcosystemRecord('skill_exchange', {
        title: `${offering.trim()} ↔ ${seeking.trim()}`,
        status: 'open',
        payload: {
          memberName: profile.fullName || 'KEVORD Member',
          offering: offering.trim(),
          seeking: seeking.trim(),
          notes: notes.trim(),
        },
      });
      onExchangesChange((prev) => [record, ...prev]);
      setOffering('');
      setSeeking('');
      setNotes('');
      setShowCreate(false);
      onNotify?.('Skill exchange posted.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not post exchange.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-tight text-[#0F172A]">
            Skill Exchange
          </h1>
          <p className="mt-1 text-[13.5px] text-[#64748B]">
            Trade real-world mentorship, code reviews, and domain expertise peer-to-peer.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg bg-[#0F172A] px-3.5 text-[13px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
        >
          <Plus size={15} />
          <span>Post Swap</span>
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[#CBD5E1] bg-white p-5 space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={offering}
              onChange={(e) => setOffering(e.target.value)}
              placeholder="Skill you offer (e.g. React Performance)"
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
            <input
              type="text"
              required
              value={seeking}
              onChange={(e) => setSeeking(e.target.value)}
              placeholder="Skill you want (e.g. Figma Systems)"
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
          </div>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Preferred format and availability..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="h-9 rounded-lg border border-[#E2E8F0] px-3.5 text-[13px] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white cursor-pointer"
            >
              {submitting && <Loader2 size={14} className="animate-spin" />}
              <span>Publish</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-14 text-[13px] text-[#64748B]">
          <Loader2 size={18} className="mr-2 animate-spin" /> Loading skill swaps...
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {exchanges.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5"
            >
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1E3A8A] uppercase">
                  <Repeat2 size={12} /> Peer Exchange
                </span>
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-3">
                  <div>
                    <div className="text-[10.5px] font-semibold text-[#64748B] uppercase">
                      Offering
                    </div>
                    <div className="mt-0.5 text-[13px] font-semibold text-[#0F172A]">
                      {String(item.payload?.offering ?? '')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] font-semibold text-[#64748B] uppercase">
                      Seeking
                    </div>
                    <div className="mt-0.5 text-[13px] font-semibold text-[#1E3A8A]">
                      {String(item.payload?.seeking ?? '')}
                    </div>
                  </div>
                </div>
                {Boolean(item.payload?.notes) && (
                  <p className="mt-2.5 text-[13px] text-[#475569]">
                    {String(item.payload.notes)}
                  </p>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#F1F5F9] pt-3">
                <span className="text-[12px] text-[#64748B]">
                  {String(item.payload?.memberName ?? 'Member')}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onNotify?.(
                      `Exchange request noted for ${String(
                        item.payload?.memberName ?? 'member'
                      )}.`
                    )
                  }
                  className="h-8 rounded-lg bg-[#0F172A] px-3 text-[12.5px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
                >
                  Propose Swap
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ----------------------------- ORGANIZATIONS ------------------------------ */
export const OrganizationsView: React.FC<
  SharedSavedProps & {
    profile: UserProfile;
    organizations: EcosystemRecord[];
    loading?: boolean;
    onOrganizationsChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  }
> = ({
  profile,
  organizations,
  loading = false,
  savedIds,
  onOrganizationsChange,
  onToggleSave,
  onNotify,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [sector, setSector] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const userId = profile.id || 'demo-self';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const record = await createEcosystemRecord('organization', {
        title: name.trim(),
        status: 'active',
        payload: {
          sector: sector.trim() || 'Technology',
          description: description.trim(),
          memberIds: [userId],
          verified: false,
        },
      });
      onOrganizationsChange((prev) => [record, ...prev]);
      setName('');
      setSector('');
      setDescription('');
      setShowCreate(false);
      onNotify?.('Organization created.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to create.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinToggle = async (org: EcosystemRecord) => {
    const members = Array.isArray(org.payload?.memberIds)
      ? [...(org.payload.memberIds as string[])]
      : [];
    const joined = members.includes(userId);
    const nextMembers = joined
      ? members.filter((id) => id !== userId)
      : [...members, userId];
    try {
      const updated = await updateEcosystemRecord('organization', org.id, {
        payload: {...org.payload, memberIds: nextMembers},
      });
      onOrganizationsChange((prev) =>
        prev.map((o) => (o.id === org.id ? updated : o))
      );
      onNotify?.(joined ? `Left ${org.title}.` : `Joined ${org.title}.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-tight text-[#0F172A]">
            Organizations
          </h1>
          <p className="mt-1 text-[13.5px] text-[#64748B]">
            Explore verified companies, research labs, studios, and engineering teams.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg bg-[#0F172A] px-3.5 text-[13px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
        >
          <Plus size={15} />
          <span>Register Organization</span>
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[#CBD5E1] bg-white p-5 space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Organization name"
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
            <input
              type="text"
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              placeholder="Sector (e.g. Cloud Security)"
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mission and areas of focus..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="h-9 rounded-lg border border-[#E2E8F0] px-3.5 text-[13px] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white cursor-pointer"
            >
              {submitting && <Loader2 size={14} className="animate-spin" />}
              <span>Save</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-14 text-[13px] text-[#64748B]">
          <Loader2 size={18} className="mr-2 animate-spin" /> Loading organizations...
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {organizations.map((org) => {
            const members = Array.isArray(org.payload?.memberIds)
              ? (org.payload.memberIds as string[])
              : [];
            const joined = members.includes(userId);
            const saved = savedIds.has(org.id);
            return (
              <div
                key={org.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
                        <Building2 size={18} />
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-display text-[15.5px] font-semibold text-[#0F172A]">
                            {org.title}
                          </h3>
                          {Boolean(org.payload?.verified) && (
                            <BadgeCheck size={14} className="text-[#1E3A8A]" />
                          )}
                        </div>
                        <div className="text-[12px] text-[#64748B]">
                          {String(org.payload?.sector ?? 'Organization')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleSave({
                          targetId: org.id,
                          targetType: 'Organization',
                          title: org.title,
                          subtitle: String(org.payload?.sector ?? 'Organization'),
                          routeTab: 'organizations',
                        })
                      }
                      className={`rounded-md p-1.5 cursor-pointer ${
                        saved
                          ? 'bg-[#EFF6FF] text-[#1E3A8A]'
                          : 'text-[#64748B] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <Bookmark size={15} className={saved ? 'fill-current' : ''} />
                    </button>
                  </div>
                  <p className="mt-3 text-[13px] leading-relaxed text-[#475569]">
                    {String(org.payload?.description ?? '')}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#F1F5F9] pt-3">
                  <span className="inline-flex items-center gap-1 text-[12px] text-[#64748B] tabular-nums">
                    <Users size={13} /> {members.length} members
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleJoinToggle(org)}
                    className={`h-8 rounded-lg px-3 text-[12.5px] font-medium cursor-pointer ${
                      joined
                        ? 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]'
                        : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                    }`}
                  >
                    {joined ? 'Member' : 'Follow / Join'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ----------------------- CREDENTIALS & ACHIEVEMENTS ----------------------- */
type CredentialTab =
  | 'certificates'
  | 'skills'
  | 'awards'
  | 'badges'
  | 'challenges'
  | 'milestones';

export const CredentialsView: React.FC<{
  profile: UserProfile;
  completedCoursesCount: number;
  onNavigate: (tab: NavTab) => void;
}> = ({profile, completedCoursesCount, onNavigate}) => {
  const [tab, setTab] = useState<CredentialTab>('certificates');

  const isVerified = hasActivePassport(profile);
  const silver = hasSilverPassport(profile);
  const golden = hasGoldenPassport(profile);

  const earnedBadges = useMemo(() => {
    const list: {title: string; detail: string; icon: React.ComponentType<{size?: number; className?: string}>}[] = [];
    if (profile.isOwner) {
      list.push({title: 'Platform Owner', detail: 'Full ecosystem stewardship', icon: ShieldCheck});
    }
    if (profile.isAdmin || profile.isManager) {
      list.push({title: 'Administrator', detail: 'Verified governance role', icon: BadgeCheck});
    }
    if (profile.isInstructor) {
      list.push({title: 'Verified Instructor', detail: 'Authorized to publish courses', icon: Award});
    }
    if (silver) {
      list.push({title: 'Silver E-Passport Holder', detail: 'Verified talent status', icon: IdCard});
    }
    if (golden) {
      list.push({title: 'Golden E-Passport Holder', detail: 'Verified employer status', icon: Trophy});
    }
    if (list.length === 0) {
      list.push({title: 'KEVORD Member', detail: 'Active ecosystem account', icon: Users});
    }
    return list;
  }, [profile, silver, golden]);

  const tabs: {id: CredentialTab; label: string}[] = [
    {id: 'certificates', label: 'Verified Certificates'},
    {id: 'skills', label: 'Skills Verification'},
    {id: 'awards', label: 'Achievements & Awards'},
    {id: 'badges', label: 'Badges'},
    {id: 'challenges', label: 'Completed Challenges'},
    {id: 'milestones', label: 'Recognition & Milestones'},
  ];

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-[22px] font-bold tracking-tight text-[#0F172A]">
              Credentials & Achievements
            </h1>
            <p className="mt-1 text-[13.5px] text-[#64748B]">
              Verified certificates, assessed skills, earned badges, challenges, and milestones.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
          >
            <IdCard size={14} className="text-[#1E3A8A]" />
            <span>Identity Verification (E-Passport)</span>
            <ArrowRight size={13} />
          </button>
        </div>

        <div className="mt-4 flex gap-1 overflow-x-auto border-t border-[#F1F5F9] pt-3">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-medium cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'certificates' && (
        profile.certificates.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center text-[13.5px] text-[#64748B]">
            Complete a course or add verified credentials in your profile to display certificates here.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {profile.certificates.map((cert) => (
              <div
                key={cert.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1E3A8A] uppercase">
                    <Award size={13} /> Certificate
                  </span>
                  {cert.verified && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-semibold text-[#166534]">
                      <CheckCircle2 size={11} /> Verified
                    </span>
                  )}
                </div>
                <h3 className="mt-2 font-display text-[15.5px] font-semibold text-[#0F172A]">
                  {cert.title}
                </h3>
                <p className="mt-1 text-[12.5px] text-[#64748B]">
                  {cert.issuer} · {cert.date}
                </p>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'skills' && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          {profile.skills.length === 0 ? (
            <p className="py-8 text-center text-[13.5px] text-[#64748B]">
              No assessed skills recorded yet. Add skills from your profile.
            </p>
          ) : (
            profile.skills.map((skill) => (
              <div key={skill.name}>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#0F172A]">{skill.name}</span>
                  <span className="font-semibold text-[#1E3A8A] tabular-nums">
                    {skill.score}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                  <div
                    className="h-full rounded-full bg-[#0F172A]"
                    style={{width: `${Math.min(100, Math.max(0, skill.score))}%`}}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'awards' && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <Trophy size={20} className="text-[#1E3A8A]" />
            <div className="mt-3 font-display text-[15px] font-semibold text-[#0F172A]">
              Profile Completeness
            </div>
            <div className="mt-1 text-[24px] font-bold text-[#0F172A] tabular-nums">
              {profile.profileStrength}%
            </div>
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <Medal size={20} className="text-[#1E3A8A]" />
            <div className="mt-3 font-display text-[15px] font-semibold text-[#0F172A]">
              Verified Certificates
            </div>
            <div className="mt-1 text-[24px] font-bold text-[#0F172A] tabular-nums">
              {profile.certificates.filter((c) => c.verified).length}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <CheckCircle2 size={20} className="text-[#1E3A8A]" />
            <div className="mt-3 font-display text-[15px] font-semibold text-[#0F172A]">
              Verification Standing
            </div>
            <div className="mt-1 text-[16px] font-semibold text-[#0F172A]">
              {isVerified ? 'Active E-Passport' : 'Standard Member'}
            </div>
          </div>
        </div>
      )}

      {tab === 'badges' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {earnedBadges.map((b) => {
            const Icon = b.icon;
            return (
              <div
                key={b.title}
                className="flex items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white">
                  <Icon size={18} />
                </span>
                <div>
                  <div className="font-display text-[14.5px] font-semibold text-[#0F172A]">
                    {b.title}
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-[#64748B]">
                    {b.detail}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'challenges' && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-[16px] font-semibold text-[#0F172A]">
                Learning Streak & Completed Tracks
              </h3>
              <p className="mt-1 text-[13px] text-[#64748B]">
                Current learning streak: {profile.learningStreakDays} days · Enrolled/completed courses: {completedCoursesCount}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="h-9 rounded-lg bg-[#0F172A] px-3.5 text-[12.5px] font-medium text-white cursor-pointer"
            >
              Browse Courses
            </button>
          </div>
        </div>
      )}

      {tab === 'milestones' && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9]">
          <div className="flex items-center justify-between p-4 sm:px-5">
            <div>
              <div className="font-medium text-[#0F172A]">KEVORD Ecosystem Member</div>
              <div className="text-[12px] text-[#64748B]">Account active and connected</div>
            </div>
            <CheckCircle2 size={16} className="text-[#166534]" />
          </div>
          <div className="flex items-center justify-between p-4 sm:px-5">
            <div>
              <div className="font-medium text-[#0F172A]">Skills Portfolio Published</div>
              <div className="text-[12px] text-[#64748B]">{profile.skills.length} skills indexed</div>
            </div>
            <span className="text-[12px] font-medium text-[#1E3A8A] tabular-nums">
              {profile.skills.length > 0 ? 'Achieved' : 'Pending'}
            </span>
          </div>
          <div className="flex items-center justify-between p-4 sm:px-5">
            <div>
              <div className="font-medium text-[#0F172A]">Network Recognition</div>
              <div className="text-[12px] text-[#64748B]">{profile.connectionsLabel}</div>
            </div>
            <span className="text-[12px] font-medium text-[#475569] tabular-nums">
              {profile.supportersCount ?? 0} supporters
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

/* ------------------------------ SAVED ITEMS ------------------------------- */
export const SavedItemsView: React.FC<{
  savedItems: EcosystemRecord[];
  loading?: boolean;
  onRemove: (recordId: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenPost?: (postId: string) => void;
}> = ({savedItems, loading = false, onRemove, onNavigate, onOpenPost}) => {
  const [filter, setFilter] = useState('All');

  const types = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const s of savedItems) {
      set.add(String(s.payload?.targetType ?? 'Item'));
    }
    return Array.from(set);
  }, [savedItems]);

  const filtered = useMemo(() => {
    if (filter === 'All') return savedItems;
    return savedItems.filter(
      (s) => String(s.payload?.targetType ?? 'Item') === filter
    );
  }, [savedItems, filter]);

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <h1 className="font-display text-[22px] font-bold tracking-tight text-[#0F172A]">
          Saved Items
        </h1>
        <p className="mt-1 text-[13.5px] text-[#64748B]">
          Quick access to bookmarked services, freelance projects, collaborations, events, and organizations.
        </p>
        {types.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#F1F5F9] pt-3">
            {types.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilter(t)}
                className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium cursor-pointer ${
                  filter === t
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-14 text-[13px] text-[#64748B]">
          <Loader2 size={18} className="mr-2 animate-spin" /> Loading saved items...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center">
          <Bookmark size={28} className="mx-auto text-[#CBD5E1]" />
          <p className="mt-2 font-display text-[15px] font-semibold text-[#0F172A]">
            No saved items yet
          </p>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Bookmark listings, events, projects, or organizations across KEVORD to revisit them here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
          {filtered.map((item) => {
            const routeTab = String(item.payload?.routeTab ?? 'home') as NavTab;
            const targetType = String(item.payload?.targetType ?? 'Saved');
            const targetId = String(item.payload?.targetId ?? '');
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-[#1E3A8A] uppercase">
                    {targetType}
                  </span>
                  <div className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                    {item.title}
                  </div>
                  <div className="truncate text-[12px] text-[#64748B]">
                    {String(item.payload?.subtitle ?? '')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (targetType === 'Post' && targetId && onOpenPost) {
                        onOpenPost(targetId);
                      } else {
                        onNavigate(routeTab);
                      }
                    }}
                    className="h-8 rounded-lg border border-[#E2E8F0] px-3 text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    aria-label="Remove saved item"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] hover:border-[#FECACA] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
