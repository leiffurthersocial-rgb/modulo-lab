import { gammaQ, ibeta, normalQuantile } from './special';

/** Student-t CDF P(T ≤ t). */
export function tCdf(t: number, df: number): number {
  if (!Number.isFinite(t)) return t > 0 ? 1 : 0;
  const x = df / (df + t * t);
  const tail = 0.5 * ibeta(x, df / 2, 0.5);
  return t > 0 ? 1 - tail : tail;
}

/**
 * Two-sided p-value for a t statistic: P(|T| ≥ |t|) = I_{df/(df+t²)}(df/2, 1/2).
 * Computed from the tail directly (never 1 − cdf), so tiny p-values keep their precision.
 */
export function tTwoSidedP(t: number, df: number): number {
  if (!Number.isFinite(t)) return Number.isNaN(t) ? NaN : 0;
  return Math.min(1, ibeta(df / (df + t * t), df / 2, 0.5));
}

/** Student-t quantile (inverse CDF) by bracketed bisection on tCdf; ~1e-12 accuracy. */
export function tQuantile(p: number, df: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0;
  const z = normalQuantile(p);
  let lo = Math.min(z, -1) * 2;
  let hi = Math.max(z, 1) * 2;
  while (tCdf(lo, df) > p) lo *= 2;
  while (tCdf(hi, df) < p) hi *= 2;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (tCdf(mid, df) < p) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-13 * Math.max(1, Math.abs(mid))) break;
  }
  return (lo + hi) / 2;
}

/** Upper tail of the F distribution P(F ≥ f). */
export function fUpperP(f: number, d1: number, d2: number): number {
  if (!(f > 0)) return 1;
  if (!Number.isFinite(f)) return 0;
  return ibeta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2);
}

/** Upper tail of the χ² distribution P(X ≥ x). */
export function chiSqUpperP(x: number, k: number): number {
  if (!(x > 0)) return 1;
  return gammaQ(k / 2, x / 2);
}
