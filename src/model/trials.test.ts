import { describe, expect, it } from 'vitest';
import { newStudy, newVariable } from './defaults';
import { recomputeFormulas } from './formula';
import * as ops from './ops';
import {
  addTrialGroup,
  analysisStudy,
  analysisVariables,
  PERSON_COL,
  setTrialUnit,
  TRIAL_COL,
  unitSummary,
  deleteTrialGroup,
  makeTrials,
  setTrialCount,
  setTrialSummary,
  syncTrials,
  trialsOf,
} from './trials';
import type { Study } from './types';

const run = (s: Study) => recomputeFormulas(syncTrials(s));
const byName = (s: Study, n: string) => s.variables.find((v) => v.name === n)!;
const vals = (s: Study, n: string) => s.subjects.map((x) => x.values[byName(s, n).id] ?? null);

function jumpStudy() {
  const g = addTrialGroup(newStudy('t'), { name: 'Jump', unit: 'cm', count: 3, summary: 'max' });
  let s = g.study;
  const [t1, t2, t3] = g.trialIds;
  s = ops.appendSubjects(s, [
    { [t1]: '40', [t2]: '42,5', [t3]: '41' },
    { [t1]: '35', [t2]: '', [t3]: '37' },
    { [t1]: '', [t2]: '', [t3]: '' },
  ]).study;
  return { s: run(s), summaryId: g.summaryId };
}

describe('trial groups', () => {
  it('creates T1..Tn plus a summary with best-of formula', () => {
    const { s } = jumpStudy();
    expect(s.variables.map((v) => v.name)).toEqual(['Jump T1', 'Jump T2', 'Jump T3', 'Jump']);
    expect(byName(s, 'Jump').formula).toBe('max([Jump T1], [Jump T2], [Jump T3])');
    expect(byName(s, 'Jump T2').unit).toBe('cm');
    expect(vals(s, 'Jump')).toEqual([42.5, 37, null]); // missing attempts skipped; none → missing
  });
  it('switches the summary (min / mean / median / last)', () => {
    const { s, summaryId } = jumpStudy();
    expect(vals(run(setTrialSummary(s, summaryId, 'min')), 'Jump')).toEqual([40, 35, null]);
    expect(vals(run(setTrialSummary(s, summaryId, 'mean')), 'Jump')).toEqual([
      41.1666666667,
      36,
      null,
    ]);
    expect(vals(run(setTrialSummary(s, summaryId, 'median')), 'Jump')).toEqual([41, 36, null]);
    expect(vals(run(setTrialSummary(s, summaryId, 'last')), 'Jump')).toEqual([41, 37, null]);
  });
  it('adds and removes trials, renumbering after deleting one', () => {
    const { s, summaryId } = jumpStudy();
    const more = run(setTrialCount(s, summaryId, 5));
    expect(trialsOf(more, summaryId).map((v) => v.name)).toEqual([
      'Jump T1',
      'Jump T2',
      'Jump T3',
      'Jump T4',
      'Jump T5',
    ]);
    const fewer = run(setTrialCount(more, summaryId, 2));
    expect(vals(fewer, 'Jump')).toEqual([42.5, 35, null]);
    const t1 = byName(s, 'Jump T1').id;
    const without = run(ops.deleteVariable(s, t1));
    expect(trialsOf(without, summaryId).map((v) => v.name)).toEqual(['Jump T1', 'Jump T2']);
    expect(vals(without, 'Jump')).toEqual([42.5, 37, null]);
  });
  it('renaming the summary renames trials and other formulas follow', () => {
    const { s, summaryId } = jumpStudy();
    const f = { ...newVariable('First', 'number'), formula: '[Jump T1] * 2' };
    const s2 = run(ops.addVariable(s, f));
    const renamed = run(ops.updateVariable(s2, summaryId, { name: 'CMJ' }));
    expect(trialsOf(renamed, summaryId).map((v) => v.name)).toEqual(['CMJ T1', 'CMJ T2', 'CMJ T3']);
    expect(byName(renamed, 'First').formula).toBe('[CMJ T1] * 2');
    expect(vals(renamed, 'First')).toEqual([80, 70, null]);
  });
  it('converts an existing column into trials, keeping data in T1 and re-pointing charts', () => {
    let s = ops.addVariable(newStudy('t'), newVariable('Sprint', 'number', 's'));
    const id = s.variables[0].id;
    s = ops.appendSubjects(s, [{ [id]: '3.2' }]).study;
    s = {
      ...s,
      charts: [{ ...(s.charts[0] ?? {}), id: 'c', name: 'c', type: 'histogram', x: id } as never],
    };
    const out = run(makeTrials(s, id, 3, 'min'));
    expect(out.variables.map((v) => v.name)).toEqual([
      'Sprint T1',
      'Sprint T2',
      'Sprint T3',
      'Sprint',
    ]);
    expect(vals(out, 'Sprint T1')).toEqual([3.2]);
    expect(vals(out, 'Sprint')).toEqual([3.2]);
    expect(out.charts[0].x).toBe(byName(out, 'Sprint').id);
  });
  it('hides trials from analysis pickers and deletes whole groups', () => {
    const { s, summaryId } = jumpStudy();
    expect(analysisVariables(s).map((v) => v.name)).toEqual(['Jump']);
    expect(deleteTrialGroup(s, summaryId).variables).toEqual([]);
  });
  it('trial values cannot be overwritten via the summary (it is calculated)', () => {
    const { s, summaryId } = jumpStudy();
    const tried = ops.setCellsRaw(s, [{ subjectId: s.subjects[0].id, col: summaryId, raw: '99' }]);
    expect(tried).toBe(s);
  });
});

