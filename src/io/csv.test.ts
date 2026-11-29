import { describe, expect, it } from 'vitest';
import { exampleStudy } from '@/model/seed';
import { matchFilter, parseClipboard, computeOrder, toTSV } from '@/features/grid/view';
import {
  buildImport,
  detectType,
  exportCsv,
  guessLong,
  inferMapping,
  normaliseNumber,
  parseCsvText,
  pivotLong,
  splitUnit,
} from './csv';

describe('parseCsvText', () => {
  it('handles BOM, quotes, embedded newlines and auto comma delimiter', () => {
    const p = parseCsvText('﻿id,name,note\n1,"Smith, J","line1\nline2"\n2,Lee,\n');
    expect(p.delimiter).toBe(',');
    expect(p.headers).toEqual(['id', 'name', 'note']);
    expect(p.rows).toEqual([
      ['1', 'Smith, J', 'line1\nline2'],
      ['2', 'Lee', ''],
    ]);
  });
  it('detects semicolons + decimal commas (European Excel)', () => {
    const p = parseCsvText('Subject;Weight (kg);Group\nS1;82,5;A\nS2;1.234,5;B\n');
    expect(p.delimiter).toBe(';');
    expect(p.decimalComma).toBe(true);
    expect(normaliseNumber('82,5', true)).toBe(82.5);
    expect(normaliseNumber('1.234,5', true)).toBe(1234.5);
  });
  it('detects tabs and the no-header option', () => {
    const p = parseCsvText('1\t2\n3\t4', {
      delimiter: 'auto',
      decimalComma: 'auto',
      header: false,
    });
    expect(p.delimiter).toBe('\t');
    expect(p.headers).toEqual(['Column 1', 'Column 2']);
    expect(p.rows).toHaveLength(2);
  });
  it('pads ragged rows and de-duplicates headers', () => {
    const p = parseCsvText('a,a,b\n1,2\n');
    expect(p.headers).toEqual(['a', 'a (2)', 'b']);
    expect(p.rows[0]).toEqual(['1', '2', '']);
  });
});

describe('type detection & mapping', () => {
  it('detects types', () => {
    expect(detectType(['1', '2.5', 'NA', ''], false).type).toBe('number');
    expect(detectType(['007', '012'], false).type).toBe('text');
    expect(detectType(['2026-01-02', '02.01.2026'], false).type).toBe('date');
    expect(detectType(['A', 'B', 'A', 'B', 'A'], false).type).toBe('category');
    expect(
      detectType(['a long free text answer here', 'another quite different answer', 'third'], false)
        .type,
    ).toBe('text');
  });
  it('splits units from headers', () => {
    expect(splitUnit('Bodyweight (kg)')).toEqual({ name: 'Bodyweight', unit: 'kg' });
    expect(splitUnit('Squat [kg]')).toEqual({ name: 'Squat', unit: 'kg' });
    expect(splitUnit('Age')).toEqual({ name: 'Age' });
  });
  it('guesses the subject column', () => {
    const p = parseCsvText('Weight,Participant\n80,Anna\n70,Ben\n');
    expect(inferMapping(p).subjectIndex).toBe(1);
    const q = parseCsvText('w,h\n1,2\n');
    expect(inferMapping(q).subjectIndex).toBeNull();
  });
});

describe('buildImport', () => {
  it('creates a study with missing values as null (never 0)', () => {
    const p = parseCsvText(
      'Subject,Weight [kg],Group\nS1,80,A\nS2,,B\nS3,NA,A\nS4,abc,B\nS5,71,A\nS6,90,B\nS7,66,A\nS8,77,B\n',
    );
    const m = inferMapping(p);
    const sum = buildImport(p, m, { kind: 'new', name: 'T' });
    const w = sum.study.variables.find((v) => v.name === 'Weight')!;
    expect(w.unit).toBe('kg');
    expect(w.type).toBe('number');
    expect(sum.study.subjects.map((s) => s.values[w.id] ?? null)).toEqual([
      80,
      null,
      null,
      'abc',
      71,
      90,
      66,
      77,
    ]);
    expect(sum.emptyCells).toBe(2);
    expect(sum.invalidCells).toBe(1);
    expect(sum.study.subjects.map((s) => s.label).slice(0, 4)).toEqual(['S1', 'S2', 'S3', 'S4']);
  });
  it('appends to an existing study, matching variables by name', () => {
    const base = exampleStudy();
    const p = parseCsvText('Subject,Bodyweight (kg),New thing\nS15,70.5,x\n');
    const m = inferMapping(p, base);
    expect(m.columns[1].targetId).toBe(base.variables.find((v) => v.name === 'Bodyweight')!.id);
    const sum = buildImport(p, m, { kind: 'append', study: base });
    expect(sum.study.subjects).toHaveLength(15);
    expect(sum.variablesMatched).toBe(1);
    expect(sum.variablesCreated).toBe(1);
  });
});

