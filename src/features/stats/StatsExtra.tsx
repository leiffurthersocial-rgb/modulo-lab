import clsx from 'clsx';
import { useMemo, useState } from 'react';
import type { Study, Variable } from '@/model/types';
import { categoryKey, numeric } from '@/model/values';
import {
  chiSquareTest,
  crosstab,
  fisherExact,
  fmt,
  formatP,
  friedman,
  pairwiseComparisons,
  rmAnova,
  wilcoxonSignedRank,
} from '@/stats';
import { createChart } from '@/store/actions';
import { useApp } from '@/store/useApp';
import { defaultSeries } from '@/features/charts/chartData';
import { Button, Segmented } from '@/ui/controls';
import { Assumption, Card, Empty, Interpretation, KV, Select } from './parts';

const col = (study: Study, id: string) => study.subjects.map((s) => numeric(s.values[id]));
const pShort = (p: number) => formatP(p).replace('p ', '').replace('= ', '');

// ---------- Post-hoc ----------

export function PostHoc({ groups }: { groups: { level: string; vals: number[] }[] }) {
  const [method, setMethod] = useState<'welch' | 'mann-whitney'>('welch');
  const rows = useMemo(
    () =>
      pairwiseComparisons(
        groups.map((g) => ({ name: g.level, values: g.vals })),
        method,
      ),
    [groups, method],
  );
  return (
    <Card
      title="Pairwise comparisons (post-hoc)"
      test={`${method === 'welch' ? 'Welch t-tests' : 'Mann–Whitney U'} · Holm-adjusted`}
    >
      <div className="mb-3">
        <Segmented<'welch' | 'mann-whitney'>
          ariaLabel="Post-hoc test"
          value={method}
          onChange={setMethod}
          options={[
            { value: 'welch', label: 'Parametric (Welch)' },
            { value: 'mann-whitney', label: 'Non-parametric (Mann–Whitney)' },
          ]}
        />
      </div>
      <table className="w-full text-sm tnum" data-testid="posthoc">
        <thead>
          <tr className="border-b border-line text-xs text-fg-2">
            <th className="py-1.5 text-left font-medium">Comparison</th>
            <th className="py-1.5 text-right font-medium">Mean diff.</th>
            <th className="py-1.5 text-right font-medium">
              {method === 'welch' ? "Cohen's d" : 'Rank-biserial r'}
            </th>
            <th className="py-1.5 text-right font-medium">p</th>
            <th className="py-1.5 text-right font-medium">p (Holm)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.a + r.b} className="border-b border-line last:border-0">
              <td className="py-1.5">
                {r.a} vs {r.b}
              </td>
              <td className="py-1.5 text-right">{fmt(r.diff)}</td>
              <td className="py-1.5 text-right">{fmt(r.effect)}</td>
              <td className="py-1.5 text-right text-fg-2">{pShort(r.p)}</td>
              <td className={clsx('py-1.5 text-right', r.pAdj < 0.05 && 'font-semibold')}>
                {pShort(r.pAdj)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Assumption>
        Holm’s step-down correction controls the family-wise error rate across all {rows.length}{' '}
        comparisons. Bold = significant after adjustment.
      </Assumption>
    </Card>
  );
}

// ---------- Wilcoxon (paired, non-parametric) ----------

export function WilcoxonCard({ study, a, b }: { study: Study; a: Variable; b: Variable }) {
  const r = useMemo(() => wilcoxonSignedRank(col(study, b.id), col(study, a.id)), [study, a, b]);
  return (
    <Card
      title="Wilcoxon signed-rank"
      test={r ? (r.exact ? 'exact p' : 'normal approx., tie & continuity corrected') : undefined}
    >
      {r ? (
        <div className="space-y-3">
          <Interpretation>
            {r.p < 0.05 ? 'Values changed' : 'No statistically significant change'} ({formatP(r.p)}
            ), rank-biserial r = {fmt(r.rankBiserial)}. Wilcoxon signed-rank, n = {r.n} pairs
            {r.zeros ? ` (${r.zeros} ties at zero dropped)` : ''}.
          </Interpretation>
          <KV
            rows={[
              [`V (${b.name} > ${a.name})`, fmt(r.v, 1)],
              ['p', formatP(r.p)],
              ...(r.z !== null ? [['z', fmt(r.z)] as [string, string]] : []),
            ]}
          />
          <Assumption>
            Non-parametric alternative to the paired t-test: no normality assumption on the
            differences.
          </Assumption>
        </div>
      ) : (
        <Empty>Not enough non-zero differences.</Empty>
      )}
    </Card>
  );
}

