import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { IndexedDbStudyRepository } from '@/persistence/indexedDb';
import { MemoryStudyRepository } from '@/persistence/memory';
import { createBackup, parseBackup } from '@/persistence/backup';
import { newStudy, newVariable, suggestChartType } from './defaults';
import { nextSubjectLabel } from './ids';
import { migrateStudy } from './migrations';
import * as ops from './ops';
import { exampleStudy } from './seed';
import { SUBJECT_COLUMN } from './types';
import {
  convertValue,
  formatNumber,
  isInvalid,
  parseDate,
  parseInput,
  parseNumber,
} from './values';

describe('parseNumber', () => {
  it.each([
    ['82.5', 82.5],
    ['82,5', 82.5],
    [' -3 ', -3],
    ['+4', 4],
    ['1,234.5', 1234.5],
    ['1.234,5', 1234.5],
    ['1,000,000', 1000000],
    ['1e3', 1000],
    ['.5', 0.5],
    ['−2', -2],
  ])('%s → %s', (raw, n) => expect(parseNumber(raw)).toBe(n));
  it.each(['', 'abc', '82kg', '1.2.3', '--1'])('%s → null', (raw) =>
    expect(parseNumber(raw)).toBeNull(),
  );
});

describe('parseDate', () => {
  it('accepts common formats', () => {
    expect(parseDate('2026-03-02')).toBe('2026-03-02');
    expect(parseDate('2026/3/2')).toBe('2026-03-02');
    expect(parseDate('02.03.2026')).toBe('2026-03-02');
    expect(parseDate('3/25/2026')).toBe('2026-03-25'); // month-first only when unambiguous
    expect(parseDate('2026-02-30')).toBeNull();
    expect(parseDate('tomorrow')).toBeNull();
  });
});

describe('parseInput / validation', () => {
  it('keeps empty distinct from zero', () => {
    expect(parseInput('', 'number')).toBeNull();
    expect(parseInput('0', 'number')).toBe(0);
  });
  it('keeps invalid numbers as raw strings, flagged', () => {
    const v = parseInput('abc', 'number');
    expect(v).toBe('abc');
    expect(isInvalid(v, 'number')).toBe(true);
    expect(isInvalid(5, 'number')).toBe(false);
  });
  it('converts on type change', () => {
    expect(convertValue('82,5', 'number')).toBe(82.5);
    expect(convertValue(3, 'category')).toBe('3');
  });
  it('formats numbers', () => {
    expect(formatNumber(82.4)).toBe('82.4');
    expect(formatNumber(1 / 3)).toBe('0.3333');
    expect(formatNumber(null)).toBe('—');
  });
});

describe('ids', () => {
  it('auto-increments subject labels', () => {
    expect(nextSubjectLabel([])).toBe('S01');
    expect(nextSubjectLabel([{ label: 'S01' }, { label: 'S07' }])).toBe('S08');
    expect(nextSubjectLabel([{ label: 'S99' }])).toBe('S100');
    expect(nextSubjectLabel([{ label: 'P001' }])).toBe('P002');
    expect(nextSubjectLabel([{ label: 'Anna' }])).toBe('S01');
  });
});

