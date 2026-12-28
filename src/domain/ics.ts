import { addDays, getDayOfWeek } from './dates';
import type { AppState, DayOfWeek, Semester } from './types';

const ICS_BYDAY: Record<DayOfWeek, string> = {
  0: 'SU',
  1: 'MO',
  2: 'TU',
  3: 'WE',
  4: 'TH',
  5: 'FR',
  6: 'SA',
};

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function compactDate(iso: string): string {
  return iso.replace(/-/g, '');
}

function compactTime(hhmm: string): string {
  const [h = '00', m = '00'] = hhmm.split(':');
  return `${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
}

function firstOccurrenceOnOrAfter(startIso: string, endIso: string, targetDow: DayOfWeek): string | null {
  const startDow = getDayOfWeek(startIso);
  const delta = (targetDow - startDow + 7) % 7;
  const candidate = addDays(startIso, delta);
  return candidate <= endIso ? candidate : null;
}

/**
 * Generates an RFC 5545 .ics calendar file for the active semester's recurring
 * timetable so students can import classes into Apple Calendar, Google Calendar,
 * or Outlook for native OS reminders without background permissions.
 */
export function exportTimetableIcs(state: AppState, semester: Semester, now: Date = new Date()): string {
  const slots = Object.values(state.slots).filter((s) => s.semesterId === semester.id);
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bunkly//Timetable//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`Bunkly — ${semester.name}`)}`,
  ];

  const holidayDates = Object.keys(semester.holidays).sort();

  for (const slot of slots) {
    const subject = state.subjects[slot.subjectId];
    if (!subject || subject.archived) continue;

    const effStart = slot.effectiveFrom && slot.effectiveFrom > semester.startDate ? slot.effectiveFrom : semester.startDate;
    const effEnd = slot.effectiveUntil && slot.effectiveUntil < semester.endDate ? slot.effectiveUntil : semester.endDate;
    if (effStart > effEnd) continue;

    const firstDate = firstOccurrenceOnOrAfter(effStart, effEnd, slot.dayOfWeek);
    if (!firstDate) continue;

    const summary = subject.code ? `${subject.code} · ${subject.name}` : subject.name;
    const location = slot.room ?? subject.defaultRoom ?? '';
    const descParts = [`Tracked in Bunkly (${semester.name})`];
    if (subject.instructor) descParts.push(`Instructor: ${subject.instructor}`);
    if (slot.units > 1) descParts.push(`Weight: ${slot.units} units`);

    lines.push('BEGIN:VEVENT');
    // Keep existing event IDs stable across calendar imports.
    lines.push(`UID:${escapeIcsText(slot.id)}@bunkly.kovlen`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${compactDate(firstDate)}T${compactTime(slot.startTime)}`);
    lines.push(`DTEND:${compactDate(firstDate)}T${compactTime(slot.endTime)}`);
    lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${ICS_BYDAY[slot.dayOfWeek]};UNTIL=${compactDate(effEnd)}T235959`);

    // Exclude holidays falling on this weekday
    const exdates = holidayDates
      .filter((d) => d >= firstDate && d <= effEnd && getDayOfWeek(d) === slot.dayOfWeek)
      .map((d) => `${compactDate(d)}T${compactTime(slot.startTime)}`);
    if (exdates.length > 0) {
      lines.push(`EXDATE:${exdates.join(',')}`);
    }

    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
