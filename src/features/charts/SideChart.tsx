import { ArrowUpRight, LineChart } from 'lucide-react';
import { useApp } from '@/store/useApp';
import { Button } from '@/ui/controls';
import { ChartBuilder } from './ChartBuilder';
import { ChartCanvas } from './ChartCanvas';
import { useNewChart } from './ChartsView';

/** Live chart next to the grid (wide screens): edit data, watch the chart update. */
export default function SideChart() {
  const study = useApp((s) => s.study)!;
  const activeId = useApp((s) => s.activeChartId);
  const setTab = useApp((s) => s.setTab);
  const create = useNewChart();
  const spec = study.charts.find((c) => c.id === activeId) ?? study.charts[0] ?? null;

  if (!spec) {
    const ready = study.variables.some((v) => v.type === 'number');
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        <LineChart size={20} className="text-fg-3" />
        <p className="mt-3 text-sm font-medium">Live chart</p>
        <p className="mt-1 text-sm text-fg-2">
          {ready ? 'See your data while you type.' : 'Add a numeric variable to start charting.'}
        </p>
        {ready && (
          <Button
            className="mt-4"
            size="sm"
            onClick={() => {
              create();
              setTab('data');
            }}
          >
            Create chart
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4 scrollbar-thin">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-fg-2">{spec.name}</span>
        <button
          type="button"
          onClick={() => setTab('charts')}
          className="inline-flex items-center gap-0.5 text-xs text-fg-3 hover:text-accent"
        >
          Open in Charts <ArrowUpRight size={12} />
        </button>
      </div>
      <ChartBuilder study={study} spec={spec} compact />
      <div className="mt-3 overflow-hidden rounded-lg border border-line">
        <ChartCanvas study={study} spec={spec} testId="side-chart" fit />
      </div>
    </div>
  );
}
