import { describe, expect, it } from 'vitest';
import { describe as desc, mean, pearson, pairedTTest } from '@/stats';
import { numeric } from './values';
import { SAMPLES, buildSample, defaultOptions } from './samples';
import type { Study } from './types';

const col = (s: Study, name: string) => {
  const v = s.variables.find((x) => x.name === name)!;
  expect(v, name).toBeTruthy();
  return s.subjects.map((x) => numeric(x.values[v.id]));
};
const missingCount = (s: Study) =>
  s.subjects.reduce(
    (a, x) =>
      a + s.variables.filter((v) => x.values[v.id] === undefined || x.values[v.id] === null).length,
    0,
  );

describe('sample catalog', () => {
  it.each(SAMPLES.map((s) => [s.id, s] as const))('%s matches its catalog entry', (_id, info) => {
    const s = info.build(defaultOptions(info));
    expect(s.subjects).toHaveLength(info.subjects);
    expect(s.variables).toHaveLength(info.variables);
    expect(new Set(s.subjects.map((x) => x.label)).size).toBe(s.subjects.length); // unique IDs
    expect(s.charts.length).toBeGreaterThan(0);
    for (const c of s.charts) {
      for (const id of [c.x, c.y, c.group, ...(c.series ?? [])])
        if (id && !id.startsWith('__')) expect(s.variables.some((v) => v.id === id)).toBe(true);
    }
  });

  it.each(SAMPLES.map((s) => [s.id] as const))('%s: missing values can be switched off', (id) => {
    expect(missingCount(buildSample(id))).toBeGreaterThan(0);
    expect(missingCount(buildSample(id, { missing: false }))).toBe(0);
  });

  it('is deterministic per seed, different across seeds', () => {
    const a = col(buildSample('powerlifting'), 'Total');
    expect(col(buildSample('powerlifting'), 'Total')).toEqual(a);
    expect(col(buildSample('powerlifting', { seed: 7 }), 'Total')).not.toEqual(a);
  });

  it('toggling missing values keeps the other data identical', () => {
    const on = col(buildSample('sleep-rt'), 'Sleep');
    const off = col(buildSample('sleep-rt', { missing: false }), 'Sleep');
    expect(off).toEqual(on);
  });

  it('supports every listed size and optional charts', () => {
    for (const info of SAMPLES) {
      for (const n of info.sizes ?? [])
        expect(buildSample(info.id, { n }).subjects).toHaveLength(n);
    }
    expect(buildSample('sprint-training', { charts: false }).charts).toEqual([]);
  });
});

describe('simulated data is realistic', () => {
  it('powerlifting: plausible lifts, heavier lifters lift more', () => {
    const s = buildSample('powerlifting', { n: 1000 });
    const sex = s.subjects.map((x) => x.values[s.variables[0].id]);
    const total = col(s, 'Total');
    const men = total.filter((_, i) => sex[i] === 'M');
    const women = total.filter((_, i) => sex[i] === 'F');
    expect(mean(men)!).toBeGreaterThan(480);
    expect(mean(men)!).toBeLessThan(640);
    expect(mean(women)!).toBeGreaterThan(290);
    expect(mean(women)!).toBeLessThan(400);
    for (const v of col(s, 'Squat')) if (v !== null) expect(v % 2.5).toBe(0);
    expect(pearson(col(s, 'Bodyweight'), total)!.r).toBeGreaterThan(0.5);
    expect(pearson(col(s, 'Squat'), col(s, 'Deadlift'))!.r).toBeGreaterThan(0.8);
  });

  it('sprint: times in club range, jumpers faster, training effect', () => {
    const s = buildSample('sprint-training', { n: 120 });
    const pre = desc(col(s, '100 m pre'));
    expect(pre.min!).toBeGreaterThan(10.3);
    expect(pre.max!).toBeLessThan(14.2);
    expect(pearson(col(s, 'CMJ height'), col(s, '100 m pre'))!.r).toBeLessThan(-0.3);
    const grp = s.subjects.map((x) => x.values[s.variables[1].id]);
    const treated = (g: string) => [
      col(s, '100 m pre').filter((_, i) => grp[i] === g),
      col(s, '100 m post').filter((_, i) => grp[i] === g),
    ];
    const [tp, tq] = treated('Resisted sprints');
    const t = pairedTTest(tp, tq)!;
    expect(t.meanDiff).toBeGreaterThan(0.06); // pre − post: got faster
    expect(t.p).toBeLessThan(0.001);
  });

  it('sleep: less sleep → slower, right-skewed reaction times', () => {
    const s = buildSample('sleep-rt', { n: 1000 });
    const rt = col(s, 'Mean reaction time');
    expect(pearson(col(s, 'Sleep'), rt)!.r).toBeLessThan(-0.2);
    const d = desc(rt);
    expect(d.mean!).toBeGreaterThan(250);
    expect(d.mean!).toBeLessThan(360);
    expect(d.skewness!).toBeGreaterThan(0.3);
  });

  it('olympic: real winning times; complete-case option keeps 22 Games', () => {
    const s = buildSample('olympic-100m');
    expect(col(s, 'Men winning time')[0]).toBe(12.0);
    expect(Math.min(...(col(s, 'Men winning time') as number[]))).toBe(9.63);
    expect(buildSample('olympic-100m', { missing: false }).subjects).toHaveLength(22);
  });
});
