/**
 * Reference values: SciPy 1.18 (scripts/stats-reference.py → __fixtures__/scipy-reference.json),
 * plus textbook / closed-form values. Every SciPy function used here follows the same convention
 * as R (sample SD, type-7 quantiles, Welch df, wilcox.test corrections, AS R94 Shapiro–Wilk).
 */
import { describe, expect, it } from 'vitest';
import ref from './__fixtures__/scipy-reference.json';
import {
  chiSqUpperP,
  describe as desc,
  fUpperP,
  formatP,
  interpretCorrelation,
  kruskalWallis,
  linearRegression,
  logGamma,
  mannWhitney,
  normalCdf,
  normalQuantile,
  oneWayAnova,
  pairedTTest,
  pearson,
  rank,
  shapiroWilk,
  spearman,
  tCdf,
  tQuantile,
  tTwoSidedP,
  tukeyFences,
  welchTTest,
  correlationMatrix,
} from './index';

const close = (actual: number | null | undefined, expected: number, rel = 1e-9) => {
  expect(actual).not.toBeNull();
  const tol = Math.max(Math.abs(expected) * rel, 1e-14);
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(tol);
};

const bw = [82.4, 63.1, 91.7, 58.9, 77.2, 68.4, 99.5, 61.0, 85.3, 71.6, 88.0, 55.4, 93.2, 66.7];
const pre = [140, 85, 160, 72.5, 130, 90, 175, 80, 147.5, 97.5, 150, null, 155, 82.5];
const post = [150, 92.5, 162.5, 75, 142.5, 100, 177.5, 80, 160, 105, 155, 70, 165, 85];
const prog = 'AABBAABBAABBAB'.split('');
const A = post.filter((_, i) => prog[i] === 'A');
const B = post.filter((_, i) => prog[i] === 'B');

describe('special functions', () => {
  it('logGamma', () => ref.special.lgam.forEach(([x, v]) => close(logGamma(x), v, 1e-12)));
  it('normal CDF', () => ref.special.ncdf.forEach(([z, v]) => close(normalCdf(z), v, 1e-12)));
  it('normal quantile', () =>
    ref.special.nq.forEach(([p, v]) => close(normalQuantile(p), v, 1e-10)));
  it('t CDF', () => ref.special.tcdf.forEach(([t, d, v]) => close(tCdf(t, d), v, 1e-10)));
  it('t two-sided p keeps tiny tails', () =>
    ref.special.ttwo.forEach(([t, d, v]) => close(tTwoSidedP(t, d), v, 1e-9)));
  it('t quantile', () => ref.special.tq.forEach(([p, d, v]) => close(tQuantile(p, d), v, 1e-9)));
  it('F upper tail', () =>
    ref.special.fup.forEach(([f, a, b, v]) => close(fUpperP(f, a, b), v, 1e-10)));
  it('χ² upper tail', () =>
    ref.special.chi.forEach(([x, k, v]) => close(chiSqUpperP(x, k), v, 1e-10)));
  it('closed forms', () => {
    close(tCdf(1, 1), 0.75, 1e-12); // Cauchy
    close(tQuantile(0.975, 1e6), 1.959963984540054, 1e-5);
  });
});

describe('descriptives', () => {
  it('match SciPy / NumPy', () => {
    const d = desc(bw);
    close(d.mean, ref.desc.mean, 1e-14);
    close(d.sd, ref.desc.sd, 1e-13);
    close(d.variance, ref.desc.var, 1e-13);
    close(d.sem, ref.desc.sem, 1e-13);
    close(d.median, ref.desc.median, 1e-14);
    close(d.q1, ref.desc.q1, 1e-14);
    close(d.q3, ref.desc.q3, 1e-14);
    close(d.skewness, ref.desc.skew, 1e-11);
    close(d.kurtosis, ref.desc.kurt, 1e-11);
    expect(d.n).toBe(14);
    expect(d.missing).toBe(0);
  });
  it('treats null as missing, not zero', () => {
    const d = desc([1, null, 3, undefined]);
    expect(d.n).toBe(2);
    expect(d.missing).toBe(2);
    expect(d.mean).toBe(2);
    close(d.sd, Math.SQRT2);
  });
  it('degrades gracefully for tiny n', () => {
    expect(desc([]).mean).toBeNull();
    expect(desc([5]).sd).toBeNull();
    expect(desc([1, 2]).skewness).toBeNull();
  });
  it('ranks with ties', () => expect(rank([10, 20, 20, 5])).toEqual([2, 3.5, 3.5, 1]));
  it('Tukey fences', () => expect(tukeyFences([1, 2, 3, 4, 100])).toEqual({ lo: -1, hi: 7 }));
});

