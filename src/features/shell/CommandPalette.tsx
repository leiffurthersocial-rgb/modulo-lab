import * as Dialog from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import {
  Archive,
  BarChart3,
  Database,
  FileJson,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Keyboard,
  LineChart,
  Moon,
  PanelRight,
  Plus,
  RotateCcw,
  Sigma,
  Table,
  Upload,
  Users,
  Pencil,
} from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import {
  backupAll,
  createChart,
  exportStudyCsv,
  exportStudyJson,
  restoreBackup,
} from '@/store/actions';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { ALT, MOD } from '@/ui/icons';

function Item({
  icon,
  children,
  onSelect,
  hint,
  value,
}: {
  icon: ReactNode;
  children: ReactNode;
  onSelect: () => void;
  hint?: string;
  value?: string;
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex h-9 cursor-default items-center gap-2.5 rounded px-2.5 text-sm text-fg data-[selected=true]:bg-muted"
    >
      <span className="text-fg-3">{icon}</span>
      <span className="flex-1 truncate">{children}</span>
      {hint && <span className="text-2xs text-fg-3">{hint}</span>}
    </Command.Item>
  );
}

function Group({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <Command.Group
      heading={heading}
      className="px-1.5 pb-1.5 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-fg-3"
    >
      {children}
    </Command.Group>
  );
}

export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  const setOpen = useUi((s) => s.setPaletteOpen);
  const study = useApp((s) => s.study);
  const studies = useApp((s) => s.studies);
  const app = useApp.getState;
  const ui = useUi.getState;

  const keepFocus = useRef(false);
  /** Close, then act. `opensOverlay`: skip focus restore so it can't steal focus from the next popover/dialog. */
  const run =
    (fn: () => void, opensOverlay = false) =>
    () => {
      keepFocus.current = opensOverlay;
      setOpen(false);
      setTimeout(fn, 0);
    };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/10 dark:bg-black/40" />
        <Dialog.Content
          onCloseAutoFocus={(e) => {
            if (keepFocus.current) e.preventDefault();
            keepFocus.current = false;
          }}
          aria-label="Command palette"
          className="fixed left-1/2 top-[14vh] max-sm:top-3 z-50 w-[min(560px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden rounded-lg border border-line bg-bg shadow-pop animate-fade-in"
        >
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Dialog.Description className="sr-only">Search studies and actions</Dialog.Description>
          <Command loop>
            <Command.Input
              autoFocus
              placeholder="Type a command or search studies…"
              className="h-12 w-full border-b border-line bg-transparent px-4 text-base text-fg outline-none placeholder:text-fg-3"
            />
            <Command.List className="max-h-[min(420px,60vh)] supports-[height:100dvh]:max-h-[min(420px,60dvh)] overflow-auto py-1 scrollbar-thin">
              <Command.Empty className="px-4 py-6 text-center text-sm text-fg-3">
                No results
              </Command.Empty>
              {study && (
                <Group heading="Go to">
                  <Item
                    icon={<Table size={14} />}
                    hint={`${ALT}1`}
                    onSelect={run(() => app().setTab('data'))}
                  >
                    Data
                  </Item>
                  <Item
                    icon={<BarChart3 size={14} />}
                    hint={`${ALT}2`}
                    onSelect={run(() => app().setTab('charts'))}
                  >
                    Charts
                  </Item>
                  <Item
                    icon={<Sigma size={14} />}
                    hint={`${ALT}3`}
                    onSelect={run(() => app().setTab('stats'))}
                  >
                    Stats
                  </Item>
                </Group>
              )}
              {study && (
                <Group heading="Actions">
                  <Item
                    icon={<Plus size={14} />}
                    onSelect={run(() => {
                      app().setTab('data');
                      setTimeout(() => ui().setAddVarOpen(true), 30);
                    }, true)}
                  >
                    Add variable
                  </Item>
                  <Item
                    icon={<Plus size={14} />}
                    onSelect={run(() => {
                      app().setTab('data');
                      setTimeout(() => ui().focusGrid(), 30);
                    })}
                  >
                    Enter data (focus grid)
                  </Item>
                  <Item
                    icon={<Plus size={14} />}
                    onSelect={run(() => {
                      app().setTab('data');
                      ui().setSubjectForm({ mode: 'new' });
                    }, true)}
                  >
                    Add subject (form)
                  </Item>
                  <Item
                    icon={<Users size={14} />}
                    onSelect={run(() => ui().setGroupsOpen(true), true)}
                  >
                    Assign groups (control / training)…
                  </Item>
                  <Item
                    icon={<Pencil size={14} />}
                    onSelect={run(() => ui().setRenameOpen(true), true)}
                  >
                    Rename study…
                  </Item>
                  <Item icon={<LineChart size={14} />} onSelect={run(() => createChart())}>
                    New chart
                  </Item>
                  <Item icon={<Upload size={14} />} onSelect={run(() => ui().openImport(), true)}>
                    Import CSV…
                  </Item>
                  <Item icon={<FileSpreadsheet size={14} />} onSelect={run(exportStudyCsv)}>
                    Export data as CSV
                  </Item>
                  <Item
                    icon={<FileText size={14} />}
                    onSelect={run(() => ui().setReportOpen(true), true)}
                  >
                    Create PDF report…
                  </Item>
                  <Item icon={<FileJson size={14} />} onSelect={run(exportStudyJson)}>
                    Export study as JSON
                  </Item>
                  <Item
                    icon={<PanelRight size={14} />}
                    onSelect={run(() => ui().toggleSidePanel())}
                  >
                    Toggle live chart panel
                  </Item>
                </Group>
              )}
              {studies.length > 0 && (
                <Group heading="Switch study">
                  {studies.map((m) => (
                    <Item
                      key={m.id}
                      value={`study ${m.name} ${m.id}`}
                      icon={<Database size={14} />}
                      hint={`${m.subjectCount} × ${m.variableCount}`}
                      onSelect={run(() => void app().openStudy(m.id))}
                    >
                      {m.name}
                    </Item>
                  ))}
                </Group>
              )}
              <Group heading="General">
                <Item
                  icon={<Plus size={14} />}
                  onSelect={run(() => ui().setNewStudyOpen(true), true)}
                >
                  New study…
                </Item>
                <Item
                  icon={<FlaskConical size={14} />}
                  onSelect={run(() => ui().setExamplesOpen(true), true)}
                >
                  Add example study…
                </Item>
                <Item icon={<Archive size={14} />} onSelect={run(() => void backupAll())}>
                  Backup all studies (JSON)
                </Item>
                <Item icon={<RotateCcw size={14} />} onSelect={run(() => void restoreBackup())}>
                  Restore from backup…
                </Item>
                <Item
                  icon={<Keyboard size={14} />}
                  hint={`${MOD}/`}
                  onSelect={run(() => ui().setShortcutsOpen(true), true)}
                >
                  Keyboard shortcuts
                </Item>
                <Item icon={<Moon size={14} />} onSelect={run(() => ui().toggleTheme())}>
                  Toggle light / dark theme
                </Item>
              </Group>
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
