const COMPACT_UNITS = [
  {value: 1_000_000_000_000_000_000, suffix: 'Qi'},
  {value: 1_000_000_000_000_000, suffix: 'Q'},
  {value: 1_000_000_000_000, suffix: 'T'},
  {value: 1_000_000_000, suffix: 'B'},
  {value: 1_000_000, suffix: 'M'},
  {value: 1_000, suffix: 'K'},
] as const;

export function formatCompactCount(count: number): string {
  if (!Number.isFinite(count)) return '0';
  const abs = Math.abs(count);
  const sign = count < 0 ? '-' : '';

  const formatUnit = (divisor: number, suffix: string): string => {
    const rounded = Math.round((abs / divisor) * 10) / 10;
    const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
    return `${sign}${text}${suffix}`;
  };

  for (let i = 0; i < COMPACT_UNITS.length; i += 1) {
    const unit = COMPACT_UNITS[i];
    const threshold =
      i === COMPACT_UNITS.length - 1 ? unit.value : unit.value * 0.99995;
    if (abs >= threshold) {
      return formatUnit(unit.value, unit.suffix);
    }
  }
  return `${sign}${Math.floor(abs)}`;
}

export function formatNotificationCount(count: number, max = 999): string {
  if (!Number.isFinite(count) || count <= 0) return '';
  const safeCount = Math.floor(count);
  if (safeCount <= 0) return '';
  if (safeCount > max) return `${max}+`;
  return String(safeCount);
}
