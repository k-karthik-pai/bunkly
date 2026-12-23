import { useMemo, useState } from 'react';
import {
  Archive,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Pencil,
  RotateCcw,
  Target,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  addMonths,
  formatMonthTitle,
  formatShortDate,
  getMonthGrid,
  todayIso,
  WEEKDAY_SHORT,
} from '../domain/dates';
import { computeSubjectForecast } from '../domain/forecast';
import {
  computeSubjectStats,
  formatPercent,
  formatStatusSummary,
  projectWhatIf,
} from '../domain/math';
import { getEffectiveEntries, summarizeDay } from '../domain/schedule';
import { getSubjectColor } from '../domain/theme';
import type { Subject } from '../domain/types';
import { AttendanceRing, ThresholdBar } from './ProgressBar';
import { Button, ConfirmDialog, Sheet, TierBadge } from './ui';

export function SubjectDetailSheet({
  subject,
  onClose,
  onEdit,
  onOpenDate,
}: {
  subject: Subject | null;
  onClose: () => void;
  onEdit: (s: Subject) => void;
  onOpenDate: (iso: string) => void;
}) {
  const { state, activeSemester, dispatch, isDark } = useStore();
  const [addAttend, setAddAttend] = useState(0);
  const [addBunk, setAddBunk] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const now = useMemo(() => new Date(), []);
  const [calYm, setCalYm] = useState({ year: now.getFullYear(), monthIndex0: now.getMonth() });

  const today = todayIso();

  const stats = useMemo(() => {
    if (!subject) return null;
    return computeSubjectStats(
      subject,
      getEffectiveEntries(state, activeSemester, today),
      activeSemester.defaultTargetPercent,
      state.settings.dutyPolicy,
    );
  }, [subject, state, activeSemester, today]);

  const projected = useMemo(() => {
    if (!stats) return null;
    return projectWhatIf(stats, addAttend, addBunk);
  }, [stats, addAttend, addBunk]);

  const grid = useMemo(() => getMonthGrid(calYm.year, calYm.monthIndex0), [calYm]);

  const forecast = useMemo(() => {
    if (!subject || !stats) return null;
    return computeSubjectForecast(state, activeSemester, subject, stats, today);
  }, [state, activeSemester, subject, stats, today]);

  if (!subject || !stats || !projected || !forecast) return null;
  const colorMeta = getSubjectColor(subject.color);
  const hasWhatIf = addAttend > 0 || addBunk > 0;
  const sessionNote =
    subject.defaultUnits > 1 && stats.safeBunks !== null && stats.safeBunks >= subject.defaultUnits
      ? ` (${Math.floor(stats.safeBunks / subject.defaultUnits)} × ${subject.defaultUnits}h sessions)`
      : '';

  return (
    <>
      <Sheet
        open={Boolean(subject)}
        onClose={() => {
          setAddAttend(0);
          setAddBunk(0);
          onClose();
        }}
        title={subject.name}
        subtitle={[subject.code, subject.category.toUpperCase(), subject.defaultRoom, subject.instructor]
          .filter(Boolean)
          .join(' · ')}
        maxWidth="max-w-xl"
      >
        <div className="space-y-5">
          {/* Hero stats */}
          <div className="flex items-center gap-4 p-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)]">
            <AttendanceRing percent={stats.percent} targetPercent={stats.targetPercent} tier={stats.tier} size={86} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <TierBadge tier={stats.tier} label={formatStatusSummary(stats)} />
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: isDark ? colorMeta.softBgDark : colorMeta.softBgLight,
                    color: colorMeta.swatch,
                  }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: colorMeta.swatch }} />
                  Target {stats.targetPercent}%
                </span>
              </div>
              <p className="text-sm font-semibold text-[var(--text)] tabular-nums">
                {stats.attended} attended of {stats.held} held
                <span className="text-[var(--text-secondary)] font-normal ml-1.5">
                  ({formatPercent(stats.percent, 2)})
                </span>
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
                <span>Present: {stats.presentUnits}</span>
                <span>Absent: {stats.absentUnits}</span>
                {stats.dutyUnits > 0 && <span>Duty: {stats.dutyUnits}</span>}
                {stats.medicalUnits > 0 && <span>Medical: {stats.medicalUnits}</span>}
                {stats.cancelledUnits > 0 && <span>Cancelled: {stats.cancelledUnits}</span>}
                {subject.initialHeld > 0 && (
                  <span>
                    Baseline: {subject.initialAttended}/{subject.initialHeld}
                  </span>
                )}
                {sessionNote && <span className="font-medium text-[var(--text)]">{sessionNote.trim()}</span>}
              </div>
            </div>
          </div>

          {/* Semester Forecast */}
          {forecast.hasRemaining && (
            <div
              className={`rounded-2xl border p-3.5 flex items-start gap-3 ${
                forecast.salvageable
                  ? 'bg-[var(--bg)] border-[var(--border)]'
                  : 'bg-[var(--below-soft)]/50 border-[var(--below-border)]'
              }`}
            >
              <div
                className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                  forecast.salvageable
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'bg-[var(--below-soft)] text-[var(--below)]'
                }`}
              >
                <Target className="h-4 w-4" />
              </div>
              <div className="min-w-0 space-y-0.5 text-xs">
                <p className="font-semibold text-[var(--text)]">
                  Semester forecast · through {formatShortDate(activeSemester.endDate)}
                </p>
                <p className="text-[var(--text-secondary)] tabular-nums">
                  {forecast.remainingUnits} scheduled {forecast.remainingUnits === 1 ? 'unit' : 'units'} remaining (
                  {forecast.remainingSessions} {forecast.remainingSessions === 1 ? 'class' : 'classes'}) · Max possible:{' '}
                  <strong className="text-[var(--text)]">{formatPercent(forecast.maxPossiblePercent, 1)}</strong>
                </p>
                <p className={forecast.salvageable ? 'text-[var(--safe)] font-medium tabular-nums' : 'text-[var(--below)] font-medium'}>
                  {forecast.salvageable
                    ? `Attend at least ${forecast.minAttendNeeded} of ${forecast.remainingUnits} to finish ≥ ${stats.targetPercent}% (can skip up to ${forecast.canSkipRemaining}).`
                    : `Even attending every remaining class ends below ${stats.targetPercent}%.`}
                </p>
              </div>
            </div>
          )}

          {/* Interactive What-If Planner */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text)]">What-if simulator</h3>
                <p className="text-[11px] text-[var(--text-secondary)]">Preview upcoming classes before deciding.</p>
              </div>
              {hasWhatIf && (
                <button
                  type="button"
                  onClick={() => {
                    setAddAttend(0);
                    setAddBunk(0);
                  }}
                  className="text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)] font-medium">Attend next</span>
                  <span className="font-bold text-[var(--safe)] tabular-nums">+{addAttend}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setAddAttend((v) => Math.max(0, v - 1))}
                    disabled={addAttend === 0}
                  >
                    −
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setAddAttend((v) => Math.min(60, v + 1))}
                  >
                    +1
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setAddAttend((v) => Math.min(60, v + 5))}
                  >
                    +5
                  </Button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)] font-medium">Skip next</span>
                  <span className="font-bold text-[var(--below)] tabular-nums">+{addBunk}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setAddBunk((v) => Math.max(0, v - 1))}
                    disabled={addBunk === 0}
                  >
                    −
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setAddBunk((v) => Math.min(60, v + 1))}
                  >
                    +1
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setAddBunk((v) => Math.min(60, v + 5))}
                  >
                    +5
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">
                  Projected:{' '}
                  <strong className="text-[var(--text)] tabular-nums">
                    {projected.attended}/{projected.held} ({formatPercent(projected.percent, 1)})
                  </strong>
                </span>
                <span className="font-medium text-[var(--text-secondary)] tabular-nums">
                  {formatStatusSummary(projected)}
                </span>
              </div>
              <ThresholdBar
                percent={projected.percent}
                targetPercent={projected.targetPercent}
                tier={projected.tier}
                height={8}
              />
            </div>
          </div>

          {/* Subject-Specific Monthly Calendar */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[var(--text-secondary)]" />
                <h3 className="text-sm font-semibold text-[var(--text)]">
                  {formatMonthTitle(calYm.year, calYm.monthIndex0)}
                </h3>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Previous month"
                  onClick={() => setCalYm((c) => addMonths(c.year, c.monthIndex0, -1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Next month"
                  onClick={() => setCalYm((c) => addMonths(c.year, c.monthIndex0, 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <div key={d} className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)] py-1">
                  {WEEKDAY_SHORT[d]?.slice(0, 2)}
                </div>
              ))}
              {grid.map((cell) => {
                const summary = summarizeDay(state, activeSemester, cell.iso, subject.id);
                const dayNum = Number(cell.iso.slice(8, 10));
                const isToday = cell.iso === today;
                const toneStyle =
                  summary.tone === 'all-present'
                    ? 'bg-[var(--safe-soft)] text-[var(--safe)] font-semibold'
                    : summary.tone === 'all-absent'
                      ? 'bg-[var(--below-soft)] text-[var(--below)] font-semibold'
                      : summary.tone === 'mixed'
                        ? 'bg-[var(--caution-soft)] text-[var(--caution)] font-semibold'
                        : summary.tone === 'duty'
                          ? 'bg-[var(--duty-soft)] text-[var(--duty)] font-semibold'
                          : summary.tone === 'cancelled'
                            ? 'bg-[var(--cancelled-soft)] text-[var(--cancelled)] line-through'
                            : 'text-[var(--text)] hover:bg-[var(--surface-hover)]';

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDate(cell.iso);
                    }}
                    title={`${cell.iso}: ${summary.present}P ${summary.absent}A ${summary.duty}D ${summary.cancelled}C`}
                    className={`h-9 rounded-lg text-xs tabular-nums transition-colors cursor-pointer relative ${
                      cell.inMonth ? toneStyle : 'opacity-30 text-[var(--text-muted)]'
                    } ${isToday ? 'ring-1.5 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface)]' : ''}`}
                  >
                    {dayNum}
                    {summary.extra > 0 && (
                      <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Tap any day to view or edit that date&apos;s classes. Dot indicates an extra class.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => onEdit(subject)}>
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  dispatch(
                    { type: 'ARCHIVE_SUBJECT', subjectId: subject.id, archived: !subject.archived },
                    subject.archived ? `Restored ${subject.name}` : `Archived ${subject.name}`,
                  );
                  onClose();
                }}
              >
                <Archive className="h-3.5 w-3.5" />
                {subject.archived ? 'Unarchive' : 'Archive'}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmReset(true)}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            </div>
            <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </div>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirmReset}
        title={`Reset ${subject.name}?`}
        description="This clears the baseline count and all logged attendance entries for this subject. Timetable slots stay intact."
        confirmLabel="Reset attendance"
        danger
        onConfirm={() => {
          dispatch({ type: 'RESET_SUBJECT_ATTENDANCE', subjectId: subject.id }, `Reset ${subject.name}`);
        }}
        onCancel={() => setConfirmReset(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${subject.name}?`}
        description="Removes this subject, its recurring timetable slots, and all of its attendance records. You can undo right after."
        confirmLabel="Delete subject"
        danger
        onConfirm={() => {
          dispatch({ type: 'DELETE_SUBJECT', subjectId: subject.id }, `Deleted ${subject.name}`);
          onClose();
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
