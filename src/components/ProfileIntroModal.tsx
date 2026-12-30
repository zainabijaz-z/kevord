import React, {useEffect, useState} from 'react';
import {Search, X} from 'lucide-react';
import type {UserProfile} from '../types';

interface ProfileIntroModalProps {
  open: boolean;
  profile: UserProfile;
  onClose: () => void;
  onSave: (updates: Partial<UserProfile>) => Promise<void> | void;
}

const COMMON_COUNTRIES = [
  'Pakistan',
  'United States',
  'United Kingdom',
  'Canada',
  'United Arab Emirates',
  'Saudi Arabia',
  'Germany',
  'Australia',
  'Singapore',
  'Malaysia',
  'Turkey',
  'Qatar',
  'Netherlands',
  'France',
  'India',
  'Bangladesh',
  'Indonesia',
  'Japan',
  'Sweden',
  'Switzerland',
];

function parseNameParts(profile: UserProfile): {
  firstName: string;
  lastName: string;
} {
  const rawFull = (profile.fullName || '').trim();
  const tokens = rawFull.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return {
      firstName: profile.firstName || '',
      lastName: profile.lastName || '',
    };
  }
  if (tokens.length === 1) {
    return {
      firstName: profile.firstName?.trim() || tokens[0],
      lastName: profile.lastName?.trim() || '',
    };
  }
  return {
    firstName: tokens[0],
    lastName: tokens.slice(1).join(' '),
  };
}

function parseLocationParts(profile: UserProfile): {
  country: string;
  city: string;
} {
  const rawLocation = (profile.location || '').trim();
  if (profile.country !== undefined || profile.city !== undefined) {
    return {
      country: profile.country ?? '',
      city: profile.city ?? rawLocation,
    };
  }
  if (!rawLocation) {
    return {country: '', city: ''};
  }
  const parts = rawLocation
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return {
      country: parts[parts.length - 1],
      city: rawLocation,
    };
  }
  return {
    country: rawLocation,
    city: '',
  };
}

export const ProfileIntroModal: React.FC<ProfileIntroModalProps> = ({
  open,
  profile,
  onClose,
  onSave,
}) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [additionalName, setAdditionalName] = useState('');
  const [headline, setHeadline] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (!open) return;
    const nameParts = parseNameParts(profile);
    const locParts = parseLocationParts(profile);
    setFirstName(nameParts.firstName);
    setLastName(nameParts.lastName);
    setAdditionalName(profile.additionalName ?? '');
    setHeadline(
      profile.headline.trim().toLowerCase() === 'axion member' ||
        profile.headline.trim().toLowerCase() === 'kevord member'
        ? ''
        : profile.headline
    );
    setCountry(locParts.country);
    setCity(locParts.city);
    setSaveError('');
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, saving]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const combinedName = [cleanFirst, cleanLast].filter(Boolean).join(' ').trim();
    if (!combinedName) {
      setSaveError('First name is required.');
      return;
    }

    const parts = combinedName.split(/\s+/).filter(Boolean);
    const initials =
      parts.length >= 2
        ? `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
        : combinedName.slice(0, 2).toUpperCase();

    const cleanCountry = country.trim();
    const cleanCity = city.trim();
    let nextLocation = '';
    if (cleanCity && cleanCountry) {
      const cityEndsWithCountry = cleanCity
        .toLowerCase()
        .endsWith(cleanCountry.toLowerCase());
      nextLocation = cityEndsWithCountry
        ? cleanCity
        : `${cleanCity}, ${cleanCountry}`;
    } else {
      nextLocation = cleanCity || cleanCountry;
    }

    setSaving(true);
    setSaveError('');
    try {
      await onSave({
        firstName: cleanFirst || parts[0],
        lastName: cleanLast,
        additionalName: additionalName.trim(),
        fullName: combinedName,
        initials: initials || profile.initials,
        headline: headline.trim(),
        country: cleanCountry,
        city: cleanCity,
        location: nextLocation,
      });
      onClose();
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save intro changes.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit intro"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-[640px] flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="font-display text-[20px] font-semibold text-[#0F172A]">
            Edit intro
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {/* First & Last Name */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="intro-first-name"
                  className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                >
                  First name
                </label>
                <input
                  id="intro-first-name"
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First name"
                  maxLength={60}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                />
              </div>
              <div>
                <label
                  htmlFor="intro-last-name"
                  className="mb-1.5 block text-[13px] font-medium text-[#334155]"
                >
                  Last name
                </label>
                <input
                  id="intro-last-name"
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Last name"
                  maxLength={60}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                />
              </div>
            </div>

            {/* Additional Name */}
            <div>
              <label
                htmlFor="intro-additional-name"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Additional name
              </label>
              <input
                id="intro-additional-name"
                type="text"
                value={additionalName}
                onChange={(e) => setAdditionalName(e.target.value)}
                placeholder="Optional nickname or middle name"
                maxLength={60}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {/* Headline */}
            <div>
              <label
                htmlFor="intro-headline"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Headline
              </label>
              <textarea
                id="intro-headline"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                rows={3}
                maxLength={220}
                placeholder="Technology Innovator | Artificial Intelligence | Cybersecurity"
                className="w-full resize-none rounded-[8px] border border-[#64748B] bg-white px-3 py-2.5 text-[14px] leading-relaxed text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {/* Country/Region */}
            <div>
              <label
                htmlFor="intro-country"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                Country/Region
              </label>
              <div className="relative">
                <Search
                  size={16}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#475569]"
                />
                <input
                  id="intro-country"
                  type="text"
                  list="intro-country-list"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Pakistan"
                  maxLength={80}
                  className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white pr-3 pl-9 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
                />
                <datalist id="intro-country-list">
                  {COMMON_COUNTRIES.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* City */}
            <div>
              <label
                htmlFor="intro-city"
                className="mb-1.5 block text-[13px] font-medium text-[#334155]"
              >
                City
              </label>
              <input
                id="intro-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Lahore, Punjab, Pakistan"
                maxLength={120}
                className="h-[40px] w-full rounded-[6px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A]"
              />
            </div>

            {saveError && (
              <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] font-medium text-[#B91C1C]">
                {saveError}
              </p>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] bg-white px-6 py-3.5">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-[36px] min-w-[78px] items-center justify-center rounded-full bg-[#0A66C2] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#004182] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
