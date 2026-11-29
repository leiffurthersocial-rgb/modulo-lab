import { describe, expect, it } from 'vitest';
import ref from './__fixtures__/scipy-reference-2.json';
import {
  chiSquareTest,
  crosstab,
  fisherExact,
  friedman,
  holm,
  pairwiseComparisons,
  rmAnova,
  wilcoxonSignedRank,
} from './index';

const close = (a: number | null | undefined, b: number, rel = 1e-9) =>
  expect(Math.abs((a as number) - b)).toBeLessThanOrEqual(Math.max(Math.abs(b) * rel, 1e-14));

describe('Wilcoxon signed-rank', () => {
  const a = [12.1, 14.3, 11.8, 15.2, 13.4, 12.9, 16.1, 14.8, 13.3, 12.2];
  // differences have distinct magnitudes (no ties) so the exact distribution applies
  const b = [13.0, 14.9, 12.5, 15.0, 14.6, 13.75, 16.9, 15.9, 13.05, 13.5];
  it('exact (no ties, n < 50)', () => {
    const r = wilcoxonSignedRank(a, b)!;
    expect(r.exact).toBe(true);
    expect(r.v).toBe(ref.wx_exact.stat);
    close(r.p, ref.wx_exact.p, 1e-12);
  });
  it('normal approximation with ties and zeros dropped', () => {
    const r = wilcoxonSignedRank(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      [2, 2, 5, 5, 8, 7, 9, 8, 12, 13, 12, 15],
    )!;
    expect(r.exact).toBe(false);
    expect(r.zeros).toBe(2);
    expect(r.n).toBe(10);
    close(r.p, ref.wx_ties.p, 1e-10);
  });
  it('drops incomplete pairs', () =>
    expect(wilcoxonSignedRank([1, null, 3], [2, 5, 1])!.n).toBe(2));
});

describe('contingency tables', () => {
  it('crosstab counts pairwise-complete', () => {
    const t = crosstab(['A', 'A', 'B', null, 'B'], ['x', 'y', 'y', 'x', null]);
    expect(t).toEqual({
      rows: ['A', 'B'],
      cols: ['x', 'y'],
      counts: [
        [1, 1],
        [0, 1],
      ],
      n: 3,
    });
  });
  it('χ² without correction (2×3)', () => {
    const r = chiSquareTest([
      [12, 5, 9],
      [7, 14, 10],
    ])!;
    close(r.x2, ref.chi.x2, 1e-12);
    close(r.p, ref.chi.p, 1e-10);
    expect(r.df).toBe(2);
    expect(r.yates).toBe(false);
  });
  it('χ² with Yates correction (2×2)', () => {
    const r = chiSquareTest([
      [8, 2],
      [1, 5],
    ])!;
    close(r.x2, ref.chi_yates.x2, 1e-12);
    close(r.p, ref.chi_yates.p, 1e-10);
    expect(r.lowExpectedShare).toBeGreaterThan(0);
  });
  it("Fisher's exact", () => {
    close(
      fisherExact([
        [8, 2],
        [1, 5],
      ])!.p,
      ref.fisher.p,
      1e-10,
    );
    expect(
      fisherExact([
        [8, 2],
        [1, 5],
      ])!.oddsRatio,
    ).toBe(ref.fisher.odds);
    close(
      fisherExact([
        [3, 1],
        [1, 3],
      ])!.p,
      ref.fisher2.p,
      1e-10,
    );
  });
});

describe('multiple comparisons', () => {
  it('Holm adjustment (R p.adjust reference)', () => {
    // p.adjust(c(0.01, 0.04, 0.03, 0.005), "holm") = 0.03 0.06 0.06 0.02
    const r = holm([0.01, 0.04, 0.03, 0.005]);
    [0.03, 0.06, 0.06, 0.02].forEach((v, i) => close(r[i], v, 1e-12));
    expect(holm([0.5, 0.9])).toEqual([1, 1]); // monotone: p.adjust(c(.5,.9), 'holm')
  });
  it('pairwise comparisons produce k(k−1)/2 rows', () => {
    const g = [
      { name: 'A', values: [4.2, 5.1, 6.3, 5.5, 4.8] },
      { name: 'B', values: [6.1, 6.8, 7.2, 5.9, 6.6, 7.0] },
      { name: 'C', values: [5.0, 5.4, 4.9, 6.0] },
    ];
    const rows = pairwiseComparisons(g);
    expect(rows).toHaveLength(3);
    for (const r of rows) expect(r.pAdj).toBeGreaterThanOrEqual(r.p);
    expect(pairwiseComparisons(g, 'mann-whitney')).toHaveLength(3);
  });
});

describe('repeated measures', () => {
  const X = [
    [45, 50, 55],
    [42, 42, 45],
    [36, 41, 43],
    [39, 35, 40],
    [51, 55, 59],
    [44, 49, 56],
  ];
  const cols = [0, 1, 2].map((j) => X.map((r) => r[j]));
  it('RM-ANOVA', () => {
    const r = rmAnova(cols)!;
    close(r.f, ref.rm.F, 1e-12);
    close(r.p, ref.rm.p, 1e-9);
    close(r.etaP, ref.rm.eta_p, 1e-12);
    expect([r.df1, r.df2]).toEqual([2, 10]);
  });
  it('uses complete cases only', () => {
    const withGap = cols.map((c, j) => (j === 1 ? [...c, null] : [...c, 50]));
    expect(rmAnova(withGap)!.n).toBe(6);
  });
  it('Friedman', () => {
    const r = friedman(cols)!;
    close(r.q, ref.friedman.q, 1e-12);
    close(r.p, ref.friedman.p, 1e-10);
  });
});
