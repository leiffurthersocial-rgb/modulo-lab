import clsx from 'clsx';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Eye,
  EyeOff,
  Filter,
  ListPlus,
  NotebookPen,
  Pencil,
  Shapes,
  Snowflake,
  SquareFunction,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { deleteVariable, moveVariable, updateVariable } from '@/model/ops';
import { SUBJECT_COLUMN, type VariableType } from '@/model/types';
import { compile, formulaErrors } from '@/model/formula';
import {
  deleteTrialGroup,
  makeTrials,
  setTrialCount,
  setTrialsHidden,
  setTrialSummary,
  SUMMARY_LABEL,
  SUMMARY_SHORT,
  type TrialSummary,
} from '@/model/trials';
import { useApp } from '@/store/useApp';
import { FormulaField } from './FormulaField';
import { useCoarsePointer } from '@/ui/device';
import { Button, Input, Label } from '@/ui/controls';
import { TYPE_LABEL, TypeIcon } from '@/ui/icons';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
  Popover,
  PopoverAnchor,
  PopoverContent,
} from '@/ui/overlays';
import type { GridColumn } from './view';

const FILTER_HINT: Record<GridColumn['type'], string> = {
  number: '>80, <=100, 80..100, empty',
  date: '>2026-03-01, 2026-03-01..2026-03-31',
  category: 'A   or   A, B   or   !A',
  text: 'contains…   or   !excluded',
  subject: 'contains…',
};

