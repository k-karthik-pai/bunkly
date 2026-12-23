import { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { SUBJECT_COLORS } from '../domain/theme';
import type { Subject, SubjectCategory, SubjectColorId } from '../domain/types';
import { Button, Field, inputCls, selectCls, Sheet } from './ui';

export function SubjectFormSheet({
  open,
  onClose,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  editing: Subject | null;
}) {
  const { activeSemester } = useStore();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? 'Edit subject' : 'Add subject'}
      subtitle={editing ? 'Update details, target, or mid-semester baseline' : activeSemester.name}
    >
      {open && <SubjectFormBody key={editing?.id ?? 'new'} editing={editing} onClose={onClose} />}
    </Sheet>
  );
}

function SubjectFormBody({
  editing,
  onClose,
}: {
  editing: Subject | null;
  onClose: () => void;
}) {
  const { activeSemester, state, dispatch } = useStore();
  const existingCount = Object.values(state.subjects).filter((s) => s.semesterId === activeSemester.id).length;

  const [name, setName] = useState(editing?.name ?? '');
  const [code, setCode] = useState(editing?.code ?? '');
  const [category, setCategory] = useState<SubjectCategory>(editing?.category ?? 'lecture');
  const [color, setColor] = useState<SubjectColorId>(
    editing?.color ?? SUBJECT_COLORS[existingCount % SUBJECT_COLORS.length]?.id ?? 'indigo',
  );
  const [instructor, setInstructor] = useState(editing?.instructor ?? '');
  const [defaultRoom, setDefaultRoom] = useState(editing?.defaultRoom ?? '');
  const [defaultUnits, setDefaultUnits] = useState(editing?.defaultUnits ?? 1);
  const [customTarget, setCustomTarget] = useState(
    editing?.targetPercent !== undefined ? String(editing.targetPercent) : '',
  );
  const [initialAttended, setInitialAttended] = useState(editing?.initialAttended ?? 0);
  const [initialHeld, setInitialHeld] = useState(editing?.initialHeld ?? 0);
  const [startDate, setStartDate] = useState(editing?.startDate ?? activeSemester.startDate);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a subject name.');
      return;
    }
    const held = Math.max(0, Math.round(initialHeld));
    const att = Math.max(0, Math.round(initialAttended));
    if (att > held) {
      setError('Initial attended cannot exceed initial held classes.');
      return;
    }
    const parsedTarget = customTarget.trim() === '' ? undefined : Number(customTarget);
    if (parsedTarget !== undefined && (!Number.isFinite(parsedTarget) || parsedTarget < 0 || parsedTarget > 100)) {
      setError('Custom target must be between 0 and 100.');
      return;
    }

    dispatch(
      {
        type: 'UPSERT_SUBJECT',
        subject: {
          id: editing?.id,
          semesterId: editing?.semesterId ?? activeSemester.id,
          name,
          code,
          category,
          color,
          instructor,
          defaultRoom,
          targetPercent: parsedTarget,
          initialAttended: att,
          initialHeld: held,
          startDate,
          defaultUnits,
        },
      },
      editing ? `Updated ${name.trim()}` : `Added ${name.trim()}`,
    );
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2">
          <Field label="Subject name">
            <input
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Data Structures"
              maxLength={60}
              autoFocus
            />
          </Field>
        </div>
        <Field label="Code">
          <input
            className={inputCls}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="CS201"
            maxLength={16}
          />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Type">
          <select
            className={selectCls}
            value={category}
            onChange={(e) => {
              const val = e.target.value as SubjectCategory;
              setCategory(val);
              if (!editing && val === 'lab' && defaultUnits === 1) setDefaultUnits(2);
            }}
          >
            <option value="lecture">Lecture</option>
            <option value="lab">Lab</option>
            <option value="tutorial">Tutorial</option>
            <option value="elective">Elective</option>
          </select>
        </Field>
        <Field label="Default duration / weight" hint="2 for a 2-hr lab slot">
          <input
            type="number"
            min={1}
            max={6}
            className={`${inputCls} tabular-nums`}
            value={defaultUnits}
            onChange={(e) => setDefaultUnits(Math.max(1, Math.min(6, Number(e.target.value) || 1)))}
          />
        </Field>
      </div>

      <Field label="Color tag">
        <div className="flex flex-wrap gap-2">
          {SUBJECT_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-label={c.label}
              aria-pressed={color === c.id}
              onClick={() => setColor(c.id)}
              className={`h-8 w-8 rounded-full cursor-pointer transition-transform flex items-center justify-center ${
                color === c.id ? 'ring-2 ring-offset-2 ring-[var(--text)] scale-105' : 'hover:scale-105'
              }`}
              style={{ backgroundColor: c.swatch }}
            />
          ))}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Room (optional)">
          <input
            className={inputCls}
            value={defaultRoom}
            onChange={(e) => setDefaultRoom(e.target.value)}
            placeholder="LH-204"
            maxLength={32}
          />
        </Field>
        <Field label="Instructor (optional)">
          <input
            className={inputCls}
            value={instructor}
            onChange={(e) => setInstructor(e.target.value)}
            placeholder="Dr. Nair"
            maxLength={48}
          />
        </Field>
      </div>

      <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3.5 space-y-3">
        <div>
          <p className="text-xs font-semibold text-[var(--text)]">Target & mid-semester baseline</p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Starting mid-semester? Enter classes already attended and held before using Bunkline.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <Field label={`Target % (def ${activeSemester.defaultTargetPercent})`}>
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              className={`${inputCls} tabular-nums`}
              value={customTarget}
              onChange={(e) => setCustomTarget(e.target.value)}
              placeholder={`${activeSemester.defaultTargetPercent}`}
            />
          </Field>
          <Field label="Init attended">
            <input
              type="number"
              min={0}
              className={`${inputCls} tabular-nums`}
              value={initialAttended}
              onChange={(e) => setInitialAttended(Math.max(0, Number(e.target.value) || 0))}
            />
          </Field>
          <Field label="Init held">
            <input
              type="number"
              min={0}
              className={`${inputCls} tabular-nums`}
              value={initialHeld}
              onChange={(e) => setInitialHeld(Math.max(0, Number(e.target.value) || 0))}
            />
          </Field>
        </div>
        <Field label="Tracking start date">
          <input
            type="date"
            className={inputCls}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </Field>
      </div>

      {error && <p className="text-xs font-medium text-[var(--below)]">{error}</p>}

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary">
          {editing ? 'Save changes' : 'Add subject'}
        </Button>
      </div>
    </form>
  );
}
