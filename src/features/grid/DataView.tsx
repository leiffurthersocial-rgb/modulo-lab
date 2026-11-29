import { lazy, Suspense } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { useUi } from '@/store/useUi';
import { Button } from '@/ui/controls';
import { Tooltip } from '@/ui/overlays';
import { DataGrid } from './DataGrid';
import { GridToolbar } from './GridToolbar';

const SideChart = lazy(() => import('@/features/charts/SideChart'));

export function DataView() {
  const side = useUi((s) => s.sidePanel);
  const toggle = useUi((s) => s.toggleSidePanel);
  return (
    <div className="flex min-h-0 flex-1">
      <section className="flex min-w-0 flex-1 flex-col" aria-label="Data">
        <div className="flex items-start border-b border-line">
          <div className="min-w-0 flex-1">
            <GridToolbar />
          </div>
          <div className="hidden px-3 py-2 lg:block">
            <Tooltip content={side ? 'Hide chart panel' : 'Show chart panel'}>
              <Button
                size="sm"
                variant="ghost"
                aria-label={side ? 'Hide chart panel' : 'Show chart panel'}
                onClick={toggle}
                icon={side ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
              />
            </Tooltip>
          </div>
        </div>
        <DataGrid />
      </section>
      {side && (
        <aside
          className="hidden w-[360px] shrink-0 flex-col border-l border-line lg:flex xl:w-[420px] 2xl:w-[520px]"
          aria-label="Live chart"
        >
          <Suspense fallback={null}>
            <SideChart />
          </Suspense>
        </aside>
      )}
    </div>
  );
}
