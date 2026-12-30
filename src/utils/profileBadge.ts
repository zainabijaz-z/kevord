import type {ProfileBadge, UserProfile} from '../types';

export interface ProfileBadgeMeta {
  key: ProfileBadge;
  label: string;
  meaning: string;
  dotClass: string;
}

export const PROFILE_BADGE_META: Record<ProfileBadge, ProfileBadgeMeta> = {
  none: {
    key: 'none',
    label: 'Default',
    meaning: 'Online',
    dotClass: 'bg-[#22C55E]',
  },
  available: {
    key: 'available',
    label: 'Available',
    meaning: 'Available for work',
    dotClass: 'bg-[#3B82F6]',
  },
  hiring: {
    key: 'hiring',
    label: 'Hiring',
    meaning: 'Hiring',
    dotClass: 'bg-[#F59E0B]',
  },
};

export const PROFILE_BADGE_OPTIONS: ProfileBadge[] = [
  'none',
  'available',
  'hiring',
];

type PassportLike = Pick<
  UserProfile,
  'hasPassport' | 'isVerified' | 'passportId' | 'passportType' | 'hasSilverPassport' | 'hasGoldenPassport'
>;

export function hasSilverPassport(profile: PassportLike): boolean {
  if (typeof profile.hasSilverPassport === 'boolean') {
    return profile.hasSilverPassport;
  }
  if (profile.passportType === 'both' || profile.passportType === 'talent') {
    return hasActivePassport(profile);
  }
  if (profile.passportType === 'employer') return false;
  return hasActivePassport(profile);
}

export function hasGoldenPassport(profile: PassportLike): boolean {
  if (typeof profile.hasGoldenPassport === 'boolean') {
    return profile.hasGoldenPassport;
  }
  if (profile.passportType === 'both' || profile.passportType === 'employer') {
    return hasActivePassport(profile);
  }
  return false;
}

export function hasActivePassport(profile: PassportLike): boolean {
  if (profile.hasSilverPassport || profile.hasGoldenPassport) return true;
  if (typeof profile.hasPassport === 'boolean') {
    return profile.hasPassport && Boolean(profile.isVerified ?? true);
  }
  return Boolean(profile.isVerified && profile.passportId);
}

export function getPassportType(
  profile: PassportLike
): 'talent' | 'employer' | 'both' | undefined {
  const silver = hasSilverPassport(profile);
  const golden = hasGoldenPassport(profile);
  if (silver && golden) return 'both';
  if (golden) return 'employer';
  if (silver) return 'talent';
  return undefined;
}

export function hasTalentPassport(profile: PassportLike): boolean {
  return hasSilverPassport(profile);
}

export function hasEmployerPassport(profile: PassportLike): boolean {
  return hasGoldenPassport(profile);
}

export function isOnlineWithinGrace(lastSeenAt?: string | null): boolean {
  return Boolean(lastSeenAt);
}

export function resolveProfileBadge(
  badge?: ProfileBadge,
  hasPassport = true
): ProfileBadge {
  if (!hasPassport) return 'none';
  if (badge === 'hiring' || badge === 'available' || badge === 'none') {
    return badge;
  }
  return 'none';
}

export function getStatusCircleMeta(
  badge?: ProfileBadge,
  isOnline = true
): {
  dotClass: string;
  meaning: string;
  isOnline: boolean;
  badgeMeta: ProfileBadgeMeta;
} {
  const resolved = resolveProfileBadge(badge, true);
  const badgeMeta = PROFILE_BADGE_META[resolved];
  if (isOnline === false) {
    return {
      dotClass: 'bg-[#9CA3AF]',
      meaning: `Offline (${badgeMeta.label})`,
      isOnline: false,
      badgeMeta,
    };
  }
  return {
    dotClass: badgeMeta.dotClass,
    meaning: badgeMeta.meaning,
    isOnline: true,
    badgeMeta,
  };
}
