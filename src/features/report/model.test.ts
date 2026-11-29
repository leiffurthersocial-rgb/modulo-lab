import { describe, expect, it } from 'vitest';
import { buildSample } from '@/model/samples';
import { buildReport, defaultReportOptions, pdfSafe } from './model';

describe('report model', () => {
  it('builds all sections for a study with groups and charts', () => {
    const s = buildSample('powerlifting', { n: 60 });
    const o = defaultReportOptions(s);
    const blocks = buildReport(s, { ...o, dataAppendix: true }, new Date('2026-11-29'));
    const h2 = blocks.filter((b) => b.t === 'h2').map((b) => (b as { text: string }).text);
    expect(h2).toEqual([
      'Study overview',
      'Descriptive statistics',
      'Charts',
      'Correlations (Pearson r)',
      'Group comparison: Total by Sex',
      'Appendix: data',
    ]);
    expect(blocks.filter((b) => b.t === 'chart')).toHaveLength(s.charts.length);
    expect(blocks.some((b) => b.t === 'interp' && /Welch/.test(b.text))).toBe(true);
    const overview = blocks.find((b) => b.t === 'table')!;
    expect(overview.t === 'table' && overview.note).toMatch(/Total = \[Squat\]/);
  });
  it('splits wide data appendices and adds post-hoc for 3+ groups', () => {
    const s = buildSample('sleep-rt', { n: 60 });
    const chrono = s.variables.find((v) => v.name === 'Chronotype')!;
    const rt = s.variables.find((v) => v.name === 'Mean reaction time')!;
    const blocks = buildReport(s, {
      ...defaultReportOptions(s),
      groups: { outcome: rt.id, group: chrono.id },
      dataAppendix: true,
    });
    expect(blocks.some((b) => b.t === 'h3' && /Pairwise/.test(b.text))).toBe(true);
    expect(blocks.filter((b) => b.t === 'h3' && /^Columns/.test(b.text)).length).toBeGreaterThan(1);
  });
  it('maps symbols to the PDF font range', () => {
    expect(pdfSafe('η² = 0.5 · χ²(2) − ρ ≥ 1 → ok ✓')).toBe(
      'eta² = 0.5 · chi²(2) - rho >= 1 -> ok ?',
    );
  });
});
