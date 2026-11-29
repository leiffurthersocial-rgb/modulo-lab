import { completePairs, type Maybe } from './descriptive';
import { fUpperP, tQuantile, tTwoSidedP } from './distributions';

export interface RegressionResult {
  n: number;
  df: number;
  slope: number;
  intercept: number;
  seSlope: number;
  seIntercept: number;
  tSlope: number;
  pSlope: number;
  tIntercept: number;
  pIntercept: number;
  ciSlope: [number, number];
  ciIntercept: [number, number];
  r2: number;
  adjR2: number;
  /** Residual standard error s = √(SSE / (n − 2)). */
  s: number;
  f: number;
  pF: number;
  xMean: number;
  sxx: number;
  x: number[];
  y: number[];
  fitted: number[];
  residuals: number[];
  level: number;
  /** Mean-response confidence band at x: ŷ ± t·s·√(1/n + (x − x̄)²/Sxx). */
  band(x: number): [number, number];
}

/**
 * Ordinary least-squares simple linear regression y = a + b·x with pairwise deletion.
 * Standard errors, t-tests and CIs as in R `summary(lm(y ~ x))` / `confint`.
 */
export function linearRegression(
  xs: readonly Maybe[],
  ys: readonly Maybe[],
  level = 0.95,
): RegressionResult | null {
  const [x, y] = completePairs(xs, ys);
  const n = x.length;
  if (n < 3) return null;
  const xm = x.reduce((a, b) => a + b, 0) / n;
  const ym = y.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - xm) ** 2;
    sxy += (x[i] - xm) * (y[i] - ym);
    syy += (y[i] - ym) ** 2;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const intercept = ym - slope * xm;
  const fitted = x.map((xi) => intercept + slope * xi);
  const residuals = y.map((yi, i) => yi - fitted[i]);
  const sse = residuals.reduce((a, r) => a + r * r, 0);
  const df = n - 2;
  const s = Math.sqrt(sse / df);
  const seSlope = s / Math.sqrt(sxx);
  const seIntercept = s * Math.sqrt(1 / n + (xm * xm) / sxx);
  const tc = tQuantile(1 - (1 - level) / 2, df);
  const tSlope = slope / seSlope;
  const tIntercept = intercept / seIntercept;
  const r2 = syy === 0 ? 1 : 1 - sse / syy;
  const ssr = syy - sse;
  const f = sse === 0 ? Infinity : ssr / (sse / df);
  return {
    n,
    df,
    slope,
    intercept,
    seSlope,
    seIntercept,
    tSlope,
    pSlope: seSlope === 0 ? 0 : tTwoSidedP(tSlope, df),
    tIntercept,
    pIntercept: seIntercept === 0 ? 0 : tTwoSidedP(tIntercept, df),
    ciSlope: [slope - tc * seSlope, slope + tc * seSlope],
    ciIntercept: [intercept - tc * seIntercept, intercept + tc * seIntercept],
    r2,
    adjR2: 1 - ((1 - r2) * (n - 1)) / df,
    s,
    f,
    pF: fUpperP(f, 1, df),
    xMean: xm,
    sxx,
    x,
    y,
    fitted,
    residuals,
    level,
    band(xv: number): [number, number] {
      const yhat = intercept + slope * xv;
      const h = tc * s * Math.sqrt(1 / n + (xv - xm) ** 2 / sxx);
      return [yhat - h, yhat + h];
    },
  };
}