describe('round trip: export → import → export', () => {
  it('is lossless for the example study', () => {
    const s = exampleStudy();
    const csv1 = exportCsv(s);
    const p = parseCsvText(csv1);
    const sum = buildImport(p, inferMapping(p), { kind: 'new', name: s.name });
    // same variables, types and units
    expect(sum.study.variables.map((v) => [v.name, v.type, v.unit])).toEqual(
      s.variables.map((v) => [v.name, v.type, v.unit]),
    );
    expect(exportCsv(sum.study)).toBe(csv1);
    // missing value survives as missing
    const pre = sum.study.variables.find((v) => v.name === 'Squat 1RM pre')!;
    expect(sum.study.subjects[11].values[pre.id] ?? null).toBeNull();
  });
});

describe('grid view helpers', () => {
  it('filters numbers, ranges, empties and categories', () => {
    expect(matchFilter(85, '>80', 'number')).toBe(true);
    expect(matchFilter(80, '80..90', 'number')).toBe(true);
    expect(matchFilter(null, 'empty', 'number')).toBe(true);
    expect(matchFilter(null, '>1', 'number')).toBe(false);
    expect(matchFilter('A', 'a, b', 'category')).toBe(true);
    expect(matchFilter('Anna', '!ann', 'text')).toBe(false);
    expect(matchFilter('2026-03-05', '>2026-03-01', 'date')).toBe(true);
  });
  it('sorts with missing values last in both directions', () => {
    const s = exampleStudy();
    const pre = s.variables.find((v) => v.name === 'Squat 1RM pre')!;
    const asc = computeOrder(s, { col: pre.id, dir: 'asc' }, {});
    const desc = computeOrder(s, { col: pre.id, dir: 'desc' }, {});
    const missingId = s.subjects[11].id;
    expect(asc[asc.length - 1]).toBe(missingId);
    expect(desc[desc.length - 1]).toBe(missingId);
    expect(s.subjects.find((x) => x.id === desc[0])!.label).toBe('S07');
  });
  it('parses clipboard blocks from spreadsheets', () => {
    expect(parseClipboard('1\t2\r\n3\t4\r\n')).toEqual([
      ['1', '2'],
      ['3', '4'],
    ]);
    expect(parseClipboard('a\nb')).toEqual([['a'], ['b']]);
    expect(parseClipboard('"x\ty"\tz')).toEqual([['x\ty', 'z']]);
    expect(parseClipboard(toTSV([['a"b', 'c\nd']]))).toEqual([['a"b', 'c\nd']]);
  });
});

describe('long → wide pivot', () => {
  const csv =
    'Subject,Group,Week,Strength,Pain\nP1,A,0,50,6\nP1,A,4,60,4\nP2,B,0,55,7\nP2,B,12,80,2\nP1,A,12,75,1\nP2,B,4,,5\n';
  it('guesses the long layout', () => {
    const g = guessLong(parseCsvText(csv))!;
    expect(g).toEqual({ subject: 0, time: 2, values: [3, 4] });
  });
  it('pivots with numeric time order, carries other columns, keeps missing', () => {
    const p = parseCsvText(csv);
    const { parsed, times } = pivotLong(p, { subject: 0, time: 2, values: [3] });
    expect(times).toEqual(['Week 0', 'Week 4', 'Week 12']);
    expect(parsed.headers).toEqual(['Subject', 'Group', 'Pain', 'Week 0', 'Week 4', 'Week 12']);
    expect(parsed.rows).toEqual([
      ['P1', 'A', '6', '50', '60', '75'],
      ['P2', 'B', '7', '55', '', '80'],
    ]);
    const sum = buildImport(parsed, inferMapping(parsed), { kind: 'new', name: 'T' });
    expect(sum.study.subjects).toHaveLength(2);
    expect(sum.study.variables.map((v) => v.name)).toContain('Week 12');
  });
  it('names multiple value columns and counts duplicates', () => {
    const p = parseCsvText(csv + 'P1,A,0,51,6\n');
    const r = pivotLong(p, { subject: 0, time: 2, values: [3, 4] });
    expect(r.parsed.headers.slice(2)).toEqual([
      'Strength · Week 0',
      'Strength · Week 4',
      'Strength · Week 12',
      'Pain · Week 0',
      'Pain · Week 4',
      'Pain · Week 12',
    ]);
    expect(r.duplicates).toBe(1);
  });
});
