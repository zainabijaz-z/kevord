export interface DualPassportFlags {
  hasSilverPassport: boolean;
  hasGoldenPassport: boolean;
  hasPassport: boolean;
  passportType?: 'talent' | 'employer' | 'both';
}

// Fallback store when migrations 002/003 haven't been run yet in Supabase,
// ensuring confirmed Silver/Golden passports remain accurately assigned across requests.
const memoryPassportsByUser = new Map<
  string,
  {hasSilverPassport: boolean; hasGoldenPassport: boolean}
>();

export function rememberUserPassports(
  userId: string,
  flags: {hasSilverPassport: boolean; hasGoldenPassport: boolean}
): void {
  if (!userId) return;
  memoryPassportsByUser.set(userId, {
    hasSilverPassport: Boolean(flags.hasSilverPassport),
    hasGoldenPassport: Boolean(flags.hasGoldenPassport),
  });
}

export function resolveDualPassportFlags(row: {
  id?: string | null;
  has_passport?: boolean | null;
  is_verified?: boolean | null;
  passport_type?: string | null;
  has_silver_passport?: boolean | null;
  has_golden_passport?: boolean | null;
}): DualPassportFlags {
  const userId = row.id ? String(row.id) : '';
  const hasExplicitColumns =
    typeof row.has_silver_passport === 'boolean' ||
    typeof row.has_golden_passport === 'boolean';

  let hasSilver = false;
  let hasGolden = false;

  if (hasExplicitColumns) {
    hasSilver = Boolean(row.has_silver_passport);
    hasGolden = Boolean(row.has_golden_passport);
    if (!hasSilver && !hasGolden && row.has_passport && row.is_verified) {
      if (row.passport_type === 'both') {
        hasSilver = true;
        hasGolden = true;
      } else if (row.passport_type === 'employer') {
        hasGolden = true;
      } else {
        hasSilver = true;
      }
    }
  } else if (row.passport_type === 'both') {
    hasSilver = true;
    hasGolden = true;
  } else if (row.passport_type === 'employer') {
    hasGolden = true;
  } else if (row.passport_type === 'talent') {
    hasSilver = Boolean(row.has_passport && row.is_verified);
  } else if (userId && memoryPassportsByUser.has(userId)) {
    const remembered = memoryPassportsByUser.get(userId)!;
    hasSilver = remembered.hasSilverPassport;
    hasGolden = remembered.hasGoldenPassport;
  } else if (row.has_passport && row.is_verified) {
    hasSilver = true;
  }

  const hasPassport = hasSilver || hasGolden;
  const passportType: 'talent' | 'employer' | 'both' | undefined =
    hasSilver && hasGolden
      ? 'both'
      : hasGolden
        ? 'employer'
        : hasSilver
          ? 'talent'
          : undefined;

  return {
    hasSilverPassport: hasSilver,
    hasGoldenPassport: hasGolden,
    hasPassport,
    passportType,
  };
}
