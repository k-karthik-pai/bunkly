import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, CalendarPlus, Copy, Plus, Share2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  formatTime,
  MONDAY_FIRST_DAYS,
  timeToMinutes,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
} from '../domain/dates';
import { exportTimetableIcs } from '../domain/ics';
import { detectTimetableConflicts } from '../domain/schedule';
import { getSubjectColor } from '../domain/theme';
import { decodeTimetableShareCode, encodeTimetableShareCode, type SharedTimetablePayload } from '../domain/timetableShare';
import type { DayOfWeek, TimetableSlot } from '../domain/types';
import { exportTextFile, shareOrCopyText } from '../services/native';
import { SlotFormSheet } from './SlotFormSheet';
import { Button, Card, Sheet } from './ui';

export function TimetableView({ onGoToSubjects }: { onGoToSubjects: () => void }) {
  const { state, activeSemester, dispatch, notify } = useStore();
  const visibleDays = state.settings.showSunday ? MONDAY_FIRST_DAYS : MONDAY_FIRST_DAYS.slice(0, 6);
  const initialDay = (() => {
    const d = new Date().getDay() as DayOfWeek;
    return visibleDays.includes(d) ? d : (1 as DayOfWeek);
  })();

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(initialDay);
  const [slotSheetOpen, setSlotSheetOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<TimetableSlot | null>(null);
  const [slotDefaultDay, setSlotDefaultDay] = useState<DayOfWeek>(initialDay);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyTargets, setCopyTargets] = useState<DayOfWeek[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [importCode, setImportCode] = useState('');
  const [importError, setImportError] = useState('');
  const [decodedPreview, setDecodedPreview] = useState<SharedTimetablePayload | null>(null);

  const subjects = useMemo(
    () => Object.values(state.subjects).filter((s) => s.semesterId === activeSemester.id && !s.archived),
    [state.subjects, activeSemester.id],
  );

  const slots = useMemo(
    () => Object.values(state.slots).filter((s) => s.semesterId === activeSemester.id),
    [state.slots, activeSemester.id],
  );

  const conflicts = useMemo(() => detectTimetableConflicts(slots), [slots]);
  const conflictSlotIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of conflicts) {
      set.add(c.slotAId);
      set.add(c.slotBId);
    }
    return set;
  }, [conflicts]);

  const slotsForDay = (day: DayOfWeek) =>
    slots
      .filter((s) => s.dayOfWeek === day)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const openAdd = (day: DayOfWeek) => {
    setEditingSlot(null);
    setSlotDefaultDay(day);
    setSlotSheetOpen(true);
  };

  const openEdit = (slot: TimetableSlot) => {
    setEditingSlot(slot);
    setSlotDefaultDay(slot.dayOfWeek);
    setSlotSheetOpen(true);
  };

  const renderSlotCard = (slot: TimetableSlot) => {
    const subject = state.subjects[slot.subjectId];
    if (!subject) return null;
    const colorMeta = getSubjectColor(subject.color);
    const hasConflict = conflictSlotIds.has(slot.id);

    return (
      <button
        key={slot.id}
        type="button"
        onClick={() => openEdit(slot)}
        className={`w-full text-left p-3 rounded-xl border bg-[var(--surface)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer flex items-start gap-2.5 ${
          hasConflict ? 'border-[var(--caution-border)]' : 'border-[var(--border)]'
        }`}
      >
        <span
          className="w-1 self-stretch rounded-full shrink-0"
          style={{ backgroundColor: colorMeta.swatch }}
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
              {formatTime(slot.startTime, state.settings.timeFormat)}
              <span className="2xl:inline lg:hidden"> – {formatTime(slot.endTime, state.settings.timeFormat)}</span>
            </span>
            {slot.units > 1 && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] shrink-0 tabular-nums">
                {slot.units}h
              </span>
            )}
          </div>
          <p className="text-[13px] font-semibold text-[var(--text)] leading-snug line-clamp-2">{subject.name}</p>
          <p className="text-[11px] text-[var(--text-muted)] truncate">
            {[subject.code, slot.room ?? subject.defaultRoom].filter(Boolean).join(' · ') || 'No room'}
          </p>
          {hasConflict && (
            <p className="text-[10px] font-medium text-[var(--caution)] flex items-center gap-1 pt-0.5">
              <AlertTriangle className="h-3 w-3" />
              Time overlap
            </p>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {activeSemester.name}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] mt-0.5">Timetable</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setImportCode('');
              setImportError('');
              setDecodedPreview(null);
              setShareOpen(true);
            }}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share / Import</span>
          </Button>
          {slots.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                const ics = exportTimetableIcs(state, activeSemester);
                const slug = activeSemester.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                await exportTextFile(`bunkly-${slug || 'timetable'}.ics`, ics, 'text/calendar;charset=utf-8');
                notify('Exported .ics calendar file', 'success');
              }}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">.ics</span>
            </Button>
          )}
          {slotsForDay(selectedDay).length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              className="lg:hidden"
              onClick={() => {
                setCopyTargets([]);
                setCopyOpen(true);
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              Copy day
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={() => openAdd(selectedDay)} disabled={subjects.length === 0}>
            <Plus className="h-3.5 w-3.5" />
            Add slot
          </Button>
        </div>
      </div>

      {conflicts.length > 0 && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[var(--caution-soft)] border border-[var(--caution-border)] text-xs text-[var(--caution)] font-medium">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            {conflicts.length} overlapping time {conflicts.length === 1 ? 'slot' : 'slots'} detected in your schedule.
          </span>
        </div>
      )}

      {subjects.length === 0 ? (
        <Card className="p-8 text-center space-y-3">
          <div className="h-11 w-11 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--text)]">Add subjects to build your timetable</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Create your courses once, then slot them into the week so Today stays effortless.
            </p>
          </div>
          <Button variant="primary" onClick={onGoToSubjects}>
            Go to subjects
          </Button>
        </Card>
      ) : (
        <>
          {/* Mobile / Tablet Day-Tab View */}
          <div className="lg:hidden space-y-4">
            <div className={`grid gap-1.5 ${visibleDays.length === 7 ? 'grid-cols-7' : 'grid-cols-6'}`}>
              {visibleDays.map((day) => {
                const count = slotsForDay(day).length;
                const active = selectedDay === day;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`py-2.5 rounded-xl border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                        : 'bg-[var(--surface)] text-[var(--text)] border-[var(--border)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{WEEKDAY_SHORT[day]}</div>
                    <div
                      className={`text-[10px] tabular-nums mt-0.5 ${
                        active ? 'text-[var(--accent-fg)]/80' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {count}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              {slotsForDay(selectedDay).length === 0 ? (
                <Card className="p-6 text-center space-y-2">
                  <p className="text-sm font-medium text-[var(--text)]">No classes on {WEEKDAY_LONG[selectedDay]}</p>
                  <Button variant="secondary" size="sm" onClick={() => openAdd(selectedDay)}>
                    <Plus className="h-3.5 w-3.5" />
                    Add class
                  </Button>
                </Card>
              ) : (
                slotsForDay(selectedDay).map(renderSlotCard)
              )}
            </div>
          </div>

          {/* Desktop Side-by-Side Weekly Grid */}
          <div
            className={`hidden lg:grid gap-3 items-start ${
              visibleDays.length === 7 ? 'grid-cols-4 xl:grid-cols-7' : 'grid-cols-3 xl:grid-cols-6'
            }`}
          >
            {visibleDays.map((day) => {
              const daySlots = slotsForDay(day);
              return (
                <div
                  key={day}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)]/70 p-2.5 space-y-2 min-h-[260px]"
                >
                  <div className="flex items-center justify-between px-1 pb-1">
                    <div>
                      <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text)]">
                        {WEEKDAY_SHORT[day]}
                      </h2>
                      <p className="text-[10px] text-[var(--text-muted)] tabular-nums">
                        {daySlots.length} {daySlots.length === 1 ? 'slot' : 'slots'}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {daySlots.length > 0 && (
                        <button
                          type="button"
                          title={`Copy ${WEEKDAY_LONG[day]} schedule`}
                          aria-label={`Copy ${WEEKDAY_LONG[day]} schedule`}
                          onClick={() => {
                            setSelectedDay(day);
                            setCopyTargets([]);
                            setCopyOpen(true);
                          }}
                          className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        title={`Add slot on ${WEEKDAY_LONG[day]}`}
                        aria-label={`Add slot on ${WEEKDAY_LONG[day]}`}
                        onClick={() => openAdd(day)}
                        className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {daySlots.length === 0 ? (
                      <p className="text-[11px] text-[var(--text-muted)] text-center py-6">Free day</p>
                    ) : (
                      daySlots.map(renderSlotCard)
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <SlotFormSheet
        open={slotSheetOpen}
        onClose={() => {
          setSlotSheetOpen(false);
          setEditingSlot(null);
        }}
        defaultDay={slotDefaultDay}
        editing={editingSlot}
      />

      <Sheet
        open={copyOpen}
        onClose={() => setCopyOpen(false)}
        title={`Copy ${WEEKDAY_LONG[selectedDay]} schedule`}
        subtitle="Replaces existing slots on the selected days."
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {visibleDays
              .filter((d) => d !== selectedDay)
              .map((d) => {
                const picked = copyTargets.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() =>
                      setCopyTargets((curr) =>
                        curr.includes(d) ? curr.filter((x) => x !== d) : [...curr, d],
                      )
                    }
                    className={`h-10 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      picked
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                        : 'bg-[var(--bg)] text-[var(--text)] border-[var(--border)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {WEEKDAY_SHORT[d]}
                  </button>
                );
              })}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCopyOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={copyTargets.length === 0}
              onClick={() => {
                dispatch(
                  {
                    type: 'COPY_DAY_SLOTS',
                    semesterId: activeSemester.id,
                    fromDay: selectedDay,
                    toDays: copyTargets,
                  },
                  `Copied ${WEEKDAY_SHORT[selectedDay]} to ${copyTargets.map((d) => WEEKDAY_SHORT[d]).join(', ')}`,
                );
                setCopyOpen(false);
              }}
            >
              Copy slots
            </Button>
          </div>
        </div>
      </Sheet>
      <Sheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Share or import timetable"
        subtitle="Share subjects & class times only — your personal attendance marks are never included."
        maxWidth="max-w-lg"
      >
        <div className="space-y-5">
          {subjects.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[var(--text)]">Share this semester&apos;s timetable</p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Send this compact code to classmates so they can import all {subjects.length} subjects and {slots.length} weekly slots in one tap.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={async () => {
                    const code = encodeTimetableShareCode(state, activeSemester);
                    const res = await shareOrCopyText(`${activeSemester.name} Timetable (Bunkly)`, code);
                    if (res === 'copied') notify('Copied timetable share code', 'success');
                    else if (res === 'failed') notify('Could not copy share code', 'danger');
                  }}
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Copy share code
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[var(--text)]">Import a classmate&apos;s share code</p>
            <textarea
              rows={3}
              value={importCode}
              onChange={(e) => {
                setImportCode(e.target.value);
                setImportError('');
                setDecodedPreview(null);
              }}
              placeholder="Paste a BUNKLY1:... code here"
              className="w-full p-3 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs font-mono-num text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            {importError && <p className="text-xs font-medium text-[var(--below)]">{importError}</p>}

            {!decodedPreview ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={!importCode.trim()}
                onClick={() => {
                  const res = decodeTimetableShareCode(importCode);
                  if (!res.ok) {
                    setImportError(res.error);
                    return;
                  }
                  setDecodedPreview(res.payload);
                }}
              >
                Preview timetable
              </Button>
            ) : (
              <div className="rounded-2xl border border-[var(--safe-border)] bg-[var(--safe-soft)]/40 p-3.5 space-y-3">
                <div className="text-xs text-[var(--text)] space-y-0.5">
                  <p className="font-semibold">{decodedPreview.name}</p>
                  <p className="text-[var(--text-secondary)]">
                    {decodedPreview.subjects.length} subjects · {decodedPreview.slots.length} weekly slots · Goal {decodedPreview.target}%
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      dispatch(
                        {
                          type: 'IMPORT_TIMETABLE_SHARE',
                          semesterId: activeSemester.id,
                          payload: decodedPreview,
                          mode: 'new_semester',
                        },
                        `Imported ${decodedPreview.name}`,
                      );
                      setShareOpen(false);
                    }}
                  >
                    Import as new semester
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      dispatch(
                        {
                          type: 'IMPORT_TIMETABLE_SHARE',
                          semesterId: activeSemester.id,
                          payload: decodedPreview,
                          mode: 'merge',
                        },
                        'Merged timetable into current semester',
                      );
                      setShareOpen(false);
                    }}
                  >
                    Merge into active
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </Sheet>
    </div>
  );
}
