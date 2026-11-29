import {
  clean,
  completePairs,
  mean,
  rank,
  sd,
  tieSizes,
  variance,
  type Maybe,
} from './descriptive';
import { chiSqUpperP, fUpperP, tQuantile, tTwoSidedP } from './distributions';
import { normalCdf, normalUpper } from './special';

export interface TTestResult {
  test: 'welch' | 'paired' | 'student';
  t: number;
  df: number;
  p: number;
  meanDiff: number;
  ci: [number, number];
  n1: number;
  n2: number;
  /** Effect size: Cohen's d (pooled SD) for independent samples; d_z for paired. */
  d: number;
  /** Hedges' g (small-sample corrected d). */
  g: number;
}

function cohen(a: number[], b: number[]) {
  const n1 = a.length;
  const n2 = b.length;
  const sp = Math.sqrt(((n1 - 1) * variance(a)! + (n2 - 1) * variance(b)!) / (n1 + n2 - 2));
  const d = (mean(a)! - mean(b)!) / sp;
  const J = 1 - 3 / (4 * (n1 + n2) - 9);
  return { d, g: d * J };
}

/** Welch's unequal-variance t-test (R t.test default; SciPy ttest_ind(equal_var=False)). */
export function welchTTest(
  xs: readonly Maybe[],
  ys: readonly Maybe[],
  level = 0.95,
): TTestResult | null {
  const a = clean(xs);
  const b = clean(ys);
  const n1 = a.length;
  const n2 = b.length;
  if (n1 < 2 || n2 < 2) return null;
  const v1 = variance(a)! / n1;
  const v2 = variance(b)! / n2;
  const se = Math.sqrt(v1 + v2);
  if (se === 0) return null;
  const meanDiff = mean(a)! - mean(b)!;
  const t = meanDiff / se;
  const df = (v1 + v2) ** 2 / (v1 ** 2 / (n1 - 1) + v2 ** 2 / (n2 - 1));
  const tc = tQuantile(1 - (1 - level) / 2, df);
  return {
    test: 'welch',
    t,
    df,
    p: tTwoSidedP(t, df),
    meanDiff,
    ci: [meanDiff - tc * se, meanDiff + tc * se],
    n1,
    n2,
    ...cohen(a, b),
  };
}

/** Paired t-test on complete pairs (R t.test(paired = TRUE); SciPy ttest_rel). */
export function pairedTTest(
  xs: readonly Maybe[],
  ys: readonly Maybe[],
  level = 0.95,
): TTestResult | null {
  const [a, b] = completePairs(xs, ys);
  const n = a.length;
  if (n < 2) return null;
  const diffs = a.map((x, i) => x - b[i]);
  const md = mean(diffs)!;
  const sdd = sd(diffs)!;
  if (sdd === 0) return null;
  const se = sdd / Math.sqrt(n);
  const t = md / se;
  const df = n - 1;
  const tc = tQuantile(1 - (1 - level) / 2, df);
  const d = md / sdd;
  return {
    test: 'paired',
    t,
    df,
    p: tTwoSidedP(t, df),
    meanDiff: md,
    ci: [md - tc * se, md + tc * se],
    n1: n,
    n2: n,
    d,
    g: d * (1 - 3 / (4 * df - 1)),
  };
}

export interface AnovaResult {
  test: 'anova';
  f: number;
  dfBetween: number;
  dfWithin: number;
  p: number;
  ssBetween: number;
  ssWithin: number;
  /** η² = SS_between / SS_total */
  etaSq: number;
  groups: { n: number; mean: number; sd: number | null }[];
  N: number;
}

/** One-way ANOVA (equal variances assumed; R aov / SciPy f_oneway). Groups with n = 0 are dropped. */
export function oneWayAnova(groupsIn: readonly (readonly Maybe[])[]): AnovaResult | null {
  const groups = groupsIn.map(clean).filter((g) => g.length > 0);
  const k = groups.length;
  const N = groups.reduce((a, g) => a + g.length, 0);
  if (k < 2 || N - k < 1) return null;
  const grand = groups.flat().reduce((a, b) => a + b, 0) / N;
  let ssb = 0;
  let ssw = 0;
  for (const g of groups) {
    const m = g.reduce((a, b) => a + b, 0) / g.length;
    ssb += g.length * (m - grand) ** 2;
    for (const x of g) ssw += (x - m) ** 2;
  }
  const dfb = k - 1;
  const dfw = N - k;
  if (ssw === 0) return null;
  const f = ssb / dfb / (ssw / dfw);
  return {
    test: 'anova',
    f,
    dfBetween: dfb,
    dfWithin: dfw,
    p: fUpperP(f, dfb, dfw),
    ssBetween: ssb,
    ssWithin: ssw,
    etaSq: ssb / (ssb + ssw),
    groups: groups.map((g) => ({ n: g.length, mean: mean(g)!, sd: sd(g) })),
    N,
  };
}

