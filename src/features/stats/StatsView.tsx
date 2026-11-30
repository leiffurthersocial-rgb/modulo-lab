import * as Plot from '@observablehq/plot';
import { Copy } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { categoryKey, numeric, variableLabel } from '@/model/values';
import type { Study, Variable } from '@/model/types';
import {
  correlationMatrix,
  describe,
  fmt,
  formatP,
  interpretCorrelation,
  interpretDifference,
  interpretNormality,
  kruskalWallis,
  linearRegression,
  mannWhitney,
  normalQuantile,
  oneWayAnova,
  pairedTTest,
  shapiroWilk,
  welchTTest,
  type CorrelationResult,
  type Descriptives,
} from '@/stats';
import { createChart } from '@/store/actions';
import { analysisStudy, hasTrialGroups, TRIAL_COL, trialUnitOf, unitSummary } from '@/model/trials';
import { TrialUnitSwitch } from '@/features/grid/TrialUnitSwitch';
import { useApp } from '@/store/useApp';
import { Button, EmptyState, Segmented } from '@/ui/controls';
import { Assumption, Card, Empty, Interpretation, KV, PlotHost, Select } from './parts';
import { CategoricalSection, PostHoc, RepeatedSection, WilcoxonCard } from './StatsExtra';

type Section =
  'descriptives' | 'correlation' | 'regression' | 'groups' | 'categories' | 'normality';

const SECTIONS: { value: Section; label: string }[] = [
  { value: 'descriptives', label: 'Descriptives' },
  { value: 'correlation', label: 'Correlation' },
  { value: 'regression', label: 'Regression' },
  { value: 'groups', label: 'Compare groups' },
  { value: 'categories', label: 'Categories' },
  { value: 'normality', label: 'Normality' },
];

const col = (study: Study, id: string | null) =>
  study.subjects.map((s) => (id ? numeric(s.values[id]) : null));
const cats = (study: Study, id: string | null) =>
  study.subjects.map((s) => (id ? categoryKey(s.values[id]) : null));
const levelsOf = (vals: (string | null)[]) =>
  [...new Set(vals.filter((v): v is string => v !== null))].sort(
    new Intl.Collator(undefined, { numeric: true }).compare,
  );

const plotStyle = {
  fontFamily: 'inherit',
  fontSize: '11px',
  color: 'var(--text-2)',
  background: 'transparent',
};

