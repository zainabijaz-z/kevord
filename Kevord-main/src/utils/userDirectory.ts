import type {SupporterItem, UserProfile} from '../types';
import {formatCompactCount} from './formatCount';

function hashString(input: string): number {
  return Math.abs(
    input.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17)
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function buildUserProfileByName(
  name: string,
  ownProfile: UserProfile,
  supporters: SupporterItem[],
  directoryProfiles: UserProfile[] = [],
  demoSupportersGraph?: Record<string, string[]>
): UserProfile {
  if (name.trim().toLowerCase() === ownProfile.fullName.trim().toLowerCase()) {
    return ownProfile;
  }

  const fromDirectory = directoryProfiles.find(
    (p) => p.fullName.trim().toLowerCase() === name.trim().toLowerCase()
  );
  if (fromDirectory) {
    return fromDirectory;
  }

  const matched = supporters.find(
    (s) => s.name.trim().toLowerCase() === name.trim().toLowerCase()
  );

  const hash = hashString(name);
  const letter1 = String.fromCharCode(65 + (hash % 26));
  const letter2 = String.fromCharCode(65 + (Math.floor(hash / 26) % 26));
  const letter3 = String.fromCharCode(65 + (Math.floor(hash / 676) % 26));
  const letter4 = String.fromCharCode(65 + (Math.floor(hash / 17576) % 26));
  const passportId = `${letter1}${letter2}${letter3}${letter4}-${String(hash % 1000000).padStart(6, '0')}`;
  const role = matched?.role ?? 'Software & Systems Engineer';
  const guild = matched?.guild ?? 'Frontend Guild';
  const location = matched?.location ?? 'Remote';
  const initials = matched?.initials ?? getInitials(name);
  const skillsList = matched?.skills ?? [
    'TypeScript',
    'Distributed Systems',
    'System Architecture',
  ];
  const matchedIsOwner = Boolean(matched?.isOwner);
  const matchedIsManager = Boolean(matched?.isManager);
  const matchedIsAdmin = Boolean(matched?.isAdmin);
  const matchedIsInstructor = Boolean(matched?.isInstructor);
  const matchedIsVerified = matched
    ? matched.isVerified !== undefined
      ? Boolean(matched.isVerified)
      : true
    : false;
  const baseCount = 180 + (hash % 320);
  const demoGraphCount =
    matched?.id && demoSupportersGraph?.[matched.id]
      ? demoSupportersGraph[matched.id].length
      : undefined;
  const resolvedCount = demoGraphCount ?? baseCount;
  const connectionsLabel =
    demoGraphCount !== undefined
      ? `${formatCompactCount(resolvedCount)} ${resolvedCount === 1 ? 'supporter' : 'supporters'}`
      : `${formatCompactCount(baseCount)}+ supporters`;

  return {
    id: matched?.id,
    firstName: name.split(/\s+/)[0] || name,
    fullName: name,
    initials,
    scores: [],
    profileStrength: 20,
    learningStreakDays: 0,
    activeJobsSummary: [],
    headline: `${role} | ${guild}`,
    passportRole: role,
    location,
    supportersCount: demoGraphCount,
    connectionsLabel,
    badge: matched?.badge ?? 'none',
    isOnline: matched?.isOnline ?? true,
    openToWork: matched?.badge === 'available',
    hasPassport:
      Boolean(matched?.hasSilverPassport || matched?.hasGoldenPassport || matchedIsVerified),
    isVerified:
      Boolean(matched?.hasSilverPassport || matched?.hasGoldenPassport || matchedIsVerified),
    passportType:
      matched?.passportType === 'both' ||
      (matched?.hasSilverPassport && matched?.hasGoldenPassport)
        ? 'both'
        : matched?.passportType === 'employer' || matched?.hasGoldenPassport
          ? 'employer'
          : matchedIsVerified || matched?.hasSilverPassport
            ? 'talent'
            : undefined,
    hasSilverPassport: Boolean(
      matched?.hasSilverPassport ??
        (matchedIsVerified &&
          (matched?.passportType === 'both' ||
            matched?.passportType === 'talent' ||
            !matched?.passportType))
    ),
    hasGoldenPassport: Boolean(
      matched?.hasGoldenPassport ??
        (matchedIsVerified &&
          (matched?.passportType === 'both' || matched?.passportType === 'employer'))
    ),
    isAdmin: matchedIsAdmin,
    isInstructor: matchedIsInstructor,
    isManager: matchedIsManager,
    isOwner: matchedIsOwner,
    passportId:
      matchedIsVerified || matched?.hasSilverPassport || matched?.hasGoldenPassport
        ? passportId
        : '',
    about: `${role} active in ${guild}, based in ${location}. Focused on ${skillsList.join(', ')} and mentoring engineering peers across Kevord.`,
    skills: skillsList.map((skillName, idx) => ({
      name: skillName,
      score: 90 - idx * 4,
    })),
    experience: [
      {
        id: `exp-${hash}-1`,
        role,
        company:
          guild === 'Frontend Guild' ? 'Verve Interactive' : 'Meridian Systems',
        period: '2024 to present',
      },
    ],
    certificates: [],
    projects: [],
  };
}

export function findProfileByRouteKey(
  routeKey: string,
  ownProfile: UserProfile,
  directoryProfiles: UserProfile[],
  supporters: SupporterItem[],
  demoSupportersGraph?: Record<string, string[]>
): {profile: UserProfile; isOwn: boolean} | null {
  const cleaned = String(routeKey ?? '').trim();
  if (!cleaned) return null;
  const upper = cleaned.toUpperCase();
  const lower = cleaned.toLowerCase();

  const matchesKey = (p: {passportId?: string | null; id?: string | null}) => {
    const pid = String(p.passportId ?? '').trim().toUpperCase();
    const id = String(p.id ?? '').trim().toLowerCase();
    return Boolean((pid && pid === upper) || (id && id === lower));
  };

  if (matchesKey(ownProfile)) {
    return {profile: ownProfile, isOwn: true};
  }

  const fromDirectory = directoryProfiles.find((p) => matchesKey(p));
  if (fromDirectory) {
    return {profile: fromDirectory, isOwn: false};
  }

  // Fallback for demo mode (where supporters may not be in directoryProfiles)
  for (const s of supporters) {
    const built = buildUserProfileByName(
      s.name,
      ownProfile,
      supporters,
      directoryProfiles,
      demoSupportersGraph
    );
    if (matchesKey(built)) {
      return {profile: built, isOwn: false};
    }
  }

  return null;
}

