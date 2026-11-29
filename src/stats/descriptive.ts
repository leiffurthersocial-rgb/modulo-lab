/**
 * Descriptive statistics. Every function accepts `(number | null | undefined)[]` and ignores
 * missing / non-finite entries. "SD" is always the SAMPLE standard deviation (divisor n − 1).
 */

export type Maybe = number | null | undefined;

export const clean = (xs: readonly Maybe[]): number[] => {
  const out: number[] = [];
  for (const x of xs) if (typeof x === 'number' && Number.isFinite(x)) out.push(x);
  return out;
};

const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);

export function sum(xs: readonly Maybe[]): number {
  // Neumaier compensated summation
  let s = 0;
  let c = 0;
  for (const x of clean(xs)) {
    const t = s + x;
    c += Math.abs(s) >= Math.abs(x) ? s - t + x : x - t + s;
    s = t;
  }
  return s + c;
}

export function mean(xs: readonly Maybe[]): number | null {
  const v = clean(xs);
  return v.length ? sum(v) / v.length : null;
}

/** Sample variance (n − 1), two-pass for numerical stability. */
export function variance(xs: readonly Maybe[]): number | null {
  const v = clean(xs);
  if (v.length < 2) return null;
  const m = sum(v) / v.length;
  let ss = 0;
  for (const x of v) ss += (x - m) ** 2;
  return ss / (v.length - 1);
}

export function sd(xs: readonly Maybe[]): number | null {
  const v = variance(xs);
  return v === null ? null : Math.sqrt(v);
}

export function sem(xs: readonly Maybe[]): number | null {
  const v = clean(xs);
  const s = sd(v);
  return s === null ? null : s / Math.sqrt(v.length);
}

/** Quantile, R type 7 (linear interpolation; default in R, NumPy, Excel QUARTILE.INC). */
export function quantileSorted(s: readonly number[], p: number): number | null {
  if (!s.length) return null;
  const h = (s.length - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  return s[lo] + (h - lo) * (s[hi] - s[lo]);
}

export function quantile(xs: readonly Maybe[], p: number): number | null {
  return quantileSorted(sorted(clean(xs)), p);
}

export const median = (xs: readonly Maybe[]) => quantile(xs, 0.5);

/** Adjusted Fisher–Pearson skewness G1 (as SPSS, Excel SKEW, SAS; SciPy skew(bias=False)). */
export function skewness(xs: readonly Maybe[]): number | null {
  const v = clean(xs);
  const n = v.length;
  if (n < 3) return null;
  const m = sum(v) / n;
  let m2 = 0;
  let m3 = 0;
  for (const x of v) {
    const d = x - m;
    m2 += d * d;
    m3 += d * d * d;
  }
  m2 /= n;
  m3 /= n;
  if (m2 === 0) return null;
  const g1 = m3 / m2 ** 1.5;
  return (g1 * Math.sqrt(n * (n - 1))) / (n - 2);
}

/** Adjusted excess kurtosis G2 (as SPSS, Excel KURT, SAS; SciPy kurtosis(bias=False)). */
export function kurtosis(xs: readonly Maybe[]): number | null {
  const v = clean(xs);
  const n = v.length;
  if (n < 4) return null;
  const m = sum(v) / n;
  let m2 = 0;
  let m4 = 0;
  for (const x of v) {
    const d2 = (x - m) ** 2;
    m2 += d2;
    m4 += d2 * d2;
  }
  m2 /= n;
  m4 /= n;
  if (m2 === 0) return null;
  const g2 = m4 / (m2 * m2) - 3;
  return (((n + 1) * g2 + 6) * (n - 1)) / ((n - 2) * (n - 3));
}

export interface Descriptives {
  n: number;
  missing: number;
  mean: number | null;
  median: number | null;
  sd: number | null;
  sem: number | null;
  variance: number | null;
  min: number | null;
  max: number | null;
  q1: number | null;
  q3: number | null;
  iqr: number | null;
  skewness: number | null;
  kurtosis: number | null;
}

/** Full descriptive summary. `missing` counts null/undefined/invalid entries in the input. */
export function describe(xs: readonly Maybe[]): Descriptives {
  const v = clean(xs);
  const s = sorted(v);
  const q1 = quantileSorted(s, 0.25);
  const q3 = quantileSorted(s, 0.75);
  return {
    n: v.length,
    missing: xs.length - v.length,
    mean: mean(v),
    median: quantileSorted(s, 0.5),
    sd: sd(v),
    sem: sem(v),
    variance: variance(v),
    min: s.length ? s[0] : null,
    max: s.length ? s[s.length - 1] : null,
    q1,
    q3,
    iqr: q1 !== null && q3 !== null ? q3 - q1 : null,
    skewness: skewness(v),
    kurtosis: kurtosis(v),
  };
}

/** Tukey fences (1.5 × IQR). Returns null when fewer than 4 values (fences meaningless). */
export function tukeyFences(xs: readonly Maybe[]): { lo: number; hi: number } | null {
  const s = sorted(clean(xs));
  if (s.length < 4) return null;
  const q1 = quantileSorted(s, 0.25)!;
  const q3 = quantileSorted(s, 0.75)!;
  const k = 1.5 * (q3 - q1);
  return { lo: q1 - k, hi: q3 + k };
}

/** Average ranks (1-based), ties get the mean of their positions. */
export function rank(xs: readonly number[]): number[] {
  const idx = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(xs.length);
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}

/** Sizes of tie groups (only groups of size > 1). */
export function tieSizes(xs: readonly number[]): number[] {
  const counts = new Map<number, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts.values()].filter((c) => c > 1);
}

/** Pairwise-complete pairs: keeps indices where both x and y are finite numbers. */
export function completePairs(xs: readonly Maybe[], ys: readonly Maybe[]): [number[], number[]] {
  const a: number[] = [];
  const b: number[] = [];
  const n = Math.min(xs.length, ys.length);
  for (let i = 0; i < n; i++) {
    const x = xs[i];
    const y = ys[i];
    if (
      typeof x === 'number' &&
      Number.isFinite(x) &&
      typeof y === 'number' &&
      Number.isFinite(y)
    ) {
      a.push(x);
      b.push(y);
    }
  }
  return [a, b];
}