export default function StatsView() {
  const raw = useApp((s) => s.study)!;
  // Trial studies: every trial is an observation (default) or one summary value per person
  const study = analysisStudy(raw);
  const perTrial = hasTrialGroups(raw) && trialUnitOf(raw) === 'trial';
  const units = unitSummary(raw);
  const [section, setSection] = useState<Section>('descriptives');
  // The synthetic trial number is only meaningful as a predictor (regression), not as an outcome
  const allNums = study.variables.filter((v) => v.type === 'number');
  const nums = allNums.filter((v) => v.id !== TRIAL_COL);
  const catsVars = study.variables.filter((v) => v.type === 'category' || v.type === 'text');

  if (!nums.length) {
    return (
      <EmptyState title="Nothing to analyse yet">
        Add at least one numeric variable with some values in the Data tab.
      </EmptyState>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto scrollbar-thin">
      <div className="mx-auto max-w-[1080px] px-6 pb-16 pt-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Segmented<Section>
            ariaLabel="Analysis"
            size="md"
            value={section}
            onChange={setSection}
            options={SECTIONS}
          />
          <span className="flex flex-wrap items-center gap-3">
            <TrialUnitSwitch />
            <span className="text-xs text-fg-3">
              Missing values are excluded pairwise; n is shown for every result.
            </span>
          </span>
        </div>
        {perTrial && (
          <p
            className="-mt-2 mb-4 rounded border border-line bg-surface px-3 py-2 text-xs text-fg-2"
            data-testid="trial-unit-note"
          >
            Counting each trial as one observation: {units.trials} trials from {units.people}{' '}
            people. Trials from the same person aren’t independent, so p-values can look more
            convincing than they are. For group comparisons switch to{' '}
            <span className="font-medium text-fg">Per person</span> for the safer analysis.
          </p>
        )}
        {section === 'descriptives' && (
          <DescriptivesSection study={study} nums={nums} cats={catsVars} />
        )}
        {section === 'correlation' && <CorrelationSection study={study} nums={nums} />}
        {section === 'regression' && <RegressionSection study={study} nums={allNums} />}
        {section === 'groups' && <GroupsSection study={study} nums={nums} cats={catsVars} />}
        {section === 'categories' && <CategoricalSection study={study} cats={catsVars} />}
        {section === 'normality' && <NormalitySection study={study} nums={nums} />}
      </div>
    </div>
  );
}

// ---------- Descriptives ----------

const DESC_COLS: { key: keyof Descriptives; label: string; title?: string }[] = [
  { key: 'n', label: 'n' },
  { key: 'missing', label: 'Missing' },
  { key: 'mean', label: 'Mean' },
  { key: 'sd', label: 'SD', title: 'Sample standard deviation (n − 1)' },
  { key: 'sem', label: 'SEM' },
  { key: 'variance', label: 'Var', title: 'Sample variance (n − 1)' },
  { key: 'median', label: 'Median' },
  { key: 'q1', label: 'Q1', title: 'Quartiles: linear interpolation (R type 7)' },
  { key: 'q3', label: 'Q3' },
  { key: 'iqr', label: 'IQR' },
  { key: 'min', label: 'Min' },
  { key: 'max', label: 'Max' },
  { key: 'skewness', label: 'Skew', title: 'Adjusted Fisher–Pearson G1' },
  { key: 'kurtosis', label: 'Kurt', title: 'Excess kurtosis G2 (normal = 0)' },
];

function DescriptivesSection({
  study,
  nums,
  cats: catVars,
}: {
  study: Study;
  nums: Variable[];
  cats: Variable[];
}) {
  const [by, setBy] = useState<string | null>(null);
  const showToast = useApp((s) => s.showToast);
  const rows = useMemo(() => {
    const out: { label: string; sub?: string; d: Descriptives }[] = [];
    const groups = by ? cats(study, by) : null;
    const lv = groups ? levelsOf(groups) : [null];
    for (const v of nums) {
      const vals = col(study, v.id);
      for (const l of lv) {
        const subset = groups ? vals.filter((_, i) => groups[i] === l) : vals;
        // "missing" counts empty or invalid cells in this column
        out.push({ label: variableLabel(v), sub: l ?? undefined, d: describe(subset) });
      }
    }
    return out;
  }, [study, nums, by]);

  const copy = () => {
    const header = ['Variable', ...(by ? ['Group'] : []), ...DESC_COLS.map((c) => c.label)];
    const lines = rows.map((r) => [
      r.label,
      ...(by ? [r.sub ?? ''] : []),
      ...DESC_COLS.map((c) => {
        const v = r.d[c.key];
        return v === null ? '' : String(v);
      }),
    ]);
    void navigator.clipboard.writeText([header, ...lines].map((l) => l.join('\t')).join('\n'));
    showToast({ message: 'Table copied, paste into Excel or Sheets' });
  };

  return (
    <Card title="Descriptive statistics" test="SD/variance use n − 1">
      <div className="mb-3 flex items-center justify-between gap-3">
        <Select
          id="desc-by"
          label="Split by"
          value={by}
          onChange={setBy}
          options={catVars}
          allowNone="None"
        />
        <Button size="sm" variant="ghost" icon={<Copy size={13} />} onClick={copy}>
          Copy table
        </Button>
      </div>
      <div className="-mx-4 overflow-x-auto scrollbar-thin">
        <table className="w-full min-w-[900px] border-collapse text-sm" data-testid="descriptives">
          <thead>
            <tr className="border-y border-line bg-surface text-xs text-fg-2">
              <th className="px-4 py-2 text-left font-medium">Variable</th>
              {by && <th className="px-2 py-2 text-left font-medium">Group</th>}
              {DESC_COLS.map((c) => (
                <th key={c.key} title={c.title} className="px-2 py-2 text-right font-medium">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-line last:border-0 hover:bg-surface">
                <td className="whitespace-nowrap px-4 py-1.5 font-medium">{r.label}</td>
                {by && <td className="px-2 py-1.5 text-fg-2">{r.sub}</td>}
                {DESC_COLS.map((c) => {
                  const v = r.d[c.key];
                  return (
                    <td key={c.key} className="px-2 py-1.5 text-right tnum">
                      {c.key === 'n' || c.key === 'missing' ? v : fmt(v as number | null, 2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ---------- Correlation ----------

function cellColor(r: number): string {
  const a = Math.min(1, Math.abs(r));
  const base = r >= 0 ? '0.55 0.14 255' : '0.66 0.15 50';
  return `oklch(${base} / ${(a * 0.85).toFixed(3)})`;
}

function CorrelationSection({ study, nums }: { study: Study; nums: Variable[] }) {
  const [method, setMethod] = useState<'pearson' | 'spearman'>('pearson');
  const [sel, setSel] = useState<[number, number] | null>(null);
  const lastPointer = useRef('mouse');
  const wasSelected = useRef(false);
  const m = useMemo(
    () =>
      correlationMatrix(
        nums.map((v) => col(study, v.id)),
        method,
      ),
    [study, nums, method],
  );
  const openScatter = (i: number, j: number) => {
    const existing = study.charts.find(
      (c) => c.type === 'scatter' && c.x === nums[i].id && c.y === nums[j].id,
    );
    if (existing) {
      useApp.getState().setActiveChart(existing.id);
      useApp.getState().setTab('charts');
    } else
      createChart({
        name: `${nums[j].name} vs ${nums[i].name}`,
        type: 'scatter',
        x: nums[i].id,
        y: nums[j].id,
      });
  };
  const selected: CorrelationResult | null = sel ? m[sel[0]][sel[1]] : null;
  if (nums.length < 2)
    return (
      <Card title="Correlation matrix">
        <Empty>Needs at least two numeric variables.</Empty>
      </Card>
    );
  return (
    <div className="space-y-4">
      <Card
        title="Correlation matrix"
        test={
          method === 'pearson'
            ? 'Pearson r, two-sided t-test'
            : 'Spearman ρ (average ranks), t approximation'
        }
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Segmented<'pearson' | 'spearman'>
            ariaLabel="Correlation method"
            value={method}
            onChange={setMethod}
            options={[
              { value: 'pearson', label: 'Pearson' },
              { value: 'spearman', label: 'Spearman' },
            ]}
          />
          <span className="text-xs text-fg-3">
            Click a cell to open its scatter plot (on touch: tap to explain, tap again to open).
            Pairwise deletion.
          </span>
        </div>
        <div className="overflow-x-auto scrollbar-thin">
          <div
            role="grid"
            aria-label="Correlation matrix"
            className="inline-grid gap-px"
            style={{
              gridTemplateColumns: `minmax(120px, auto) repeat(${nums.length}, minmax(64px, 88px))`,
            }}
          >
            <div />
            {nums.map((v) => (
              <div
                key={v.id}
                className="truncate px-1 pb-1 text-center text-xs text-fg-2"
                title={v.name}
              >
                {v.name}
              </div>
            ))}
            {nums.map((row, i) => (
              <div key={row.id} role="row" className="contents">
                <div className="truncate py-2 pr-3 text-right text-xs text-fg-2" title={row.name}>
                  {row.name}
                </div>
                {nums.map((c, j) => {
                  const r = m[i][j];
                  const diag = i === j;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="gridcell"
                      disabled={diag || !r}
                      onMouseEnter={() => !diag && r && setSel([i, j])}
                      onFocus={() => !diag && r && setSel([i, j])}
                      onPointerDown={(e) => {
                        lastPointer.current = e.pointerType;
                        // remember selection state before focus/hover changes it
                        wasSelected.current = sel?.[0] === i && sel?.[1] === j;
                      }}
                      onClick={() => {
                        // Touch: first tap explains the cell, second tap opens its scatter
                        if (lastPointer.current !== 'mouse' && !wasSelected.current) setSel([i, j]);
                        else openScatter(i, j);
                        lastPointer.current = 'mouse';
                      }}
                      aria-label={
                        r
                          ? `${row.name} and ${c.name}: r = ${fmt(r.r)}, ${formatP(r.p)}, n = ${r.n}`
                          : `${row.name} and ${c.name}: not enough data`
                      }
                      className="flex h-11 flex-col items-center justify-center rounded-[3px] text-xs tnum outline-offset-0 transition-[outline] enabled:hover:outline enabled:hover:outline-2 enabled:hover:outline-accent"
                      style={{
                        background: diag ? 'var(--muted)' : r ? cellColor(r.r) : 'var(--surface)',
                        color: r && Math.abs(r.r) > 0.6 && !diag ? 'white' : undefined,
                      }}
                    >
                      {diag ? (
                        <span className="text-fg-3">—</span>
                      ) : r ? (
                        <>
                          <span className="font-medium">{fmt(r.r)}</span>
                          <span className="text-[10px] opacity-75">
                            {r.p < 0.001
                              ? '***'
                              : r.p < 0.01
                                ? '**'
                                : r.p < 0.05
                                  ? '*'
                                  : `n ${r.n}`}
                          </span>
                        </>
                      ) : (
                        <span className="text-fg-3">n/a</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 min-h-[44px]">
          {selected && sel ? (
            <Interpretation>
              <span className="font-medium">
                {nums[sel[0]].name} × {nums[sel[1]].name}:{' '}
              </span>
              {interpretCorrelation(selected.r, selected.p, selected.n, method)}
            </Interpretation>
          ) : (
            <Assumption>
              * p &lt; 0.05 · ** p &lt; 0.01 · *** p &lt; 0.001 (unadjusted for multiple
              comparisons). Hover a cell for a plain-language summary.
            </Assumption>
          )}
        </div>
      </Card>
    </div>
  );
}

// ---------- Regression ----------

function RegressionSection({ study, nums }: { study: Study; nums: Variable[] }) {
  // Trial studies (each trial counted): default to "does it change over trials?" = Y ~ Trial
  const trialX = nums.find((v) => v.id === TRIAL_COL);
  const trialY = nums.find((v) => v.trialSummary);
  const defX = (trialX && trialY ? trialX : nums[0])?.id ?? null;
  const defY = (trialX && trialY ? trialY : (nums[1] ?? nums[0]))?.id ?? null;
  const [xSel, setX] = useState<string | null>(defX);
  const [ySel, setY] = useState<string | null>(defY);
  const x = xSel && nums.some((v) => v.id === xSel) ? xSel : defX;
  const y = ySel && nums.some((v) => v.id === ySel) ? ySel : defY;
  const xv = nums.find((v) => v.id === x);
  const yv = nums.find((v) => v.id === y);
  const res = useMemo(
    () => (x && y && x !== y ? linearRegression(col(study, x), col(study, y)) : null),
    [study, x, y],
  );
  const resNorm = useMemo(() => (res ? shapiroWilk(res.residuals) : null), [res]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-4">
        <Select id="reg-x" label="Predictor X" value={x} onChange={setX} options={nums} />
        <Select id="reg-y" label="Outcome Y" value={y} onChange={setY} options={nums} />
      </div>
      {!res || !xv || !yv ? (
        <Card title="Linear regression">
          <Empty>Pick two different numeric variables with at least 3 complete pairs.</Empty>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Linear regression" test={`OLS · n = ${res.n} complete pairs`}>
            <div className="space-y-4">
              <Interpretation>
                Each +1 {xv.unit ?? 'unit'} of {xv.name} is associated with{' '}
                {res.slope >= 0 ? '+' : ''}
                {fmt(res.slope)} {yv.unit ?? ''} {yv.name} (95% CI {fmt(res.ciSlope[0])} to{' '}
                {fmt(res.ciSlope[1])}), R² = {fmt(res.r2)}, {formatP(res.pSlope)}, n = {res.n}.
              </Interpretation>
              <table className="w-full text-sm tnum">
                <thead>
                  <tr className="border-b border-line text-xs text-fg-2">
                    <th className="py-1.5 text-left font-medium" />
                    <th className="py-1.5 text-right font-medium">Estimate</th>
                    <th className="py-1.5 text-right font-medium">SE</th>
                    <th className="py-1.5 text-right font-medium">95% CI</th>
                    <th className="py-1.5 text-right font-medium">t</th>
                    <th className="py-1.5 text-right font-medium">p</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    [
                      'Intercept',
                      res.intercept,
                      res.seIntercept,
                      res.ciIntercept,
                      res.tIntercept,
                      res.pIntercept,
                    ] as const,
                    [
                      `Slope (${xv.name})`,
                      res.slope,
                      res.seSlope,
                      res.ciSlope,
                      res.tSlope,
                      res.pSlope,
                    ] as const,
                  ].map(([k, est, se, ci, t, p]) => (
                    <tr key={k} className="border-b border-line last:border-0">
                      <td className="py-1.5 text-fg-2">{k}</td>
                      <td className="py-1.5 text-right">{fmt(est, 3)}</td>
                      <td className="py-1.5 text-right">{fmt(se, 3)}</td>
                      <td className="py-1.5 text-right">
                        {fmt(ci[0])} – {fmt(ci[1])}
                      </td>
                      <td className="py-1.5 text-right">{fmt(t)}</td>
                      <td className="py-1.5 text-right">
                        {formatP(p).replace('p ', '').replace('= ', '')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <KV
                rows={[
                  ['R² / adjusted R²', `${fmt(res.r2, 3)} / ${fmt(res.adjR2, 3)}`],
                  ['Residual SE', `${fmt(res.s, 3)} on ${res.df} df`],
                  ['F statistic', `${fmt(res.f)} on 1 and ${res.df} df, ${formatP(res.pF)}`],
                  [
                    'Residual normality',
                    resNorm ? `Shapiro–Wilk W = ${fmt(resNorm.w, 3)}, ${formatP(resNorm.p)}` : '—',
                  ],
                ]}
              />
              <Assumption>
                Assumes a linear relationship, independent observations, constant residual variance
                and roughly normal residuals. Check the residual plot for curvature or funnel
                shapes.
              </Assumption>
            </div>
          </Card>
          <Card title="Residuals vs fitted">
            <PlotHost
              deps={[res]}
              make={() =>
                Plot.plot({
                  width: 460,
                  height: 300,
                  marginLeft: 48,
                  style: plotStyle,
                  grid: true,
                  x: { label: `Fitted ${yv.name}`, labelArrow: 'none', labelAnchor: 'center' },
                  y: { label: 'Residual', labelArrow: 'none', labelAnchor: 'center' },
                  marks: [
                    Plot.ruleY([0], { stroke: 'var(--border-strong)' }),
                    Plot.dot(
                      res.fitted.map((f, i) => ({ f, r: res.residuals[i] })),
                      { x: 'f', y: 'r', fill: 'var(--accent)', r: 3.5 },
                    ),
                  ],
                })
              }
              className="[&_svg]:h-auto [&_svg]:max-w-full"
            />
          </Card>
        </div>
      )}
    </div>
  );
}

// ---------- Group comparison ----------

function GroupsSection({
  study,
  nums,
  cats: catVars,
}: {
  study: Study;
  nums: Variable[];
  cats: Variable[];
}) {
  const [mode, setMode] = useState<'between' | 'paired' | 'repeated'>(
    catVars.length ? 'between' : 'paired',
  );
  // Selections fall back to defaults when their column disappears (e.g. after switching how
  // trials are counted). Default outcome: a trial measurement if there is one.
  const defOutcome =
    (nums.find((v) => v.trialSummary) ?? nums[nums.length > 1 ? nums.length - 1 : 0])?.id ?? null;
  const [outcomeSel, setOutcome] = useState<string | null>(defOutcome);
  const [groupSel, setGroup] = useState<string | null>(catVars[0]?.id ?? null);
  const [aSel, setA] = useState<string | null>(nums[nums.length - 2]?.id ?? nums[0]?.id ?? null);
  const [bSel, setB] = useState<string | null>(nums[nums.length - 1]?.id ?? null);
  const valid = (id: string | null, list: Variable[], fallback: string | null) =>
    id && list.some((v) => v.id === id) ? id : fallback;
  const outcome = valid(outcomeSel, nums, defOutcome);
  const group = valid(groupSel, catVars, catVars[0]?.id ?? null);
  const a = valid(aSel, nums, nums[nums.length - 2]?.id ?? nums[0]?.id ?? null);
  const b = valid(bSel, nums, nums[nums.length - 1]?.id ?? null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <Segmented<'between' | 'paired' | 'repeated'>
          ariaLabel="Design"
          value={mode}
          onChange={setMode}
          options={[
            {
              value: 'between',
              label: 'Independent groups',
              disabled: !catVars.length,
              title: catVars.length ? undefined : 'Needs a category variable',
            },
            { value: 'paired', label: 'Paired (2 times)', disabled: nums.length < 2 },
            { value: 'repeated', label: 'Repeated (3+ times)', disabled: nums.length < 2 },
          ]}
        />
        {mode === 'repeated' ? null : mode === 'between' ? (
          <>
            <Select
              id="g-out"
              label="Outcome"
              value={outcome}
              onChange={setOutcome}
              options={nums}
            />
            <Select
              id="g-grp"
              label="Grouped by"
              value={group}
              onChange={setGroup}
              options={catVars}
            />
          </>
        ) : (
          <>
            <Select id="p-a" label="Before / A" value={a} onChange={setA} options={nums} />
            <Select id="p-b" label="After / B" value={b} onChange={setB} options={nums} />
          </>
        )}
      </div>
      {mode === 'repeated' ? (
        <RepeatedSection study={study} nums={nums} />
      ) : mode === 'between' ? (
        <Between study={study} outcome={outcome} group={group} />
      ) : (
        <Paired study={study} a={a} b={b} />
      )}
    </div>
  );
}

function Between({
  study,
  outcome,
  group,
}: {
  study: Study;
  outcome: string | null;
  group: string | null;
}) {
  const ov = study.variables.find((v) => v.id === outcome);
  const gv = study.variables.find((v) => v.id === group);
  const data = useMemo(() => {
    if (!outcome || !group) return null;
    const y = col(study, outcome);
    const g = cats(study, group);
    const lv = levelsOf(g);
    return lv.map((l) => ({
      level: l,
      vals: y.filter((_, i) => g[i] === l).filter((v): v is number => v !== null),
    }));
  }, [study, outcome, group]);
  if (!ov || !gv || !data)
    return (
      <Card title="Compare groups">
        <Empty>Pick an outcome and a grouping variable.</Empty>
      </Card>
    );
  const groups = data.filter((d) => d.vals.length > 0);
  const normal = groups.map((g) => ({ level: g.level, sw: shapiroWilk(g.vals) }));
  const nonNormal = normal.some((n) => n.sw && n.sw.p < 0.05);
  const nText = groups.map((g) => `${g.level}: n = ${g.vals.length}`).join(', ');

  let main: React.ReactNode = <Empty>Needs at least two groups with data.</Empty>;
  if (groups.length === 2) {
    const w = welchTTest(groups[0].vals, groups[1].vals);
    const mw = mannWhitney(groups[0].vals, groups[1].vals);
    main = w ? (
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Welch's t-test" test="unequal variances, two-sided">
          <div className="space-y-3">
            <Interpretation tone={nonNormal ? 'warn' : 'default'}>
              {interpretDifference(w.p, w.d, `Welch's t-test`, nText)}
            </Interpretation>
            <KV
              rows={[
                [`Mean difference (${groups[0].level} − ${groups[1].level})`, fmt(w.meanDiff)],
                ['95% CI of difference', `${fmt(w.ci[0])} to ${fmt(w.ci[1])}`],
                ['t (df)', `${fmt(w.t)} (${fmt(w.df, 1)})`],
                ['p', formatP(w.p)],
                ["Cohen's d / Hedges' g", `${fmt(w.d)} / ${fmt(w.g)}`],
              ]}
            />
          </div>
        </Card>
        <Card
          title="Mann–Whitney U"
          test={mw?.exact ? 'exact p' : 'normal approx., tie & continuity corrected'}
        >
          {mw ? (
            <div className="space-y-3">
              <Interpretation>
                {mw.p < 0.05 ? 'Distributions differ' : 'No statistically significant difference'} (
                {formatP(mw.p)}), rank-biserial r = {fmt(mw.rankBiserial)}. Mann–Whitney U, {nText}.
              </Interpretation>
              <KV
                rows={[
                  [`U (${groups[0].level})`, fmt(mw.u, 1)],
                  ['p', formatP(mw.p)],
                  ...(mw.z !== null ? [['z', fmt(mw.z)] as [string, string]] : []),
                ]}
              />
              <Assumption>
                Non-parametric alternative: no normality assumption; compares rank distributions.
              </Assumption>
            </div>
          ) : (
            <Empty>Not enough data.</Empty>
          )}
        </Card>
      </div>
    ) : (
      <Empty>Each group needs at least 2 values with some variation.</Empty>
    );
  } else if (groups.length > 2) {
    const an = oneWayAnova(groups.map((g) => g.vals));
    const kw = kruskalWallis(groups.map((g) => g.vals));
    main = (
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="One-way ANOVA" test="equal variances assumed">
          {an ? (
            <div className="space-y-3">
              <Interpretation tone={nonNormal ? 'warn' : 'default'}>
                {an.p < 0.05
                  ? 'At least one group mean differs'
                  : 'No statistically significant difference between group means'}
                , F({an.dfBetween}, {an.dfWithin}) = {fmt(an.f)}, {formatP(an.p)}, η² ={' '}
                {fmt(an.etaSq)}. One-way ANOVA, N = {an.N}.
              </Interpretation>
              <KV
                rows={[
                  ['F', fmt(an.f)],
                  ['df', `${an.dfBetween}, ${an.dfWithin}`],
                  ['p', formatP(an.p)],
                  ['η²', fmt(an.etaSq, 3)],
                ]}
              />
              <Assumption>
                Does not say which groups differ; follow up with pairwise comparisons (adjust for
                multiplicity).
              </Assumption>
            </div>
          ) : (
            <Empty>Not enough data.</Empty>
          )}
        </Card>
        <Card title="Kruskal–Wallis H" test="tie-corrected, χ² approximation">
          {kw ? (
            <div className="space-y-3">
              <Interpretation>
                {kw.p < 0.05
                  ? 'At least one distribution differs'
                  : 'No statistically significant difference'}{' '}
                (H = {fmt(kw.h)}, df = {kw.df}, {formatP(kw.p)}, N = {kw.N}).
              </Interpretation>
              <Assumption>Non-parametric alternative to one-way ANOVA.</Assumption>
            </div>
          ) : (
            <Empty>Not enough data.</Empty>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card title={`${ov.name} by ${gv.name}`} test="group summaries">
        <table className="w-full text-sm tnum">
          <thead>
            <tr className="border-b border-line text-xs text-fg-2">
              {['Group', 'n', 'Mean', 'SD', 'Median', 'Shapiro–Wilk p'].map((h, i) => (
                <th key={h} className={`py-1.5 font-medium ${i ? 'text-right' : 'text-left'}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g, i) => {
              const d = describe(g.vals);
              const sw = normal[i].sw;
              return (
                <tr key={g.level} className="border-b border-line last:border-0">
                  <td className="py-1.5">{g.level}</td>
                  <td className="py-1.5 text-right">{d.n}</td>
                  <td className="py-1.5 text-right">{fmt(d.mean)}</td>
                  <td className="py-1.5 text-right">{fmt(d.sd)}</td>
                  <td className="py-1.5 text-right">{fmt(d.median)}</td>
                  <td className={`py-1.5 text-right ${sw && sw.p < 0.05 ? 'text-warn' : ''}`}>
                    {sw ? formatP(sw.p).replace('p ', '').replace('= ', '') : 'n < 3'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {nonNormal && (
          <p className="mt-3 text-xs text-fg-2">
            At least one group deviates from normality (Shapiro–Wilk p &lt; 0.05). Prefer the
            non-parametric result.
          </p>
        )}
      </Card>
      {main}
      {groups.length > 2 && <PostHoc groups={groups} />}
    </div>
  );
}

function Paired({ study, a, b }: { study: Study; a: string | null; b: string | null }) {
  const av = study.variables.find((v) => v.id === a);
  const bv = study.variables.find((v) => v.id === b);
  const res = useMemo(
    () => (a && b && a !== b ? pairedTTest(col(study, a), col(study, b)) : null),
    [study, a, b],
  );
  const diffs = useMemo(() => {
    if (!a || !b) return [];
    const x = col(study, a);
    const y = col(study, b);
    return x
      .map((v, i) => (v !== null && y[i] !== null ? y[i]! - v : null))
      .filter((v): v is number => v !== null);
  }, [study, a, b]);
  const sw = shapiroWilk(diffs);
  if (!av || !bv || !res)
    return (
      <Card title="Paired t-test">
        <Empty>
          Pick two different numeric variables measured on the same subjects (≥ 2 complete pairs).
        </Empty>
      </Card>
    );
  const missing = study.subjects.length - res.n1;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card
        title="Paired t-test"
        test={`two-sided · ${res.n1} complete pairs${missing ? ` (${missing} excluded)` : ''}`}
      >
        <div className="space-y-3">
          <Interpretation tone={sw && sw.p < 0.05 ? 'warn' : 'default'}>
            {interpretDifference(res.p, res.d, 'Paired t-test', `n = ${res.n1} pairs`)} Mean change{' '}
            {bv.name} − {av.name} = {fmt(-res.meanDiff)}.
          </Interpretation>
          <KV
            rows={[
              [`Mean difference (${bv.name} − ${av.name})`, fmt(-res.meanDiff)],
              ['95% CI', `${fmt(-res.ci[1])} to ${fmt(-res.ci[0])}`],
              ['t (df)', `${fmt(-res.t)} (${res.df})`],
              ['p', formatP(res.p)],
              ['Effect size d_z', fmt(Math.abs(res.d))],
              ['Normality of differences', sw ? `W = ${fmt(sw.w, 3)}, ${formatP(sw.p)}` : 'n < 3'],
            ]}
          />
          <Assumption>
            Assumes the paired differences are roughly normal. Subjects missing either value are
            excluded.
          </Assumption>
        </div>
      </Card>
      <WilcoxonCard study={study} a={av} b={bv} />
    </div>
  );
}

// ---------- Normality ----------

function NormalitySection({ study, nums }: { study: Study; nums: Variable[] }) {
  const [sel, setSel] = useState<string>(nums[0].id);
  const results = useMemo(
    () => nums.map((v) => ({ v, sw: shapiroWilk(col(study, v.id)) })),
    [study, nums],
  );
  const cur = results.find((r) => r.v.id === sel) ?? results[0];
  const vals = col(study, cur.v.id)
    .filter((x): x is number => x !== null)
    .sort((p, q) => p - q);
  const n = vals.length;
  const qq = vals.map((y, i) => ({ t: normalQuantile((i + 1 - 0.375) / (n + 0.25)), y }));
  const d = describe(vals);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
      <Card title="Shapiro–Wilk test" test="Royston (1995) AS R94">
        <table className="w-full text-sm tnum">
          <thead>
            <tr className="border-b border-line text-xs text-fg-2">
              <th className="py-1.5 text-left font-medium">Variable</th>
              <th className="py-1.5 text-right font-medium">n</th>
              <th className="py-1.5 text-right font-medium">W</th>
              <th className="py-1.5 text-right font-medium">p</th>
            </tr>
          </thead>
          <tbody>
            {results.map(({ v, sw }) => (
              <tr
                key={v.id}
                onClick={() => setSel(v.id)}
                className={`cursor-pointer border-b border-line last:border-0 ${v.id === cur.v.id ? 'bg-accent-soft/50' : 'hover:bg-surface'}`}
              >
                <td className="py-1.5">
                  <button
                    type="button"
                    className="text-left outline-none focus-visible:underline"
                    onClick={() => setSel(v.id)}
                  >
                    {v.name}
                  </button>
                </td>
                <td className="py-1.5 text-right">{sw?.n ?? describe(col(study, v.id)).n}</td>
                <td className="py-1.5 text-right">{sw ? fmt(sw.w, 3) : '—'}</td>
                <td className={`py-1.5 text-right ${sw && sw.p < 0.05 ? 'text-warn' : ''}`}>
                  {sw ? formatP(sw.p).replace('p ', '').replace('= ', '') : 'n < 3'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 space-y-2">
          {cur.sw && (
            <Interpretation tone={cur.sw.p < 0.05 ? 'warn' : 'default'}>
              {interpretNormality(cur.sw.p, cur.sw.n)}
            </Interpretation>
          )}
          <Assumption>
            With large n, tiny harmless deviations become “significant”; with small n, real ones are
            missed. Read the Q–Q plot alongside the p-value. Skew {fmt(d.skewness)}, excess kurtosis{' '}
            {fmt(d.kurtosis)}.
          </Assumption>
        </div>
      </Card>
      <Card title={`Normal Q–Q plot · ${cur.v.name}`}>
        {n >= 3 ? (
          <PlotHost
            deps={[study, cur.v.id]}
            make={() =>
              Plot.plot({
                width: 460,
                height: 320,
                marginLeft: 52,
                style: plotStyle,
                grid: true,
                x: { label: 'Theoretical quantile (z)', labelArrow: 'none', labelAnchor: 'center' },
                y: { label: variableLabel(cur.v), labelArrow: 'none', labelAnchor: 'center' },
                marks: [
                  Plot.line(
                    [
                      { t: -2.6, y: d.mean! - 2.6 * d.sd! },
                      { t: 2.6, y: d.mean! + 2.6 * d.sd! },
                    ],
                    { x: 't', y: 'y', stroke: 'var(--border-strong)', strokeDasharray: '4 3' },
                  ),
                  Plot.dot(qq, { x: 't', y: 'y', fill: 'var(--accent)', r: 3.5 }),
                ],
              })
            }
            className="[&_svg]:h-auto [&_svg]:max-w-full"
          />
        ) : (
          <Empty>Needs at least 3 values.</Empty>
        )}
      </Card>
    </div>
  );
}
