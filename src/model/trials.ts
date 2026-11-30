/**
 * Multiple trials (attempts) per subject for one measurement, e.g. "Jump" with T1–T3.
 *
 * Stored in wide format like everything else: one number variable per trial (`trialOf` → the
 * summary variable, `trialIndex` 1…n) plus a calculated summary variable (`trialSummary`) whose
 * formula is generated here ("best of 3" = max([Jump T1], [Jump T2], [Jump T3])). `syncTrials` runs
 * on every change, so renaming, deleting or adding trials keeps names, numbering and the summary
 * formula consistent automatically.
 */
import { newVariable } from './defaults';
import { renameInFormula } from './formula';
import type { ChartSpec, Study, Variable } from './types';

export type TrialSummary = 'max' | 'min' | 'mean' | 'median' | 'last';

export const SUMMARY_LABEL: Record<TrialSummary, string> = {
  max: 'Best (highest)',
  min: 'Best (lowest, e.g. times)',
  mean: 'Mean',
  median: 'Median',
  last: 'Last attempt',
};

export const SUMMARY_SHORT: Record<TrialSummary, string> = {
  max: 'best',
  min: 'fastest',
  mean: 'mean',
  median: 'median',
  last: 'last',
};

const touch = (s: Study): Study => ({ ...s, updatedAt: Date.now() });

export const isTrial = (v: Variable) => v.trialOf !== undefined;
export const isTrialSummary = (v: Variable) => v.trialSummary !== undefined;

/** Variables offered in charts/stats pickers: individual trials are hidden (use the summary). */
export const analysisVariables = (study: Study) => study.variables.filter((v) => !isTrial(v));

export function trialsOf(study: Study, summaryId: string): Variable[] {
  return study.variables
    .filter((v) => v.trialOf === summaryId)
    .sort((a, b) => (a.trialIndex ?? 0) - (b.trialIndex ?? 0));
}

export const trialName = (base: string, i: number) => `${base} T${i}`;

export function summaryFormula(summary: TrialSummary, trialNames: string[]): string {
  const refs = trialNames.map((n) => `[${n}]`);
  if (!refs.length) return '';
  if (summary === 'last') return `coalesce(${[...refs].reverse().join(', ')})`;
  return `${summary}(${refs.join(', ')})`;
}

function makeTrialVar(
  base: string,
  unit: string | undefined,
  summaryId: string,
  i: number,
): Variable {
  const v = newVariable(trialName(base, i), 'number', unit);
  v.trialOf = summaryId;
  v.trialIndex = i;
  v.width = 92;
  return v;
}

/** New measurement with `count` trial columns followed by its summary column. */
export function addTrialGroup(
  study: Study,
  opts: { name: string; unit?: string; count: number; summary: TrialSummary; index?: number },
): { study: Study; summaryId: string; trialIds: string[] } {
  const summary = newVariable(opts.name, 'number', opts.unit);
  summary.trialSummary = opts.summary;
  const trials = Array.from({ length: Math.max(1, opts.count) }, (_, i) =>
    makeTrialVar(opts.name, opts.unit, summary.id, i + 1),
  );
  const vars = [...study.variables];
  vars.splice(opts.index ?? vars.length, 0, ...trials, summary);
  return {
    study: syncTrials(touch({ ...study, variables: vars })),
    summaryId: summary.id,
    trialIds: trials.map((t) => t.id),
  };
}

/**
 * Turn an existing number variable into trial 1 of a new trial group. Its data stays in T1;
 * charts that used it now use the summary.
 */
export function makeTrials(
  study: Study,
  varId: string,
  count: number,
  summary: TrialSummary,
): Study {
  const v = study.variables.find((x) => x.id === varId);
  if (!v || v.type !== 'number' || isTrial(v) || isTrialSummary(v) || v.formula !== undefined)
    return study;
  const sum = newVariable(v.name, 'number', v.unit);
  sum.trialSummary = summary;
  const t1: Variable = {
    ...v,
    name: trialName(v.name, 1),
    trialOf: sum.id,
    trialIndex: 1,
    width: 92,
  };
  const extra = Array.from({ length: Math.max(0, count - 1) }, (_, i) =>
    makeTrialVar(v.name, v.unit, sum.id, i + 2),
  );
  const idx = study.variables.findIndex((x) => x.id === varId);
  const vars = [...study.variables];
  vars.splice(idx, 1, t1, ...extra, sum);
  const repoint = (c: ChartSpec): ChartSpec => ({
    ...c,
    x: c.x === varId ? sum.id : c.x,
    y: c.y === varId ? sum.id : c.y,
    series: c.series?.map((s) => (s === varId ? sum.id : s)),
  });
  return syncTrials(touch({ ...study, variables: vars, charts: study.charts.map(repoint) }));
}

