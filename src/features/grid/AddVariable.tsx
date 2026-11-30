import { PenLine, Plus, SquareFunction } from 'lucide-react';
import { useState } from 'react';
import { newVariable } from '@/model/defaults';
import { addVariable } from '@/model/ops';
import type { VariableType } from '@/model/types';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Button, Input, Label, Segmented } from '@/ui/controls';
import { TYPE_LABEL, TypeIcon } from '@/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/overlays';
import { compile } from '@/model/formula';
import { FormulaField } from './FormulaField';
import { addTrialGroup, SUMMARY_LABEL, type TrialSummary } from '@/model/trials';

const TYPES: VariableType[] = ['number', 'category', 'text', 'date'];

export function AddVariable({ onCreated }: { onCreated: (id: string) => void }) {
  const open = useUi((s) => s.addVarOpen);
  const setOpen = useUi((s) => s.setAddVarOpen);
  const commit = useApp((s) => s.commit);
  const [name, setName] = useState('');
  const [type, setType] = useState<VariableType>('number');
  const [unit, setUnit] = useState('');
  const [mode, setMode] = useState<'entered' | 'calculated'>('entered');
  const [formula, setFormula] = useState('');
  const [trials, setTrials] = useState(1);
  const [summary, setSummary] = useState<TrialSummary>('mean');
  const study = useApp((s) => s.study);
  const formulaOk = mode === 'entered' || (!!study && compile(formula, study.variables).ok);

  const submit = () => {
    const n = name.trim();
    if (!n || !formulaOk) return;
    const t: VariableType = mode === 'calculated' && type !== 'category' ? 'number' : type;
    if (mode === 'entered' && t === 'number' && trials > 1) {
      // Several attempts per subject: T1…Tn columns + a summary column (mean / best / …)
      let firstTrial = '';
      commit((s) => {
        const g = addTrialGroup(s, {
          name: n,
          unit: unit.trim() || undefined,
          count: trials,
          summary,
        });
        firstTrial = g.trialIds[0];
        return g.study;
      });
      setName('');
      setUnit('');
      setTrials(1);
      setOpen(false);
      onCreated(firstTrial);
      return;
    }
    const v = newVariable(n, t, t === 'number' ? unit.trim() || undefined : undefined);
    if (mode === 'calculated') v.formula = formula.trim();
    commit((s) => addVariable(s, v));
    setName('');
    setUnit('');
    setFormula('');
    setMode('entered');
    setOpen(false);
    onCreated(v.id);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Add variable"
          title="Add variable"
          className="flex h-full w-full items-center justify-center text-fg-3 hover:bg-muted hover:text-fg"
        >
          <Plus size={15} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={mode === 'calculated' ? 'w-[340px]' : 'w-72'}
        onCloseAutoFocus={(e) => e.preventDefault()}
        // Programmatic focus moves (e.g. a closing dialog restoring focus) must not dismiss the form
        onFocusOutside={(e) => e.preventDefault()}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="space-y-3"
        >
          <div>
            <Label htmlFor="var-name">Variable name</Label>
            <Input
              id="var-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Bodyweight"
              autoComplete="off"
            />
          </div>
          {mode === 'calculated' && study && (
            <FormulaField
              study={study}
              value={formula}
              onChange={setFormula}
              resultType={type}
              onResultType={setType}
            />
          )}
          {mode === 'entered' && (
            <div>
              <Label>Type</Label>
              <Segmented
                ariaLabel="Variable type"
                value={type}
                onChange={setType}
                className="w-full [&>button]:flex-1"
                options={TYPES.map((t) => ({
                  value: t,
                  label: (
                    <>
                      <TypeIcon type={t} size={12} />
                      {TYPE_LABEL[t]}
                    </>
                  ),
                }))}
              />
            </div>
          )}
          {type === 'number' && (
            <div>
              <Label htmlFor="var-unit">Unit (optional)</Label>
              <Input
                id="var-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="e.g. kg"
                autoComplete="off"
              />
            </div>
          )}
          {mode === 'entered' && type === 'number' && (
            <div className="space-y-2 rounded border border-line bg-surface p-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="var-trials" className="text-xs text-fg-2">
                  Trials per subject
                </label>
                <span className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Fewer trials"
                    onClick={() => setTrials((t) => Math.max(1, t - 1))}
                  >
                    −
                  </Button>
                  <input
                    id="var-trials"
                    type="number"
                    min={1}
                    max={20}
                    inputMode="numeric"
                    value={trials}
                    onChange={(e) =>
                      setTrials(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                    }
                    className="h-7 w-12 rounded border border-line bg-bg text-center text-sm tnum outline-none focus:border-accent touch:h-9"
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="More trials"
                    onClick={() => setTrials((t) => Math.min(20, t + 1))}
                  >
                    +
                  </Button>
                </span>
              </div>
              {trials > 1 && (
                <>
                  <label className="flex items-center justify-between gap-2 text-xs text-fg-2">
                    Summary
                    <select
                      aria-label="Trial summary"
                      value={summary}
                      onChange={(e) => setSummary(e.target.value as TrialSummary)}
                      className="h-7 rounded border border-line bg-bg px-1.5 text-sm text-fg touch:h-9"
                    >
                      {(Object.keys(SUMMARY_LABEL) as TrialSummary[]).map((k) => (
                        <option key={k} value={k}>
                          {SUMMARY_LABEL[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-2xs leading-relaxed text-fg-3">
                    Creates {name.trim() || 'Name'} T1–T{trials} and a “{name.trim() || 'Name'}”
                    summary used in charts and stats. Subjects can skip trials; you can add more
                    later.
                  </p>
                </>
              )}
            </div>
          )}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => {
                const m = mode === 'entered' ? 'calculated' : 'entered';
                setMode(m);
                if (m === 'calculated' && type !== 'category') setType('number');
              }}
              className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs text-fg-2 hover:bg-muted hover:text-fg touch:py-2"
              aria-pressed={mode === 'calculated'}
            >
              {mode === 'entered' ? (
                <>
                  <SquareFunction size={12} /> Calculated column…
                </>
              ) : (
                <>
                  <PenLine size={12} /> Entered values instead
                </>
              )}
            </button>
            <Button type="submit" variant="primary" size="sm" disabled={!name.trim() || !formulaOk}>
              {mode === 'calculated'
                ? 'Add calculated column'
                : trials > 1 && type === 'number'
                  ? `Add ${trials} trials`
                  : 'Add variable'}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
