/** Plain-language one-liners. Always name the test and n; never hide assumptions. */

export function formatP(p: number | null | undefined): string {
  if (p === null || p === undefined || Number.isNaN(p)) return 'p = —';
  if (p < 0.001) return 'p < 0.001';
  if (p < 0.01) return `p = ${p.toFixed(3)}`;
  return `p = ${p.toFixed(2)}`;
}

/** Fixed-digit number with a typographic minus sign (U+2212). */
export function fmt(x: number | null | undefined, digits = 2): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '—';
  const a = Math.abs(x);
  const s = a !== 0 && (a < 10 ** -digits || a >= 1e6) ? x.toExponential(2) : x.toFixed(digits);
  return s.replace(/^-/, '\u2212').replace('e-', 'e\u2212');
}

export const significant = (p: number, alpha = 0.05) => p < alpha;

export function correlationStrength(r: number): string {
  const a = Math.abs(r);
  if (a < 0.1) return 'Negligible';
  if (a < 0.3) return 'Weak';
  if (a < 0.5) return 'Moderate';
  if (a < 0.7) return 'Strong';
  return 'Very strong';
}

export function interpretCorrelation(
  r: number,
  p: number,
  n: number,
  method: 'pearson' | 'spearman',
): string {
  const strength = correlationStrength(r);
  const dir = Math.abs(r) < 0.1 ? '' : r > 0 ? ' positive' : ' negative';
  const name = method === 'pearson' ? 'Pearson r' : 'Spearman ρ';
  const sig = p < 0.05 ? '' : ' (not statistically significant)';
  return `${strength}${dir} correlation${sig}, ${name} = ${fmt(r)}, ${formatP(p)}, n = ${n}.`;
}

export function effectSizeLabel(d: number): string {
  const a = Math.abs(d);
  if (a < 0.2) return 'negligible';
  if (a < 0.5) return 'small';
  if (a < 0.8) return 'medium';
  return 'large';
}

export function interpretDifference(
  p: number,
  d: number | null,
  testName: string,
  nText: string,
): string {
  const sig =
    p < 0.05 ? 'Statistically significant difference' : 'No statistically significant difference';
  const eff = d === null ? '' : `, ${effectSizeLabel(d)} effect (d = ${fmt(d)})`;
  return `${sig}${eff}, ${formatP(p)}. ${testName}, ${nText}.`;
}

export function interpretNormality(p: number, n: number): string {
  if (p < 0.05) {
    return `Evidence against normality (Shapiro–Wilk ${formatP(p)}, n = ${n}); consider a non-parametric test.`;
  }
  const caveat = n < 20 ? ' Small samples have little power to detect non-normality.' : '';
  return `No evidence against normality (Shapiro–Wilk ${formatP(p)}, n = ${n}).${caveat}`;
}