describe('correlation', () => {
  it('Pearson with pairwise deletion', () => {
    const r = pearson(bw, pre)!;
    expect(r.n).toBe(13);
    close(r.r, ref.pearson.r, 1e-12);
    close(r.p, ref.pearson.p, 1e-7);
  });
  it('Spearman', () => {
    const r = spearman(bw, pre)!;
    close(r.r, ref.spearman.r, 1e-12);
    close(r.p, ref.spearman.p, 1e-7);
  });
  it('Spearman with ties', () => {
    const r = spearman([1, 2, 2, 3, 4, 4, 4, 5], [3, 4, 5, 5, 6, 6, 8, 9])!;
    close(r.r, ref.spearman_ties.r, 1e-12);
    close(r.p, ref.spearman_ties.p, 1e-7);
  });
  it('returns null for constant or too-short input', () => {
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
    expect(pearson([1, 2], [1, 2])).toBeNull();
  });
  it('matrix is symmetric with unit diagonal', () => {
    const m = correlationMatrix([bw, pre, post]);
    close(m[0][0]!.r, 1);
    expect(m[0][1]).toBe(m[1][0]);
  });
  it('interprets', () => {
    expect(interpretCorrelation(0.985, 8e-10, 13, 'pearson')).toBe(
      'Very strong positive correlation, Pearson r = 0.98, p < 0.001, n = 13.',
    );
    expect(formatP(0.0432)).toBe('p = 0.04');
    expect(formatP(0.00432)).toBe('p = 0.004');
  });
});

describe('linear regression', () => {
  it('matches SciPy linregress + CIs', () => {
    const r = linearRegression(bw, pre)!;
    expect(r.n).toBe(13);
    close(r.slope, ref.reg.slope, 1e-12);
    close(r.intercept, ref.reg.intercept, 1e-11);
    close(r.seSlope, ref.reg.se_slope, 1e-10);
    close(r.seIntercept, ref.reg.se_int, 1e-10);
    close(r.r2, ref.reg.r2, 1e-12);
    close(r.pSlope, ref.reg.p, 1e-7);
    close(r.pF, ref.reg.p, 1e-7);
    close(r.ciSlope[0], ref.reg.ci_lo, 1e-9);
    close(r.ciSlope[1], ref.reg.ci_hi, 1e-9);
    const [lo, hi] = r.band(80);
    close(lo, ref.reg.band80[0], 1e-9);
    close(hi, ref.reg.band80[1], 1e-9);
    expect(r.residuals.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 9);
  });
  it('exact line: y = 2x + 1', () => {
    const r = linearRegression([1, 2, 3, 4], [3, 5, 7, 9])!;
    close(r.slope, 2, 1e-12);
    close(r.intercept, 1, 1e-12);
    close(r.r2, 1, 1e-12);
  });
});

describe('group comparisons', () => {
  it('Welch t-test', () => {
    const w = welchTTest(A, B)!;
    close(w.t, ref.welch.t, 1e-11);
    close(w.df, ref.welch.df, 1e-11);
    close(w.p, ref.welch.p, 1e-9);
    close(w.ci[0], ref.welch.ci[0], 1e-9);
    close(w.ci[1], ref.welch.ci[1], 1e-9);
    close(w.d, ref.cohen, 1e-11);
  });
  it('paired t-test drops incomplete pairs', () => {
    const p = pairedTTest(pre, post)!;
    expect(p.n1).toBe(13);
    close(p.t, ref.paired.t, 1e-11);
    expect(p.df).toBe(12);
    close(p.p, ref.paired.p, 1e-8);
    close(p.ci[0], ref.paired.ci[0], 1e-9);
    close(p.ci[1], ref.paired.ci[1], 1e-9);
  });
  const g1 = [4.2, 5.1, 6.3, 5.5, 4.8];
  const g2 = [6.1, 6.8, 7.2, 5.9, 6.6, 7.0];
  const g3 = [5.0, 5.4, 4.9, 6.0];
  it('one-way ANOVA', () => {
    const a = oneWayAnova([g1, g2, g3])!;
    close(a.f, ref.anova.f, 1e-11);
    close(a.p, ref.anova.p, 1e-9);
    expect([a.dfBetween, a.dfWithin]).toEqual([2, 12]);
  });
  it('Kruskal–Wallis', () => {
    const k = kruskalWallis([g1, g2, g3])!;
    close(k.h, ref.kruskal.h, 1e-11);
    close(k.p, ref.kruskal.p, 1e-10);
  });
  it('Mann–Whitney exact (no ties, small n)', () => {
    const m = mannWhitney(g1, g2)!;
    expect(m.exact).toBe(true);
    expect(m.u).toBe(ref.mw_exact.u);
    close(m.p, ref.mw_exact.p, 1e-12);
  });
  it('Mann–Whitney normal approximation with ties', () => {
    const m = mannWhitney([1, 2, 2, 3, 4, 4, 4, 5, 7], [3, 4, 5, 5, 6, 6, 8, 9])!;
    expect(m.exact).toBe(false);
    expect(m.u).toBe(ref.mw_ties.u);
    close(m.p, ref.mw_ties.p, 1e-10);
  });
  it('Mann–Whitney large n', () => {
    const a = Array.from({ length: 60 }, (_, i) => i + 1);
    const b = Array.from({ length: 60 }, (_, i) => i + 20.5);
    const m = mannWhitney(a, b)!;
    expect(m.u).toBe(ref.mw_big.u);
    close(m.p, ref.mw_big.p, 1e-9);
  });
});

describe('Shapiro–Wilk (AS R94)', () => {
  for (const [name, c] of Object.entries(ref.shapiro)) {
    it(name, () => {
      const r = shapiroWilk(c.data)!;
      close(r.w, c.w, 1e-6);
      close(r.p, c.p, 1e-4);
    });
  }
  it('rejects degenerate input', () => {
    expect(shapiroWilk([1, 2])).toBeNull();
    expect(shapiroWilk([3, 3, 3, 3])).toBeNull();
  });
});
