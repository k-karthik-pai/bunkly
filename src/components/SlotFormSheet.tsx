import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { MONDAY_FIRST_DAYS, WEEKDAY_LONG } from '../domain/dates';
import type { DayOfWeek, TimetableSlot } from '../domain/types';
import { Button, Field, inputCls, selectCls, Sheet } from './ui';

export function SlotFormSheet({
  open,
  onClose,
  defaultDay,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  defaultDay: DayOfWeek;
  editing: TimetableSlot | null;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? 'Edit timetable slot' : 'Add timetable slot'}
      subtitle={WEEKDAY_LONG[editing?.dayOfWeek ?? defaultDay]}
    >
      {open && (
        <SlotFormBody
          key={editing?.id ?? `new-${defaultDay}`}
          defaultDay={defaultDay}
          editing={editing}
          onClose={onClose}
        />
      )}
    </Sheet>
  );
}

function SlotFormBody({
  defaultDay,
  editing,
  onClose,
}: {
  defaultDay: DayOfWeek;
  editing: TimetableSlot | null;
  onClose: () => void;
}) {
  const { activeSemester, state, dispatch } = useStore();
  const subjects = Object.values(state.subjects)
    .filter((s) => s.semesterId === activeSemester.id && !s.archived)
    .sort((a, b) => a.name.localeCompare(b.name));

  const first = subjects[0];
  const [subjectId, setSubjectId] = useState(editing?.subjectId ?? first?.id ?? '');
  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeek>(editing?.dayOfWeek ?? defaultDay);
  const [startTime, setStartTime] = useState(editing?.startTime ?? '09:00');
  const [endTime, setEndTime] = useState(editing?.endTime ?? '10:00');
  const [room, setRoom] = useState(editing?.room ?? first?.defaultRoom ?? '');
  const [units, setUnits] = useState(editing?.units ?? first?.defaultUnits ?? 1);
  const [error, setError] = useState('');

  if (subjects.length === 0) {
    return (
      <p className="text-sm text-[var(--text-secondary)]">
        Add subjects first before building your weekly timetable.
      </p>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectId) {
      setError('Pick a subject.');
      return;
    }
    if (endTime <= startTime) {
      setError('End time must be after start time.');
      return;
    }
    const name = state.subjects[subjectId]?.name ?? 'slot';
    dispatch(
      {
        type: 'UPSERT_SLOT',
        slot: {
          id: editing?.id,
          semesterId: activeSemester.id,
          subjectId,
          dayOfWeek,
          startTime,
          endTime,
          room,
          units,
        },
      },
      editing ? `Updated ${name} slot` : `Scheduled ${name}`,
    );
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
            if (s && !editing) {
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

      <Field label="Day of week">
        <select
          className={selectCls}
          value={dayOfWeek}
          onChange={(e) => setDayOfWeek(Number(e.target.value) as DayOfWeek)}
        >
          {MONDAY_FIRST_DAYS.map((d) => (
            <option key={d} value={d}>
              {WEEKDAY_LONG[d]}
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

      <Field label="Room (optional)">
        <input className={inputCls} value={room} onChange={(e) => setRoom(e.target.value)} placeholder="LH-204" />
      </Field>

      {error && <p className="text-xs font-medium text-[var(--below)]">{error}</p>}

      <div className="flex items-center justify-between gap-2 pt-1">
        {editing ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => {
              dispatch({ type: 'DELETE_SLOT', slotId: editing.id }, 'Timetable slot removed');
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
            {editing ? 'Save' : 'Add slot'}
          </Button>
        </div>
      </div>
    </form>
  );
}