/** Add or remove trial columns (removing drops the last trials and their data). */
export function setTrialCount(study: Study, summaryId: string, count: number): Study {
  const sum = study.variables.find((v) => v.id === summaryId);
  if (!sum || !isTrialSummary(sum)) return study;
  const trials = trialsOf(study, summaryId);
  const n = Math.max(1, Math.min(20, count));
  if (n === trials.length) return study;
  if (n < trials.length) {
    const drop = new Set(trials.slice(n).map((t) => t.id));
    return syncTrials(
      touch({
        ...study,
        variables: study.variables.filter((v) => !drop.has(v.id)),
        subjects: study.subjects.map((s) => {
          if (![...drop].some((id) => id in s.values)) return s;
          const values = { ...s.values };
          for (const id of drop) delete values[id];
          return { ...s, values };
        }),
      }),
    );
  }
  const added = Array.from({ length: n - trials.length }, (_, i) =>
    makeTrialVar(sum.name, sum.unit, sum.id, trials.length + i + 1),
  );
  const last = trials[trials.length - 1];
  const vars = [...study.variables];
  vars.splice(
    vars.findIndex((v) => v.id === (last?.id ?? summaryId)) + (last ? 1 : 0),
    0,
    ...added,
  );
  return syncTrials(touch({ ...study, variables: vars }));
}

export function setTrialSummary(study: Study, summaryId: string, summary: TrialSummary): Study {
  return syncTrials(
    touch({
      ...study,
      variables: study.variables.map((v) =>
        v.id === summaryId ? { ...v, trialSummary: summary } : v,
      ),
    }),
  );
}

/** Show or hide the individual trial columns of a group (the summary stays visible). */
export function setTrialsHidden(study: Study, summaryId: string, hidden: boolean): Study {
  return touch({
    ...study,
    variables: study.variables.map((v) => (v.trialOf === summaryId ? { ...v, hidden } : v)),
  });
}

/** Delete the summary and all of its trials. */
export function deleteTrialGroup(study: Study, summaryId: string): Study {
  const ids = new Set([summaryId, ...trialsOf(study, summaryId).map((t) => t.id)]);
  const clear = (c: ChartSpec): ChartSpec => ({
    ...c,
    x: c.x && ids.has(c.x) ? null : c.x,
    y: c.y && ids.has(c.y) ? null : c.y,
    group: c.group && ids.has(c.group) ? null : c.group,
    series: c.series?.filter((s) => !ids.has(s)),
  });
  return touch({
    ...study,
    variables: study.variables.filter((v) => !ids.has(v.id)),
    subjects: study.subjects.map((s) => {
      const values = { ...s.values };
      for (const id of ids) delete values[id];
      return { ...s, values };
    }),
    charts: study.charts.map(clear),
  });
}

/**
 * Keep every trial group consistent: trials numbered 1…n and named "<summary> Ti", same unit as
 * the summary, summary formula regenerated. Orphaned trials (summary deleted) become plain columns.
 */
export function syncTrials(study: Study): Study {
  const summaries = new Map(study.variables.filter(isTrialSummary).map((v) => [v.id, v]));
  const hasTrialStuff = summaries.size || study.variables.some(isTrial);
  if (!hasTrialStuff) return study;
  const counters = new Map<string, Variable[]>();
  for (const v of study.variables) {
    if (v.trialOf && summaries.has(v.trialOf)) {
      const list = counters.get(v.trialOf) ?? [];
      list.push(v);
      counters.set(v.trialOf, list);
    }
  }
  const order = new Map<string, number>();
  for (const [, list] of counters) {
    list
      .sort((a, b) => (a.trialIndex ?? 0) - (b.trialIndex ?? 0))
      .forEach((v, i) => order.set(v.id, i + 1));
  }
  let changed = false;
  const renames: [string, string][] = [];
  let vars = study.variables.map((v) => {
    if (v.trialOf !== undefined && !summaries.has(v.trialOf)) {
      changed = true;
      const plain = { ...v };
      delete plain.trialOf;
      delete plain.trialIndex;
      return plain;
    }
    if (v.trialOf !== undefined) {
      const sum = summaries.get(v.trialOf)!;
      const i = order.get(v.id)!;
      const name = trialName(sum.name, i);
      if (
        v.name !== name ||
        v.trialIndex !== i ||
        v.unit !== sum.unit ||
        v.type !== 'number' ||
        v.formula !== undefined
      ) {
        changed = true;
        if (v.name !== name) renames.push([v.name, name]);
        const next: Variable = { ...v, name, trialIndex: i, type: 'number' };
        if (sum.unit) next.unit = sum.unit;
        else delete next.unit;
        delete next.formula;
        return next;
      }
      return v;
    }
    if (v.trialSummary) {
      const names = (counters.get(v.id) ?? [])
        .slice()
        .sort((a, b) => order.get(a.id)! - order.get(b.id)!)
        .map((t) => trialName(v.name, order.get(t.id)!));
      const formula = summaryFormula(v.trialSummary, names);
      if (v.formula !== formula || v.type !== 'number') {
        changed = true;
        return { ...v, formula, type: 'number' as const };
      }
    }
    return v;
  });
  // Other calculated columns that reference renamed trials follow along
  if (renames.length) {
    vars = vars.map((v) =>
      v.formula && !v.trialSummary
        ? { ...v, formula: renames.reduce((f, [a, b]) => renameInFormula(f, a, b), v.formula) }
        : v,
    );
  }
  return changed ? { ...study, variables: vars } : study;
}

