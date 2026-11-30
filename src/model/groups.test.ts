import { describe, expect, it } from 'vitest';
import { newStudy, newVariable } from './defaults';
import { applyGroups, planGroups } from './groups';
import * as ops from './ops';

const study = (n: number) =>
  ops.appendSubjects(
    newStudy('g'),
    Array.from({ length: n }, () => ({})),
  ).study;

describe('group assignment', () => {
  it('random assignment is balanced and reproducible per seed', () => {
    const s = study(9);
    const p = planGroups(s, {
      varId: null,
      groups: ['Control', 'Training'],
      method: 'random',
      seed: 7,
      onlyEmpty: false,
    });
    expect(Object.values(p.counts).sort()).toEqual([4, 5]);
    const again = planGroups(s, {
      varId: null,
      groups: ['Control', 'Training'],
      method: 'random',
      seed: 7,
      onlyEmpty: false,
    });
    expect([...again.assignment]).toEqual([...p.assignment]);
    const other = planGroups(s, {
      varId: null,
      groups: ['Control', 'Training'],
      method: 'random',
      seed: 8,
      onlyEmpty: false,
    });
    expect([...other.assignment]).not.toEqual([...p.assignment]);
  });
  it('alternates in row order and supports 3+ groups', () => {
    const s = study(6);
    const p = planGroups(s, {
      varId: null,
      groups: ['A', 'B', 'C'],
      method: 'alternate',
      seed: 1,
      onlyEmpty: false,
    });
    expect(s.subjects.map((x) => p.assignment.get(x.id))).toEqual(['A', 'B', 'C', 'A', 'B', 'C']);
  });
  it('only fills empty subjects, keeping totals balanced, and creates the variable', () => {
    let s = study(6);
    const g = newVariable('Group', 'category');
    s = ops.addVariable(s, g);
    s = ops.setCellsRaw(s, [
      { subjectId: s.subjects[0].id, col: g.id, raw: 'Control' },
      { subjectId: s.subjects[1].id, col: g.id, raw: 'Control' },
    ]);
    const p = planGroups(s, {
      varId: g.id,
      groups: ['Control', 'Training'],
      method: 'random',
      seed: 3,
      onlyEmpty: true,
    });
    expect(p.assignment.size).toBe(4);
    expect(p.counts).toEqual({ Control: 3, Training: 3 });
    const fresh = applyGroups(
      study(4),
      planGroups(study(4), {
        varId: null,
        groups: ['X', 'Y'],
        method: 'alternate',
        seed: 1,
        onlyEmpty: false,
      }),
      { varId: null, newName: 'Arm' },
    );
    expect(fresh.study.variables[0].name).toBe('Arm');
  });
});
