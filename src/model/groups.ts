/** Assign subjects to groups (e.g. Control vs Training): random but balanced, or alternating. */
import { newVariable } from './defaults';
import type { Study } from './types';

export type AssignMethod = 'random' | 'alternate';

function shuffled<T>(xs: T[], seed: number): T[] {
  let a = seed >>> 0 || 1;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface AssignPlan {
  /** subject id → group name */
  assignment: Map<string, string>;
  counts: Record<string, number>;
}

/**
 * Plan an assignment. Balanced: group sizes differ by at most one (taking subjects that already
 * have a group into account when `onlyEmpty` is set).
 */
export function planGroups(
  study: Study,
  opts: {
    varId: string | null;
    groups: string[];
    method: AssignMethod;
    seed: number;
    onlyEmpty: boolean;
  },
): AssignPlan {
  const groups = opts.groups.map((g) => g.trim()).filter(Boolean);
  const counts: Record<string, number> = Object.fromEntries(groups.map((g) => [g, 0]));
  const assignment = new Map<string, string>();
  if (!groups.length) return { assignment, counts };
  const current = (id: string) => {
    if (!opts.varId) return null;
    const v = study.subjects.find((s) => s.id === id)?.values[opts.varId];
    return typeof v === 'string' && v ? v : null;
  };
  const todo: string[] = [];
  for (const s of study.subjects) {
    const c = opts.onlyEmpty ? current(s.id) : null;
    if (c !== null) {
      if (c in counts) counts[c]++;
    } else todo.push(s.id);
  }
  const order = opts.method === 'random' ? shuffled(todo, opts.seed) : todo;
  // Balanced: each next subject goes to the currently smallest group (ties in listed order,
  // rotated by seed for random so the first group isn't always favoured)
  const rot = opts.method === 'random' ? opts.seed % groups.length : 0;
  const ordered = [...groups.slice(rot), ...groups.slice(0, rot)];
  for (const id of order) {
    const g = ordered.reduce((best, x) => (counts[x] < counts[best] ? x : best), ordered[0]);
    assignment.set(id, g);
    counts[g]++;
  }
  return { assignment, counts };
}

/** Apply a plan, creating the category variable if needed. Returns the variable id. */
export function applyGroups(
  study: Study,
  plan: AssignPlan,
  target: { varId: string | null; newName: string },
): { study: Study; varId: string } {
  let s = study;
  let varId = target.varId;
  if (!varId) {
    const v = newVariable(target.newName.trim() || 'Group', 'category');
    s = { ...s, variables: [v, ...s.variables] };
    varId = v.id;
  }
  const id = varId;
  return {
    varId: id,
    study: {
      ...s,
      updatedAt: Date.now(),
      subjects: s.subjects.map((subj) =>
        plan.assignment.has(subj.id)
          ? { ...subj, values: { ...subj.values, [id]: plan.assignment.get(subj.id)! } }
          : subj,
      ),
    },
  };
}