// ---------- Repeated measures (3+ time points) ----------

export function RepeatedSection(_: { study: Study; nums: Variable[] }) {
  // Repeated measures always use the stored columns (incl. trial columns T1…Tn), whatever the
  // study's "count each trial / per person" setting.
  const study = useApp((s) => s.study)!;
  const nums = useMemo(
    () => study.variables.filter((v) => v.type === 'number' && !v.trialSummary),
    [study.variables],
  );
  const guess = useMemo(() => defaultSeries(study), [study]);
  const [ids, setIds] = useState<string[]>(guess);
  const chosen = nums.filter((v) => ids.includes(v.id));
  const cols = chosen.map((v) => col(study, v.id));
  const an = chosen.length >= 2 ? rmAnova(cols) : null;
  const fr = chosen.length >= 2 ? friedman(cols) : null;
  const toggle = (id: string) =>
    setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  return (
    <div className="space-y-4">
      <Card title="Time points" test="pick the same measurement at each time, in order">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Time points">
          {nums.map((v) => {
            const on = ids.includes(v.id);
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(v.id)}
                className={clsx(
                  'h-7 rounded border px-2.5 text-sm touch:h-9',
                  on
                    ? 'border-accent bg-accent-soft/50 text-fg'
                    : 'border-line text-fg-2 hover:border-line-strong',
                )}
              >
                {v.name}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <Assumption>
            Order follows the study’s column order. Subjects missing any selected time point are
            excluded (complete cases).
          </Assumption>
          <Button
            size="sm"
            disabled={chosen.length < 2}
            onClick={() =>
              createChart({
                name: `${chosen[0]?.name ?? ''} → ${chosen[chosen.length - 1]?.name ?? ''}`,
                type: 'trajectory',
                series: chosen.map((v) => v.id),
                x: null,
                y: null,
              })
            }
          >
            Open trajectory chart
          </Button>
        </div>
      </Card>
      {chosen.length < 2 ? (
        <Card title="Repeated measures">
          <Empty>Select at least two time points.</Empty>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card
            title="Repeated-measures ANOVA"
            test={an ? `${an.n} complete subjects × ${an.k} times` : undefined}
          >
            {an ? (
              <div className="space-y-3">
                <Interpretation>
                  {an.p < 0.05
                    ? 'Values change over time'
                    : 'No statistically significant change over time'}
                  , F(
                  {an.df1}, {an.df2}) = {fmt(an.f)}, {formatP(an.p)}, partial η² = {fmt(an.etaP)}.
                  Repeated-measures ANOVA, n = {an.n}.
                </Interpretation>
                <table className="w-full text-sm tnum">
                  <thead>
                    <tr className="border-b border-line text-xs text-fg-2">
                      <th className="py-1.5 text-left font-medium">Time</th>
                      <th className="py-1.5 text-right font-medium">Mean</th>
                      <th className="py-1.5 text-right font-medium">SD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chosen.map((v, j) => (
                      <tr key={v.id} className="border-b border-line last:border-0">
                        <td className="py-1.5">{v.name}</td>
                        <td className="py-1.5 text-right">{fmt(an.means[j])}</td>
                        <td className="py-1.5 text-right">{fmt(an.sds[j])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Assumption>
                  Assumes sphericity (equal variances of all pairwise differences); no
                  Greenhouse–Geisser correction is applied. With strong violations prefer Friedman.
                </Assumption>
              </div>
            ) : (
              <Empty>Needs at least 2 complete subjects.</Empty>
            )}
          </Card>
          <Card title="Friedman test" test="rank-based, tie-corrected">
            {fr ? (
              <div className="space-y-3">
                <Interpretation>
                  {fr.p < 0.05
                    ? 'Rankings differ across time points'
                    : 'No statistically significant difference'}{' '}
                  (χ²({fr.df}) = {fmt(fr.q)}, {formatP(fr.p)}, Kendall’s W = {fmt(fr.w)}, n = {fr.n}
                  ).
                </Interpretation>
                <Assumption>Non-parametric alternative to repeated-measures ANOVA.</Assumption>
              </div>
            ) : (
              <Empty>Needs at least 2 complete subjects.</Empty>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

// ---------- Categorical association ----------

export function CategoricalSection({ study, cats }: { study: Study; cats: Variable[] }) {
  const [aSel, setA] = useState<string | null>(cats[0]?.id ?? null);
  const [bSel, setB] = useState<string | null>(cats[1]?.id ?? null);
  const a = aSel && cats.some((v) => v.id === aSel) ? aSel : (cats[0]?.id ?? null);
  const b = bSel && cats.some((v) => v.id === bSel) ? bSel : (cats[1]?.id ?? null);
  const av = cats.find((v) => v.id === a);
  const bv = cats.find((v) => v.id === b);
  const tab = useMemo(
    () =>
      av && bv && av.id !== bv.id
        ? crosstab(
            study.subjects.map((s) => categoryKey(s.values[av.id])),
            study.subjects.map((s) => categoryKey(s.values[bv.id])),
          )
        : null,
    [study, av, bv],
  );
  if (cats.length < 2)
    return (
      <Card title="Association between categories">
        <Empty>Needs two category variables (e.g. Sex × Group).</Empty>
      </Card>
    );
  const chi = tab ? chiSquareTest(tab.counts) : null;
  const fisher =
    tab && tab.rows.length === 2 && tab.cols.length === 2 ? fisherExact(tab.counts) : null;
  const rowTotals = tab?.counts.map((r) => r.reduce((s, x) => s + x, 0)) ?? [];
  const colTotals = tab ? tab.cols.map((_, j) => tab.counts.reduce((s, r) => s + r[j], 0)) : [];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-4">
        <Select id="ct-a" label="Rows" value={a} onChange={setA} options={cats} />
        <Select id="ct-b" label="Columns" value={b} onChange={setB} options={cats} />
      </div>
      {!tab || !av || !bv ? (
        <Card title="Contingency table">
          <Empty>Pick two different category variables.</Empty>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={`${av.name} × ${bv.name}`} test={`n = ${tab.n} (pairwise complete)`}>
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full text-sm tnum" data-testid="crosstab">
                <thead>
                  <tr className="border-b border-line text-xs text-fg-2">
                    <th className="py-1.5 text-left font-medium" />
                    {tab.cols.map((c) => (
                      <th key={c} className="py-1.5 text-right font-medium">
                        {c}
                      </th>
                    ))}
                    <th className="py-1.5 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {tab.rows.map((r, i) => (
                    <tr key={r} className="border-b border-line">
                      <td className="py-1.5">{r}</td>
                      {tab.counts[i].map((c, j) => (
                        <td key={j} className="py-1.5 text-right">
                          {c}
                          <span className="ml-1 text-2xs text-fg-3">
                            {rowTotals[i] ? `${Math.round((100 * c) / rowTotals[i])}%` : ''}
                          </span>
                        </td>
                      ))}
                      <td className="py-1.5 text-right text-fg-2">{rowTotals[i]}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="py-1.5 text-fg-2">Total</td>
                    {colTotals.map((c, j) => (
                      <td key={j} className="py-1.5 text-right text-fg-2">
                        {c}
                      </td>
                    ))}
                    <td className="py-1.5 text-right text-fg-2">{tab.n}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <Assumption>Percentages are row percentages.</Assumption>
          </Card>
          <Card
            title="Test of independence"
            test={chi?.yates ? 'χ² with Yates correction' : 'Pearson χ²'}
          >
            {chi ? (
              <div className="space-y-3">
                <Interpretation tone={chi.lowExpectedShare > 0.2 ? 'warn' : 'default'}>
                  {(fisher ?? chi).p < 0.05
                    ? `${av.name} and ${bv.name} are associated`
                    : `No statistically significant association between ${av.name} and ${bv.name}`}{' '}
                  (
                  {fisher
                    ? `Fisher’s exact ${formatP(fisher.p)}`
                    : `χ²(${chi.df}) = ${fmt(chi.x2)}, ${formatP(chi.p)}`}
                  , Cramér’s V = {fmt(chi.cramersV)}, n = {chi.n}).
                </Interpretation>
                <KV
                  rows={[
                    ['χ² (df)', `${fmt(chi.x2)} (${chi.df})`],
                    ['p (χ²)', formatP(chi.p)],
                    ...(fisher
                      ? [
                          ['p (Fisher’s exact)', formatP(fisher.p)] as [string, string],
                          [
                            'Odds ratio',
                            Number.isFinite(fisher.oddsRatio) ? fmt(fisher.oddsRatio) : '∞',
                          ] as [string, string],
                        ]
                      : []),
                    ["Cramér's V", fmt(chi.cramersV)],
                  ]}
                />
                <Assumption>
                  {chi.lowExpectedShare > 0
                    ? `${Math.round(chi.lowExpectedShare * 100)}% of cells have expected counts below 5; the χ² approximation may be unreliable${fisher ? ', so the result above uses Fisher’s exact test' : ''}.`
                    : 'All expected counts ≥ 5, so the χ² approximation is fine.'}
                </Assumption>
              </div>
            ) : (
              <Empty>Every row and column needs at least one observation.</Empty>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
