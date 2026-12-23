import { addDays, getDayOfWeek, todayIso } from './dates';
import { scheduledEntryKey } from './schedule';
import type {
  AppState,
  AttendanceEntry,
  DayOfWeek,
  EntryStatus,
  Semester,
  Subject,
  TimetableSlot,
} from './types';

/**
 * Generates a realistic college CS semester anchored relative to the user's
 * current local date so Today, Calendar, Backlog, and Streaks look authentic.
 */
export function createSampleState(refToday: string = todayIso()): AppState {
  const nowIso = new Date().toISOString();
  const semId = 'sem_sample_s4';
  const startDate = addDays(refToday, -35);
  const endDate = addDays(refToday, 75);

  const holidayDate = addDays(refToday, -14);
  const semester: Semester = {
    id: semId,
    name: 'Sem 4 · Sample',
    startDate,
    endDate,
    defaultTargetPercent: 75,
    holidays: {
      [holidayDate]: 'Founders Day',
    },
    archived: false,
    createdAt: nowIso,
  };

  const subjectsList: Subject[] = [
    {
      id: 'sub_dsa',
      semesterId: semId,
      name: 'Data Structures',
      code: 'CS201',
      category: 'lecture',
      color: 'indigo',
      instructor: 'Dr. Nair',
      defaultRoom: 'LH-204',
      initialAttended: 4,
      initialHeld: 4,
      startDate,
      defaultUnits: 1,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'sub_os',
      semesterId: semId,
      name: 'Operating Systems',
      code: 'CS204',
      category: 'lecture',
      color: 'teal',
      instructor: 'Prof. Mehta',
      defaultRoom: 'LH-108',
      initialAttended: 3,
      initialHeld: 4,
      startDate,
      defaultUnits: 1,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'sub_dbms',
      semesterId: semId,
      name: 'Database Systems',
      code: 'CS206',
      category: 'lecture',
      color: 'amber',
      instructor: 'Dr. Rao',
      defaultRoom: 'LH-302',
      initialAttended: 2,
      initialHeld: 4,
      startDate,
      defaultUnits: 1,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'sub_cn',
      semesterId: semId,
      name: 'Computer Networks',
      code: 'CS208',
      category: 'lecture',
      color: 'emerald',
      instructor: 'Prof. Iyer',
      defaultRoom: 'LH-210',
      initialAttended: 4,
      initialHeld: 4,
      startDate,
      defaultUnits: 1,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'sub_math',
      semesterId: semId,
      name: 'Linear Algebra',
      code: 'MA202',
      category: 'tutorial',
      color: 'rose',
      instructor: 'Dr. Kulkarni',
      defaultRoom: 'AB-112',
      initialAttended: 1,
      initialHeld: 4,
      startDate,
      defaultUnits: 1,
      archived: false,
      createdAt: nowIso,
    },
    {
      id: 'sub_lab',
      semesterId: semId,
      name: 'Algorithms Lab',
      code: 'CS209L',
      category: 'lab',
      color: 'violet',
      instructor: 'Prof. Deshmukh',
      defaultRoom: 'Lab-3',
      targetPercent: 80,
      initialAttended: 2,
      initialHeld: 2,
      startDate,
      defaultUnits: 2,
      archived: false,
      createdAt: nowIso,
    },
  ];

  const subjects: Record<string, Subject> = {};
  for (const s of subjectsList) subjects[s.id] = s;

  const slotDefs: Array<[string, string, DayOfWeek, string, string, number, string?]> = [
    // Monday
    ['sl_mon_1', 'sub_dsa', 1, '09:00', '10:00', 1],
    ['sl_mon_2', 'sub_os', 1, '10:15', '11:15', 1],
    ['sl_mon_3', 'sub_dbms', 1, '11:30', '12:30', 1],
    ['sl_mon_4', 'sub_lab', 1, '14:00', '16:00', 2, 'Lab-3'],
    // Tuesday
    ['sl_tue_1', 'sub_math', 2, '09:00', '10:00', 1],
    ['sl_tue_2', 'sub_cn', 2, '10:15', '11:15', 1],
    ['sl_tue_3', 'sub_dsa', 2, '11:30', '12:30', 1],
    ['sl_tue_4', 'sub_os', 2, '14:00', '15:00', 1],
    // Wednesday
    ['sl_wed_1', 'sub_dbms', 3, '09:00', '10:00', 1],
    ['sl_wed_2', 'sub_math', 3, '10:15', '11:15', 1],
    ['sl_wed_3', 'sub_cn', 3, '11:30', '12:30', 1],
    ['sl_wed_4', 'sub_dsa', 3, '14:00', '15:00', 1],
    // Thursday
    ['sl_thu_1', 'sub_os', 4, '09:00', '10:00', 1],
    ['sl_thu_2', 'sub_dbms', 4, '10:15', '11:15', 1],
    ['sl_thu_3', 'sub_lab', 4, '14:00', '16:00', 2, 'Lab-3'],
    // Friday
    ['sl_fri_1', 'sub_math', 5, '09:00', '10:00', 1],
    ['sl_fri_2', 'sub_cn', 5, '10:15', '11:15', 1],
    ['sl_fri_3', 'sub_dsa', 5, '11:30', '12:30', 1],
    ['sl_fri_4', 'sub_os', 5, '14:00', '15:00', 1],
    // Saturday
    ['sl_sat_1', 'sub_dbms', 6, '09:30', '10:30', 1],
    ['sl_sat_2', 'sub_cn', 6, '10:45', '11:45', 1],
    // Sunday optional mock so even Sunday preview looks useful only if enabled
    ['sl_sun_1', 'sub_dsa', 0, '10:00', '11:00', 1],
  ];

  const slots: Record<string, TimetableSlot> = {};
  for (const [id, subjectId, dayOfWeek, startTime, endTime, units, room] of slotDefs) {
    // Keep Sunday free by default so normal week looks realistic
    if (dayOfWeek === 0) continue;
    slots[id] = {
      id,
      semesterId: semId,
      subjectId,
      dayOfWeek,
      startTime,
      endTime,
      units,
      room: room ?? subjects[subjectId]?.defaultRoom,
    };
  }

  // Deterministic pattern so every subject hits an informative tier:
  // DSA: ~90% (safe), CN: ~86% (safe), Lab: ~88% (safe at 80%), OS: ~78% (caution), DBMS: ~72% (below), Math: ~62% (below)
  const entries: Record<string, AttendanceEntry> = {};
  const statusFor = (subjectId: string, dayOffset: number): EntryStatus => {
    const h = Math.abs((dayOffset * 37 + subjectId.charCodeAt(4) * 13) % 20);
    if (subjectId === 'sub_dsa') return h === 3 ? 'absent' : h === 11 ? 'cancelled' : 'present';
    if (subjectId === 'sub_cn') return h === 5 ? 'absent' : h === 14 ? 'duty' : 'present';
    if (subjectId === 'sub_lab') return h === 7 ? 'absent' : 'present';
    if (subjectId === 'sub_os') return h % 5 === 0 ? 'absent' : h === 9 ? 'cancelled' : 'present';
    if (subjectId === 'sub_dbms') return h % 4 === 0 ? 'absent' : h === 13 ? 'cancelled' : 'present';
    if (subjectId === 'sub_math') return h % 3 === 0 ? 'absent' : 'present';
    return 'present';
  };

  let addedSub = false;
  let addedExtra = false;

  for (let offset = -35; offset <= -1; offset++) {
    const date = addDays(refToday, offset);
    if (semester.holidays[date]) continue;
    const dow = getDayOfWeek(date);
    if (dow === 0) continue;

    // Leave the single most recent weekday slot unmarked? Actually keep yesterday completely marked
    // except one day 2 days ago unmarked to showcase the subtle backlog indicator!
    const daySlots = Object.values(slots).filter((s) => s.dayOfWeek === dow);
    daySlots.forEach((slot, idx) => {
      const status = statusFor(slot.subjectId, offset + idx * 3);
      const key = scheduledEntryKey(semId, date, slot.id);
      let subjectId = slot.subjectId;
      let substitutedFromSubjectId: string | undefined;
      let note: string | undefined;

      // One realistic substitution in the last week
      if (!addedSub && offset >= -8 && offset <= -3 && slot.subjectId === 'sub_dbms') {
        subjectId = 'sub_os';
        substitutedFromSubjectId = 'sub_dbms';
        note = 'Faculty swapped lecture';
        addedSub = true;
      }

      if (status === 'duty') {
        note = 'Hackathon duty leave';
      } else if (status === 'cancelled') {
        note = 'Class cancelled by professor';
      }

      entries[key] = {
        id: key,
        semesterId: semId,
        date,
        kind: 'scheduled',
        slotId: slot.id,
        subjectId,
        substitutedFromSubjectId,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        units: slot.units,
        status,
        note,
        updatedAt: nowIso,
      };
    });

    // Add one extra makeup class
    if (!addedExtra && offset >= -6 && offset <= -2 && dow !== 6) {
      const extraId = `extra_sample_${date}`;
      entries[extraId] = {
        id: extraId,
        semesterId: semId,
        date,
        kind: 'extra',
        subjectId: 'sub_math',
        startTime: '16:15',
        endTime: '17:15',
        room: 'AB-112',
        units: 1,
        status: 'present',
        note: 'Extra revision tutorial',
        updatedAt: nowIso,
      };
      addedExtra = true;
    }
  }

  return {
    version: 1,
    onboardingComplete: true,
    isSampleData: true,
    activeSemesterId: semId,
    semesters: [semester],
    subjects,
    slots,
    entries,
    tasks: {
      tsk_sample_1: {
        id: 'tsk_sample_1',
        semesterId: semId,
        subjectId: 'sub_dbms',
        kind: 'quiz',
        title: 'Normalization & B+ Trees Quiz',
        dueDate: addDays(refToday, 2),
        note: 'Covers Units 1–3',
        completed: false,
        createdAt: nowIso,
      },
      tsk_sample_2: {
        id: 'tsk_sample_2',
        semesterId: semId,
        subjectId: 'sub_lab',
        kind: 'assignment',
        title: 'Dijkstra & MST Lab Report',
        dueDate: addDays(refToday, 5),
        completed: false,
        createdAt: nowIso,
      },
      tsk_sample_3: {
        id: 'tsk_sample_3',
        semesterId: semId,
        subjectId: 'sub_math',
        kind: 'exam',
        title: 'Mid-Sem Exam · Linear Algebra',
        dueDate: addDays(refToday, 11),
        note: 'Room AB-112 · Bring calculator',
        completed: false,
        createdAt: nowIso,
      },
    },
    settings: {
      theme: 'system',
      accent: 'slate',
      dutyPolicy: 'count_as_present',
      trackingMode: 'manual',
      showSunday: false,
      timeFormat: '12h',
      haptics: true,
      defaultTargetPercent: 75,
    },
  };
}
