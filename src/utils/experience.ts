import type {ExperienceItem} from '../types';

export const EXPERIENCE_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const EMPLOYMENT_TYPES = [
  'Full-time',
  'Part-time',
  'Self-employed',
  'Freelance',
  'Internship',
  'Contract',
  'Apprenticeship',
] as const;

export function getMonthIndex(month?: string): number | null {
  if (!month) return null;
  const clean = month.trim().slice(0, 3).toLowerCase();
  const idx = EXPERIENCE_MONTHS.findIndex((m) => m.toLowerCase() === clean);
  return idx >= 0 ? idx : null;
}

export function isExperienceCurrent(exp: ExperienceItem): boolean {
  if (typeof exp.isCurrent === 'boolean') return exp.isCurrent;
  return /\b(present|current|now)\b/i.test(exp.period || '');
}

export function formatExperiencePeriod(exp: ExperienceItem): string {
  const startMonth = exp.startMonth?.trim();
  const startYear = exp.startYear?.trim();
  const endMonth = exp.endMonth?.trim();
  const endYear = exp.endYear?.trim();
  const current = isExperienceCurrent(exp);

  if (startYear) {
    const startPart = startMonth ? `${startMonth} ${startYear}` : startYear;
    if (current) {
      return `${startPart} - Present`;
    }
    if (endYear) {
      const endPart = endMonth ? `${endMonth} ${endYear}` : endYear;
      return `${startPart} - ${endPart}`;
    }
    return startPart;
  }

  return exp.period?.trim() || (current ? 'Present' : '');
}

export function getExperienceDurationLabel(exp: ExperienceItem): string | null {
  const startYearNum = exp.startYear ? Number(exp.startYear) : NaN;
  if (!Number.isFinite(startYearNum) || startYearNum < 1950) return null;

  const startMonthIdx = getMonthIndex(exp.startMonth) ?? 0;
  const current = isExperienceCurrent(exp);

  let endYearNum: number;
  let endMonthIdx: number;
  if (current) {
    const now = new Date();
    endYearNum = now.getFullYear();
    endMonthIdx = now.getMonth();
  } else {
    endYearNum = exp.endYear ? Number(exp.endYear) : NaN;
    if (!Number.isFinite(endYearNum) || endYearNum < startYearNum) return null;
    endMonthIdx = getMonthIndex(exp.endMonth) ?? startMonthIdx;
  }

  const totalMonths =
    (endYearNum - startYearNum) * 12 + (endMonthIdx - startMonthIdx) + 1;
  if (totalMonths <= 0) return null;

  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'yr' : 'yrs'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'mo' : 'mos'}`);
  return parts.length > 0 ? parts.join(' ') : null;
}

export function parsePeriodFallback(period?: string): {
  startMonth: string;
  startYear: string;
  endMonth: string;
  endYear: string;
  isCurrent: boolean;
} {
  const raw = (period || '').trim();
  const isCurrent = /\b(present|current|now)\b/i.test(raw);
  const yearMatches = raw.match(/\b(19|20)\d{2}\b/g) ?? [];
  const monthMatches = raw.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b/gi) ?? [];

  const normalizeMonth = (val?: string) => {
    if (!val) return '';
    const idx = getMonthIndex(val);
    return idx !== null ? EXPERIENCE_MONTHS[idx] : '';
  };

  return {
    startMonth: normalizeMonth(monthMatches[0]),
    startYear: yearMatches[0] ?? '',
    endMonth: isCurrent ? '' : normalizeMonth(monthMatches[1]),
    endYear: isCurrent ? '' : (yearMatches[1] ?? ''),
    isCurrent,
  };
}
