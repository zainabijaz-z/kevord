import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Bookmark,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  IdCard,
  Loader2,
  MapPin,
  Medal,
  MessageCircle,
  Plus,
  Repeat2,
  Send,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  createEcosystemRecord,
  updateEcosystemRecord,
} from '../services/ecosystemService';
import type {EcosystemRecord, NavTab, UserProfile} from '../types';
import {hasActivePassport, hasGoldenPassport, hasSilverPassport} from '../utils/profileBadge';
import {ConfirmDialog} from './ConfirmDialog';

function safeExternalHref(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

interface SkillExchangeMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
}

interface SkillExchangeRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  status: 'pending' | 'verified';
  publisherMarkedRequesterLearned: boolean;
  requesterMarkedPublisherLearned: boolean;
  verifiedAt?: string;
  messages: SkillExchangeMessage[];
}

function getExchangeRequests(item: EcosystemRecord): SkillExchangeRequest[] {
  const raw = item.payload?.requests;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r) => ({
      id: String(r.id ?? ''),
      requesterId: String(r.requesterId ?? ''),
      requesterName: String(r.requesterName ?? 'Member'),
      status: (r.status === 'verified' ? 'verified' : 'pending') as
        | 'pending'
        | 'verified',
      publisherMarkedRequesterLearned: Boolean(r.publisherMarkedRequesterLearned),
      requesterMarkedPublisherLearned: Boolean(r.requesterMarkedPublisherLearned),
      verifiedAt: typeof r.verifiedAt === 'string' ? r.verifiedAt : undefined,
      messages: Array.isArray(r.messages)
        ? (r.messages as Record<string, unknown>[])
            .filter((m) => m && typeof m === 'object')
            .map((m) => ({
              id: String(m.id ?? ''),
              senderId: String(m.senderId ?? ''),
              senderName: String(m.senderName ?? 'Member'),
              text: String(m.text ?? ''),
              createdAt: String(m.createdAt ?? ''),
            }))
        : [],
    }))
    .filter((r) => Boolean(r.id && r.requesterId));
}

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
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [duration, setDuration] = useState('');
  const [mode, setMode] = useState<'online' | 'physical'>('online');
  const [meetLink, setMeetLink] = useState('');
  const [mapLink, setMapLink] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const userId = profile.id || 'demo-self';

  const resetForm = () => {
    setTitle('');
    setEventDate('');
    setEventTime('');
    setDuration('');
    setMode('online');
    setMeetLink('');
    setMapLink('');
    setCity('');
    setCountry('');
    setDescription('');
    setFormError('');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanDate = eventDate.trim();
    const cleanTime = eventTime.trim();
    const cleanDuration = duration.trim();

    if (!cleanTitle) {
      setFormError('Please enter an event title.');
      return;
    }
    if (!cleanDate) {
      setFormError('Please select an event date.');
      return;
    }
    if (!cleanTime) {
      setFormError('Please select an event time.');
      return;
    }
    if (!cleanDuration) {
      setFormError('Please enter the event duration (e.g. 1 hour, 90 mins).');
      return;
    }
    if (mode === 'online') {
      if (!safeExternalHref(meetLink)) {
        setFormError('Please enter a valid meeting link (e.g. https://meet.google.com/...).');
        return;
      }
    } else {
      if (!safeExternalHref(mapLink)) {
        setFormError('Please enter a valid map / location link.');
        return;
      }
      if (!city.trim()) {
        setFormError('Please enter the city name.');
        return;
      }
      if (!country.trim()) {
        setFormError('Please enter the country name.');
        return;
      }
    }

    setFormError('');
    setSubmitting(true);
    try {
      const normalizedMeet = mode === 'online' ? safeExternalHref(meetLink) ?? '' : '';
      const normalizedMap = mode === 'physical' ? safeExternalHref(mapLink) ?? '' : '';
      const dateLabel = `${cleanDate} · ${cleanTime}`;
      const locationLabel =
        mode === 'online'
          ? 'Online'
          : `${city.trim()}, ${country.trim()}`;

      const record = await createEcosystemRecord('event', {
        title: cleanTitle,
        status: 'upcoming',
        payload: {
          hostName: profile.fullName || 'KEVORD Member',
          eventDate: cleanDate,
          eventTime: cleanTime,
          duration: cleanDuration,
          dateLabel,
          eventMode: mode,
          meetLink: normalizedMeet,
          mapLink: normalizedMap,
          city: mode === 'physical' ? city.trim() : '',
          country: mode === 'physical' ? country.trim() : '',
          location: locationLabel,
          description: description.trim(),
          attendeeIds: [userId],
          official: Boolean(profile.isOwner || profile.isAdmin),
        },
      });
      onEventsChange((prev) => [record, ...prev]);
      resetForm();
      setShowCreate(false);
      onNotify?.('Event published.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not publish event.');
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
    <div className="mx-auto max-w-[1080px] space-y-5 pb-24">

      {showCreate && (
        <form
          onSubmit={handleCreate}
          noValidate
          className="rounded-2xl border border-[#CBD5E1] bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[16px] font-semibold text-[#0F172A]">
              Create Event
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setFormError('');
              }}
              aria-label="Close create event form"
              className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="event-title"
              className="block text-[12.5px] font-semibold text-[#334155]"
            >
              Event title <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="event-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Frontend Architecture Workshop"
              className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="event-date"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Date <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="event-date"
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="event-time"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Time <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="event-time"
                type="time"
                required
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="event-duration"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Duration <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="event-duration"
                type="text"
                required
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g. 1 hour, 90 mins"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-[12.5px] font-semibold text-[#334155]">
              Event type <span className="text-[#DC2626]">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2.5 sm:max-w-[340px]">
              <button
                type="button"
                onClick={() => {
                  setMode('online');
                  setFormError('');
                }}
                className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border text-[13px] font-semibold transition-colors cursor-pointer ${
                  mode === 'online'
                    ? 'border-[#0F172A] bg-[#0F172A] text-white'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
                }`}
              >
                <Video size={15} />
                <span>Online</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('physical');
                  setFormError('');
                }}
                className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border text-[13px] font-semibold transition-colors cursor-pointer ${
                  mode === 'physical'
                    ? 'border-[#0F172A] bg-[#0F172A] text-white'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
                }`}
              >
                <MapPin size={15} />
                <span>Physical</span>
              </button>
            </div>
          </div>

          {mode === 'online' ? (
            <div className="space-y-1.5">
              <label
                htmlFor="event-meet-link"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Meeting link <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="event-meet-link"
                type="url"
                required
                value={meetLink}
                onChange={(e) => setMeetLink(e.target.value)}
                placeholder="https://meet.google.com/..."
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="event-map-link"
                  className="block text-[12.5px] font-semibold text-[#334155]"
                >
                  Map / location link <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="event-map-link"
                  type="url"
                  required
                  value={mapLink}
                  onChange={(e) => setMapLink(e.target.value)}
                  placeholder="https://maps.google.com/..."
                  className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="event-city"
                    className="block text-[12.5px] font-semibold text-[#334155]"
                  >
                    City <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="event-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Lahore"
                    className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="event-country"
                    className="block text-[12.5px] font-semibold text-[#334155]"
                  >
                    Country <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="event-country"
                    type="text"
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g. Pakistan"
                    className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="event-description"
              className="block text-[12.5px] font-semibold text-[#334155]"
            >
              Description (optional)
            </label>
            <textarea
              id="event-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Agenda and attendee notes..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
            />
          </div>

          {formError && (
            <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] font-medium text-[#DC2626]">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setFormError('');
              }}
              className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-4 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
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
            const evMode =
              ev.payload?.eventMode === 'physical'
                ? 'physical'
                : ev.payload?.eventMode === 'online'
                  ? 'online'
                  : ev.payload?.mapLink || ev.payload?.city
                    ? 'physical'
                    : 'online';
            const evMeetLink = safeExternalHref(ev.payload?.meetLink);
            const evMapLink = safeExternalHref(ev.payload?.mapLink);
            const evDuration =
              typeof ev.payload?.duration === 'string'
                ? ev.payload.duration.trim()
                : '';
            const evCity =
              typeof ev.payload?.city === 'string' ? ev.payload.city.trim() : '';
            const evCountry =
              typeof ev.payload?.country === 'string'
                ? ev.payload.country.trim()
                : '';
            const dateText = String(
              ev.payload?.eventDate && ev.payload?.eventTime
                ? `${ev.payload.eventDate} · ${ev.payload.eventTime}`
                : ev.payload?.dateLabel ?? 'TBD'
            );

            return (
              <div
                key={ev.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1E3A8A] uppercase tracking-wide">
                      {evMode === 'online' ? (
                        <Video size={12} />
                      ) : (
                        <MapPin size={12} />
                      )}
                      {evMode === 'online' ? 'Online Event' : 'Physical Event'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleSave({
                          targetId: ev.id,
                          targetType: 'Event',
                          title: ev.title,
                          subtitle: dateText,
                          routeTab: 'events',
                        })
                      }
                      aria-label={saved ? 'Remove bookmark' : 'Save event'}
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
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-[12px] text-[#475569]">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays size={12} />
                      {dateText}
                    </span>
                    {evDuration && (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} />
                        {evDuration}
                      </span>
                    )}
                    {evMode === 'physical' && (evCity || evCountry) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} />
                        {[evCity, evCountry].filter(Boolean).join(', ')}
                      </span>
                    )}
                  </div>
                  {evMode === 'online' && evMeetLink && (
                    <a
                      href={evMeetLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[12px] font-semibold text-[#1E3A8A] hover:bg-[#DBEAFE]"
                    >
                      <Video size={12} />
                      <span>Join meeting link</span>
                      <ExternalLink size={11} />
                    </a>
                  )}
                  {evMode === 'physical' && evMapLink && (
                    <a
                      href={evMapLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[12px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                    >
                      <MapPin size={12} />
                      <span>Open map / location link</span>
                      <ExternalLink size={11} />
                    </a>
                  )}
                  {Boolean(ev.payload?.description) && (
                    <p className="mt-2.5 text-[13px] leading-relaxed text-[#475569]">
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
      {/* Floating + button in bottom-right corner */}
      <button
        type="button"
        onClick={() => {
          setShowCreate(true);
          setFormError('');
          window.scrollTo({top: 0, behavior: 'smooth'});
        }}
        aria-label="Create Event"
        title="Create Event"
        className="fixed right-6 bottom-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#0F172A] text-white shadow-xl transition-transform hover:scale-105 hover:bg-[#1E293B] cursor-pointer"
      >
        <Plus size={24} />
      </button>
    </div>
  );
};

/* ----------------------------- SKILL EXCHANGE ----------------------------- */
export const SkillExchangeView: React.FC<{
  profile: UserProfile;
  exchanges: EcosystemRecord[];
  loading?: boolean;
  onExchangesChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onVerifiedSkillEarned?: (skillName: string, verifiedBy: string) => void;
  onNotify?: (message: string) => void;
}> = ({
  profile,
  exchanges,
  loading = false,
  onExchangesChange,
  onVerifiedSkillEarned,
  onNotify,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [offering, setOffering] = useState('');
  const [seeking, setSeeking] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeChat, setActiveChat] = useState<{
    exchangeId: string;
    requestId: string;
  } | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [chatBusy, setChatBusy] = useState(false);

  const userId = profile.id || 'demo-self';
  const userName = profile.fullName || 'KEVORD Member';

  useEffect(() => {
    if (!onVerifiedSkillEarned || exchanges.length === 0) return;
    const existingVerified = new Set(
      (profile.skills ?? [])
        .filter((s) => s.learnedVerified)
        .map((s) => s.name.trim().toLowerCase())
    );
    for (const item of exchanges) {
      const requests = getExchangeRequests(item);
      const isPublisher = item.ownerId === userId;
      const offeringSkill = String(item.payload?.offering ?? '').trim();
      const seekingSkill = String(item.payload?.seeking ?? '').trim();
      const publisherName = String(item.payload?.memberName ?? 'Member');
      for (const req of requests) {
        if (req.status !== 'verified') continue;
        if (!isPublisher && req.requesterId !== userId) continue;
        const earned = isPublisher ? seekingSkill : offeringSkill;
        const partner = isPublisher ? req.requesterName : publisherName;
        if (earned && !existingVerified.has(earned.toLowerCase())) {
          existingVerified.add(earned.toLowerCase());
          onVerifiedSkillEarned(earned, partner);
        }
      }
    }
  }, [exchanges, onVerifiedSkillEarned, profile.skills, userId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offering.trim() || !seeking.trim()) {
      setFormError('Please enter both the skill you offer and the skill you want.');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      const record = await createEcosystemRecord('skill_exchange', {
        title: `${offering.trim()} ↔ ${seeking.trim()}`,
        status: 'open',
        payload: {
          memberName: userName,
          offering: offering.trim(),
          seeking: seeking.trim(),
          notes: notes.trim(),
          requests: [],
        },
      });
      onExchangesChange((prev) => [record, ...prev]);
      setOffering('');
      setSeeking('');
      setNotes('');
      setShowCreate(false);
      onNotify?.('Skill exchange published.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not publish exchange.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestExchange = async (item: EcosystemRecord) => {
    const requests = getExchangeRequests(item);
    const existing = requests.find((r) => r.requesterId === userId);
    if (existing) {
      setActiveChat({exchangeId: item.id, requestId: existing.id});
      return;
    }
    const newReq: SkillExchangeRequest = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      requesterId: userId,
      requesterName: userName,
      status: 'pending',
      publisherMarkedRequesterLearned: false,
      requesterMarkedPublisherLearned: false,
      messages: [],
    };
    try {
      const updated = await updateEcosystemRecord('skill_exchange', item.id, {
        payload: {
          ...item.payload,
          requests: [...requests, newReq],
        },
      });
      onExchangesChange((prev) => prev.map((x) => (x.id === item.id ? updated : x)));
      setActiveChat({exchangeId: item.id, requestId: newReq.id});
      onNotify?.('Skill exchange requested. You can now chat with the publisher.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not send request.');
    }
  };

  const activeExchange = activeChat
    ? exchanges.find((e) => e.id === activeChat.exchangeId) ?? null
    : null;
  const activeRequest =
    activeExchange && activeChat
      ? getExchangeRequests(activeExchange).find(
          (r) => r.id === activeChat.requestId
        ) ?? null
      : null;

  const handleSendMessage = async () => {
    if (!activeExchange || !activeRequest) return;
    const text = chatDraft.trim();
    if (!text) return;
    setChatBusy(true);
    try {
      const requests = getExchangeRequests(activeExchange);
      const msg: SkillExchangeMessage = {
        id: `sxmsg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: userId,
        senderName: userName,
        text,
        createdAt: new Date().toISOString(),
      };
      const nextRequests = requests.map((r) =>
        r.id === activeRequest.id ? {...r, messages: [...r.messages, msg]} : r
      );
      const updated = await updateEcosystemRecord('skill_exchange', activeExchange.id, {
        payload: {...activeExchange.payload, requests: nextRequests},
      });
      onExchangesChange((prev) =>
        prev.map((x) => (x.id === activeExchange.id ? updated : x))
      );
      setChatDraft('');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setChatBusy(false);
    }
  };

  const handleToggleLearned = async () => {
    if (!activeExchange || !activeRequest) return;
    const isPublisher = activeExchange.ownerId === userId;
    const requests = getExchangeRequests(activeExchange);
    const publisherName = String(
      activeExchange.payload?.memberName ?? 'Publisher'
    );
    const offeringSkill = String(activeExchange.payload?.offering ?? '').trim();
    const seekingSkill = String(activeExchange.payload?.seeking ?? '').trim();

    setChatBusy(true);
    try {
      let becameVerified = false;
      const nextRequests = requests.map((r) => {
        if (r.id !== activeRequest.id) return r;
        const nextPub = isPublisher
          ? !r.publisherMarkedRequesterLearned
          : r.publisherMarkedRequesterLearned;
        const nextReq = !isPublisher
          ? !r.requesterMarkedPublisherLearned
          : r.requesterMarkedPublisherLearned;
        const verified = nextPub && nextReq;
        if (verified && r.status !== 'verified') becameVerified = true;
        return {
          ...r,
          publisherMarkedRequesterLearned: nextPub,
          requesterMarkedPublisherLearned: nextReq,
          status: verified ? ('verified' as const) : ('pending' as const),
          verifiedAt: verified
            ? r.verifiedAt ?? new Date().toISOString()
            : undefined,
        };
      });

      const updated = await updateEcosystemRecord('skill_exchange', activeExchange.id, {
        payload: {...activeExchange.payload, requests: nextRequests},
      });
      onExchangesChange((prev) =>
        prev.map((x) => (x.id === activeExchange.id ? updated : x))
      );

      if (becameVerified) {
        const earnedSkill = isPublisher ? seekingSkill : offeringSkill;
        const partnerName = isPublisher
          ? activeRequest.requesterName
          : publisherName;
        if (earnedSkill && onVerifiedSkillEarned) {
          onVerifiedSkillEarned(earnedSkill, partnerName);
        }
        onNotify?.(
          `Both participants confirmed! "${earnedSkill}" has been added to your profile as Learned Verified.`
        );
      } else {
        onNotify?.(
          isPublisher
            ? `Marked ${activeRequest.requesterName} as learned. Waiting for their confirmation.`
            : `Marked ${publisherName} as learned. Waiting for their confirmation.`
        );
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1080px] pb-24">
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-14 text-[13px] text-[#64748B]">
          <Loader2 size={18} className="mr-2 animate-spin" /> Loading published exchanges...
        </div>
      ) : exchanges.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white py-16 text-center px-6">
          <Repeat2 size={28} className="mx-auto text-[#CBD5E1]" />
          <p className="mt-2.5 text-[14.5px] font-semibold text-[#0F172A]">
            No published skill exchanges yet
          </p>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Tap the + button in the bottom-right corner to publish an exchange.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {exchanges.map((item) => {
            const isOwner = item.ownerId === userId;
            const requests = getExchangeRequests(item);
            const myReq = requests.find((r) => r.requesterId === userId);
            const publisherName = String(item.payload?.memberName ?? 'Member');
            const verifiedCount = requests.filter(
              (r) => r.status === 'verified'
            ).length;

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1E3A8A] uppercase">
                      <Repeat2 size={12} /> Peer Exchange
                    </span>
                    {(verifiedCount > 0 || myReq?.status === 'verified') && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10.5px] font-semibold text-[#15803D]">
                        <BadgeCheck size={12} />
                        <span>Learned Verified</span>
                      </span>
                    )}
                  </div>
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

                  {isOwner && requests.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-[#F1F5F9] pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                        Requests ({requests.length})
                      </p>
                      {requests.map((req) => (
                        <div
                          key={req.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[12.5px] font-semibold text-[#0F172A]">
                              {req.requesterName}
                            </div>
                            <div className="text-[11px] text-[#64748B]">
                              {req.status === 'verified'
                                ? 'Learned Verified'
                                : `${req.messages.length} message${req.messages.length === 1 ? '' : 's'}`}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveChat({
                                exchangeId: item.id,
                                requestId: req.id,
                              })
                            }
                            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-[#0F172A] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
                          >
                            <MessageCircle size={12} />
                            <span>Chat</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#F1F5F9] pt-3">
                  <span className="text-[12px] text-[#64748B]">
                    {publisherName}
                  </span>
                  {isOwner ? (
                    <span className="text-[12px] font-medium text-[#64748B]">
                      Your Exchange
                    </span>
                  ) : myReq ? (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveChat({
                          exchangeId: item.id,
                          requestId: myReq.id,
                        })
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 text-[12.5px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
                    >
                      <MessageCircle size={13} />
                      <span>
                        {myReq.status === 'verified' ? 'View Verified' : 'Open Chat'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleRequestExchange(item)}
                      className="h-8 rounded-lg bg-[#0F172A] px-3 text-[12.5px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
                    >
                      Request Exchange
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating + button in bottom-right corner */}
      <button
        type="button"
        onClick={() => {
          setShowCreate(true);
          setFormError('');
        }}
        aria-label="Publish skill exchange"
        title="Publish skill exchange"
        className="fixed right-6 bottom-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#0F172A] text-white shadow-xl transition-transform hover:scale-105 hover:bg-[#1E293B] cursor-pointer"
      >
        <Plus size={24} />
      </button>

      {/* Publish Skill Exchange Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowCreate(false)}
        >
          <form
            onSubmit={handleCreate}
            noValidate
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold text-[#0F172A]">
                Publish Skill Exchange
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close publish exchange modal"
                className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="sx-offering"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Skill you offer <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="sx-offering"
                type="text"
                required
                value={offering}
                onChange={(e) => setOffering(e.target.value)}
                placeholder="e.g. React Performance"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] outline-none focus:border-[#0F172A] focus:bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="sx-seeking"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Skill you want to learn <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="sx-seeking"
                type="text"
                required
                value={seeking}
                onChange={(e) => setSeeking(e.target.value)}
                placeholder="e.g. Figma Systems"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] outline-none focus:border-[#0F172A] focus:bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="sx-notes"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Notes (optional)
              </label>
              <textarea
                id="sx-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred format and availability..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px] outline-none focus:border-[#0F172A] focus:bg-white"
              />
            </div>
            {formError && (
              <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] font-medium text-[#DC2626]">
                {formError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="h-9 rounded-lg border border-[#E2E8F0] px-4 text-[13px] font-medium text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 size={14} className="animate-spin" />}
                <span>Publish</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Skill Exchange Communication & Mutual Verification Modal */}
      {activeExchange && activeRequest && (() => {
        const isPublisher = activeExchange.ownerId === userId;
        const publisherName = String(activeExchange.payload?.memberName ?? 'Publisher');
        const offeringSkill = String(activeExchange.payload?.offering ?? '');
        const seekingSkill = String(activeExchange.payload?.seeking ?? '');
        const myMarked = isPublisher
          ? activeRequest.publisherMarkedRequesterLearned
          : activeRequest.requesterMarkedPublisherLearned;
        const partnerName = isPublisher ? activeRequest.requesterName : publisherName;
        const isVerified = activeRequest.status === 'verified';

        return (
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
            onClick={() => setActiveChat(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Skill Exchange Chat"
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-[16px] font-semibold text-[#0F172A]">
                      {offeringSkill} ↔ {seekingSkill}
                    </h2>
                    {isVerified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10.5px] font-semibold text-[#15803D]">
                        <BadgeCheck size={12} />
                        <span>Verified</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#64748B]">
                    Chatting with {partnerName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveChat(null)}
                  aria-label="Close chat"
                  className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Mutual Learned Verification Bar */}
              <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 space-y-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      activeRequest.publisherMarkedRequesterLearned
                        ? 'text-[#15803D]'
                        : 'text-[#64748B]'
                    }`}
                  >
                    <CheckCircle2 size={13} />
                    <span>
                      {activeRequest.requesterName} learned {offeringSkill}
                    </span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      activeRequest.requesterMarkedPublisherLearned
                        ? 'text-[#15803D]'
                        : 'text-[#64748B]'
                    }`}
                  >
                    <CheckCircle2 size={13} />
                    <span>
                      {publisherName} learned {seekingSkill}
                    </span>
                  </span>
                </div>

                {isVerified ? (
                  <p className="inline-flex items-center gap-1.5 rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[12px] font-semibold text-[#15803D]">
                    <BadgeCheck size={14} />
                    <span>
                      Both confirmed! Learned skills added to both profiles with Learned Verified mark.
                    </span>
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={chatBusy}
                    onClick={() => void handleToggleLearned()}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold cursor-pointer ${
                      myMarked
                        ? 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                        : 'bg-[#15803D] text-white hover:bg-[#166534]'
                    }`}
                  >
                    <CheckCircle2 size={13} />
                    <span>
                      {myMarked
                        ? `Marked ${partnerName} as Learned (click to undo)`
                        : `Mark ${partnerName} as Learned`}
                    </span>
                  </button>
                )}
              </div>

              {/* Messages */}
              <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#FAFAFC] p-4">
                {activeRequest.messages.length === 0 ? (
                  <p className="py-10 text-center text-[12.5px] text-[#64748B]">
                    Start discussing how you will swap {offeringSkill} and {seekingSkill}.
                  </p>
                ) : (
                  activeRequest.messages.map((m) => {
                    const isMine = m.senderId === userId;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-[13px] break-words whitespace-pre-wrap ${
                            isMine
                              ? 'rounded-br-sm bg-[#0F172A] text-white'
                              : 'rounded-bl-sm border border-[#E2E8F0] bg-white text-[#0F172A]'
                          }`}
                        >
                          {m.text}
                        </div>
                        <span className="mt-0.5 px-1 text-[10.5px] text-[#94A3B8]">
                          {m.senderName}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Message Composer */}
              <div className="flex items-center gap-2 border-t border-[#E2E8F0] bg-white p-3">
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                  placeholder={`Message ${partnerName}...`}
                  className="h-10 flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-[13px] outline-none focus:border-[#0F172A] focus:bg-white"
                />
                <button
                  type="button"
                  disabled={chatBusy || !chatDraft.trim()}
                  onClick={() => void handleSendMessage()}
                  aria-label="Send message"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-white hover:bg-[#1E293B] disabled:opacity-45 cursor-pointer"
                >
                  <Send size={15} />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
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
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#0F172A]">
                    <span>{skill.name}</span>
                    {skill.learnedVerified && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#15803D]">
                        <BadgeCheck size={11} />
                        <span>Learned Verified</span>
                      </span>
                    )}
                  </span>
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
  const [pendingRemoveItem, setPendingRemoveItem] = useState<EcosystemRecord | null>(null);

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
                    onClick={() => setPendingRemoveItem(item)}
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

      <ConfirmDialog
        open={Boolean(pendingRemoveItem)}
        title="Remove saved item?"
        message={
          pendingRemoveItem
            ? `"${pendingRemoveItem.title}" will be removed from your saved items.`
            : 'This item will be removed from your saved items.'
        }
        confirmLabel="Confirm delete"
        onCancel={() => setPendingRemoveItem(null)}
        onConfirm={() => {
          if (pendingRemoveItem) {
            onRemove(pendingRemoveItem.id);
            setPendingRemoveItem(null);
          }
        }}
      />
    </div>
  );
};
