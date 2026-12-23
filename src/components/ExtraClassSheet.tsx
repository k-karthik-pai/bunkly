import { useState } from 'react';
import { ArrowLeftRight, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatReadableDate } from '../domain/dates';
import type { EntryStatus, LeaveKind, ResolvedDayClass } from '../domain/types';
import { Button, Field, inputCls, selectCls, Sheet } from './ui';

export function ExtraClassSheet({
  open,
  onClose,
  date,
  defaultSubjectId,
  editingExtra,
}: {
  open: boolean;
  onClose: () => void;
  date: string;
  defaultSubjectId?: string;
  editingExtra?: ResolvedDayClass | null;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editingExtra ? 'Edit extra class' : 'Add extra class'}
      subtitle={formatReadableDate(date, { includeYear: true })}
    >
      {open && (
        <ExtraClassBody
          key={editingExtra?.entryId ?? `new-${date}-${defaultSubjectId ?? ''}`}
          date={date}
          defaultSubjectId={defaultSubjectId}
          editingExtra={editingExtra}
          onClose={onClose}
        />
      )}
    </Sheet>
  );
}

function ExtraClassBody({
  date,
  defaultSubjectId,
  editingExtra,
  onClose,
}: {
  date: string;
  defaultSubjectId?: string;
  editingExtra?: ResolvedDayClass | null;
  onClose: () => void;
}) {
  const { activeSemester, state, dispatch } = useStore();
  const subjects = Object.values(state.subjects)
    .filter((s) => s.semesterId === activeSemester.id && !s.archived)
    .sort((a, b) => a.name.localeCompare(b.name));

  const initialSub = subjects.find((s) => s.id === (editingExtra?.subjectId ?? defaultSubjectId)) ?? subjects[0];
  const [subjectId, setSubjectId] = useState(initialSub?.id ?? '');
  const [startTime, setStartTime] = useState(editingExtra?.startTime ?? '16:00');
  const [endTime, setEndTime] = useState(editingExtra?.endTime ?? '17:00');
  const [room, setRoom] = useState(editingExtra?.room ?? initialSub?.defaultRoom ?? '');
  const [units, setUnits] = useState(editingExtra?.units ?? initialSub?.defaultUnits ?? 1);
  const [status, setStatus] = useState<EntryStatus>(editingExtra?.status ?? 'present');
  const [leaveKind, setLeaveKind] = useState<LeaveKind>(editingExtra?.leaveKind ?? 'duty');
  const [note, setNote] = useState(editingExtra?.note ?? '');

  if (subjects.length === 0) {
    return (
      <p className="text-sm text-[var(--text-secondary)]">
        Add at least one subject first before logging an extra class.
      </p>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectId) return;
    const subjName = state.subjects[subjectId]?.name ?? 'class';
    if (editingExtra && editingExtra.entryId) {
      dispatch(
        {
          type: 'UPDATE_EXTRA_CLASS',
          entryId: editingExtra.entryId,
          patch: {
            subjectId,
            startTime,
            endTime,
            room,
            units,
            status,
            leaveKind: status === 'duty' ? leaveKind : undefined,
            note,
          },
        },
        `Updated extra ${subjName}`,
      );
    } else {
      dispatch(
        {
          type: 'ADD_EXTRA_CLASS',
          semesterId: activeSemester.id,
          date,
          subjectId,
          startTime,
          endTime,
          room,
          units,
          status,
          leaveKind: status === 'duty' ? leaveKind : undefined,
          note,
        },
        `Added extra ${subjName}`,
      );
    }
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Subject">
        <select
          className={selectCls}
          value={subjectId}
          onChange={(e) => {
            setSubjectId(e.target.value);
            const s = state.subjects[e.target.value];
            if (s && !editingExtra) {
              setRoom(s.defaultRoom ?? '');
              setUnits(s.defaultUnits);
            }
          }}
        >
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code ? `${s.code} · ` : ''}
              {s.name}
            </option>
          ))}
        </select>
      </Field>

      <div className="grid grid-cols-3 gap-2.5">
        <Field label="Start">
          <input type="time" className={inputCls} value={startTime} onChange={(e) => setStartTime(e.target.value)} />
        </Field>
        <Field label="End">
          <input type="time" className={inputCls} value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </Field>
        <Field label="Units">
          <input
            type="number"
            min={1}
            max={6}
            className={`${inputCls} tabular-nums`}
            value={units}
            onChange={(e) => setUnits(Math.max(1, Math.min(6, Number(e.target.value) || 1)))}
          />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Status">
          <select className={selectCls} value={status} onChange={(e) => setStatus(e.target.value as EntryStatus)}>
            <option value="present">Present</option>
            <option value="absent">Absent</option>
            <option value="duty">Duty / Medical leave</option>
            <option value="cancelled">Cancelled</option>
            <option value="unmarked">Unmarked</option>
          </select>
        </Field>
        <Field label="Room (optional)">
          <input className={inputCls} value={room} onChange={(e) => setRoom(e.target.value)} placeholder="LH-204" />
        </Field>
      </div>

      {status === 'duty' && (
        <Field label="Leave category">
          <select className={selectCls} value={leaveKind} onChange={(e) => setLeaveKind(e.target.value as LeaveKind)}>
            <option value="duty">Duty leave (DL — events, NCC, NSS, competitions)</option>
            <option value="medical">Medical leave (ML — doctor certificate)</option>
          </select>
        </Field>
      )}

      <Field label="Note (optional)">
        <input
          className={inputCls}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g., Makeup lecture before mid-sem"
          maxLength={120}
        />
      </Field>

      <div className="flex items-center justify-between gap-2 pt-1">
        {editingExtra?.entryId ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => {
              dispatch({ type: 'DELETE_EXTRA_CLASS', entryId: editingExtra.entryId! }, 'Extra class removed');
              onClose();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            {editingExtra ? 'Save' : 'Add extra class'}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function SlotActionSheet({
  open,
  onClose,
  item,
  allDayClasses,
}: {
  open: boolean;
  onClose: () => void;
  item: ResolvedDayClass | null;
  allDayClasses: ResolvedDayClass[];
}) {
  const { state } = useStore();
  if (!item || item.kind !== 'scheduled' || !item.slotId) return null;
  const originalSubject = state.subjects[item.originalSubjectId];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Substitute or edit slot"
      subtitle={`${originalSubject?.name ?? 'Class'} · ${formatReadableDate(item.date)}`}
    >
      {open && (
        <SlotActionBody
          key={`${item.key}-${item.subjectId}-${item.note ?? ''}`}
          item={item}
          allDayClasses={allDayClasses}
          onClose={onClose}
        />
      )}
    </Sheet>
  );
}

function SlotActionBody({
  item,
  allDayClasses,
  onClose,
}: {
  item: ResolvedDayClass;
  allDayClasses: ResolvedDayClass[];
  onClose: () => void;
}) {
  const { activeSemester, state, dispatch } = useStore();
  const subjects = Object.values(state.subjects)
    .filter((s) => s.semesterId === activeSemester.id && !s.archived)
    .sort((a, b) => a.name.localeCompare(b.name));

  const [newSubjectId, setNewSubjectId] = useState(item.subjectId);
  const [note, setNote] = useState(item.note ?? '');
  const [leaveKind, setLeaveKind] = useState<LeaveKind>(item.leaveKind ?? 'duty');
  const [swapWithSlotId, setSwapWithSlotId] = useState('');

  const originalSubject = state.subjects[item.originalSubjectId];
  const otherScheduled = allDayClasses.filter((c) => c.kind === 'scheduled' && c.slotId && c.slotId !== item.slotId);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const targetSub = state.subjects[newSubjectId];
    dispatch(
      {
        type: 'SUBSTITUTE_SCHEDULED',
        semesterId: activeSemester.id,
        date: item.date,
        slotId: item.slotId!,
        originalSubjectId: item.originalSubjectId,
        newSubjectId,
        startTime: item.startTime,
        endTime: item.endTime,
        room: item.room,
        units: item.units,
        status: item.status,
        leaveKind: item.status === 'duty' ? leaveKind : undefined,
        note,
      },
      newSubjectId !== item.originalSubjectId
        ? `Substituted with ${targetSub?.name ?? 'subject'}`
        : 'Updated class note',
    );
    onClose();
  };

  const handleSwap = () => {
    const other = otherScheduled.find((c) => c.slotId === swapWithSlotId);
    if (!other || !other.slotId) return;
    dispatch(
      {
        type: 'SWAP_TWO_SLOTS',
        semesterId: activeSemester.id,
        date: item.date,
        slotA: {
          slotId: item.slotId!,
          currentSubjectId: item.subjectId,
          originalSubjectId: item.originalSubjectId,
          startTime: item.startTime,
          endTime: item.endTime,
          room: item.room,
          units: item.units,
          status: item.status,
        },
        slotB: {
          slotId: other.slotId,
          currentSubjectId: other.subjectId,
          originalSubjectId: other.originalSubjectId,
          startTime: other.startTime,
          endTime: other.endTime,
          room: other.room,
          units: other.units,
          status: other.status,
        },
      },
      'Swapped both classes for this day',
    );
    onClose();
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <Field
        label="Subject held in this slot"
        hint={
          item.isSubstituted
            ? `Originally scheduled: ${originalSubject?.name ?? 'Unknown'}`
            : 'Pick another subject if a professor took over this slot.'
        }
      >
        <select className={selectCls} value={newSubjectId} onChange={(e) => setNewSubjectId(e.target.value)}>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code ? `${s.code} · ` : ''}
              {s.name}
              {s.id === item.originalSubjectId ? ' (scheduled)' : ''}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Note (optional)">
        <input
          className={inputCls}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g., Faculty swapped, quiz, lab demo"
          maxLength={120}
        />
      </Field>

      {item.status === 'duty' && (
        <Field label="Leave category">
          <select className={selectCls} value={leaveKind} onChange={(e) => setLeaveKind(e.target.value as LeaveKind)}>
            <option value="duty">Duty leave (DL — events, NCC, NSS, competitions)</option>
            <option value="medical">Medical leave (ML — doctor certificate)</option>
          </select>
        </Field>
      )}

      {otherScheduled.length > 0 && (
        <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Quick swap with another slot today
          </div>
          <div className="flex gap-2">
            <select
              className={`${selectCls} flex-1`}
              value={swapWithSlotId}
              onChange={(e) => setSwapWithSlotId(e.target.value)}
            >
              <option value="">Choose a slot to swap…</option>
              {otherScheduled.map((c) => {
                const s = state.subjects[c.subjectId];
                return (
                  <option key={c.slotId} value={c.slotId}>
                    {c.startTime} · {s?.name ?? 'Class'}
                  </option>
                );
              })}
            </select>
            <Button type="button" variant="secondary" disabled={!swapWithSlotId} onClick={handleSwap}>
              Swap
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        {item.isSubstituted || item.entryId ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              dispatch(
                {
                  type: 'REVERT_SUBSTITUTION',
                  semesterId: activeSemester.id,
                  date: item.date,
                  slotId: item.slotId!,
                },
                'Reset slot to timetable default',
              );
              onClose();
            }}
          >
            Reset slot
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Save
          </Button>
        </div>
      </div>
    </form>
  );
}
