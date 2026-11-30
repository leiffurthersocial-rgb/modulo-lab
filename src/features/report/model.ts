/**
 * Report model: Study + options → a list of layout-agnostic blocks. The PDF renderer
 * (pdf.ts) turns blocks into pages; keeping this pure makes the content testable.
 */
import type { Study } from '@/model/types';
import { categoryKey, displayValue, isInvalid, numeric, variableLabel } from '@/model/values';
import {
  correlationMatrix,
  describe,
  fmt,
  formatP,
  interpretCorrelation,
  interpretDifference,
  kruskalWallis,
  mannWhitney,
  oneWayAnova,
  pairwiseComparisons,
  shapiroWilk,
  welchTTest,
} from '@/stats';
import { chartStats } from '@/features/charts/chartData';
import {
  analysisStudy,
  hasTrialGroups,
  SUMMARY_LABEL,
  TRIAL_COL,
  trialUnitOf,
  unitSummary,
} from '@/model/trials';

export interface ReportOptions {
  title: string;
  author: string;
  overview: boolean;
  /** "Measurement methods" section from each variable's method text. */
  methods: boolean;
  descriptives: boolean;
  splitBy: string | null;
  correlation: 'off' | 'pearson' | 'spearman';
  charts: string[];
  groups: { outcome: string; group: string } | null;
  dataAppendix: boolean;
}

export type Align = 'l' | 'r';

export type Block =
  | { t: 'title'; text: string; sub: string }
  | { t: 'h2'; text: string }
  | { t: 'h3'; text: string }
  | { t: 'p'; text: string; muted?: boolean }
  | { t: 'interp'; text: string }
  | { t: 'table'; head: string[]; rows: string[][]; align: Align[]; note?: string }
  | { t: 'chart'; chartId: string; title: string; caption: string };

export function defaultReportOptions(study: Study): ReportOptions {
  const nums = study.variables.filter((v) => v.type === 'number');
  const cats = study.variables.filter((v) => v.type === 'category');
  return {
    title: study.name,
    author: '',
    overview: true,
    methods: study.variables.some((v) => v.method?.trim()),
    descriptives: true,
    splitBy: null,
    correlation: nums.length >= 2 ? 'pearson' : 'off',
    charts: study.charts.map((c) => c.id),
    groups:
      nums.length && cats.length ? { outcome: nums[nums.length - 1].id, group: cats[0].id } : null,
    dataAppendix: study.subjects.length <= 200,
  };
}

const TYPE_NAME = { number: 'Number', category: 'Category', text: 'Text', date: 'Date' } as const;
const pCell = (p: number) => formatP(p).replace('p ', '').replace('= ', '');

