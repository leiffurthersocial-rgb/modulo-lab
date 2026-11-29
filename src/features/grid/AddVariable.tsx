import { Plus } from 'lucide-react';
import { useState } from 'react';
import { newVariable } from '@/model/defaults';
import { addVariable } from '@/model/ops';
import type { VariableType } from '@/model/types';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Button, Input, Label, Segmented } from '@/ui/controls';
import { TYPE_LABEL, TypeIcon } from '@/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/overlays';

const TYPES: VariableType[] = ['number', 'category', 'text', 'date'];

export function AddVariable({ onCreated }: { onCreated: (id: string) => void }) {
  const open = useUi((s) => s.addVarOpen);
  const setOpen = useUi((s) => s.setAddVarOpen);
  const commit = useApp((s) => s.commit);
  const [name, setName] = useState('');
  const [type, setType] = useState<VariableType>('number');
  const [unit, setUnit] = useState('');

  const submit = () => {
    const n = name.trim();
    if (!n) return;
    const v = newVariable(n, type, type === 'number' ? unit.trim() || undefined : undefined);
    commit((s) => addVariable(s, v));
    setName('');
    setUnit('');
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
        className="w-72"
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
            <Button type="submit" variant="primary" size="sm" disabled={!name.trim()}>
              Add variable
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
