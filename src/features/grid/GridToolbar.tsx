import { ArrowDown, ArrowUp, Eye, FilePlus2, Pencil, Users, X } from 'lucide-react';
import { TrialUnitSwitch } from './TrialUnitSwitch';
import { useEffect, useRef, useState } from 'react';
import { renameStudy, updateVariable } from '@/model/ops';
import { SUBJECT_COLUMN } from '@/model/types';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from '@/ui/overlays';

function Chip({
  children,
  onRemove,
  label,
}: {
  children: React.ReactNode;
  onRemove: () => void;
  label: string;
}) {
  return (
    <span className="inline-flex h-6 touch:h-8 items-center gap-1 rounded border border-line bg-surface pl-2 pr-0.5 text-xs text-fg-2">
      {children}
      <button
        type="button"
        onClick={onRemove}
        aria-label={label}
        className="rounded p-0.5 text-fg-3 hover:bg-muted hover:text-fg"
      >
        <X size={12} />
      </button>
    </span>
  );
}

export function StudyTitle() {
  const study = useApp((s) => s.study)!;
  const commit = useApp((s) => s.commit);
  const [name, setName] = useState(study.name);
  useEffect(() => setName(study.name), [study.name]);
  const setRenameOpen = useUi((s) => s.setRenameOpen);
  const cancelled = useRef(false);
  return (
    <span className="flex min-w-0 flex-shrink items-center">
      {/* An invisible copy of the text sizes the input to fit its content exactly */}
      <span className="-ml-1.5 inline-grid min-w-0 max-w-[28rem]">
        <span
          aria-hidden
          className="invisible col-start-1 row-start-1 overflow-hidden whitespace-pre px-1.5 py-0.5 text-md font-semibold"
        >
          {name || ' '}
        </span>
        <input
          aria-label="Study name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            // Esc cancels: the blur that follows must not save the typed name
            if (cancelled.current) {
              cancelled.current = false;
              setName(study.name);
              return;
            }
            commit((s) => renameStudy(s, name));
            if (!name.trim()) setName(study.name);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') {
              if (e.key === 'Escape') cancelled.current = true;
              (e.target as HTMLInputElement).blur();
            }
          }}
          className="col-start-1 row-start-1 w-full min-w-[4ch] truncate rounded bg-transparent px-1.5 py-0.5 text-md font-semibold text-fg outline-none hover:bg-muted focus:bg-muted"
        />
      </span>
      <button
        type="button"
        onClick={() => setRenameOpen(true)}
        aria-label="Rename study"
        title="Rename study and edit description"
        className="ml-0.5 shrink-0 rounded p-1 text-fg-3 hover:bg-muted hover:text-fg touch:p-2"
      >
        <Pencil size={13} />
      </button>
    </span>
  );
}

export function GridToolbar() {
  const study = useApp((s) => s.study)!;
  const sort = useApp((s) => s.sort);
  const filters = useApp((s) => s.filters);
  const setSort = useApp((s) => s.setSort);
  const setFilter = useApp((s) => s.setFilter);
  const commit = useApp((s) => s.commit);
  const name = (id: string) =>
    id === SUBJECT_COLUMN ? 'Subject' : (study.variables.find((v) => v.id === id)?.name ?? '?');
  const hidden = study.variables.filter((v) => v.hidden);
  const fEntries = Object.entries(filters);

  return (
    <div className="flex min-h-[44px] flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2">
      <StudyTitle />
      <span className="text-xs text-fg-3 tnum">
        {study.subjects.length} subjects · {study.variables.length} variables
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {sort && (
          <Chip onRemove={() => setSort(null)} label="Clear sort">
            {sort.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
            {name(sort.col)}
          </Chip>
        )}
        {fEntries.map(([col, q]) => (
          <Chip
            key={col}
            onRemove={() => setFilter(col, '')}
            label={`Clear filter on ${name(col)}`}
          >
            <span className="text-fg">{name(col)}</span>
            <span className="font-mono text-2xs">{q}</span>
          </Chip>
        ))}
        <button
          type="button"
          onClick={() => useUi.getState().setSubjectForm({ mode: 'new' })}
          className="inline-flex h-6 items-center gap-1 rounded border border-line px-2 text-xs text-fg-2 hover:border-line-strong hover:text-fg touch:h-8"
          data-testid="add-subject-form"
        >
          <FilePlus2 size={12} /> Add subject
        </button>
        <button
          type="button"
          onClick={() => useUi.getState().setGroupsOpen(true)}
          className="inline-flex h-6 items-center gap-1 rounded border border-line px-2 text-xs text-fg-2 hover:border-line-strong hover:text-fg touch:h-8"
          data-testid="assign-groups-open"
        >
          <Users size={12} /> Groups…
        </button>
        <TrialUnitSwitch compact />
        {hidden.length > 0 && (
          <Menu>
            <MenuTrigger asChild>
              <button
                type="button"
                className="inline-flex h-6 touch:h-8 items-center gap-1 rounded border border-dashed border-line px-2 text-xs text-fg-2 hover:border-line-strong hover:text-fg"
              >
                <Eye size={12} /> {hidden.length} hidden
              </button>
            </MenuTrigger>
            <MenuContent align="start">
              <MenuLabel>Show column</MenuLabel>
              {hidden.map((v) => (
                <MenuItem
                  key={v.id}
                  onSelect={() => commit((s) => updateVariable(s, v.id, { hidden: false }))}
                >
                  {v.name}
                </MenuItem>
              ))}
              <MenuItem
                onSelect={() =>
                  commit((s) =>
                    hidden.reduce((acc, v) => updateVariable(acc, v.id, { hidden: false }), s),
                  )
                }
              >
                Show all
              </MenuItem>
            </MenuContent>
          </Menu>
        )}
      </div>
    </div>
  );
}
