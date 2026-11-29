import { describe, expect, it } from 'vitest';
import { newStudy, newVariable } from './defaults';
import {
  compile,
  formulaErrors,
  previewFormula,
  recomputeFormulas,
  renameInFormula,
} from './formula';
import * as ops from './ops';
import type { Study } from './types';

function study(): Study {
  let s = newStudy('t');
  for (const [n, t] of [
    ['Squat', 'number'],
    ['Bench', 'number'],
    ['Dead lift', 'number'],
    ['Sex', 'category'],
    ['Start', 'date'],
    ['End', 'date'],
  ] as const)
    s = ops.addVariable(s, newVariable(n, t));
  return ops.appendSubjects(s, [
    rec(s, {
      Squat: '200',
      Bench: '140',
      'Dead lift': '240',
      Sex: 'M',
      Start: '2026-01-01',
      End: '2026-03-02',
    }),
    rec(s, { Squat: '120', Bench: '', 'Dead lift': '150', Sex: 'F', Start: '2026-01-01', End: '' }),
    rec(s, { Squat: 'abc', Bench: '70', 'Dead lift': '160', Sex: 'F' }),
  ]).study;
}
function rec(s: Study, byName: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(byName).map(([k, v]) => [s.variables.find((x) => x.name === k)!.id, v]),
  );
}
function withFormula(
  s: Study,
  name: string,
  formula: string,
  type: 'number' | 'category' = 'number',
) {
  const v = { ...newVariable(name, type), formula };
  return { s: recomputeFormulas(ops.addVariable(s, v)), id: v.id };
}
const col = (s: Study, id: string) => s.subjects.map((x) => x.values[id] ?? null);

describe('formula parsing', () => {
  it.each([
    ['1 + 2 * 3', true],
    ['(1 + 2) * 3 ^ 2', true],
    ['[Squat] + [Bench]', true],
    ['mean([Squat], [Bench])', true],
    ['if([Squat] > 100, "strong", "ok")', true],
    ['[Nope] + 1', false],
    ['1 +', false],
    ['foo(1)', false],
    ['round(1, 2, 3)', false],
    ['zscore(5)', false],
    ['[Squat', false],
  ])('%s → ok=%s', (f, ok) => expect(compile(f, study().variables).ok).toBe(ok));
  it('gives helpful errors', () => {
    expect(compile('Squat + 1', study().variables).error).toMatch(/brackets/);
    expect(compile('[Nope]', study().variables).error).toMatch(/No variable named “Nope”/);
  });
});

describe('formula evaluation', () => {
  it('arithmetic with missing / invalid propagation', () => {
    const { s, id } = withFormula(study(), 'Total', '[Squat] + [Bench] + [Dead lift]');
    expect(col(s, id)).toEqual([580, null, null]);
  });
  it('mean/sum skip missing; coalesce fills', () => {
    expect(
      col(
        ...(Object.values(withFormula(study(), 'M', 'mean([Squat], [Bench])')) as [Study, string]),
      ),
    ).toEqual([170, 120, 70]);
    const r = withFormula(study(), 'B', 'coalesce([Bench], 0)');
    expect(col(r.s, r.id)).toEqual([140, 0, 70]);
  });
  it('precedence, power, unary minus, division by zero', () => {
    const r = withFormula(study(), 'X', '-2 ^ 2 + 10 / ([Squat] - [Squat])');
    expect(col(r.s, r.id)).toEqual([null, null, null]);
    const r2 = withFormula(study(), 'Y', '2 + 3 * 4 ^ 2 / 8');
    expect(col(r2.s, r2.id)[0]).toBe(8);
  });
  it('if / comparisons into a category column', () => {
    const r = withFormula(
      study(),
      'Level',
      'if([Dead lift] >= 200, "Advanced", "Novice")',
      'category',
    );
    expect(col(r.s, r.id)).toEqual(['Advanced', 'Novice', 'Novice']);
    const r2 = withFormula(study(), 'IsF', '[Sex] = "f"');
    expect(col(r2.s, r2.id)).toEqual([0, 1, 1]);
  });
  it('column functions and dates', () => {
    const z = withFormula(study(), 'Z', 'zscore([Dead lift])');
    const zs = col(z.s, z.id) as number[];
    expect(zs.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 10);
    const d = withFormula(study(), 'D', 'days([Start], [End])');
    expect(col(d.s, d.id)).toEqual([60, null, null]);
  });
  it('chains formulas in dependency order and detects cycles', () => {
    let s = study();
    const a = { ...newVariable('A', 'number'), formula: '[B] * 2' };
    const b = { ...newVariable('B', 'number'), formula: '[Squat] + 1' };
    s = recomputeFormulas(ops.addVariable(ops.addVariable(s, a), b));
    expect(col(s, a.id)).toEqual([402, 242, null]);
    const s2 = ops.updateVariable(s, b.id, { formula: '[A] + 1' });
    expect(formulaErrors(s2).get(a.id)).toMatch(/Circular/);
  });
  it('rename rewrites references', () => {
    expect(renameInFormula('[squat] + [Bench] + [Squat]', 'Squat', 'Back squat')).toBe(
      '[Back squat] + [Bench] + [Back squat]',
    );
  });
  it('preview shows first results', () => {
    const p = previewFormula(study(), '[Squat] / 2', 'number');
    expect(p.samples.map((x) => x.value)).toEqual([100, 60, null]);
  });
});
