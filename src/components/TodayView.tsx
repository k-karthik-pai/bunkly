import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Ban,
  CalendarOff,
  CalendarRange,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Sparkles,
  StickyNote,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  addDays,
  diffDays,
  formatReadableDate,
  formatRelativeDay,
  formatShortDate,
  formatTime,
  getWeekDates,
  MONDAY_FIRST_DAYS,
  todayIso,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
} from '../domain/dates';
import { getLiveSlotBadge } from '../domain/forecast';
import { computeSubjectStats, formatPercent, formatStatusSummary, projectWhatIf } from '../domain/math';
import { findUnmarkedBacklog, getEffectiveEntries, resolveDayClasses, summarizeDay } from '../domain/schedule';
import { getSubjectColor } from '../domain/theme';
import type { EntryStatus, ResolvedDayClass } from '../domain/types';
import { triggerHaptic } from '../services/native';
import { CatchUpSheet } from './CatchUpSheet';
import { ExtraClassSheet, SlotActionSheet } from './ExtraClassSheet';
import { LeavePlannerSheet } from './LeavePlannerSheet';
import { SubjectDetailSheet } from './SubjectDetailSheet';
import { SubjectFormSheet } from './SubjectFormSheet';
import { Button, Card, ConfirmDialog, Sheet } from './ui';

const STATUS_BUTTONS: Array<{ status: 'present' | 'absent' | 'cancelled' | 'duty'; short: string; label: string }> = [
  { status: 'present', short: 'P', label: 'Present' },
  { status: 'absent', short: 'A', label: 'Absent' },
  { status: 'cancelled', short: 'C', label: 'Cancelled' },
  { status: 'duty', short: 'D', label: 'Duty leave' },
];

