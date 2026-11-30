import { Plus, Shuffle, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { applyGroups, planGroups, type AssignMethod } from '@/model/groups';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Button, Input, Label, Segmented, Switch } from '@/ui/controls';
import { Modal } from '@/ui/overlays';

const randomSeed = () => Math.floor(Math.random() * 1e9);

/** Split subjects into groups (Control / Training …): random balanced or alternating, with preview. */
export function AssignGroups() {
  const open = useUi((s) => s.groupsOpen);
  const setOpen = useUi((s) => s.setGroupsOpen);
  const study = useApp((s) => s.study);
  const commit = useApp((s) => s.commit);
  const showToast = useApp((s) => s.showToast);
  const undo = useApp((s) => s.undo);
  const cats = useMemo(
    () => (study?.variables ?? []).filter((v) => v.type === 'category'),
    [study?.variables],
  );
  const [varId, setVarId] = useState<string | null>(null);
  const [newName, setNewName] = useState('Group');
  const [groups, setGroups] = useState<string[]>(['Control', 'Training']);
  const [method, setMethod] = useState<AssignMethod>('random');
  const [seed, setSeed] = useState(randomSeed);
  const [onlyEmpty, setOnlyEmpty] = useState(false);

  useEffect(() => {
    if (!open || !study) return;
    const existing = cats.find((v) => /group|arm|condition|gruppe/i.test(v.name));
    setVarId(existing?.id ?? null);
    if (existing) {
      const lv = [
        ...new Set(
          study.subjects
            .map((s) => s.values[existing.id])
            .filter((x): x is string => typeof x === 'string'),
        ),
      ];
      if (lv.length >= 2) setGroups(lv.sort());
      setOnlyEmpty(study.subjects.some((s) => typeof s.values[existing.id] === 'string'));
    }
    setSeed(randomSeed());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const plan = useMemo(
    () => (study ? planGroups(study, { varId, groups, method, seed, onlyEmpty }) : null),
    [study, varId, groups, method, seed, onlyEmpty],
  );
  if (!open || !study || !plan) return null;
  const validGroups = groups.map((g) => g.trim()).filter(Boolean);

  const apply = () => {
    commit((s) => applyGroups(s, plan, { varId, newName }).study);
    setOpen(false);
    showToast({
      message: `Assigned ${plan.assignment.size} subjects: ${Object.entries(plan.counts)
        .map(([g, n]) => `${g} ${n}`)
        .join(' · ')}`,
      action: { label: 'Undo', run: undo },
    });
  };

  return (
    <Modal
      open
      onOpenChange={setOpen}
      title="Assign groups"
      description="E.g. Control vs Training. Random assignment avoids picking the fittest for one group."
      width={560}
      footer={
        <>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={apply}
            disabled={validGroups.length < 2 || !plan.assignment.size}
            data-testid="groups-apply"
          >
            Assign {plan.assignment.size} subjects
          </Button>
        </>
      }
    >
      <div className="space-y-4" data-testid="assign-groups">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-fg-2">Group column</span>
            <select
              aria-label="Group column"
              value={varId ?? ''}
              onChange={(e) => setVarId(e.target.value || null)}
              className="h-8 w-full rounded border border-line bg-bg px-2 text-sm touch:h-10"
            >
              <option value="">New column…</option>
              {cats.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          {!varId && (
            <div>
              <Label htmlFor="grp-name">Column name</Label>
              <Input id="grp-name" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
          )}
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium text-fg-2">Groups</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {groups.map((g, i) => (
              <span
                key={i}
                className="inline-flex items-center rounded border border-line bg-bg pl-1"
              >
                <input
                  aria-label={`Group ${i + 1} name`}
                  value={g}
                  onChange={(e) => setGroups(groups.map((x, j) => (j === i ? e.target.value : x)))}
                  className="h-7 w-28 bg-transparent px-1 text-sm outline-none touch:h-9"
                />
                {groups.length > 2 && (
                  <button
                    type="button"
                    aria-label={`Remove ${g}`}
                    onClick={() => setGroups(groups.filter((_, j) => j !== i))}
                    className="px-1 text-fg-3 hover:text-fg"
                  >
                    <X size={12} />
                  </button>
                )}
              </span>
            ))}
            <Button
              size="sm"
              variant="ghost"
              icon={<Plus size={13} />}
              onClick={() => setGroups([...groups, `Group ${groups.length + 1}`])}
            >
              Group
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented<AssignMethod>
            ariaLabel="Assignment method"
            value={method}
            onChange={setMethod}
            options={[
              { value: 'random', label: 'Random (balanced)' },
              { value: 'alternate', label: 'Alternate in row order' },
            ]}
          />
          {method === 'random' && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Shuffle size={13} />}
              onClick={() => setSeed(randomSeed())}
            >
              Shuffle again
            </Button>
          )}
        </div>
        {varId && (
          <Switch
            label="Only subjects without a group yet"
            checked={onlyEmpty}
            onChange={setOnlyEmpty}
          />
        )}
        <div className="rounded-lg border border-line bg-surface p-3">
          <div className="mb-2 flex flex-wrap gap-3 text-xs text-fg-2">
            {Object.entries(plan.counts).map(([g, n]) => (
              <span key={g}>
                <span className="font-medium text-fg">{g}</span> {n}
              </span>
            ))}
          </div>
          <div
            className="grid max-h-48 grid-cols-2 gap-x-4 gap-y-0.5 overflow-auto text-sm scrollbar-thin sm:grid-cols-3"
            data-testid="groups-preview"
          >
            {study.subjects.map((s) => {
              const g = plan.assignment.get(s.id);
              const cur = varId ? s.values[varId] : null;
              return (
                <span key={s.id} className="flex justify-between gap-2 tnum">
                  <span className="truncate text-fg-2">{s.label}</span>
                  <span className={g ? 'font-medium text-fg' : 'text-fg-3'}>
                    {g ?? (typeof cur === 'string' ? cur : '—')}
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
