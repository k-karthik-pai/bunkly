export type AttendanceStatus = 'present' | 'absent' | 'cancelled' | 'duty';

export type EntryStatus = AttendanceStatus | 'unmarked';

export type SubjectCategory = 'lecture' | 'lab' | 'tutorial' | 'elective';

export type SubjectColorId =
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'violet'
  | 'teal'
  | 'orange';

export type DutyLeavePolicy = 'count_as_present' | 'exclude';

export type LeaveKind = 'duty' | 'medical';

export type TrackingMode = 'manual' | 'auto_present';

export type PlannerItemKind = 'exam' | 'assignment' | 'quiz';

export type ThemeMode = 'system' | 'light' | 'dark';

export type AccentPalette = 'slate' | 'pine' | 'terracotta' | 'cobalt' | 'plum';

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sun ... 6 = Sat

export interface Subject {
  id: string;
  semesterId: string;
  name: string;
  code: string;
  category: SubjectCategory;
  color: SubjectColorId;
  instructor?: string;
  defaultRoom?: string;
  /** Optional subject-specific override (0..100). If omitted, semester default is used. */
  targetPercent?: number;
  /** Mid-semester baseline attended units before tracking in Bunkly. */
  initialAttended: number;
  /** Mid-semester baseline held units before tracking in Bunkly. */
  initialHeld: number;
  /** YYYY-MM-DD when tracking begins for this subject. */
  startDate: string;
  /** Default units (hours/weight) for newly scheduled classes of this subject. */
  defaultUnits: number;
  archived: boolean;
  createdAt: string;
}

export interface TimetableSlot {
  id: string;
  semesterId: string;
  subjectId: string;
  dayOfWeek: DayOfWeek;
  /** HH:MM 24-hour local time */
  startTime: string;
  /** HH:MM 24-hour local time */
  endTime: string;
  room?: string;
  /** Integer weight (e.g., 1 for a 1-hr lecture, 2 for a 2-hr lab). */
  units: number;
  effectiveFrom?: string;
  effectiveUntil?: string;
}

export interface AttendanceEntry {
  id: string;
  semesterId: string;
  /** YYYY-MM-DD local calendar date */
  date: string;
  kind: 'scheduled' | 'extra';
  /** Present when kind === 'scheduled'. */
  slotId?: string;
  /** Subject actually held (or scheduled if not substituted). */
  subjectId: string;
  /** Set when a recurring slot was substituted or swapped on this date. */
  substitutedFromSubjectId?: string;
  startTime?: string;
  endTime?: string;
  room?: string;
  units: number;
  status: EntryStatus;
  /** Distinguishes Duty Leave vs Medical Leave when status === 'duty'. */
  leaveKind?: LeaveKind;
  note?: string;
  updatedAt: string;
}

export interface PlannerItem {
  id: string;
  semesterId: string;
  subjectId?: string;
  kind: PlannerItemKind;
  title: string;
  dueDate: string; // YYYY-MM-DD
  note?: string;
  completed: boolean;
  createdAt: string;
}

export interface Semester {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  defaultTargetPercent: number;
  /** Map of YYYY-MM-DD -> holiday label */
  holidays: Record<string, string>;
  /** Make-up day overrides: YYYY-MM-DD -> weekday timetable to follow (0=Sun..6=Sat). */
  dayOverrides?: Record<string, DayOfWeek>;
  archived: boolean;
  createdAt: string;
}

export interface AppSettings {
  theme: ThemeMode;
  accent: AccentPalette;
  dutyPolicy: DutyLeavePolicy;
  trackingMode?: TrackingMode;
  showSunday: boolean;
  timeFormat: '12h' | '24h';
  haptics: boolean;
  defaultTargetPercent: number;
}

export interface AppState {
  version: 1;
  onboardingComplete: boolean;
  isSampleData: boolean;
  activeSemesterId: string;
  semesters: Semester[];
  subjects: Record<string, Subject>;
  slots: Record<string, TimetableSlot>;
  entries: Record<string, AttendanceEntry>;
  tasks?: Record<string, PlannerItem>;
  settings: AppSettings;
}

export interface ResolvedDayClass {
  key: string;
  kind: 'scheduled' | 'extra';
  date: string;
  slotId?: string;
  entryId?: string;
  subjectId: string;
  originalSubjectId: string;
  isSubstituted: boolean;
  startTime: string;
  endTime: string;
  room?: string;
  units: number;
  status: EntryStatus;
  leaveKind?: LeaveKind;
  /** True when status is implicitly treated as present via Auto-Present tracking mode. */
  isAutoPresent?: boolean;
  /** Non-null when this date follows another weekday's timetable (make-up day). */
  followedWeekday?: DayOfWeek;
  note?: string;
}

export type AttendanceTier = 'empty' | 'safe' | 'caution' | 'below';

export interface AttendanceStats {
  attended: number;
  held: number;
  presentUnits: number;
  absentUnits: number;
  cancelledUnits: number;
  dutyUnits: number;
  medicalUnits: number;
  targetPercent: number;
  /** Exact floating percentage 0..100, or null when held === 0. */
  percent: number | null;
  tier: AttendanceTier;
  /** Max additional consecutive units that can be skipped while staying >= target. Null when target is 0%. */
  safeBunks: number | null;
  /** Min consecutive units that must be attended to reach >= target. Null when target is unreachable (100% with absences). */
  neededToRecover: number | null;
  /** True when target is 100% and at least one class has already been missed. */
  unreachable: boolean;
  /** Signed difference in percentage points (current - target), or null when held === 0. */
  marginPoints: number | null;
}

export type NavTab = 'today' | 'subjects' | 'timetable' | 'calendar' | 'settings';
