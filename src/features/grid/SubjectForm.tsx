import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { nextSubjectLabel } from '@/model/ids';
import { appendSubjects, setCellsRaw } from '@/model/ops';
import { SUBJECT_COLUMN, type Variable } from '@/model/types';
import { displayValue, parseDate, parseInput } from '@/model/values';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Button, Input, Label } from '@/ui/controls';
import { TypeIcon } from '@/ui/icons';
import { Modal } from '@/ui/overlays';

/** One subject as a form: comfortable on iPad (decimal keypad, tap-to-pick categories, date picker). */
export function SubjectForm() {
  const form = useUi((s) => s.subjectForm);
  const setForm = useUi((s) => s.setSubjectForm);
  const study = useApp((s) => s.study);
  const commit = useApp((s) => s.commit);
  const showToast = useApp((s) => s.showToast);
  const [label, setLabel] = useState('');
  const [vals, setVals] = useState<Record<string, string>>({});
  const firstRef = useRef<HTMLInputElement>(null);

  const editing =
    form?.mode === 'edit' ? (study?.subjects.find((s) => s.id === form.id) ?? null) : null;
  const fields = useMemo(
    () =>
      (study?.variables ?? []).filter((v) => (!v.hidden || v.trialOf) && v.formula === undefined),
    [study?.variables],
  );
  const calculated = (study?.variables ?? []).filter((v) => v.formula !== undefined && !v.hidden);
  const levels = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const v of fields)
      if (v.type === 'category')
        m.set(
          v.id,
          [
            ...new Set(
              (study?.subjects ?? [])
                .map((s) => s.values[v.id])
                .filter((x): x is string => typeof x === 'string'),
            ),
          ].sort(new Intl.Collator(undefined, { numeric: true }).compare),
        );
    return m;
  }, [fields, study?.subjects]);

  // (Re)load when the form opens or switches subject
  const key = form ? (form.mode === 'edit' ? form.id : 'new') : null;
  useEffect(() => {
    if (!form || !study) return;
    if (editing) {
      setLabel(editing.label);
      setVals(Object.fromEntries(fields.map((v) => [v.id, displayValue(editing.values[v.id])])));
    } else {
      setLabel(nextSubjectLabel(study.subjects));
      setVals({});
    }
    setTimeout(() => firstRef.current?.focus(), 30);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!form || !study) return null;
  const idx = editing ? study.subjects.findIndex((s) => s.id === editing.id) : -1;

  const save = (another: boolean) => {
    if (editing) {
      commit((s) =>
        setCellsRaw(s, [
          { subjectId: editing.id, col: SUBJECT_COLUMN, raw: label },
          ...fields.map((v) => ({ subjectId: editing.id, col: v.id, raw: vals[v.id] ?? '' })),
        ]),
      );
      showToast({ message: `Saved ${label || editing.label}` });
      if (!another) setForm(null);
      else {
        const next = study.subjects[idx + 1];
        setForm(next ? { mode: 'edit', id: next.id } : { mode: 'new' });
      }
      return;
    }
    const rec: Record<string, string> = { [SUBJECT_COLUMN]: label };
    for (const v of fields) if ((vals[v.id] ?? '').trim()) rec[v.id] = vals[v.id];
    commit((s) => appendSubjects(s, [rec]).study);
    useApp.getState().bumpView();
    showToast({ message: `Added ${label}` });
    if (another) {
      const after = useApp.getState().study!;
      setLabel(nextSubjectLabel(after.subjects));
      setVals({});
      setTimeout(() => firstRef.current?.focus(), 30);
    } else setForm(null);
  };

  const hint = (v: Variable): string | null => {
    const raw = (vals[v.id] ?? '').trim();
    if (!raw) return null;
    const parsed = parseInput(raw, v.type);
    if (v.type === 'number' && typeof parsed !== 'number')
      return 'Not a number: it will be kept but flagged';
    if (v.type === 'date' && typeof parsed === 'string' && !parseDate(raw))
      return 'Not a date: it will be kept but flagged';
    return null;
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && setForm(null)}
      title={editing ? `Edit ${editing.label}` : 'Add subject'}
      description={
        editing
          ? `Subject ${idx + 1} of ${study.subjects.length}`
          : 'Empty fields are saved as missing.'
      }
      width={520}
      footer={
        <>
          {editing && (
            <span className="mr-auto flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                aria-label="Previous subject"
                icon={<ChevronLeft size={14} />}
                disabled={idx <= 0}
                onClick={() => setForm({ mode: 'edit', id: study.subjects[idx - 1].id })}
              />
              <Button
                size="sm"
                variant="ghost"
                aria-label="Next subject"
                icon={<ChevronRight size={14} />}
                disabled={idx >= study.subjects.length - 1}
                onClick={() => setForm({ mode: 'edit', id: study.subjects[idx + 1].id })}
              />
            </span>
          )}
          <Button variant="ghost" onClick={() => setForm(null)}>
            Cancel
          </Button>
          <Button onClick={() => save(true)} data-testid="form-save-next">
            {editing ? 'Save & next' : 'Save & add another'}
          </Button>
          <Button variant="primary" onClick={() => save(false)} data-testid="form-save">
            Save
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(!editing);
        }}
        className="space-y-3"
        data-testid="subject-form"
      >
        <div>
          <Label htmlFor="sf-label">Subject ID</Label>
          <Input
            id="sf-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
          />
        </div>
        {fields.map((v, i) => {
          // Trial columns render once per group as a compact row of inputs
          if (v.trialOf) {
            if (fields.findIndex((f) => f.trialOf === v.trialOf) !== i) return null;
            const group = study.variables.find((g) => g.id === v.trialOf);
            const trials = fields.filter((f) => f.trialOf === v.trialOf);
            const filled = trials.filter((t) => (vals[t.id] ?? '').trim()).length;
            return (
              <fieldset
                key={`grp-${v.trialOf}`}
                className="rounded border border-line p-2.5"
                data-testid={`sf-trials-${group?.name}`}
              >
                <legend className="px-1 text-xs font-medium text-fg-2">
                  {group?.name ?? 'Trials'}
                  {group?.unit ? ` (${group.unit})` : ''} · {filled}/{trials.length} trials
                </legend>
                {group?.method && (
                  <p className="mb-2 line-clamp-3 text-2xs text-fg-3">{group.method}</p>
                )}
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                  {trials.map((t) => (
                    <label key={t.id} className="block">
                      <span className="mb-0.5 block text-center text-2xs text-fg-3">
                        T{t.trialIndex}
                      </span>
                      <input
                        aria-label={t.name}
                        inputMode="decimal"
                        enterKeyHint="next"
                        autoComplete="off"
                        value={vals[t.id] ?? ''}
                        onChange={(e) => setVals((x) => ({ ...x, [t.id]: e.target.value }))}
                        className="h-8 w-full rounded border border-line bg-bg px-1 text-center text-sm tnum outline-none focus:border-accent touch:h-10"
                      />
                    </label>
                  ))}
                </div>
                <p className="mt-1.5 text-2xs text-fg-3">
                  Leave trials empty if they weren’t done. Add more trials from the column menu.
                </p>
              </fieldset>
            );
          }
          const h = hint(v);
          const lv = levels.get(v.id) ?? [];
          return (
            <div key={v.id}>
              <Label htmlFor={`sf-${v.id}`}>
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-fg-3">
                    <TypeIcon type={v.type} size={11} />
                  </span>
                  {v.name}
                </span>
              </Label>
              {v.method && (
                <p className="-mt-0.5 mb-1 line-clamp-2 text-2xs text-fg-3">{v.method}</p>
              )}
              <div className="relative">
                <Input
                  ref={i === 0 ? firstRef : undefined}
                  id={`sf-${v.id}`}
                  type={v.type === 'date' ? 'date' : 'text'}
                  inputMode={v.type === 'number' ? 'decimal' : undefined}
                  enterKeyHint={i === fields.length - 1 ? 'done' : 'next'}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  list={v.type === 'category' ? `sf-list-${v.id}` : undefined}
                  value={
                    v.type === 'date'
                      ? (parseDate(vals[v.id] ?? '') ?? vals[v.id] ?? '')
                      : (vals[v.id] ?? '')
                  }
                  onChange={(e) => setVals((x) => ({ ...x, [v.id]: e.target.value }))}
                  className={v.unit ? 'pr-12 tnum' : v.type === 'number' ? 'tnum' : undefined}
                  aria-invalid={!!h || undefined}
                />
                {v.unit && (
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-fg-3">
                    {v.unit}
                  </span>
                )}
              </div>
              {v.type === 'category' && lv.length > 0 && (
                <>
                  <datalist id={`sf-list-${v.id}`}>
                    {lv.map((l) => (
                      <option key={l} value={l} />
                    ))}
                  </datalist>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {lv.slice(0, 12).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setVals((x) => ({ ...x, [v.id]: l }))}
                        aria-pressed={vals[v.id] === l}
                        className={
                          'h-6 rounded border px-2 text-xs touch:h-8 ' +
                          (vals[v.id] === l
                            ? 'border-accent bg-accent-soft/50 text-fg'
                            : 'border-line text-fg-2 hover:border-line-strong')
                        }
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {h && <p className="mt-1 text-2xs text-warn">{h}</p>}
            </div>
          );
        })}
        {calculated.length > 0 && (
          <p className="text-2xs text-fg-3">
            Calculated after saving: {calculated.map((v) => v.name).join(', ')}.
          </p>
        )}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