// ---------- Analysis unit: each trial vs one value per person ----------

/** Synthetic columns available in "each trial" analyses. */
export const TRIAL_COL = '__trial__';
export const PERSON_COL = '__person__';

export const hasTrialGroups = (study: Study) => study.variables.some(isTrialSummary);
export const trialUnitOf = (study: Study): 'trial' | 'person' => study.trialUnit ?? 'trial';

const cache = new WeakMap<Study, Study>();
const derived = new WeakSet<Study>();

/**
 * The study as charts and statistics see it.
 *  - No trial groups: unchanged.
 *  - 'person': one row per subject; trial columns are dropped and each group is represented by its
 *    summary column (mean / best / …).
 *  - 'trial' (default): one row per subject × trial number. Each trial group's summary column holds
 *    that trial's value, so "Reaction" means "every reaction trial". Other (person-level) columns
 *    repeat on each of the person's rows; synthetic "Trial" and "Person" columns are added.
 * Cached per study object (studies are immutable).
 */
export function analysisStudy(study: Study): Study {
  if (derived.has(study) || !hasTrialGroups(study)) return study;
  const hit = cache.get(study);
  if (hit) return hit;
  const plain = study.variables.filter((v) => !isTrial(v));
  let out: Study;
  if (trialUnitOf(study) === 'person') {
    out = { ...study, variables: plain };
  } else {
    const groups = study.variables
      .filter(isTrialSummary)
      .map((g) => ({ g, trials: trialsOf(study, g.id) }));
    const K = Math.max(...groups.map((x) => x.trials.length));
    const person: Variable = { id: PERSON_COL, name: 'Person', type: 'category' };
    const trial: Variable = { id: TRIAL_COL, name: 'Trial', type: 'number' };
    const trialIds = new Set(study.variables.filter(isTrial).map((v) => v.id));
    const subjects: Study['subjects'] = [];
    for (const s of study.subjects) {
      const base: Study['subjects'][number]['values'] = {};
      for (const [k, v] of Object.entries(s.values)) if (!trialIds.has(k)) base[k] = v;
      base[PERSON_COL] = s.label;
      let any = false;
      for (let k = 1; k <= K; k++) {
        const values: Study['subjects'][number]['values'] = { ...base, [TRIAL_COL]: k };
        let present = false;
        for (const { g, trials } of groups) {
          const t = trials[k - 1];
          const v = t ? (s.values[t.id] ?? null) : null;
          values[g.id] = v;
          if (v !== null && v !== '') present = true;
        }
        if (!present) continue;
        any = true;
        subjects.push({ id: `${s.id}#${k}`, label: `${s.label} #${k}`, values });
      }
      // People without any trial still appear once (their trial values missing)
      if (!any) {
        const values: Study['subjects'][number]['values'] = { ...base, [TRIAL_COL]: null };
        for (const { g } of groups) values[g.id] = null;
        subjects.push({ id: `${s.id}#0`, label: s.label, values });
      }
    }
    out = { ...study, variables: [...plain, person, trial], subjects };
  }
  cache.set(study, out);
  derived.add(out);
  return out;
}

/** "47 trials from 9 people" / "9 people" — for unit badges. */
export function unitSummary(study: Study): { trials: number; people: number } {
  const a = analysisStudy(study);
  return {
    trials:
      trialUnitOf(study) === 'trial'
        ? a.subjects.filter((s) => s.values[TRIAL_COL] !== null).length
        : 0,
    people: study.subjects.length,
  };
}

export function setTrialUnit(study: Study, unit: 'trial' | 'person'): Study {
  return unit === trialUnitOf(study) ? study : touch({ ...study, trialUnit: unit });
}
