import { lazy, Suspense, useEffect } from 'react';
import { DataView } from '@/features/grid/DataView';
import { SubjectForm } from '@/features/grid/SubjectForm';
import { AssignGroups } from '@/features/grid/AssignGroups';
import { ExamplePicker } from '@/features/onboarding/ExamplePicker';
import { NewStudyDialog } from '@/features/onboarding/NewStudyDialog';
import { Welcome } from '@/features/onboarding/Welcome';
import { CommandPalette } from '@/features/shell/CommandPalette';
import { ShortcutsDialog } from '@/features/shell/ShortcutsDialog';
import { RenameStudyDialog } from '@/features/shell/RenameStudyDialog';
import { ToastHost } from '@/features/shell/Toast';
import { TopBar } from '@/features/shell/TopBar';
import { restoreBackup } from '@/store/actions';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { TooltipProvider } from '@/ui/overlays';

const ChartsView = lazy(() => import('@/features/charts/ChartsView'));
const StatsView = lazy(() => import('@/features/stats/StatsView'));
const ImportDialog = lazy(() => import('@/features/import/ImportDialog'));
const ReportDialog = lazy(() => import('@/features/report/ReportDialog'));

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export default function App() {
  const ready = useApp((s) => s.ready);
  const study = useApp((s) => s.study);
  const tab = useApp((s) => s.tab);
  const importOpen = useUi((s) => s.importOpen);
  const reportOpen = useUi((s) => s.reportOpen);

  useEffect(() => {
    void useApp.getState().init();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Alt+1/2/3 switch tabs (Ctrl/⌘+1–3 are reserved by browsers for tab switching)
      if (
        e.altKey &&
        !e.metaKey &&
        !e.ctrlKey &&
        /^Digit[123]$/.test(e.code) &&
        useApp.getState().study
      ) {
        e.preventDefault();
        useApp
          .getState()
          .setTab(e.code === 'Digit1' ? 'data' : e.code === 'Digit2' ? 'charts' : 'stats');
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === '.') {
        // iPadOS convention: ⌘. = Escape (Magic Keyboard for iPad has no Esc key)
        e.preventDefault();
        e.stopPropagation();
        const target = (document.activeElement as HTMLElement | null) ?? document.body;
        target.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Escape',
            code: 'Escape',
            bubbles: true,
            cancelable: true,
          }),
        );
        return;
      }
      if (k === '/') {
        e.preventDefault();
        useUi.getState().setShortcutsOpen(!useUi.getState().shortcutsOpen);
        return;
      }
      if (k === 'k') {
        e.preventDefault();
        useUi.getState().setPaletteOpen(!useUi.getState().paletteOpen);
      } else if (
        (k === 'z' || k === 'y') &&
        !isTyping(e.target) &&
        !(e.target as HTMLElement)?.closest?.('[role=grid]')
      ) {
        e.preventDefault();
        if (k === 'y' || e.shiftKey) useApp.getState().redo();
        else useApp.getState().undo();
      }
    };
    // capture: ⌘. must be translated before inputs/menus see it
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Drag a CSV anywhere onto the window to import
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      const f = e.dataTransfer?.files?.[0];
      if (!f || useUi.getState().importOpen) return;
      e.preventDefault();
      if (/\.json$/i.test(f.name)) void restoreBackup(f);
      else useUi.getState().openImport(f);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col">
        <TopBar />
        <main className="flex min-h-0 flex-1 flex-col">
          {!ready ? null : !study ? (
            <Welcome />
          ) : (
            <Suspense fallback={null}>
              {tab === 'data' && <DataView />}
              {tab === 'charts' && <ChartsView />}
              {tab === 'stats' && <StatsView />}
            </Suspense>
          )}
        </main>
      </div>
      <CommandPalette />
      <NewStudyDialog />
      <ShortcutsDialog />
      <RenameStudyDialog />
      <ExamplePicker />
      <SubjectForm />
      <AssignGroups />
      {importOpen && (
        <Suspense fallback={null}>
          <ImportDialog />
        </Suspense>
      )}
      {reportOpen && study && (
        <Suspense fallback={null}>
          <ReportDialog />
        </Suspense>
      )}
      <ToastHost />
    </TooltipProvider>
  );
}
