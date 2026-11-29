/**
 * Additional tests: Wilcoxon signed-rank, χ² test of independence, Fisher's exact (2×2),
 * pairwise post-hoc comparisons with Holm correction, repeated-measures ANOVA and Friedman.
 * Conventions follow R (wilcox.test, chisq.test, fisher.test, p.adjust, friedman.test).
 */
import { completePairs, mean, rank, sd, tieSizes, type Maybe } from './descriptive';
import { chiSqUpperP, fUpperP } from './distributions';
import { logGamma, normalCdf, normalUpper } from './special';
import { mannWhitney, welchTTest } from './tests';

// ---------- Wilcoxon signed-rank (paired, non-parametric) ----------

export interface WilcoxonResult {
  test: 'wilcoxon';
  /** V = sum of ranks of positive differences (x − y), as R reports it. */
  v: number;
  /** Pairs used after dropping zero differences. */
  n: number;
  zeros: number;
  p: number;
  exact: boolean;
  z: number | null;
  /** Matched-pairs rank-biserial correlation (positive ⇒ x tends to exceed y). */
  rankBiserial: number;
}

/** Exact null distribution counts of V for n non-zero, untied differences. */
function signedRankCounts(n: number): number[] {
  const max = (n * (n + 1)) / 2;
  const c = new Float64Array(max + 1);
  c[0] = 1;
  for (let i = 1; i <= n; i++) for (let s = max; s >= i; s--) c[s] += c[s - i];
  return Array.from(c);
}

export function wilcoxonSignedRank(
  xs: readonly Maybe[],
  ys: readonly Maybe[],
): WilcoxonResult | null {
  const [a, b] = completePairs(xs, ys);
  const all = a.map((x, i) => x - b[i]);
  const d = all.filter((x) => x !== 0);
  const zeros = all.length - d.length;
  const n = d.length;
  if (n < 1) return null;
  const r = rank(d.map(Math.abs));
  let v = 0;
  for (let i = 0; i < n; i++) if (d[i] > 0) v += r[i];
  const total = (n * (n + 1)) / 2;
  const rankBiserial = (v - (total - v)) / total;
  const ties = tieSizes(d.map(Math.abs));
  if (n < 50 && ties.length === 0 && zeros === 0) {
    const counts = signedRankCounts(n);
    const all2 = 2 ** n;
    let lower = 0;
    for (let s = 0; s <= v; s++) lower += counts[s];
    let upper = 0;
    for (let s = v; s <= total; s++) upper += counts[s];
    const p = Math.min(1, (2 * Math.min(lower, upper)) / all2);
    return { test: 'wilcoxon', v, n, zeros, p, exact: true, z: null, rankBiserial };
  }
  const zRaw = v - (n * (n + 1)) / 4;
  const sigma = Math.sqrt(
    (n * (n + 1) * (2 * n + 1)) / 24 - ties.reduce((s, t) => s + t ** 3 - t, 0) / 48,
  );
  if (sigma === 0) return null;
  const z = (zRaw - Math.sign(zRaw) * 0.5) / sigma;
  const p = Math.min(1, 2 * Math.min(normalCdf(z), normalUpper(z)));
  return { test: 'wilcoxon', v, n, zeros, p, exact: false, z, rankBiserial };
}

// ---------- Contingency tables ----------

export interface Crosstab {
  rows: string[];
  cols: string[];
  counts: number[][];
  n: number;
}

/** Cross-tabulate two categorical columns (pairwise complete). */
export function crosstab(a: readonly (string | null)[], b: readonly (string | null)[]): Crosstab {
  const coll = new Intl.Collator(undefined, { numeric: true });
  const pairs: [string, string][] = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== null && b[i] !== null) pairs.push([a[i]!, b[i]!]);
  }
  const rows = [...new Set(pairs.map((p) => p[0]))].sort(coll.compare);
  const cols = [...new Set(pairs.map((p) => p[1]))].sort(coll.compare);
  const counts = rows.map(() => cols.map(() => 0));
  for (const [r, c] of pairs) counts[rows.indexOf(r)][cols.indexOf(c)]++;
  return { rows, cols, counts, n: pairs.length };
}