describe('analysis unit', () => {
  function classStudy() {
    let s = ops.addVariable(newStudy('c'), newVariable('Group', 'category'));
    const groupId = s.variables[0].id;
    const g = addTrialGroup(s, { name: 'Reaction', unit: 'ms', count: 4, summary: 'mean' });
    s = g.study;
    const [t1, t2, t3, t4] = g.trialIds;
    s = ops.appendSubjects(s, [
      {
        __subject__: 'Jovan',
        [groupId]: 'Training',
        [t1]: '250',
        [t2]: '240',
        [t3]: '230',
        [t4]: '220',
      },
      { __subject__: 'Robin', [groupId]: 'Control', [t1]: '260', [t2]: '', [t3]: '262' },
      { __subject__: 'Max', [groupId]: 'Control' },
    ]).study;
    return { s: run(s), summaryId: g.summaryId, groupId };
  }
  it('defaults to one row per trial; summary column carries each trial value', () => {
    const { s, summaryId, groupId } = classStudy();
    const a = analysisStudy(s);
    expect(a.subjects.map((x) => x.label)).toEqual([
      'Jovan #1',
      'Jovan #2',
      'Jovan #3',
      'Jovan #4',
      'Robin #1',
      'Robin #3',
      'Max',
    ]);
    expect(a.subjects.map((x) => x.values[summaryId] ?? null)).toEqual([
      250,
      240,
      230,
      220,
      260,
      262,
      null,
    ]);
    expect(a.subjects.map((x) => x.values[TRIAL_COL])).toEqual([1, 2, 3, 4, 1, 3, null]);
    expect(a.subjects[5].values[groupId]).toBe('Control'); // person-level values repeat
    expect(a.subjects[5].values[PERSON_COL]).toBe('Robin');
    expect(a.variables.some((v) => v.trialOf)).toBe(false);
    expect(unitSummary(s)).toEqual({ trials: 6, people: 3 });
    expect(analysisStudy(s)).toBe(a); // cached
  });
  it("'person' unit gives one row per subject with the summary", () => {
    const { s, summaryId } = classStudy();
    const p = analysisStudy(setTrialUnit(s, 'person'));
    expect(p.subjects.map((x) => x.values[summaryId] ?? null)).toEqual([235, 261, null]);
    expect(p.variables.map((v) => v.name)).toEqual(['Group', 'Reaction']);
  });
  it('studies without trials are unchanged', () => {
    const s = newStudy('x');
    expect(analysisStudy(s)).toBe(s);
  });
});