describe('ops', () => {
  const setup = () => {
    let s = newStudy('t');
    const w = newVariable('Weight', 'number', 'kg');
    const g = newVariable('Group', 'category');
    s = ops.addVariable(s, w);
    s = ops.addVariable(s, g);
    return { s, w, g };
  };
  it('appends and edits subjects with structural sharing', () => {
    const { s, w, g } = setup();
    const { study, ids } = ops.appendSubjects(s, [{ [w.id]: '80' }, { [w.id]: '', [g.id]: 'A' }]);
    expect(study.subjects.map((x) => x.label)).toEqual(['S01', 'S02']);
    expect(study.subjects[0].values[w.id]).toBe(80);
    expect(study.subjects[1].values[w.id]).toBeUndefined();
    const s2 = ops.setCellsRaw(study, [{ subjectId: ids[1], col: w.id, raw: '72,5' }]);
    expect(s2.subjects[1].values[w.id]).toBe(72.5);
    expect(s2.subjects[0]).toBe(study.subjects[0]);
    const s3 = ops.setCellsRaw(s2, [{ subjectId: ids[0], col: SUBJECT_COLUMN, raw: 'Anna' }]);
    expect(s3.subjects[0].label).toBe('Anna');
    expect(ops.setCellsRaw(s3, [{ subjectId: ids[0], col: w.id, raw: '80' }])).toBe(s3);
  });
  it('deletes, duplicates, moves, retypes and removes variables', () => {
    const { s, w, g } = setup();
    let { study } = ops.appendSubjects(s, [{ [w.id]: '80', [g.id]: '1' }]);
    const dup = ops.duplicateSubjects(study, [study.subjects[0].id]);
    expect(dup.study.subjects).toHaveLength(2);
    expect(dup.study.subjects[1].label).toBe('S02');
    study = ops.moveVariable(dup.study, g.id, 0);
    expect(study.variables[0].id).toBe(g.id);
    study = ops.updateVariable(study, g.id, { type: 'number' });
    expect(study.subjects[0].values[g.id]).toBe(1);
    study = ops.deleteVariable(study, g.id);
    expect(study.variables).toHaveLength(1);
    expect(g.id in study.subjects[0].values).toBe(false);
    study = ops.deleteSubjects(study, [study.subjects[0].id]);
    expect(study.subjects).toHaveLength(1);
  });
});

describe('suggestChartType', () => {
  it('follows Show-Me rules', () => {
    expect(suggestChartType('number', 'number')).toBe('scatter');
    expect(suggestChartType('category', 'number')).toBe('box');
    expect(suggestChartType('date', 'number')).toBe('line');
    expect(suggestChartType('number', null)).toBe('histogram');
    expect(suggestChartType('category', null)).toBe('bar');
  });
});

describe('migrations & backup', () => {
  it('migrates v0 docs and rejects future schemas', () => {
    const s = migrateStudy({ id: 'x', name: 'Old' });
    expect(s.schemaVersion).toBe(1);
    expect(s.subjects).toEqual([]);
    expect(() => migrateStudy({ id: 'x', name: 'n', schemaVersion: 99 })).toThrow(/newer/);
  });
  it('round-trips a backup', () => {
    const s = exampleStudy();
    const back = parseBackup(JSON.stringify(createBackup([s])));
    expect(back[0]).toEqual(s);
  });
});

describe.each([
  ['memory', () => new MemoryStudyRepository()],
  ['indexeddb', () => new IndexedDbStudyRepository(indexedDB, 'test-' + Math.random())],
])('%s repository', (_n, make) => {
  it('list/get/save/delete', async () => {
    const repo = make();
    const s = exampleStudy();
    expect(await repo.list()).toEqual([]);
    await repo.save(s);
    expect((await repo.list())[0]).toMatchObject({ id: s.id, subjectCount: 14 });
    expect(await repo.get(s.id)).toEqual(s);
    await repo.delete(s.id);
    expect(await repo.get(s.id)).toBeNull();
  });
});

describe('updateStudyInfo', () => {
  it('renames, sets and clears the description, ignores an empty name', () => {
    const s = newStudy('Old');
    const a = ops.updateStudyInfo(s, {
      name: '  New name ',
      description: 'Reflex tests, class 4b',
    });
    expect(a.name).toBe('New name');
    expect(a.description).toBe('Reflex tests, class 4b');
    const b = ops.updateStudyInfo(a, { name: '   ', description: '' });
    expect(b.name).toBe('New name');
    expect('description' in b).toBe(false);
    expect(ops.updateStudyInfo(b, { name: 'New name', description: '' })).toBe(b);
  });
});