export interface ChiSquareResult {
  test: 'chi-square';
  x2: number;
  df: number;
  p: number;
  yates: boolean;
  /** Cramér's V effect size. */
  cramersV: number;
  expected: number[][];
  /** Share of cells with expected count < 5 (approximation unreliable when > 20%). */
  lowExpectedShare: number;
  n: number;
}

/** Pearson χ² test of independence; Yates continuity correction for 2×2 tables (R default). */
export function chiSquareTest(counts: number[][], yates = true): ChiSquareResult | null {
  const R = counts.length;
  const C = counts[0]?.length ?? 0;
  if (R < 2 || C < 2) return null;
  const rowSum = counts.map((r) => r.reduce((s, x) => s + x, 0));
  const colSum = counts[0].map((_, j) => counts.reduce((s, r) => s + r[j], 0));
  const n = rowSum.reduce((s, x) => s + x, 0);
  if (!n || rowSum.some((x) => x === 0) || colSum.some((x) => x === 0)) return null;
  const expected = counts.map((_, i) => colSum.map((cs) => (rowSum[i] * cs) / n));
  const useYates = yates && R === 2 && C === 2;
  let x2 = 0;
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++) {
      const e = expected[i][j];
      const diff = Math.abs(counts[i][j] - e);
      const d = useYates ? Math.max(0, diff - 0.5) : diff;
      x2 += (d * d) / e;
    }
  const df = (R - 1) * (C - 1);
  const low = expected.flat().filter((e) => e < 5).length / (R * C);
  return {
    test: 'chi-square',
    x2,
    df,
    p: chiSqUpperP(x2, df),
    yates: useYates,
    cramersV: Math.sqrt(x2 / (n * Math.min(R - 1, C - 1))),
    expected,
    lowExpectedShare: low,
    n,
  };
}

const logChoose = (n: number, k: number) => logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);

export interface FisherResult {
  test: 'fisher';
  p: number;
  /** Sample odds ratio (a·d)/(b·c). */
  oddsRatio: number;
}

/** Fisher's exact test for a 2×2 table, two-sided (sum of tables no more likely than observed). */
export function fisherExact(t: number[][]): FisherResult | null {
  if (t.length !== 2 || t[0].length !== 2) return null;
  const [[a, b], [c, d]] = t;
  const r1 = a + b;
  const r2 = c + d;
  const c1 = a + c;
  const n = r1 + r2;
  const lo = Math.max(0, c1 - r2);
  const hi = Math.min(r1, c1);
  const logP = (x: number) => logChoose(r1, x) + logChoose(r2, c1 - x) - logChoose(n, c1);
  const pObs = logP(a);
  let p = 0;
  for (let x = lo; x <= hi; x++) {
    const lp = logP(x);
    if (lp <= pObs + 1e-7) p += Math.exp(lp);
  }
  return { test: 'fisher', p: Math.min(1, p), oddsRatio: (a * d) / (b * c) };
}

// ---------- Multiple comparisons ----------

/** Holm–Bonferroni step-down adjusted p-values (R p.adjust(method = "holm")). */
export function holm(ps: readonly number[]): number[] {
  const m = ps.length;
  const order = ps.map((p, i) => [p, i] as const).sort((x, y) => x[0] - y[0]);
  const out = new Array<number>(m);
  let running = 0;
  order.forEach(([p, i], k) => {
    running = Math.max(running, Math.min(1, (m - k) * p));
    out[i] = running;
  });
  return out;
}

export interface PairwiseRow {
  a: string;
  b: string;
  diff: number | null;
  p: number;
  pAdj: number;
  /** Cohen's d (parametric) or rank-biserial r (non-parametric). */
  effect: number | null;
}

