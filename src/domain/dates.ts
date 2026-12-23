import type { DayOfWeek } from './types';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** Monday-first ordering commonly used in college timetables. */
export const MONDAY_FIRST_DAYS: DayOfWeek[] = [1, 2, 3, 4, 5, 6, 0];

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parts = value.split('-').map(Number);
  const y = parts[0]!;
  const m = parts[1]!;
  const d = parts[2]!;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidTime(value: string): boolean {
  return TIME_RE.test(value);
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0); // noon avoids DST edge flips
}

export function todayIso(now: Date = new Date()): string {
  return formatIsoDate(now);
}

export function addDays(iso: string, delta: number): string {
  const dt = parseIsoDate(iso);
  dt.setDate(dt.getDate() + delta);
  return formatIsoDate(dt);
}

export function diffDays(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  const ms = b.getTime() - a.getTime();
  return Math.round(ms / 86_400_000);
}

export function getDayOfWeek(iso: string): DayOfWeek {
  return parseIsoDate(iso).getDay() as DayOfWeek;
}

export function startOfWeekMonday(iso: string): string {
  const dow = getDayOfWeek(iso);
  const offset = dow === 0 ? -6 : 1 - dow;
  return addDays(iso, offset);
}

export function getWeekDates(iso: string): string[] {
  const monday = startOfWeekMonday(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function getMonthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function addMonths(year: number, monthIndex0: number, delta: number): { year: number; monthIndex0: number } {
  const dt = new Date(year, monthIndex0 + delta, 1, 12, 0, 0, 0);
  return { year: dt.getFullYear(), monthIndex0: dt.getMonth() };
}

/**
 * Returns a Monday-first matrix of calendar cells (42 cells = 6 weeks)
 * or trimmed to 5 rows when possible, covering the given month.
 */
export function getMonthGrid(year: number, monthIndex0: number): Array<{ iso: string; inMonth: boolean }> {
  const first = new Date(year, monthIndex0, 1, 12, 0, 0, 0);
  const daysInMonth = new Date(year, monthIndex0 + 1, 0, 12, 0, 0, 0).getDate();
  const firstDow = first.getDay(); // 0=Sun..6=Sat
  const leading = firstDow === 0 ? 6 : firstDow - 1; // Monday-first
  const totalNeeded = leading + daysInMonth;
  const rows = Math.ceil(totalNeeded / 7);
  const cellCount = rows * 7;

  const cells: Array<{ iso: string; inMonth: boolean }> = [];
  for (let i = 0; i < cellCount; i++) {
    const dayOffset = i - leading;
    const dt = new Date(year, monthIndex0, 1 + dayOffset, 12, 0, 0, 0);
    cells.push({
      iso: formatIsoDate(dt),
      inMonth: dt.getMonth() === monthIndex0 && dt.getFullYear() === year,
    });
  }
  return cells;
}

export function formatReadableDate(iso: string, opts?: { includeYear?: boolean }): string {
  const dt = parseIsoDate(iso);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(opts?.includeYear ? { year: 'numeric' } : {}),
  });
}

export function formatMonthTitle(year: number, monthIndex0: number): string {
  return new Date(year, monthIndex0, 1, 12, 0, 0, 0).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatShortDate(iso: string): string {
  const dt = parseIsoDate(iso);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function timeToMinutes(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function formatTime(hhmm: string, mode: '12h' | '24h'): string {
  if (!isValidTime(hhmm)) return hhmm;
  if (mode === '24h') return hhmm;
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatRelativeDay(iso: string, refIso: string = todayIso()): string | null {
  const d = diffDays(refIso, iso);
  if (d === 0) return 'Today';
  if (d === -1) return 'Yesterday';
  if (d === 1) return 'Tomorrow';
  return null;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
