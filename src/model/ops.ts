/**
 * Pure, immutable operations on a Study. The store composes these into undoable user actions.
 * Structural sharing keeps snapshots cheap (unchanged subjects are reused by reference).
 */
import { nextSubjectLabel, uid } from './ids';
import { renameInFormula } from './formula';
import { convertValue, parseInput } from './values';
import { SUBJECT_COLUMN, type ChartSpec, type Study, type Subject, type Variable } from './types';

const touch = (s: Study): Study => ({ ...s, updatedAt: Date.now() });

export interface RawEdit {
  subjectId: string;
  col: string; // variable id or SUBJECT_COLUMN
  raw: string;
}

export function setCellsRaw(study: Study, edits: RawEdit[]): Study {
  if (!edits.length) return study;
  // Calculated columns are read-only
  const types = new Map(study.variables.filter((v) => !v.formula).map((v) => [v.id, v.type]));
  const bySubject = new Map<string, RawEdit[]>();
  for (const e of edits) {
    if (e.col !== SUBJECT_COLUMN && !types.has(e.col)) continue;
    const list = bySubject.get(e.subjectId) ?? [];
    list.push(e);
    bySubject.set(e.subjectId, list);
  }
  let changed = false;
  const subjects = study.subjects.map((s) => {
    const es = bySubject.get(s.id);
    if (!es) return s;
    let label = s.label;
    let values = s.values;
    for (const e of es) {
      if (e.col === SUBJECT_COLUMN) {
        const t = e.raw.trim();
        if (t && t !== label) label = t;
      } else {
        const v = parseInput(e.raw, types.get(e.col)!);
        if (values[e.col] !== v && !(v === null && values[e.col] === undefined)) {
          if (values === s.values) values = { ...values };
          values[e.col] = v;
        }
      }
    }
    if (label === s.label && values === s.values) return s;
    changed = true;
    return { ...s, label, values };
  });
  return changed ? touch({ ...study, subjects }) : study;
}

/** Append subjects from raw rows ({col: raw}). Missing labels get auto IDs. Returns new ids. */
export function appendSubjects(
  study: Study,
  rows: Record<string, string>[],
): { study: Study; ids: string[] } {
  if (!rows.length) return { study, ids: [] };
  const types = new Map(study.variables.filter((v) => !v.formula).map((v) => [v.id, v.type]));
  const added: Subject[] = [];
  for (const row of rows) {
    const values: Subject['values'] = {};
    for (const [col, raw] of Object.entries(row)) {
      if (col === SUBJECT_COLUMN || !types.has(col)) continue;
      const v = parseInput(raw, types.get(col)!);
      if (v !== null) values[col] = v;
    }
    const label = row[SUBJECT_COLUMN]?.trim() || nextSubjectLabel([...study.subjects, ...added]);
    added.push({ id: uid('r_'), label, values });
  }
  return {
    study: touch({ ...study, subjects: [...study.subjects, ...added] }),
    ids: added.map((s) => s.id),
  };
}

export function deleteSubjects(study: Study, ids: Iterable<string>): Study {
  const set = new Set(ids);
  if (!set.size) return study;
  return touch({ ...study, subjects: study.subjects.filter((s) => !set.has(s.id)) });
}

export function duplicateSubjects(study: Study, ids: string[]): { study: Study; ids: string[] } {
  const set = new Set(ids);
  const out: Subject[] = [];
  const newIds: string[] = [];
  const all = [...study.subjects];
  for (const s of study.subjects) {
    out.push(s);
    if (set.has(s.id)) {
      const copy: Subject = {
        id: uid('r_'),
        label: nextSubjectLabel(all),
        values: { ...s.values },
      };
      all.push(copy);
      out.push(copy);
      newIds.push(copy.id);
    }
  }
  return { study: touch({ ...study, subjects: out }), ids: newIds };
}

export function addVariable(study: Study, variable: Variable, index?: number): Study {
  const vars = [...study.variables];
  vars.splice(index ?? vars.length, 0, variable);
  return touch({ ...study, variables: vars });
}

export function updateVariable(
  study: Study,
  id: string,
  patch: Partial<Omit<Variable, 'id'>>,
): Study {
  const old = study.variables.find((v) => v.id === id);
  if (!old) return study;
  const next: Variable = { ...old, ...patch };
  if (next.unit === '') delete next.unit;
  if (next.method !== undefined && !next.method.trim()) delete next.method;
  let subjects = study.subjects;
  if (patch.type && patch.type !== old.type) {
    subjects = study.subjects.map((s) => {
      const v = s.values[id];
      if (v === undefined || v === null) return s;
      return { ...s, values: { ...s.values, [id]: convertValue(v, patch.type!) } };
    });
  }
  if (next.formula === '') delete next.formula;
  const renamed = patch.name !== undefined && patch.name !== old.name;
  return touch({
    ...study,
    subjects,
    variables: study.variables.map((v) =>
      v.id === id
        ? next
        : renamed && v.formula
          ? { ...v, formula: renameInFormula(v.formula, old.name, next.name) }
          : v,
    ),
  });
}

export function deleteVariable(study: Study, id: string): Study {
  const clear = (c: ChartSpec): ChartSpec =>
    c.x === id || c.y === id || c.group === id || c.series?.includes(id)
      ? {
          ...c,
          x: c.x === id ? null : c.x,
          y: c.y === id ? null : c.y,
          group: c.group === id ? null : c.group,
          series: c.series?.filter((x) => x !== id),
        }
      : c;
  return touch({
    ...study,
    variables: study.variables.filter((v) => v.id !== id),
    subjects: study.subjects.map((s) => {
      if (!(id in s.values)) return s;
      const values = { ...s.values };
      delete values[id];
      return { ...s, values };
    }),
    charts: study.charts.map(clear),
  });
}

export function moveVariable(study: Study, id: string, toIndex: number): Study {
  const from = study.variables.findIndex((v) => v.id === id);
  if (from < 0) return study;
  const vars = [...study.variables];
  const [v] = vars.splice(from, 1);
  vars.splice(Math.max(0, Math.min(vars.length, toIndex)), 0, v);
  return touch({ ...study, variables: vars });
}

export function renameStudy(study: Study, name: string): Study {
  const n = name.trim();
  return n && n !== study.name ? touch({ ...study, name: n }) : study;
}

/** Name and description in one undoable change. An empty name keeps the old one. */
export function updateStudyInfo(study: Study, info: { name: string; description: string }): Study {
  const name = info.name.trim() || study.name;
  const description = info.description.trim();
  if (name === study.name && description === (study.description ?? '')) return study;
  const next: Study = { ...study, name, description };
  if (!description) delete next.description;
  return touch(next);
}

export function upsertChart(study: Study, chart: ChartSpec): Study {
  const exists = study.charts.some((c) => c.id === chart.id);
  const c = { ...chart, updatedAt: Date.now() };
  return touch({
    ...study,
    charts: exists ? study.charts.map((x) => (x.id === chart.id ? c : x)) : [...study.charts, c],
  });
}

export function deleteChart(study: Study, id: string): Study {
  return touch({ ...study, charts: study.charts.filter((c) => c.id !== id) });
}