export function buildReport(raw: Study, o: ReportOptions, now = new Date()): Block[] {
  const blocks: Block[] = [];
  // Analyses follow the study's counting (each trial / per person); overview + appendix use stored data
  const study = analysisStudy(raw);
  const nums = study.variables.filter((v) => v.type === 'number' && v.id !== TRIAL_COL);
  const col = (id: string) => study.subjects.map((s) => numeric(s.values[id]));
  const date = now.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  blocks.push({
    t: 'title',
    text: o.title.trim() || study.name,
    sub: [
      o.author.trim(),
      date,
      `${study.subjects.length} subjects · ${study.variables.length} variables`,
    ]
      .filter(Boolean)
      .join(' · '),
  });

  if (hasTrialGroups(raw)) {
    const u = unitSummary(raw);
    blocks.push({
      t: 'p',
      muted: true,
      text:
        trialUnitOf(raw) === 'trial'
          ? `Counting: each trial is one observation (${u.trials} trials from ${u.people} people). Trials from the same person are not independent.`
          : `Counting: one value per person (${u.people} people), using each measurement's trial summary.`,
    });
  }
  // ---------- Overview ----------
  if (o.overview) {
    blocks.push({ t: 'h2', text: 'Study overview' });
    if (raw.description) blocks.push({ t: 'p', text: raw.description });
    blocks.push({
      t: 'table',
      head: ['Variable', 'Type', 'Unit', 'Present', 'Missing', 'Invalid'],
      align: ['l', 'l', 'l', 'r', 'r', 'r'],
      rows: raw.variables.map((v) => {
        const vals = raw.subjects.map((s) => s.values[v.id] ?? null);
        const missing = vals.filter((x) => x === null || x === '').length;
        const invalid = vals.filter((x) => isInvalid(x, v.type)).length;
        return [
          v.name,
          v.formula !== undefined
            ? `Calculated (${TYPE_NAME[v.type].toLowerCase()})`
            : TYPE_NAME[v.type],
          v.unit ?? '',
          String(vals.length - missing),
          String(missing),
          String(invalid),
        ];
      }),
      note: raw.variables.some((v) => v.formula !== undefined)
        ? 'Calculated columns: ' +
          raw.variables
            .filter((v) => v.formula !== undefined)
            .map((v) => `${v.name} = ${v.formula}`)
            .join('; ')
        : undefined,
    });
  }

  // ---------- Measurement methods ----------
  if (o.methods) {
    const measured = raw.variables.filter((v) => !v.trialOf && v.method?.trim());
    if (measured.length) {
      blocks.push({ t: 'h2', text: 'Measurement methods' });
      for (const v of measured) {
        blocks.push({ t: 'h3', text: v.unit ? `${v.name} (${v.unit})` : v.name });
        blocks.push({ t: 'p', text: v.method!.trim() });
        const details: string[] = [];
        if (v.trialSummary) {
          const n = raw.variables.filter((x) => x.trialOf === v.id).length;
          details.push(
            `Measured up to ${n} times per person (T1–T${n}); summary used per person: ${SUMMARY_LABEL[v.trialSummary].toLowerCase()}.`,
          );
        } else if (v.formula !== undefined) {
          details.push(`Calculated: ${v.name} = ${v.formula}.`);
        }
        const present = raw.subjects.filter((s) =>
          v.trialSummary
            ? raw.variables.some(
                (x) =>
                  x.trialOf === v.id && s.values[x.id] !== null && s.values[x.id] !== undefined,
              )
            : s.values[v.id] !== null && s.values[v.id] !== undefined,
        ).length;
        details.push(`Data from ${present} of ${raw.subjects.length} subjects.`);
        blocks.push({ t: 'p', text: details.join(' '), muted: true });
      }
    }
  }

  // ---------- Descriptives ----------
  if (o.descriptives && nums.length) {
    blocks.push({ t: 'h2', text: 'Descriptive statistics' });
    const by = o.splitBy ? study.variables.find((v) => v.id === o.splitBy) : null;
    const groups = by ? study.subjects.map((s) => categoryKey(s.values[by.id])) : null;
    const levels = groups
      ? [...new Set(groups.filter((g): g is string => g !== null))].sort(
          new Intl.Collator(undefined, { numeric: true }).compare,
        )
      : [null];
    const rows: string[][] = [];
    for (const v of nums) {
      const vals = col(v.id);
      for (const l of levels) {
        const d = describe(groups ? vals.filter((_, i) => groups[i] === l) : vals);
        rows.push([
          variableLabel(v),
          ...(by ? [l ?? ''] : []),
          String(d.n),
          String(d.missing),
          fmt(d.mean),
          fmt(d.sd),
          fmt(d.sem),
          fmt(d.median),
          fmt(d.q1),
          fmt(d.q3),
          fmt(d.min),
          fmt(d.max),
        ]);
      }
    }
    blocks.push({
      t: 'table',
      head: [
        'Variable',
        ...(by ? [by.name] : []),
        'n',
        'Missing',
        'Mean',
        'SD',
        'SEM',
        'Median',
        'Q1',
        'Q3',
        'Min',
        'Max',
      ],
      align: [
        'l',
        ...(by ? (['l'] as Align[]) : []),
        'r',
        'r',
        'r',
        'r',
        'r',
        'r',
        'r',
        'r',
        'r',
        'r',
      ],
      rows,
      note: 'SD = sample standard deviation (n − 1). Quartiles by linear interpolation (R type 7). Missing and invalid values excluded.',
    });
  }

  // ---------- Charts ----------
  const charts = o.charts.map((id) => raw.charts.find((c) => c.id === id)).filter((c) => !!c);
  if (charts.length) {
    blocks.push({ t: 'h2', text: 'Charts' });
    for (const c of charts) {
      const st = chartStats(raw, c);
      blocks.push({
        t: 'chart',
        chartId: c.id,
        title: c.name,
        caption: st ? `${st.text}. ${st.detail}` : '',
      });
    }
  }

  // ---------- Correlation ----------
  if (o.correlation !== 'off' && nums.length >= 2) {
    const method = o.correlation;
    blocks.push({
      t: 'h2',
      text: `Correlations (${method === 'pearson' ? 'Pearson r' : 'Spearman ρ'})`,
    });
    const m = correlationMatrix(
      nums.map((v) => col(v.id)),
      method,
    );
    blocks.push({
      t: 'table',
      head: ['', ...nums.map((v) => v.name)],
      align: ['l', ...nums.map(() => 'r' as Align)],
      rows: nums.map((v, i) => [
        v.name,
        ...nums.map((_, j) => {
          if (i === j) return '—';
          const r = m[i][j];
          if (!r) return 'n/a';
          const stars = r.p < 0.001 ? '***' : r.p < 0.01 ? '**' : r.p < 0.05 ? '*' : '';
          return `${fmt(r.r)}${stars}`;
        }),
      ]),
      note: '* p < 0.05, ** p < 0.01, *** p < 0.001 (two-sided, unadjusted). Pairwise deletion of missing values.',
    });
    // Strongest pairs in words
    const pairs: { a: string; b: string; r: NonNullable<(typeof m)[0][0]> }[] = [];
    for (let i = 0; i < nums.length; i++)
      for (let j = i + 1; j < nums.length; j++)
        if (m[i][j]) pairs.push({ a: nums[i].name, b: nums[j].name, r: m[i][j]! });
    pairs
      .sort((x, y) => Math.abs(y.r.r) - Math.abs(x.r.r))
      .slice(0, 3)
      .forEach((pr) =>
        blocks.push({
          t: 'interp',
          text: `${pr.a} × ${pr.b}: ${interpretCorrelation(pr.r.r, pr.r.p, pr.r.n, method)}`,
        }),
      );
  }

  // ---------- Group comparison ----------
  if (o.groups) {
    const ov = study.variables.find((v) => v.id === o.groups!.outcome);
    const gv = study.variables.find((v) => v.id === o.groups!.group);
    if (ov && gv) {
      blocks.push({ t: 'h2', text: `Group comparison: ${ov.name} by ${gv.name}` });
      const y = col(ov.id);
      const g = study.subjects.map((s) => categoryKey(s.values[gv.id]));
      const lv = [...new Set(g.filter((x): x is string => x !== null))].sort(
        new Intl.Collator(undefined, { numeric: true }).compare,
      );
      const groups = lv
        .map((l) => ({
          level: l,
          vals: y.filter((_, i) => g[i] === l).filter((v): v is number => v !== null),
        }))
        .filter((x) => x.vals.length);
      blocks.push({
        t: 'table',
        head: [gv.name, 'n', 'Mean', 'SD', 'Median', 'Shapiro–Wilk p'],
        align: ['l', 'r', 'r', 'r', 'r', 'r'],
        rows: groups.map((x) => {
          const d = describe(x.vals);
          const sw = shapiroWilk(x.vals);
          return [
            x.level,
            String(d.n),
            fmt(d.mean),
            fmt(d.sd),
            fmt(d.median),
            sw ? pCell(sw.p) : 'n < 3',
          ];
        }),
      });
      const nText = groups.map((x) => `${x.level}: n = ${x.vals.length}`).join(', ');
      if (groups.length === 2) {
        const w = welchTTest(groups[0].vals, groups[1].vals);
        const mw = mannWhitney(groups[0].vals, groups[1].vals);
        if (w) {
          blocks.push({
            t: 'interp',
            text: interpretDifference(w.p, w.d, "Welch's t-test", nText),
          });
          blocks.push({
            t: 'p',
            text: `Mean difference (${groups[0].level} − ${groups[1].level}) = ${fmt(w.meanDiff)}, 95% CI ${fmt(w.ci[0])} to ${fmt(w.ci[1])}; t(${fmt(w.df, 1)}) = ${fmt(w.t)}, ${formatP(w.p)}; Cohen's d = ${fmt(w.d)}, Hedges' g = ${fmt(w.g)}.`,
          });
        }
        if (mw)
          blocks.push({
            t: 'p',
            text: `Non-parametric check: Mann–Whitney U = ${fmt(mw.u, 1)}, ${formatP(mw.p)} (${mw.exact ? 'exact' : 'normal approximation'}), rank-biserial r = ${fmt(mw.rankBiserial)}.`,
          });
      } else if (groups.length > 2) {
        const an = oneWayAnova(groups.map((x) => x.vals));
        const kw = kruskalWallis(groups.map((x) => x.vals));
        if (an)
          blocks.push({
            t: 'interp',
            text: `${an.p < 0.05 ? 'At least one group mean differs' : 'No statistically significant difference between group means'}: one-way ANOVA F(${an.dfBetween}, ${an.dfWithin}) = ${fmt(an.f)}, ${formatP(an.p)}, η² = ${fmt(an.etaSq)}, N = ${an.N}.`,
          });
        if (kw)
          blocks.push({
            t: 'p',
            text: `Non-parametric check: Kruskal–Wallis H(${kw.df}) = ${fmt(kw.h)}, ${formatP(kw.p)}.`,
          });
        const ph = pairwiseComparisons(groups.map((x) => ({ name: x.level, values: x.vals })));
        blocks.push({ t: 'h3', text: 'Pairwise comparisons (Welch t-tests, Holm-adjusted)' });
        blocks.push({
          t: 'table',
          head: ['Comparison', 'Mean diff.', "Cohen's d", 'p', 'p (Holm)'],
          align: ['l', 'r', 'r', 'r', 'r'],
          rows: ph.map((r) => [
            `${r.a} vs ${r.b}`,
            fmt(r.diff),
            fmt(r.effect),
            pCell(r.p),
            pCell(r.pAdj),
          ]),
        });
      }
    }
  }

  // ---------- Data appendix ----------
  if (o.dataAppendix && raw.subjects.length) {
    blocks.push({ t: 'h2', text: 'Appendix: data' });
    const vars = raw.variables.filter((v) => !v.hidden);
    const CHUNK = 7;
    const limit = 500;
    for (let k = 0; k < vars.length || k === 0; k += CHUNK) {
      const part = vars.slice(k, k + CHUNK);
      if (vars.length > CHUNK)
        blocks.push({ t: 'h3', text: `Columns ${k + 1}–${k + part.length} of ${vars.length}` });
      blocks.push({
        t: 'table',
        head: ['Subject', ...part.map((v) => (v.unit ? `${v.name} (${v.unit})` : v.name))],
        align: ['l', ...part.map((v) => (v.type === 'number' ? 'r' : 'l') as Align)],
        rows: raw.subjects
          .slice(0, limit)
          .map((s) => [s.label, ...part.map((v) => displayValue(s.values[v.id]))]),
        note:
          raw.subjects.length > limit
            ? `First ${limit} of ${raw.subjects.length} subjects; export CSV for all data.`
            : undefined,
      });
      if (!vars.length) break;
    }
  }

  blocks.push({
    t: 'p',
    muted: true,
    text: 'Generated with Modulo Lab. Tests are two-sided at α = 0.05. Missing values are excluded pairwise and n is reported for every result.',
  });
  return blocks;
}

/** jsPDF's built-in fonts only cover Windows-1252: map the few symbols outside it. */
export function pdfSafe(s: string): string {
  return s
    .replace(/−/g, '-')
    .replace(/η²/g, 'eta²')
    .replace(/ηp²/g, 'partial eta²')
    .replace(/η/g, 'eta')
    .replace(/χ²/g, 'chi²')
    .replace(/χ/g, 'chi')
    .replace(/ρ/g, 'rho')
    .replace(/α/g, 'alpha')
    .replace(/Δ/g, 'Delta ')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/→/g, '->')
    .split('')
    .map((ch) => {
      const c = ch.charCodeAt(0);
      // Windows-1252: Latin-1 plus a few typographic marks
      return c <= 0xff || '–—‘’“”•…€'.includes(ch) ? ch : '?';
    })
    .join('');
}