/** All pairwise comparisons between groups: Welch t-tests or Mann–Whitney, Holm-adjusted. */
export function pairwiseComparisons(
  groups: { name: string; values: readonly Maybe[] }[],
  method: 'welch' | 'mann-whitney' = 'welch',
): PairwiseRow[] {
  const rows: Omit<PairwiseRow, 'pAdj'>[] = [];
  for (let i = 0; i < groups.length; i++)
    for (let j = i + 1; j < groups.length; j++) {
      const A = groups[i];
      const B = groups[j];
      if (method === 'welch') {
        const t = welchTTest(A.values, B.values);
        if (t) rows.push({ a: A.name, b: B.name, diff: t.meanDiff, p: t.p, effect: t.d });
      } else {
        const m = mannWhitney(A.values, B.values);
        const da = mean(A.values);
        const db = mean(B.values);
        if (m)
          rows.push({
            a: A.name,
            b: B.name,
            diff: da !== null && db !== null ? da - db : null,
            p: m.p,
            effect: m.rankBiserial,
          });
      }
    }
  const adj = holm(rows.map((r) => r.p));
  return rows.map((r, i) => ({ ...r, pAdj: adj[i] }));
}

// ---------- Repeated measures ----------

/** Keep subjects with a value at every time point; returns matrix [subject][time]. */
export function completeCases(columns: readonly (readonly Maybe[])[]): number[][] {
  const n = Math.min(...columns.map((c) => c.length));
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row = columns.map((c) => c[i]);
    if (row.every((v) => typeof v === 'number' && Number.isFinite(v))) out.push(row as number[]);
  }
  return out;
}

export interface RmAnovaResult {
  test: 'rm-anova';
  f: number;
  df1: number;
  df2: number;
  p: number;
  /** Partial η² = SS_time / (SS_time + SS_error). */
  etaP: number;
  n: number;
  k: number;
  means: number[];
  sds: (number | null)[];
}

/**
 * One-way repeated-measures ANOVA on complete cases (sphericity assumed; no Greenhouse–Geisser
 * correction, so it is stated in the UI).
 */
export function rmAnova(columns: readonly (readonly Maybe[])[]): RmAnovaResult | null {
  const X = completeCases(columns);
  const n = X.length;
  const k = columns.length;
  if (n < 2 || k < 2) return null;
  const gm = X.flat().reduce((s, x) => s + x, 0) / (n * k);
  const colMeans = Array.from({ length: k }, (_, j) => X.reduce((s, r) => s + r[j], 0) / n);
  const rowMeans = X.map((r) => r.reduce((s, x) => s + x, 0) / k);
  const ssTime = n * colMeans.reduce((s, m) => s + (m - gm) ** 2, 0);
  const ssSubj = k * rowMeans.reduce((s, m) => s + (m - gm) ** 2, 0);
  const ssTot = X.flat().reduce((s, x) => s + (x - gm) ** 2, 0);
  const ssErr = ssTot - ssTime - ssSubj;
  const df1 = k - 1;
  const df2 = (n - 1) * (k - 1);
  if (ssErr <= 0) return null;
  const f = ssTime / df1 / (ssErr / df2);
  return {
    test: 'rm-anova',
    f,
    df1,
    df2,
    p: fUpperP(f, df1, df2),
    etaP: ssTime / (ssTime + ssErr),
    n,
    k,
    means: colMeans,
    sds: Array.from({ length: k }, (_, j) => sd(X.map((r) => r[j]))),
  };
}

export interface FriedmanResult {
  test: 'friedman';
  q: number;
  df: number;
  p: number;
  n: number;
  /** Kendall's W (agreement / effect size). */
  w: number;
}

/** Friedman rank test with tie correction (R friedman.test; SciPy friedmanchisquare). */
export function friedman(columns: readonly (readonly Maybe[])[]): FriedmanResult | null {
  const X = completeCases(columns);
  const n = X.length;
  const k = columns.length;
  if (n < 2 || k < 2) return null;
  const R = new Array<number>(k).fill(0);
  let tieSum = 0;
  for (const row of X) {
    const r = rank(row);
    r.forEach((x, j) => (R[j] += x));
    tieSum += tieSizes(row).reduce((s, t) => s + t ** 3 - t, 0);
  }
  let q = (12 / (n * k * (k + 1))) * R.reduce((s, x) => s + x * x, 0) - 3 * n * (k + 1);
  const c = 1 - tieSum / (n * (k ** 3 - k));
  if (c <= 0) return null;
  q /= c;
  return { test: 'friedman', q, df: k - 1, p: chiSqUpperP(q, k - 1), n, w: q / (n * (k - 1)) };
}
