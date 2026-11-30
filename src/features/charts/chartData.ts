/** Chart data preparation, validity rules and the stats overlay. Pure (no DOM). */
import { suggestChartType } from '@/model/defaults';
import { analysisStudy, hasTrialGroups, trialUnitOf, unitSummary } from '@/model/trials';
import { categoryKey, dateMs, numeric, variableLabel } from '@/model/values';
import {
  SUBJECT_COLUMN,
  type ChartSpec,
  type ChartType,
  type Study,
  type Variable,
  type VariableType,
} from '@/model/types';
import {
  describe,
  fmt,
  formatP,
  oneWayAnova,
  pairedTTest,
  pearson,
  rmAnova,
  welchTTest,
} from '@/stats';

export const CHART_TYPES: { id: ChartType; label: string }[] = [
  { id: 'scatter', label: 'Scatter' },
  { id: 'line', label: 'Line' },
  { id: 'bar', label: 'Bar' },
  { id: 'box', label: 'Box' },
  { id: 'violin', label: 'Violin' },
  { id: 'histogram', label: 'Histogram' },
  { id: 'paired', label: 'Paired' },
  { id: 'trajectory', label: 'Trajectory' },
];

type Kind = VariableType | null;
const isCat = (t: Kind) => t === 'category' || t === 'text';

/** Which chart types make sense for the bound variable types. */
export function isValidType(type: ChartType, x: Kind, y: Kind): boolean {
  switch (type) {
    case 'scatter':
      return (x === 'number' || x === 'date') && y === 'number';
    case 'line':
      return (x === 'number' || x === 'date' || isCat(x)) && y === 'number';
    case 'bar':
      return isCat(x) && (y === 'number' || y === null);
    case 'box':
    case 'violin':
      return (isCat(x) || x === null) && y === 'number';
    case 'histogram':
      return (x === 'number' && y === null) || (x === null && y === 'number');
    case 'paired':
      return x === 'number' && y === 'number';
    case 'trajectory':
      return true; // uses its own time-point list, not X/Y
  }
}

export function invalidReason(type: ChartType): string {
  switch (type) {
    case 'scatter':
      return 'Needs two numeric variables (X may be a date)';
    case 'line':
      return 'Needs a numeric Y';
    case 'bar':
      return 'Needs a category on X';
    case 'box':
    case 'violin':
      return 'Needs a numeric Y (and optionally a category on X)';
    case 'histogram':
      return 'Needs exactly one numeric variable';
    case 'paired':
      return 'Needs two numeric variables measured on the same subjects';
    case 'trajectory':
      return 'Needs 2+ numeric time points';
  }
}

export function varById(study: Study, id: string | null): Variable | null {
  if (!id) return null;
  if (id === SUBJECT_COLUMN) return { id, name: 'Subject', type: 'category' };
  return study.variables.find((v) => v.id === id) ?? null;
}

/** Apply a binding change and fix the chart type if it no longer fits. */
export function rebind(
  study: Study,
  spec: ChartSpec,
  patch: Partial<Pick<ChartSpec, 'x' | 'y' | 'group'>>,
): ChartSpec {
  const next = { ...spec, ...patch };
  const x = varById(study, next.x)?.type ?? null;
  const y = varById(study, next.y)?.type ?? null;
  if (!isValidType(next.type, x, y)) next.type = suggestChartType(x, y);
  if (!isValidType(next.type, x, y)) {
    const t = CHART_TYPES.find((c) => isValidType(c.id, x, y));
    if (t) next.type = t.id;
  }
  return next;
}

/** First sensible bindings for a new chart: two numeric vars → scatter. */
export function defaultBindings(study: Study): Pick<ChartSpec, 'x' | 'y' | 'type'> {
  const nums = study.variables.filter((v) => v.type === 'number' && !v.hidden);
  if (nums.length >= 2) return { x: nums[0].id, y: nums[1].id, type: 'scatter' };
  const cat = study.variables.find((v) => v.type === 'category');
  if (cat && nums[0]) return { x: cat.id, y: nums[0].id, type: 'box' };
  if (nums[0]) return { x: nums[0].id, y: null, type: 'histogram' };
  return { x: null, y: null, type: 'scatter' };
}

export interface Datum {
  id: string;
  label: string;
  x: number | Date | string | null;
  y: number | null;
  g: string | null;
}

export function axisValue(
  study: Study,
  varId: string | null,
  subjectIdx: number,
): number | Date | string | null {
  const v = varById(study, varId);
  if (!v) return null;
  const s = study.subjects[subjectIdx];
  const raw = v.id === SUBJECT_COLUMN ? s.label : s.values[v.id];
  if (v.type === 'number') return numeric(raw);
  if (v.type === 'date') {
    const ms = dateMs(raw);
    return ms === null ? null : new Date(ms);
  }
  return categoryKey(raw);
}

export function chartData(study: Study, spec: ChartSpec): Datum[] {
  return study.subjects.map((s, i) => ({
    id: s.id,
    label: s.label,
    x: axisValue(study, spec.x, i),
    y: (() => {
      const v = axisValue(study, spec.y, i);
      return typeof v === 'number' ? v : null;
    })(),
    g: spec.group ? (axisValue(study, spec.group, i) as string | null) : null,
  }));
}

/** Ordered distinct category levels (natural sort). */
export function levels(values: (string | null)[]): string[] {
  const c = new Intl.Collator(undefined, { numeric: true });
  return [...new Set(values.filter((v): v is string => v !== null))].sort(c.compare);
}

export function axisLabel(study: Study, varId: string | null, override: string): string {
  if (override.trim()) return override;
  const v = varById(study, varId);
  return v ? variableLabel(v) : '';
}

