import { clean, type Maybe } from './descriptive';
import { normalQuantile, normalUpper } from './special';

export interface ShapiroResult {
  test: 'shapiro-wilk';
  w: number;
  p: number;
  n: number;
}

const poly = (cc: number[], x: number): number => {
  let ret = cc[0];
  if (cc.length > 1) {
    let p = x * cc[cc.length - 1];
    for (let j = cc.length - 2; j > 0; j--) p = (p + cc[j]) * x;
    ret += p;
  }
  return ret;
};

const G = [-2.273, 0.459];
const C1 = [0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056];
const C2 = [0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633];
const C3 = [0.544, -0.39978, 0.025054, -6.714e-4];
const C4 = [1.3822, -0.77857, 0.062767, -0.0020322];
const C5 = [-1.5861, -0.31082, -0.083751, 0.0038915];
const C6 = [-0.4803, -0.082676, 0.0030302];

/**
 * Shapiro–Wilk W test for normality. Port of Royston (1995) Algorithm AS R94, following the C
 * translation used by R's `shapiro.test` (src/library/stats/src/swilk.c). Valid for 3 ≤ n ≤ 5000.
 * Royston notes the p-value approximation is adequate for p < 0.1.
 */
export function shapiroWilk(xs: readonly Maybe[]): ShapiroResult | null {
  const x = clean(xs).sort((a, b) => a - b);
  const n = x.length;
  if (n < 3 || n > 5000) return null;
  const range = x[n - 1] - x[0];
  if (range < 1e-19) return null; // all values identical

  const nn2 = Math.floor(n / 2);
  const a = new Array<number>(nn2 + 1).fill(0); // 1-based
  if (n === 3) {
    a[1] = Math.SQRT1_2;
  } else {
    const an25 = n + 0.25;
    const m = new Array<number>(nn2 + 1).fill(0);
    let summ2 = 0;
    for (let i = 1; i <= nn2; i++) {
      m[i] = normalQuantile((i - 0.375) / an25);
      summ2 += m[i] * m[i];
    }
    summ2 *= 2;
    const ssumm2 = Math.sqrt(summ2);
    const rsn = 1 / Math.sqrt(n);
    const a1 = poly(C1, rsn) - m[1] / ssumm2;
    let i1: number;
    let fac: number;
    if (n > 5) {
      i1 = 3;
      const a2 = -m[2] / ssumm2 + poly(C2, rsn);
      fac = Math.sqrt(
        (summ2 - 2 * m[1] * m[1] - 2 * m[2] * m[2]) / (1 - 2 * a1 * a1 - 2 * a2 * a2),
      );
      a[2] = a2;
    } else {
      i1 = 2;
      fac = Math.sqrt((summ2 - 2 * m[1] * m[1]) / (1 - 2 * a1 * a1));
    }
    a[1] = a1;
    for (let i = i1; i <= nn2; i++) a[i] = -m[i] / fac;
  }

  // W as the squared correlation between data and coefficients
  const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);
  let sx = x[0] / range;
  let sa = -a[1];
  for (let i = 1, j = n - 1; i < n; j--) {
    sx += x[i] / range;
    i++;
    if (i !== j) sa += sign(i - j) * a[Math.min(i, j)];
  }
  sa /= n;
  sx /= n;
  let ssa = 0;
  let ssx = 0;
  let sax = 0;
  for (let i = 1, j = n; i <= n; i++, j--) {
    const asa = i !== j ? sign(i - j) * a[Math.min(i, j)] - sa : -sa;
    const xsx = x[i - 1] / range - sx;
    ssa += asa * asa;
    ssx += xsx * xsx;
    sax += asa * xsx;
  }
  const ssassx = Math.sqrt(ssa * ssx);
  const w1 = ((ssassx - sax) * (ssassx + sax)) / (ssa * ssx);
  const w = 1 - w1;

  if (n === 3) {
    const pi6 = 6 / Math.PI;
    const stqr = Math.PI / 3;
    return { test: 'shapiro-wilk', w, p: Math.max(0, pi6 * (Math.asin(Math.sqrt(w)) - stqr)), n };
  }
  let y = Math.log(w1);
  const lxx = Math.log(n);
  let mu: number;
  let s: number;
  if (n <= 11) {
    const gamma = poly(G, n);
    if (y >= gamma) return { test: 'shapiro-wilk', w, p: 1e-99, n };
    y = -Math.log(gamma - y);
    mu = poly(C3, n);
    s = Math.exp(poly(C4, n));
  } else {
    mu = poly(C5, lxx);
    s = Math.exp(poly(C6, lxx));
  }
  return { test: 'shapiro-wilk', w, p: normalUpper((y - mu) / s), n };
}