export function ColumnHeader({
  col,
  varIndex,
  varCount,
  onResizeStart,
  onDragStart,
  onDrop,
}: {
  col: GridColumn;
  varIndex: number;
  varCount: number;
  onResizeStart: (e: React.PointerEvent) => void;
  onDragStart: () => void;
  onDrop: () => void;
}) {
  const commit = useApp((s) => s.commit);
  const sort = useApp((s) => s.sort);
  const setSort = useApp((s) => s.setSort);
  const filter = useApp((s) => s.filters[col.id] ?? '');
  const setFilter = useApp((s) => s.setFilter);
  const showToast = useApp((s) => s.showToast);
  const undo = useApp((s) => s.undo);
  const [pop, setPop] = useState<null | 'edit' | 'filter' | 'formula'>(null);
  const [formula, setFormula] = useState('');
  const [fType, setFType] = useState<VariableType>('number');
  const study = useApp((s) => s.study);
  const formulaError = useApp((s) =>
    col.variable?.formula !== undefined && s.study ? formulaErrors(s.study).get(col.id) : undefined,
  );
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [method, setMethod] = useState('');
  const [q, setQ] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const coarse = useCoarsePointer();

  const v = col.variable;
  const isSummary = !!v?.trialSummary;
  const groupId = v?.trialSummary ? v.id : v?.trialOf;
  const trialCount = useApp((s) =>
    groupId && s.study ? s.study.variables.filter((x) => x.trialOf === groupId).length : 0,
  );
  const trialsHidden = useApp((s) =>
    isSummary && s.study ? s.study.variables.some((x) => x.trialOf === v!.id && x.hidden) : false,
  );
  const canMakeTrials = !!v && v.type === 'number' && v.formula === undefined && trialCount === 0;
  const isSubject = col.id === SUBJECT_COLUMN;
  const sorted = sort?.col === col.id ? sort.dir : null;

  // Trial columns (T1…Tn) edit their measurement (the summary): name, unit and method
  const editTarget = useApp((s) =>
    v?.trialOf && s.study ? (s.study.variables.find((x) => x.id === v.trialOf) ?? v) : v,
  );
  const openEdit = () => {
    if (!editTarget) return;
    setName(editTarget.name);
    setUnit(editTarget.unit ?? '');
    setMethod(editTarget.method ?? '');
    setPop('edit');
  };
  const openFormula = () => {
    if (!v) return;
    setFormula(v.formula ?? '');
    setFType(v.type);
    setPop('formula');
  };
  const openFilter = () => {
    setQ(filter);
    setPop('filter');
  };

  return (
    <Popover open={pop !== null} onOpenChange={(o) => !o && setPop(null)}>
      <PopoverAnchor asChild>
        <div
          role="columnheader"
          aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
          className={clsx(
            'group relative flex h-full min-w-0 items-stretch border-b border-r border-line bg-surface',
            isSubject && 'sticky left-12 z-20',
            dragOver && 'shadow-[inset_2px_0_0_var(--accent)]',
          )}
          // HTML5 drag-to-reorder only with a mouse; on iPad it hijacks taps (use Move left/right)
          draggable={!isSubject && !coarse}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', col.id);
            onDragStart();
          }}
          onDragOver={(e) => {
            if (isSubject) return;
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            onDrop();
          }}
        >
          <Menu modal={false}>
            <MenuTrigger asChild>
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-1.5 px-2.5 text-left text-xs font-medium text-fg-2 outline-none hover:bg-muted hover:text-fg focus-visible:bg-muted data-[state=open]:bg-muted data-[state=open]:text-fg"
                onDoubleClick={openEdit}
                title={
                  v
                    ? `${v.name}${v.unit ? ` (${v.unit})` : ''} · ${v.formula !== undefined ? `= ${v.formula}` : TYPE_LABEL[v.type]}${editTarget?.method ? `\n\nMethod: ${editTarget.method}` : ''}`
                    : 'Subject ID'
                }
              >
                <span
                  className={clsx(
                    'shrink-0',
                    formulaError
                      ? 'text-danger'
                      : v?.formula !== undefined
                        ? 'text-accent'
                        : 'text-fg-3',
                  )}
                  title={v?.formula !== undefined ? (formulaError ?? `= ${v.formula}`) : undefined}
                >
                  {v?.formula !== undefined ? (
                    <SquareFunction size={12} aria-label="Calculated column" />
                  ) : (
                    <TypeIcon type={col.type} size={12} />
                  )}
                </span>
                {v?.trialOf ? (
                  <span className="flex min-w-0 items-baseline gap-1">
                    <span className="text-fg">T{v.trialIndex}</span>
                    <span className="truncate font-normal text-fg-3">
                      {v.name.replace(/ T\d+$/, '')}
                    </span>
                  </span>
                ) : (
                  <span className="truncate text-fg">{v ? v.name : 'Subject'}</span>
                )}
                {v?.trialSummary && (
                  <span className="shrink-0 rounded bg-accent-soft px-1 text-2xs font-normal text-accent">
                    {SUMMARY_SHORT[v.trialSummary]}
                  </span>
                )}
                {v?.unit && !v.trialOf && (
                  <span className="shrink-0 font-normal text-fg-3">{v.unit}</span>
                )}
                <span className="ml-auto flex shrink-0 items-center gap-0.5 text-fg-3">
                  {editTarget?.method && (
                    <NotebookPen
                      size={11}
                      className="text-fg-3"
                      aria-label="Has a method description"
                    />
                  )}
                  {filter && <Filter size={11} className="text-accent" aria-label="Filtered" />}
                  {sorted === 'asc' && (
                    <ArrowUp size={12} className="text-accent" aria-label="Sorted ascending" />
                  )}
                  {sorted === 'desc' && (
                    <ArrowDown size={12} className="text-accent" aria-label="Sorted descending" />
                  )}
                  <ChevronDown
                    size={12}
                    className="opacity-0 transition-opacity group-hover:opacity-100 hoverless:opacity-100"
                  />
                </span>
              </button>
            </MenuTrigger>
            <MenuContent align="start" onCloseAutoFocus={(e) => pop && e.preventDefault()}>
              {v && (
                <MenuItem icon={<Pencil size={13} />} onSelect={openEdit}>
                  Name, unit & method…
                </MenuItem>
              )}
              {v && trialCount > 0 && (
                <>
                  <MenuLabel>
                    {isSummary
                      ? `${trialCount} trials · ${SUMMARY_SHORT[v.trialSummary!]}`
                      : `Trial ${v.trialIndex} of ${trialCount}`}
                  </MenuLabel>
                  <MenuItem
                    icon={<ListPlus size={13} />}
                    onSelect={() => commit((s) => setTrialCount(s, groupId!, trialCount + 1))}
                  >
                    Add a trial (T{trialCount + 1})
                  </MenuItem>
                  {isSummary && (
                    <>
                      <MenuSub>
                        <MenuSubTrigger icon={<SquareFunction size={13} />}>Summary</MenuSubTrigger>
                        <MenuSubContent>
                          <MenuRadioGroup
                            value={v.trialSummary}
                            onValueChange={(k) =>
                              commit((s) => setTrialSummary(s, v.id, k as TrialSummary))
                            }
                          >
                            {(Object.keys(SUMMARY_LABEL) as TrialSummary[]).map((k) => (
                              <MenuRadioItem key={k} value={k}>
                                {SUMMARY_LABEL[k]}
                              </MenuRadioItem>
                            ))}
                          </MenuRadioGroup>
                        </MenuSubContent>
                      </MenuSub>
                      <MenuItem
                        icon={trialsHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                        onSelect={() => commit((s) => setTrialsHidden(s, v.id, !trialsHidden))}
                      >
                        {trialsHidden ? 'Show trial columns' : 'Hide trial columns'}
                      </MenuItem>
                    </>
                  )}
                  {!isSummary && (
                    <MenuItem
                      icon={<Trash2 size={13} />}
                      disabled={trialCount <= 1}
                      onSelect={() => {
                        commit((s) => deleteVariable(s, v.id));
                        showToast({
                          message: `Deleted trial ${v.trialIndex}; later trials renumbered`,
                          action: { label: 'Undo', run: undo },
                        });
                      }}
                    >
                      Delete this trial
                    </MenuItem>
                  )}
                </>
              )}
              {v && canMakeTrials && (
                <MenuSub>
                  <MenuSubTrigger icon={<ListPlus size={13} />}>
                    Make multiple trials
                  </MenuSubTrigger>
                  <MenuSubContent>
                    <MenuLabel>Current values become T1</MenuLabel>
                    {[2, 3, 4, 5, 7, 10].map((n) => (
                      <MenuItem
                        key={n}
                        onSelect={() => {
                          commit((s) => makeTrials(s, v.id, n, 'mean'));
                          showToast({
                            message: `“${v.name}” now has ${n} trials (summary: mean)`,
                            action: { label: 'Undo', run: undo },
                          });
                        }}
                      >
                        {n} trials
                      </MenuItem>
                    ))}
                  </MenuSubContent>
                </MenuSub>
              )}
              {v && v.formula !== undefined && !isSummary && (
                <>
                  <MenuItem icon={<SquareFunction size={13} />} onSelect={openFormula}>
                    Edit formula…
                  </MenuItem>
                  <MenuItem
                    icon={<Snowflake size={13} />}
                    onSelect={() => {
                      commit((s) => updateVariable(s, v.id, { formula: '' }));
                      showToast({
                        message: `“${v.name}” is now plain values`,
                        action: { label: 'Undo', run: undo },
                      });
                    }}
                  >
                    Convert to plain values
                  </MenuItem>
                </>
              )}
              {v && v.formula === undefined && trialCount === 0 && (
                <MenuSub>
                  <MenuSubTrigger icon={<Shapes size={13} />}>Type</MenuSubTrigger>
                  <MenuSubContent>
                    <MenuRadioGroup
                      value={v.type}
                      onValueChange={(t) =>
                        commit((s) => updateVariable(s, v.id, { type: t as VariableType }))
                      }
                    >
                      {(['number', 'category', 'text', 'date'] as VariableType[]).map((t) => (
                        <MenuRadioItem key={t} value={t}>
                          {TYPE_LABEL[t]}
                        </MenuRadioItem>
                      ))}
                    </MenuRadioGroup>
                  </MenuSubContent>
                </MenuSub>
              )}
              {v && <MenuSeparator />}
              <MenuItem
                icon={<ArrowUp size={13} />}
                onSelect={() => setSort({ col: col.id, dir: 'asc' })}
              >
                Sort ascending
              </MenuItem>
              <MenuItem
                icon={<ArrowDown size={13} />}
                onSelect={() => setSort({ col: col.id, dir: 'desc' })}
              >
                Sort descending
              </MenuItem>
              {sorted && (
                <MenuItem onSelect={() => setSort(null)} className="pl-8">
                  Clear sort
                </MenuItem>
              )}
              <MenuItem icon={<Filter size={13} />} onSelect={openFilter}>
                {filter ? 'Edit filter…' : 'Filter…'}
              </MenuItem>
              {filter && (
                <MenuItem className="pl-8" onSelect={() => setFilter(col.id, '')}>
                  Clear filter
                </MenuItem>
              )}
              {v && (
                <>
                  <MenuSeparator />
                  <MenuItem
                    icon={<ArrowLeft size={13} />}
                    disabled={varIndex === 0}
                    onSelect={() => commit((s) => moveVariable(s, v.id, varIndex - 1))}
                  >
                    Move left
                  </MenuItem>
                  <MenuItem
                    icon={<ArrowRight size={13} />}
                    disabled={varIndex === varCount - 1}
                    onSelect={() => commit((s) => moveVariable(s, v.id, varIndex + 1))}
                  >
                    Move right
                  </MenuItem>
                  <MenuItem
                    icon={<EyeOff size={13} />}
                    onSelect={() => commit((s) => updateVariable(s, v.id, { hidden: true }))}
                  >
                    Hide
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem
                    danger
                    icon={<Trash2 size={13} />}
                    onSelect={() => {
                      commit((s) =>
                        isSummary ? deleteTrialGroup(s, v.id) : deleteVariable(s, v.id),
                      );
                      showToast({
                        message: isSummary
                          ? `Deleted “${v.name}” and its ${trialCount} trials`
                          : `Deleted “${v.name}”`,
                        action: { label: 'Undo', run: undo },
                      });
                    }}
                  >
                    {isSummary ? 'Delete with all trials' : 'Delete variable'}
                  </MenuItem>
                </>
              )}
            </MenuContent>
          </Menu>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize column"
            onPointerDown={onResizeStart}
            className="absolute -right-1 top-0 z-10 h-full w-2 cursor-col-resize touch-none hover:bg-[var(--sel)] touch:-right-2 touch:w-4"
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className={pop === 'formula' ? 'w-[360px]' : pop === 'edit' ? 'w-80' : 'w-72'}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        {pop === 'edit' && v && editTarget && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim())
                commit((s) =>
                  updateVariable(s, editTarget.id, {
                    name: name.trim(),
                    unit: unit.trim(),
                    method: method.trim(),
                  }),
                );
              setPop(null);
            }}
          >
            {v.trialOf && (
              <p className="text-2xs text-fg-3">
                Editing the whole measurement “{editTarget.name}” (all its trials).
              </p>
            )}
            <div>
              <Label htmlFor={`n-${v.id}`}>Name</Label>
              <Input
                id={`n-${v.id}`}
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor={`u-${v.id}`}>Unit</Label>
              <Input
                id={`u-${v.id}`}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="none"
              />
            </div>
            <div>
              <Label htmlFor={`m-${v.id}`}>Method</Label>
              <textarea
                id={`m-${v.id}`}
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                rows={4}
                placeholder="How it was measured: protocol, equipment, attempts, conditions. E.g. “Ruler-drop test: 50 cm ruler, catch with the dominant hand, 3 warm-up drops, distance read at the top of the thumb.”"
                className="w-full resize-y rounded border border-line bg-bg px-2.5 py-1.5 text-sm text-fg outline-none placeholder:text-fg-3 hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-[var(--sel)]"
                onKeyDown={(e) => {
                  // Enter saves; Shift+Enter for a new line
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    (e.currentTarget.form as HTMLFormElement).requestSubmit();
                  }
                }}
              />
              <p className="mt-1 text-2xs text-fg-3">
                Shown in the report’s “Measurement methods” section. Shift+Enter for a new line.
              </p>
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm">
                Save
              </Button>
            </div>
          </form>
        )}
        {pop === 'formula' && v && study && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              commit((s) => updateVariable(s, v.id, { formula: formula.trim(), type: fType }));
              setPop(null);
            }}
          >
            <FormulaField
              study={study}
              value={formula}
              onChange={setFormula}
              resultType={fType}
              onResultType={setFType}
              excludeId={v.id}
              autoFocus
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!compile(formula, study.variables).ok}
              >
                Save formula
              </Button>
            </div>
          </form>
        )}
        {pop === 'filter' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFilter(col.id, q);
              setPop(null);
            }}
          >
            <Label htmlFor={`f-${col.id}`}>Filter {v ? v.name : 'Subject'}</Label>
            <Input
              id={`f-${col.id}`}
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={FILTER_HINT[col.type]}
            />
            <p className="mt-1.5 text-2xs text-fg-3">{FILTER_HINT[col.type]}</p>
            <div className="mt-3 flex justify-end gap-2">
              {filter && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFilter(col.id, '');
                    setPop(null);
                  }}
                >
                  Clear
                </Button>
              )}
              <Button type="submit" variant="primary" size="sm">
                Apply
              </Button>
            </div>
          </form>
        )}
      </PopoverContent>
    </Popover>
  );
}
