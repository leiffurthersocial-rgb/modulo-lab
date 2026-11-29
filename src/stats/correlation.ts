import { completePairs, rank, type Maybe } from './descriptive';
import { tTwoSidedP } from './distributions';

export interface CorrelationResult {
  method: 'pearson' | 'spearman';
  r: number;
  n: number;
  df: number;
  t: number;
  p: number;
}

function pearsonCore(x: number[], y: number[]): number {
  const n = x.length;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += x[i];
    my += y[i];
  }
  mx /= n;
  my /= n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (sxx === 0 || syy === 0) return NaN;
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
}

function finish(
  method: CorrelationResult['method'],
  r: number,
  n: number,
): CorrelationResult | null {
  if (n < 3 || Number.isNaN(r)) return null;
  const df = n - 2;
  const t = Math.abs(r) === 1 ? Math.sign(r) * Infinity : r * Math.sqrt(df / (1 - r * r));
  return { method, r, n, df, t, p: tTwoSidedP(t, df) };
}

/**
 * Pearson product-moment correlation with pairwise deletion. p-value from t = r√(df/(1−r²)),
 * df = n − 2 (as R cor.test). Returns null if n < 3 or a variable is constant.
 */
export function pearson(xs: readonly Maybe[], ys: readonly Maybe[]): CorrelationResult | null {
  const [x, y] = completePairs(xs, ys);
  return finish('pearson', pearsonCore(x, y), x.length);
}

/**
 * Spearman rank correlation: Pearson on average ranks (correct with ties). p-value via the same
 * t approximation (R cor.test(method = "spearman", exact = FALSE)).
 */
export function spearman(xs: readonly Maybe[], ys: readonly Maybe[]): CorrelationResult | null {
  const [x, y] = completePairs(xs, ys);
  return finish('spearman', pearsonCore(rank(x), rank(y)), x.length);
}

export function correlation(
  method: 'pearson' | 'spearman',
  xs: readonly Maybe[],
  ys: readonly Maybe[],
): CorrelationResult | null {
  return method === 'pearson' ? pearson(xs, ys) : spearman(xs, ys);
}

/** Symmetric correlation matrix (pairwise deletion per cell). */
export function correlationMatrix(
  columns: readonly (readonly Maybe[])[],
  method: 'pearson' | 'spearman' = 'pearson',
): (CorrelationResult | null)[][] {
  const k = columns.length;
  const out: (CorrelationResult | null)[][] = Array.from({ length: k }, () =>
    new Array(k).fill(null),
  );
  for (let i = 0; i < k; i++) {
    for (let j = i; j < k; j++) {
      const r = correlation(method, columns[i], columns[j]);
      out[i][j] = r;
      out[j][i] = r;
    }
  }
  return out;
}