export interface MannWhitneyResult {
  test: 'mann-whitney';
  /** U for the first sample (R reports this as W). */
  u: number;
  n1: number;
  n2: number;
  p: number;
  exact: boolean;
  z: number | null;
  /** Rank-biserial correlation r = 1 − 2U/(n1·n2) sign-adjusted so positive ⇒ first sample larger. */
  rankBiserial: number;
}

/** Exact null distribution of W for sizes (m, n) without ties: counts of each W = 0..m·n. */
function wilcoxCounts(m: number, n: number): number[] {
  const N = m + n;
  const maxSum = (m * (2 * N - m + 1)) / 2;
  // dp[k][s] = number of k-subsets of {1..i} with sum s
  const dp: Float64Array[] = Array.from({ length: m + 1 }, () => new Float64Array(maxSum + 1));
  dp[0][0] = 1;
  for (let i = 1; i <= N; i++) {
    for (let k = Math.min(i, m); k >= 1; k--) {
      const row = dp[k];
      const prev = dp[k - 1];
      for (let s = maxSum; s >= i; s--) row[s] += prev[s - i];
    }
  }
  const offset = (m * (m + 1)) / 2;
  const out: number[] = [];
  for (let w = 0; w <= m * n; w++) out.push(dp[m][w + offset]);
  return out;
}

/**
 * Mann–Whitney U / Wilcoxon rank-sum test, two-sided, matching R wilcox.test defaults:
 * exact p when both n < 50 and no ties; otherwise normal approximation with tie-corrected
 * variance and continuity correction.
 */
export function mannWhitney(xs: readonly Maybe[], ys: readonly Maybe[]): MannWhitneyResult | null {
  const a = clean(xs);
  const b = clean(ys);
  const n1 = a.length;
  const n2 = b.length;
  if (!n1 || !n2) return null;
  const all = [...a, ...b];
  const r = rank(all);
  let r1 = 0;
  for (let i = 0; i < n1; i++) r1 += r[i];
  const u = r1 - (n1 * (n1 + 1)) / 2;
  const ties = tieSizes(all);
  const rankBiserial = (2 * u) / (n1 * n2) - 1;
  if (n1 < 50 && n2 < 50 && ties.length === 0) {
    const counts = wilcoxCounts(n1, n2);
    const total = counts.reduce((x, y) => x + y, 0);
    let p: number;
    if (u > (n1 * n2) / 2) {
      let s = 0;
      for (let w = Math.ceil(u); w <= n1 * n2; w++) s += counts[w];
      p = s / total;
    } else {
      let s = 0;
      for (let w = 0; w <= Math.floor(u); w++) s += counts[w];
      p = s / total;
    }
    return {
      test: 'mann-whitney',
      u,
      n1,
      n2,
      p: Math.min(1, 2 * p),
      exact: true,
      z: null,
      rankBiserial,
    };
  }
  const N = n1 + n2;
  const tieTerm = ties.reduce((acc, t) => acc + t ** 3 - t, 0) / (N * (N - 1));
  const sigma = Math.sqrt(((n1 * n2) / 12) * (N + 1 - tieTerm));
  const zRaw = u - (n1 * n2) / 2;
  if (sigma === 0) return null;
  const z = (zRaw - Math.sign(zRaw) * 0.5) / sigma;
  const p = 2 * Math.min(normalCdf(z), normalUpper(z));
  return { test: 'mann-whitney', u, n1, n2, p: Math.min(1, p), exact: false, z, rankBiserial };
}

export interface KruskalResult {
  test: 'kruskal-wallis';
  h: number;
  df: number;
  p: number;
  N: number;
}

/** Kruskal–Wallis H test with tie correction (R kruskal.test; SciPy kruskal). */
export function kruskalWallis(groupsIn: readonly (readonly Maybe[])[]): KruskalResult | null {
  const groups = groupsIn.map(clean).filter((g) => g.length > 0);
  const k = groups.length;
  if (k < 2) return null;
  const all = groups.flat();
  const N = all.length;
  const r = rank(all);
  let h = 0;
  let off = 0;
  for (const g of groups) {
    let rs = 0;
    for (let i = 0; i < g.length; i++) rs += r[off + i];
    off += g.length;
    h += (rs * rs) / g.length;
  }
  h = (12 / (N * (N + 1))) * h - 3 * (N + 1);
  const c = 1 - tieSizes(all).reduce((a, t) => a + t ** 3 - t, 0) / (N ** 3 - N);
  if (c === 0) return null;
  h /= c;
  return { test: 'kruskal-wallis', h, df: k - 1, p: chiSqUpperP(h, k - 1), N };
}
