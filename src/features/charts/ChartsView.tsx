import clsx from 'clsx';
import { MoreHorizontal, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { uid } from '@/model/ids';
import { deleteChart, upsertChart } from '@/model/ops';
import type { ChartSpec } from '@/model/types';
import { createChart } from '@/store/actions';
import { useApp } from '@/store/useApp';
import { Button, EmptyState } from '@/ui/controls';
import { Menu, MenuContent, MenuTrigger } from '@/ui/overlays';
import { ChartBuilder, ChartMenuItems } from './ChartBuilder';
import { TrialUnitSwitch } from '@/features/grid/TrialUnitSwitch';
import { ChartCanvas } from './ChartCanvas';
import { chartStats, defaultBindings } from './chartData';

function ChartName({ spec }: { spec: ChartSpec }) {
  const commit = useApp((s) => s.commit);
  const [name, setName] = useState(spec.name);
  useEffect(() => setName(spec.name), [spec.name]);
  return (
    <input
      aria-label="Chart name"
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={() =>
        name.trim() &&
        name !== spec.name &&
        commit((s) => upsertChart(s, { ...spec, name: name.trim() }))
      }
      onKeyDown={(e) =>
        (e.key === 'Enter' || e.key === 'Escape') && (e.target as HTMLInputElement).blur()
      }
      className="-ml-1.5 w-full max-w-md rounded bg-transparent px-1.5 py-0.5 text-md font-semibold outline-none hover:bg-muted focus:bg-muted"
    />
  );
}

export function useNewChart() {
  return () => {
    const study = useApp.getState().study;
    if (!study) return;
    createChart(defaultBindings(study));
  };
}

export default function ChartsView() {
  const study = useApp((s) => s.study)!;
  const activeId = useApp((s) => s.activeChartId);
  const setActive = useApp((s) => s.setActiveChart);
  const commit = useApp((s) => s.commit);
  const showToast = useApp((s) => s.showToast);
  const undo = useApp((s) => s.undo);
  const create = useNewChart();
  const spec = study.charts.find((c) => c.id === activeId) ?? study.charts[0] ?? null;

  if (!study.charts.length) {
    return (
      <EmptyState
        title="No charts yet"
        actions={
          <Button
            variant="primary"
            icon={<Plus size={14} />}
            onClick={create}
            data-testid="new-chart"
          >
            New chart
          </Button>
        }
      >
        {study.variables.some((v) => v.type === 'number')
          ? 'Pick X and Y and the chart updates as you go. Two numeric variables give you a scatter with r, R² and p.'
          : 'Add a numeric variable in the Data tab first, then come back to chart it.'}
      </EmptyState>
    );
  }

  return (
    <div className="flex min-h-0 flex-1">
      <aside
        className="hidden w-60 shrink-0 flex-col border-r border-line md:flex"
        aria-label="Saved charts"
      >
        <div className="flex h-11 items-center justify-between px-3">
          <span className="text-xs font-medium text-fg-2">Charts · {study.charts.length}</span>
          <Button
            size="sm"
            variant="ghost"
            icon={<Plus size={14} />}
            aria-label="New chart"
            onClick={create}
            data-testid="new-chart"
          />
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-auto px-3 pb-3 scrollbar-thin">
          {study.charts.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActive(c.id)}
              aria-current={c.id === spec?.id}
              className={clsx(
                'group block w-full overflow-hidden rounded-lg border text-left transition-colors',
                c.id === spec?.id
                  ? 'border-accent ring-2 ring-[var(--sel)]'
                  : 'border-line hover:border-line-strong',
              )}
            >
              <div className="pointer-events-none border-b border-line">
                <ChartCanvas
                  study={study}
                  spec={{ ...c, showStats: false, style: { ...c.style, title: '' } }}
                />
              </div>
              <div className="truncate px-2.5 py-1.5 text-xs font-medium text-fg">{c.name}</div>
            </button>
          ))}
        </div>
      </aside>
      {spec && (
        <section
          className="flex min-w-0 flex-1 flex-col overflow-auto scrollbar-thin"
          aria-label="Chart editor"
        >
          <div className="mx-auto w-full max-w-[920px] px-6 pb-10 pt-5">
            <div className="mb-3 flex items-center gap-2">
              <ChartName spec={spec} />
              <Menu>
                <MenuTrigger asChild>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Chart actions"
                    icon={<MoreHorizontal size={15} />}
                  />
                </MenuTrigger>
                <MenuContent align="end">
                  <ChartMenuItems
                    onDuplicate={() => {
                      const copy = {
                        ...spec,
                        id: uid('c_'),
                        name: `${spec.name} copy`,
                        createdAt: Date.now(),
                      };
                      commit((s) => upsertChart(s, copy));
                      setActive(copy.id);
                    }}
                    onDelete={() => {
                      commit((s) => deleteChart(s, spec.id));
                      setActive(null);
                      showToast({
                        message: `Deleted “${spec.name}”`,
                        action: { label: 'Undo', run: undo },
                      });
                    }}
                  />
                </MenuContent>
              </Menu>
            </div>
            <div className="mb-2 flex justify-end">
              <TrialUnitSwitch />
            </div>
            <ChartBuilder study={study} spec={spec} />
            <div
              className="mx-auto mt-4 overflow-hidden rounded-lg border border-line"
              style={{ maxWidth: spec.style.width + 2 }}
            >
              <ChartCanvas study={study} spec={spec} testId="chart-canvas" />
            </div>
            {spec.showStats && (
              <p className="mt-2 text-xs text-fg-3">{chartStats(study, spec)?.detail}</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
