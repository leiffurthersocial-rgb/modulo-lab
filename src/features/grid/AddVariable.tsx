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
  const study = useApp((s) => s.study);
  const formulaOk = mode === 'entered' || (!!study && compile(formula, study.variables).ok);

  const submit = () => {
    const n = name.trim();
    if (!n || !formulaOk) return;
    const t: VariableType = mode === 'calculated' && type !== 'category' ? 'number' : type;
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
          <Segmented<'entered' | 'calculated'>
            ariaLabel="Column kind"
            value={mode}
            onChange={(m) => {
              setMode(m);
              if (m === 'calculated' && type !== 'category') setType('number');
            }}
            className="w-full [&>button]:flex-1"
            options={[
              {
                value: 'entered',
                label: (
                  <>
                    <PenLine size={12} /> Entered
                  </>
                ),
              },
              {
                value: 'calculated',
                label: (
                  <>
                    <SquareFunction size={12} /> Calculated
                  </>
                ),
              },
            ]}
          />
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
          <div className="flex items-center justify-between pt-1">
            <span className="text-2xs text-fg-3">Enter to add</span>
            <Button type="submit" variant="primary" size="sm" disabled={!name.trim() || !formulaOk}>
              {mode === 'calculated' ? 'Add calculated column' : 'Add variable'}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