export function TodayView({
  selectedDate,
  onSelectDate,
  onGoToSubjects,
  onGoToTimetable,
}: {
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  onGoToSubjects: () => void;
  onGoToTimetable: () => void;
}) {
  const { state, activeSemester, dispatch } = useStore();
  const today = todayIso();
  const [extraOpen, setExtraOpen] = useState(false);
  const [editingExtra, setEditingExtra] = useState<ResolvedDayClass | null>(null);
  const [slotActionItem, setSlotActionItem] = useState<ResolvedDayClass | null>(null);
  const [confirmResetDay, setConfirmResetDay] = useState(false);
  const [catchUpOpen, setCatchUpOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [inspectSubjectId, setInspectSubjectId] = useState<string | null>(null);
  const [editSubjectOpen, setEditSubjectOpen] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const now = useMemo(() => new Date(), []);

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const visibleWeekDates = state.settings.showSunday ? weekDates : weekDates.slice(0, 6);
  const dayClasses = useMemo(
    () => resolveDayClasses(state, activeSemester.id, selectedDate, today),
    [state, activeSemester.id, selectedDate, today],
  );
  const backlog = useMemo(
    () => findUnmarkedBacklog(state, activeSemester, today),
    [state, activeSemester, today],
  );
  const dayOverride = activeSemester.dayOverrides?.[selectedDate];
  const isAutoMode = state.settings.trackingMode === 'auto_present';

  const upcomingSoonTasks = useMemo(
    () =>
      Object.values(state.tasks ?? {})
        .filter(
          (t) =>
            t.semesterId === activeSemester.id &&
            !t.completed &&
            t.dueDate >= today &&
            diffDays(today, t.dueDate) <= 3,
        )
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [state.tasks, activeSemester.id, today],
  );

  const allSubjects = useMemo(
    () => Object.values(state.subjects).filter((s) => s.semesterId === activeSemester.id),
    [state.subjects, activeSemester.id],
  );
  const allEntries = useMemo(
    () => getEffectiveEntries(state, activeSemester, today),
    [state, activeSemester, today],
  );

  const subjectStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeSubjectStats>>();
    for (const s of allSubjects) {
      map.set(
        s.id,
        computeSubjectStats(s, allEntries, activeSemester.defaultTargetPercent, state.settings.dutyPolicy),
      );
    }
    return map;
  }, [allSubjects, allEntries, activeSemester.defaultTargetPercent, state.settings.dutyPolicy]);

  const holidayLabel = activeSemester.holidays[selectedDate];
  const relative = formatRelativeDay(selectedDate, today);

  const handleMark = (item: ResolvedDayClass, nextStatus: 'present' | 'absent' | 'cancelled' | 'duty') => {
    // Tapping the already-active status toggles back to unmarked
    const status: EntryStatus = item.status === nextStatus ? 'unmarked' : nextStatus;
    void triggerHaptic(state.settings.haptics, status === 'unmarked' ? 'light' : 'medium');
    const subjName = state.subjects[item.subjectId]?.name ?? 'class';

    if (item.kind === 'extra' && item.entryId) {
      dispatch({
        type: 'UPDATE_EXTRA_CLASS',
        entryId: item.entryId,
        patch: { status },
      });
    } else if (item.slotId) {
      dispatch(
        {
          type: 'MARK_SCHEDULED',
          semesterId: activeSemester.id,
          date: selectedDate,
          slotId: item.slotId,
          subjectId: item.subjectId,
          originalSubjectId: item.originalSubjectId,
          startTime: item.startTime,
          endTime: item.endTime,
          room: item.room,
          units: item.units,
          status,
        },
        status === 'unmarked' ? `Cleared ${subjName}` : undefined,
      );
    }
  };

  const handleBulk = (status: 'present' | 'cancelled') => {
    if (dayClasses.length === 0) return;
    void triggerHaptic(state.settings.haptics, 'medium');
    dispatch(
      {
        type: 'BULK_MARK_DAY',
        semesterId: activeSemester.id,
        date: selectedDate,
        status,
        items: dayClasses.map((c) => ({
          kind: c.kind,
          slotId: c.slotId,
          entryId: c.entryId,
          subjectId: c.subjectId,
          originalSubjectId: c.originalSubjectId,
          startTime: c.startTime,
          endTime: c.endTime,
          room: c.room,
          units: c.units,
        })),
      },
      status === 'present' ? 'Marked all classes present' : 'Marked all classes cancelled',
    );
  };

  const markedCount = dayClasses.filter((c) => c.status !== 'unmarked').length;
  const activeCount = allSubjects.filter((s) => !s.archived).length;
  const slotCount = Object.values(state.slots).filter((s) => s.semesterId === activeSemester.id).length;

  return (
    <div className="space-y-5">
      {/* Sample data banner */}
      {state.isSampleData && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[var(--accent-soft)] border border-[var(--border)] text-xs text-[var(--accent-text)]">
          <div className="flex items-center gap-2 font-medium min-w-0">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate sm:whitespace-normal">
              Sample semester loaded<span className="hidden sm:inline"> so you can explore every feature right away</span>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => dispatch({ type: 'CLEAR_ALL_DATA' })}
            className="font-semibold underline underline-offset-2 cursor-pointer shrink-0"
          >
            Start fresh
          </button>
        </div>
      )}

      {/* Header + Date Controls */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {activeSemester.name}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] mt-0.5 flex items-baseline gap-2">
            <span>{relative ?? formatReadableDate(selectedDate)}</span>
            {relative && (
              <span className="text-sm font-normal text-[var(--text-secondary)]">
                {formatReadableDate(selectedDate)}
              </span>
            )}
          </h1>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedDate !== today && (
            <Button variant="secondary" size="sm" onClick={() => onSelectDate(today)}>
              Today
            </Button>
          )}
          <input
            type="date"
            aria-label="Jump to date"
            value={selectedDate}
            onChange={(e) => e.target.value && onSelectDate(e.target.value)}
            className="h-8 px-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)] tabular-nums cursor-pointer"
          />
          {activeCount > 0 && (
            <Button variant="secondary" size="sm" aria-label="Plan leave" onClick={() => setLeaveOpen(true)}>
              <CalendarRange className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Plan leave</span>
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingExtra(null);
              setExtraOpen(true);
            }}
            disabled={activeCount === 0}
          >
            <Plus className="h-3.5 w-3.5" />
            Extra class
          </Button>
        </div>
      </div>

      {/* Horizontal Week Strip */}
      <Card className="p-2 flex items-center gap-1">
        <button
          type="button"
          aria-label="Previous week"
          onClick={() => onSelectDate(addDays(selectedDate, -7))}
          className="h-14 w-8 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className={`grid flex-1 gap-1 ${state.settings.showSunday ? 'grid-cols-7' : 'grid-cols-6'}`}>
          {visibleWeekDates.map((iso) => {
            const isSelected = iso === selectedDate;
            const isToday = iso === today;
            const sum = summarizeDay(state, activeSemester, iso, undefined, today);
            const dow = new Date(`${iso}T12:00:00`).getDay();
            const dayNum = Number(iso.slice(8, 10));

            const dotColor =
              sum.tone === 'all-present'
                ? 'var(--safe)'
                : sum.tone === 'all-absent'
                  ? 'var(--below)'
                  : sum.tone === 'mixed'
                    ? 'var(--caution)'
                    : sum.tone === 'duty'
                      ? 'var(--duty)'
                      : sum.tone === 'holiday'
                        ? 'var(--text-muted)'
                        : sum.unmarked > 0 && iso <= today
                          ? 'var(--border-strong)'
                          : 'transparent';

            return (
              <button
                key={iso}
                type="button"
                onClick={() => onSelectDate(iso)}
                aria-pressed={isSelected}
                aria-label={`${WEEKDAY_SHORT[dow]} ${formatShortDate(iso)}`}
                className={`h-14 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer relative ${
                  isSelected
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                    : isToday
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] hover:brightness-95'
                      : 'text-[var(--text)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wide ${
                    isSelected ? 'text-[var(--accent-fg)]/80' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {WEEKDAY_SHORT[dow]}
                </span>
                <span className="text-sm font-bold tabular-nums leading-none">{dayNum}</span>
                <span
                  className="h-1.5 w-1.5 rounded-full mt-0.5"
                  style={{
                    backgroundColor: isSelected ? (dotColor === 'transparent' ? 'transparent' : 'currentColor') : dotColor,
                  }}
                />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-label="Next week"
          onClick={() => onSelectDate(addDays(selectedDate, 7))}
          className="h-14 w-8 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </Card>

      {/* Unmarked Backlog Banner */}
      {backlog.dates.length > 0 && (
        <button
          type="button"
          onClick={() => setCatchUpOpen(true)}
          className="w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[var(--caution-soft)] border border-[var(--caution-border)] text-xs text-[var(--caution)] font-medium cursor-pointer hover:brightness-98 transition"
        >
          <span className="flex items-center gap-2 text-left">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              {backlog.totalSlots} unmarked {backlog.totalSlots === 1 ? 'class' : 'classes'} across{' '}
              {backlog.dates.length} earlier {backlog.dates.length === 1 ? 'day' : 'days'}.
            </span>
          </span>
          <span className="font-semibold underline underline-offset-2 shrink-0">Catch up</span>
        </button>
      )}

      {/* Upcoming Exam / Deadline reminder (only when due within 3 days) */}
      {selectedDate === today && upcomingSoonTasks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-2xl bg-[var(--duty-soft)] border border-[var(--duty-border)] text-xs text-[var(--duty)] font-medium">
          <span className="truncate">
            Upcoming: <strong>{upcomingSoonTasks[0]!.title}</strong> ·{' '}
            {formatRelativeDay(upcomingSoonTasks[0]!.dueDate, today) ?? formatShortDate(upcomingSoonTasks[0]!.dueDate)}
            {upcomingSoonTasks.length > 1 ? ` (+${upcomingSoonTasks.length - 1} more in Calendar)` : ''}
          </span>
        </div>
      )}

      {/* Action Bar */}
      {(dayClasses.length > 0 || holidayLabel || dayOverride !== undefined || activeCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
            {holidayLabel ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text)]">
                <CalendarOff className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {holidayLabel}
              </span>
            ) : dayClasses.length > 0 ? (
              <span>
                {markedCount} of {dayClasses.length} logged
                {isAutoMode ? ' · Auto-present' : ''}
              </span>
            ) : null}
            {dayOverride !== undefined && (
              <button
                type="button"
                onClick={() =>
                  dispatch(
                    { type: 'SET_DAY_OVERRIDE', semesterId: activeSemester.id, date: selectedDate, weekday: null },
                    'Reverted to normal weekday timetable',
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--caution-soft)] text-[var(--caution)] font-semibold cursor-pointer"
                title="Click to revert to normal weekday schedule"
              >
                Following {WEEKDAY_SHORT[dayOverride]} ×
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeCount > 0 && slotCount > 0 && (
              <Button size="sm" variant="ghost" aria-label="Make-up day timetable" onClick={() => setOverrideOpen(true)}>
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Make-up day</span>
              </Button>
            )}
            <Button
              size="sm"
              variant={holidayLabel ? 'secondary' : 'ghost'}
              onClick={() =>
                dispatch(
                  { type: 'TOGGLE_HOLIDAY', semesterId: activeSemester.id, date: selectedDate },
                  holidayLabel ? 'Removed holiday mark' : 'Marked day as holiday',
                )
              }
            >
              <CalendarOff className="h-3.5 w-3.5" />
              {holidayLabel ? 'Unmark holiday' : 'Holiday'}
            </Button>
            {dayClasses.length > 0 && (
              <>
                <Button size="sm" variant="secondary" aria-label="All present" onClick={() => handleBulk('present')}>
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span className="sm:hidden">All P</span>
                  <span className="hidden sm:inline">All present</span>
                </Button>
                <Button size="sm" variant="ghost" aria-label="All cancelled" onClick={() => handleBulk('cancelled')}>
                  <Ban className="h-3.5 w-3.5" />
                  <span className="sm:hidden">All C</span>
                  <span className="hidden sm:inline">All cancelled</span>
                </Button>
                {markedCount > 0 && (
                  <Button size="sm" variant="ghost" aria-label="Reset day" onClick={() => setConfirmResetDay(true)}>
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Classes List */}
      {dayClasses.length === 0 ? (
        <Card className="p-8 text-center space-y-3">
          <div className="h-11 w-11 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
            {holidayLabel ? <CalendarOff className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h2 className="text-base font-semibold text-[var(--text)]">
              {activeCount === 0
                ? 'Add your subjects first'
                : slotCount === 0
                  ? 'Build your weekly timetable'
                  : holidayLabel
                    ? `${holidayLabel}`
                    : 'No classes scheduled'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {activeCount === 0
                ? 'Start by adding the courses you are taking this semester (with mid-semester counts if needed).'
                : slotCount === 0
                  ? 'Once you slot classes into Mon–Sat, Today automatically shows only the lectures happening each day.'
                  : holidayLabel
                    ? 'This day is marked as a holiday. You can still log an extra makeup class if one was held.'
                    : 'Enjoy the free day — or log an extra class if a makeup session happens.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {activeCount === 0 ? (
              <Button variant="primary" onClick={onGoToSubjects}>
                <Plus className="h-4 w-4" />
                Add subjects
              </Button>
            ) : slotCount === 0 ? (
              <Button variant="primary" onClick={onGoToTimetable}>
                Open timetable
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setEditingExtra(null);
                  setExtraOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add extra class
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {dayClasses.map((item) => {
            const subject = state.subjects[item.subjectId];
            if (!subject) return null;
            const origSubject = state.subjects[item.originalSubjectId];
            const stats = subjectStatsMap.get(subject.id);
            const colorMeta = getSubjectColor(subject.color);
            const liveBadge = getLiveSlotBadge(selectedDate, item.startTime, item.endTime, now, today);
            const ifPresent = stats && item.status === 'unmarked' ? projectWhatIf(stats, item.units, 0) : null;
            const ifAbsent = stats && item.status === 'unmarked' ? projectWhatIf(stats, 0, item.units) : null;

            const cardBorder =
              item.status === 'present'
                ? 'border-[var(--safe-border)]/70'
                : item.status === 'absent'
                  ? 'border-[var(--below-border)]/70'
                  : item.status === 'duty'
                    ? 'border-[var(--duty-border)]/70'
                    : '';

            return (
              <Card key={item.key} className={`p-4 transition-colors ${cardBorder}`}>
                <div className="flex items-start gap-3">
                  {/* Vertical subject color strip */}
                  <div
                    className="w-1 self-stretch rounded-full shrink-0 mt-0.5"
                    style={{ backgroundColor: colorMeta.swatch }}
                  />

                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                            {formatTime(item.startTime, state.settings.timeFormat)} –{' '}
                            {formatTime(item.endTime, state.settings.timeFormat)}
                          </span>
                          {item.room && (
                            <span className="text-[11px] text-[var(--text-muted)]">· {item.room}</span>
                          )}
                          {liveBadge === 'now' && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--safe-soft)] text-[var(--safe)]">
                              Live now
                            </span>
                          )}
                          {liveBadge === 'next' && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent-text)]">
                              Up next
                            </span>
                          )}
                          {item.units > 1 && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-secondary)] tabular-nums">
                              {item.units}h
                            </span>
                          )}
                          {item.kind === 'extra' && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent-text)]">
                              Extra
                            </span>
                          )}
                          {item.isAutoPresent && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--safe-soft)] text-[var(--safe)]">
                              Auto P
                            </span>
                          )}
                          {item.status === 'duty' && item.leaveKind === 'medical' && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--duty-soft)] text-[var(--duty)]">
                              ML
                            </span>
                          )}
                          {item.isSubstituted && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--caution-soft)] text-[var(--caution)]">
                              <ArrowLeftRight className="h-2.5 w-2.5" />
                              For {origSubject?.code || origSubject?.name}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-[var(--text)] leading-snug">
                          <button
                            type="button"
                            onClick={() => setInspectSubjectId(subject.id)}
                            className="text-left hover:text-[var(--accent-text)] hover:underline underline-offset-2 cursor-pointer transition-colors"
                          >
                            {subject.name}
                          </button>
                          {subject.code && (
                            <span className="text-xs font-normal text-[var(--text-muted)] ml-2">
                              {subject.code}
                            </span>
                          )}
                        </h3>
                        {stats && (
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs tabular-nums">
                            <span
                              className={
                                stats.tier === 'below'
                                  ? 'font-semibold text-[var(--below)]'
                                  : stats.tier === 'caution'
                                    ? 'font-semibold text-[var(--caution)]'
                                    : stats.tier === 'safe'
                                      ? 'font-semibold text-[var(--safe)]'
                                      : 'text-[var(--text-muted)]'
                              }
                            >
                              {formatPercent(stats.percent, 1)}
                            </span>
                            <span className="text-[var(--text-muted)]">
                              {stats.attended}/{stats.held}
                            </span>
                            <span className="text-[var(--text-secondary)]">
                              {formatStatusSummary(stats)}
                            </span>
                            {ifPresent && ifAbsent && (
                              <span className="hidden sm:inline text-[11px] text-[var(--text-muted)]">
                                · P→{formatPercent(ifPresent.percent, 1)} · A→{formatPercent(ifAbsent.percent, 1)}
                              </span>
                            )}
                          </div>
                        )}
                        {item.note && (
                          <p className="text-xs text-[var(--text-secondary)] italic flex items-center gap-1.5">
                            <StickyNote className="h-3 w-3 shrink-0 opacity-70" />
                            <span>{item.note}</span>
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        aria-label={`More actions for ${subject.name}`}
                        onClick={() => {
                          if (item.kind === 'extra') {
                            setEditingExtra(item);
                            setExtraOpen(true);
                          } else {
                            setSlotActionItem(item);
                          }
                        }}
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </div>

                    {/* One-tap attendance controls */}
                    <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={`Mark ${subject.name}`}>
                      {STATUS_BUTTONS.map((btn) => {
                        const active = item.status === btn.status;
                        let activeCls =
                          'bg-[var(--bg)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]';
                        if (active) {
                          if (btn.status === 'present')
                            activeCls = 'bg-[var(--safe)] text-white border-[var(--safe)] shadow-xs';
                          if (btn.status === 'absent')
                            activeCls = 'bg-[var(--below)] text-white border-[var(--below)] shadow-xs';
                          if (btn.status === 'cancelled')
                            activeCls = 'bg-[var(--cancelled)] text-white border-[var(--cancelled)] shadow-xs';
                          if (btn.status === 'duty')
                            activeCls = 'bg-[var(--duty)] text-white border-[var(--duty)] shadow-xs';
                        }

                        return (
                          <button
                            key={btn.status}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleMark(item, btn.status)}
                            className={`h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-[0.98] ${activeCls}`}
                          >
                            {active && btn.status === 'present' && <Check className="h-3.5 w-3.5" />}
                            {active && btn.status === 'absent' && <X className="h-3.5 w-3.5" />}
                            <span className="sm:hidden">{btn.label === 'Duty leave' ? 'Duty' : btn.label}</span>
                            <span className="hidden sm:inline">{btn.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ExtraClassSheet
        open={extraOpen}
        onClose={() => {
          setExtraOpen(false);
          setEditingExtra(null);
        }}
        date={selectedDate}
        editingExtra={editingExtra}
      />

      <SlotActionSheet
        open={Boolean(slotActionItem)}
        onClose={() => setSlotActionItem(null)}
        item={slotActionItem}
        allDayClasses={dayClasses}
      />

      <ConfirmDialog
        open={confirmResetDay}
        title="Reset attendance for this day?"
        description={`Clears all logged marks, substitutions, and extra classes on ${formatReadableDate(selectedDate, { includeYear: true })}.`}
        confirmLabel="Reset day"
        danger
        onConfirm={() => {
          dispatch(
            { type: 'RESET_DAY', semesterId: activeSemester.id, date: selectedDate },
            'Day reset to timetable default',
          );
        }}
        onCancel={() => setConfirmResetDay(false)}
      />

      <CatchUpSheet
        open={catchUpOpen}
        onClose={() => setCatchUpOpen(false)}
        dates={backlog.dates}
        onOpenDate={onSelectDate}
      />

      <LeavePlannerSheet
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        initialDate={addDays(today, 1)}
      />

      <SubjectDetailSheet
        subject={inspectSubjectId ? state.subjects[inspectSubjectId] ?? null : null}
        onClose={() => setInspectSubjectId(null)}
        onEdit={() => {
          setEditSubjectOpen(true);
        }}
        onOpenDate={onSelectDate}
      />

      <SubjectFormSheet
        open={editSubjectOpen}
        onClose={() => setEditSubjectOpen(false)}
        editing={inspectSubjectId ? state.subjects[inspectSubjectId] ?? null : null}
      />

      <Sheet
        open={overrideOpen}
        onClose={() => setOverrideOpen(false)}
        title="Make-up day timetable"
        subtitle={`Choose which weekday's schedule ${formatReadableDate(selectedDate)} should follow.`}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {MONDAY_FIRST_DAYS.map((wd) => {
              const active = dayOverride === wd;
              return (
                <button
                  key={wd}
                  type="button"
                  onClick={() => {
                    dispatch(
                      { type: 'SET_DAY_OVERRIDE', semesterId: activeSemester.id, date: selectedDate, weekday: wd },
                      `Following ${WEEKDAY_LONG[wd]} schedule`,
                    );
                    setOverrideOpen(false);
                  }}
                  className={`h-10 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'bg-[var(--bg)] text-[var(--text)] border-[var(--border)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {WEEKDAY_SHORT[wd]}
                </button>
              );
            })}
          </div>
          {dayOverride !== undefined && (
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => {
                dispatch(
                  { type: 'SET_DAY_OVERRIDE', semesterId: activeSemester.id, date: selectedDate, weekday: null },
                  'Reverted to normal weekday timetable',
                );
                setOverrideOpen(false);
              }}
            >
              Revert to normal weekday
            </Button>
          )}
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => setOverrideOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