export interface ChartStats {
  text: string;
  /** Exact test used + n, for the tooltip / footnote. */
  detail: string;
}

/** The inline stats overlay for a chart (r, R², p, n; or the group test). */
export function chartStats(rawStudy: Study, spec: ChartSpec): ChartStats | null {
  const study = spec.type === 'trajectory' ? rawStudy : analysisStudy(rawStudy);
  const res = chartStatsInner(study, spec);
  if (res && rawStudy !== study && trialUnitOf(rawStudy) === 'trial' && hasTrialGroups(rawStudy)) {
    const u = unitSummary(rawStudy);
    res.detail += ` Each trial counted as one observation (${u.trials} trials from ${u.people} people); trials from one person are not independent.`;
  }
  return res;
}

function chartStatsInner(study: Study, spec: ChartSpec): ChartStats | null {
  const data = chartData(study, spec);
  const xv = varById(study, spec.x);
  const yv = varById(study, spec.y);
  switch (spec.type) {
    case 'scatter': {
      if (xv?.type !== 'number') {
        const n = data.filter((d) => d.x !== null && d.y !== null).length;
        return { text: `n = ${n}`, detail: 'Correlation needs numeric X' };
      }
      const r = pearson(
        data.map((d) => d.x as number | null),
        data.map((d) => d.y),
      );
      if (!r) return null;
      return {
        text: `r = ${fmt(r.r)} · R² = ${fmt(r.r * r.r)} · ${formatP(r.p)} · n = ${r.n}`,
        detail: `Pearson correlation, two-sided t-test (df = ${r.df}); pairwise complete cases.`,
      };
    }
    case 'paired': {
      const t = pairedTTest(
        data.map((d) => d.x as number | null),
        data.map((d) => d.y),
      );
      if (!t) return null;
      return {
        text: `Δ = ${fmt(-t.meanDiff)} · t(${t.df}) = ${fmt(t.t)} · ${formatP(t.p)} · n = ${t.n1}`,
        detail: `Paired t-test on complete pairs (n = ${t.n1}); d_z = ${fmt(t.d)}.`,
      };
    }
    case 'bar':
    case 'box':
    case 'violin': {
      if (!yv || !xv) {
        const d = describe(data.map((x) => x.y));
        return d.n
          ? {
              text: `n = ${d.n} · mean = ${fmt(d.mean)} ± ${fmt(d.sd)} SD`,
              detail: 'Sample SD (n − 1).',
            }
          : null;
      }
      const keys = levels(data.map((d) => d.x as string | null));
      const groups = keys.map((k) => data.filter((d) => d.x === k).map((d) => d.y));
      const ns = groups.map((g) => g.filter((v) => v !== null).length);
      if (keys.length === 2) {
        const w = welchTTest(groups[0], groups[1]);
        if (!w) return null;
        return {
          text: `Welch t(${fmt(w.df, 1)}) = ${fmt(w.t)} · ${formatP(w.p)} · d = ${fmt(w.d)} · n = ${ns.join(' + ')}`,
          detail: `Welch's t-test (unequal variances), ${keys[0]} vs ${keys[1]}; Cohen's d with pooled SD.`,
        };
      }
      if (keys.length > 2) {
        const a = oneWayAnova(groups);
        if (!a) return null;
        return {
          text: `F(${a.dfBetween}, ${a.dfWithin}) = ${fmt(a.f)} · ${formatP(a.p)} · η² = ${fmt(a.etaSq)} · N = ${a.N}`,
          detail: 'One-way ANOVA (assumes equal variances).',
        };
      }
      return null;
    }
    case 'histogram': {
      const vals = data.map((d) => (typeof d.x === 'number' ? d.x : d.y));
      const d = describe(vals);
      return d.n
        ? {
            text: `n = ${d.n} · mean = ${fmt(d.mean)} ± ${fmt(d.sd)} SD`,
            detail: 'Sample SD (n − 1).',
          }
        : null;
    }
    case 'trajectory': {
      const ids = (spec.series ?? []).filter((id) => study.variables.some((v) => v.id === id));
      if (ids.length < 2) return null;
      const cols = ids.map((id) => study.subjects.map((s) => numeric(s.values[id])));
      const a = rmAnova(cols);
      if (!a) return null;
      return {
        text: `RM-ANOVA F(${a.df1}, ${a.df2}) = ${fmt(a.f)} · ${formatP(a.p)} · ηp² = ${fmt(a.etaP)} · n = ${a.n}`,
        detail: `One-way repeated-measures ANOVA on ${a.n} subjects with all ${a.k} time points (sphericity assumed).`,
      };
    }
    case 'line': {
      const n = data.filter((d) => d.x !== null && d.y !== null).length;
      return { text: `n = ${n}`, detail: 'Points are means per X value.' };
    }
  }
}

/** Sensible default time points: series-like names, else the first numeric variables. */
export function defaultSeries(study: Study): string[] {
  // A trial group's T1…Tn are the natural time points
  const group = study.variables.find((v) => v.trialSummary);
  if (group) {
    const trials = study.variables
      .filter((v) => v.trialOf === group.id)
      .sort((a, b) => (a.trialIndex ?? 0) - (b.trialIndex ?? 0));
    if (trials.length >= 2) return trials.map((v) => v.id);
  }
  const nums = study.variables.filter((v) => v.type === 'number' && !v.hidden);
  const series = nums.filter((v) =>
    /(week|wk|day|month|time|t\d|visit|pre|mid|post|baseline|follow)/i.test(v.name),
  );
  return (series.length >= 2 ? series : nums.slice(0, 3)).map((v) => v.id);
}
