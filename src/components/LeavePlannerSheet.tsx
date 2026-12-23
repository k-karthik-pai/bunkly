import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Briefcase, CalendarOff, CheckCircle2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { addDays, formatShortDate, todayIso } from '../domain/dates';
import { simulateLeaveRange } from '../domain/forecast';
import { formatPercent, formatStatusSummary } from '../domain/math';
import { getSubjectColor } from '../domain/theme';
import { Button, Field, inputCls, Sheet, TierBadge } from './ui';

export function LeavePlannerSheet({
  open,
  onClose,
  initialDate,
}: {
  open: boolean;
  onClose: () => void;
  initialDate?: string;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Trip & leave planner"
      subtitle="See exact attendance impact before skipping a day or taking a break."
      maxWidth="max-w-xl"
    >
      {open && <LeavePlannerBody key={initialDate ?? 'default'} initialDate={initialDate} onClose={onClose} />}
    </Sheet>
  );
}

function LeavePlannerBody({
  initialDate,
  onClose,
}: {
  initialDate?: string;
  onClose: () => void;
}) {
  const { state, activeSemester, dispatch } = useStore();
  const base = initialDate ?? addDays(todayIso(), 1);
  const [startDate, setStartDate] = useState(base);
  const [endDate, setEndDate] = useState(base);
  const [note, setNote] = useState('');

  const plan = useMemo(
    () => simulateLeaveRange(state, activeSemester, startDate, endDate),
    [state, activeSemester, startDate, endDate],
  );

  const dropsCount = plan.rows.filter((r) => r.dropsBelowTarget).length;
  const applyPreset = (offsetStart: number, durationDays: number) => {
    const t = todayIso();
    const s = addDays(t, offsetStart);
    setStartDate(s);
    setEndDate(addDays(s, Math.max(0, durationDays - 1)));
  };

  const applyRange = (status: 'absent' | 'duty') => {
    if (plan.items.length === 0) return;
    dispatch(
      {
        type: 'APPLY_LEAVE_RANGE',
        semesterId: activeSemester.id,
        status,
        note: note.trim() || (status === 'duty' ? 'Planned duty leave' : 'Planned leave'),
        items: plan.items,
      },
      status === 'duty'
        ? `Marked ${plan.items.length} classes as duty leave`
        : `Marked ${plan.items.length} classes absent`,
    );
    onClose();
  };

  const applyHoliday = () => {
    dispatch(
      {
        type: 'SET_HOLIDAY_RANGE',
        semesterId: activeSemester.id,
        startDate: plan.startDate,
        endDate: plan.endDate,
        label: note.trim() || 'Break / Holiday',
      },
      plan.totalDays === 1 ? 'Marked day as holiday' : `Marked ${plan.totalDays} days as holiday`,
    );
    onClose();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="secondary" onClick={() => applyPreset(1, 1)}>
          Tomorrow
        </Button>
        <Button size="sm" variant="secondary" onClick={() => applyPreset(0, 1)}>
          Today
        </Button>
        <Button size="sm" variant="secondary" onClick={() => applyPreset(1, 3)}>
          Next 3 days
        </Button>
        <Button size="sm" variant="secondary" onClick={() => applyPreset(1, 5)}>
          Next 5 days
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="From">
          <input
            type="date"
            className={inputCls}
            value={startDate}
            onChange={(e) => {
              const v = e.target.value;
              setStartDate(v);
              if (v > endDate) setEndDate(v);
            }}
          />
        </Field>
        <Field label="To">
          <input
            type="date"
            className={inputCls}
            value={endDate}
            min={startDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </Field>
      </div>

      {/* Overall impact card */}
      <div
        className={`rounded-2xl border p-4 space-y-1.5 ${
          dropsCount > 0
            ? 'bg-[var(--below-soft)]/50 border-[var(--below-border)]'
            : plan.totalUnits > 0
              ? 'bg-[var(--bg)] border-[var(--border)]'
              : 'bg-[var(--safe-soft)]/40 border-[var(--safe-border)]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
            {dropsCount > 0 ? (
              <AlertTriangle className="h-4 w-4 text-[var(--below)] shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-[var(--safe)] shrink-0" />
            )}
            <span>
              {plan.totalUnits === 0
                ? 'No unmarked classes affected'
                : dropsCount > 0
                  ? `${dropsCount} ${dropsCount === 1 ? 'subject drops' : 'subjects drop'} below target`
                  : 'All subjects stay at or above target'}
            </span>
          </div>
          <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
            {plan.totalUnits} {plan.totalUnits === 1 ? 'unit' : 'units'} · {plan.instructionalDays}{' '}
            {plan.instructionalDays === 1 ? 'day' : 'days'}
          </span>
        </div>

        {plan.totalUnits > 0 && (
          <p className="text-xs text-[var(--text-secondary)] tabular-nums flex items-center gap-1.5 flex-wrap">
            <span>Overall:</span>
            <strong className="text-[var(--text)]">{formatPercent(plan.overallBefore.percent, 1)}</strong>
            <ArrowRight className="h-3 w-3" />
            <strong
              className={
                plan.overallAfter.tier === 'below'
                  ? 'text-[var(--below)]'
                  : plan.overallAfter.tier === 'caution'
                    ? 'text-[var(--caution)]'
                    : 'text-[var(--safe)]'
              }
            >
              {formatPercent(plan.overallAfter.percent, 1)}
            </strong>
            <span>({formatStatusSummary(plan.overallAfter)})</span>
          </p>
        )}
        {plan.holidayDays > 0 && (
          <p className="text-[11px] text-[var(--text-muted)]">
            Excludes {plan.holidayDays} existing holiday {plan.holidayDays === 1 ? 'day' : 'days'}.
          </p>
        )}
      </div>

      {/* Subject-by-subject impact */}
      {plan.rows.length > 0 && (
        <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
          {plan.rows.map((row) => {
            const colorMeta = getSubjectColor(row.subject.color);
            return (
              <div
                key={row.subject.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)]"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: colorMeta.swatch }} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text)] truncate">{row.subject.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      −{row.missedUnits} {row.missedUnits === 1 ? 'unit' : 'units'} ({row.sessionsCount}{' '}
                      {row.sessionsCount === 1 ? 'class' : 'classes'})
                      {row.subject.targetPercent !== undefined ? ` · ${row.before.targetPercent}% goal` : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-0.5">
                  <p className="text-xs font-semibold tabular-nums flex items-center justify-end gap-1">
                    <span className="text-[var(--text-muted)]">{formatPercent(row.before.percent, 1)}</span>
                    <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
                    <span
                      className={
                        row.after.tier === 'below'
                          ? 'text-[var(--below)]'
                          : row.after.tier === 'caution'
                            ? 'text-[var(--caution)]'
                            : 'text-[var(--safe)]'
                      }
                    >
                      {formatPercent(row.after.percent, 1)}
                    </span>
                  </p>
                  <TierBadge tier={row.after.tier} label={formatStatusSummary(row.after)} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Field label="Optional label / note">
        <input
          className={inputCls}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g., Hackathon trip, family event, mid-sem break"
          maxLength={80}
        />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
        <span className="text-[11px] text-[var(--text-muted)]">
          {formatShortDate(plan.startDate)}
          {plan.endDate !== plan.startDate ? ` – ${formatShortDate(plan.endDate)}` : ''}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={applyHoliday}>
            <CalendarOff className="h-3.5 w-3.5" />
            Holiday
          </Button>
          <Button size="sm" variant="secondary" disabled={plan.items.length === 0} onClick={() => applyRange('duty')}>
            <Briefcase className="h-3.5 w-3.5" />
            Duty leave
          </Button>
          <Button size="sm" variant="danger" disabled={plan.items.length === 0} onClick={() => applyRange('absent')}>
            Mark absent
          </Button>
        </div>
      </div>
    </div>
  );
}
