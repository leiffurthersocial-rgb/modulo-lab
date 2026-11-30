import clsx from 'clsx';
import {
  Check,
  ChevronsUpDown,
  CircleAlert,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Keyboard,
  Loader2,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  Upload,
  Archive,
  RotateCcw,
  Pencil,
} from 'lucide-react';
import { useRef } from 'react';
import { backupAll, exportStudyCsv, exportStudyJson, restoreBackup } from '@/store/actions';
import { useApp, type Tab } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Button, Kbd } from '@/ui/controls';
import { ALT, MOD } from '@/ui/icons';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  Tooltip,
} from '@/ui/overlays';

/** The mark: four bars of uneven height, like a small real-world sample. */
export function LogoMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <rect x="7" y="8.5" width="3.6" height="15" rx="1.8" fill="var(--accent-fg)" />
      <rect x="11.8" y="15.5" width="3.6" height="8" rx="1.8" fill="var(--accent-fg)" />
      <rect x="16.6" y="11.5" width="3.6" height="12" rx="1.8" fill="var(--accent-fg)" />
      <rect x="21.4" y="13.5" width="3.6" height="10" rx="1.8" fill="var(--accent-fg)" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2 pr-1" aria-label="Modulo Lab">
      <LogoMark />
      <span className="hidden whitespace-nowrap text-sm tracking-tight lg:inline">
        <span className="font-semibold">Modulo</span> <span className="text-fg-2">Lab</span>
      </span>
    </div>
  );
}

function StudySwitcher() {
  const study = useApp((s) => s.study);
  const studies = useApp((s) => s.studies);
  const openStudy = useApp((s) => s.openStudy);
  const deleteStudy = useApp((s) => s.deleteStudy);
  const setExamplesOpen = useUi((s) => s.setExamplesOpen);
  const setNewStudyOpen = useUi((s) => s.setNewStudyOpen);
  const setRenameOpen = useUi((s) => s.setRenameOpen);
  const showToast = useApp((s) => s.showToast);
  // Items that open a dialog must not have the menu hand focus back to its trigger
  const toDialog = useRef(false);
  const openDialog = (open: () => void) => () => {
    toDialog.current = true;
    open();
  };
  if (!study) return null;
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          className="flex h-7 touch:h-9 max-w-[240px] items-center gap-1.5 rounded px-2 text-sm text-fg hover:bg-muted data-[state=open]:bg-muted"
          aria-label="Switch study"
        >
          <span className="truncate font-medium">{study.name}</span>
          <ChevronsUpDown size={13} className="shrink-0 text-fg-3" />
        </button>
      </MenuTrigger>
      <MenuContent
        align="start"
        className="w-72"
        onCloseAutoFocus={(e) => {
          if (toDialog.current) e.preventDefault();
          toDialog.current = false;
        }}
      >
        <MenuLabel>Studies</MenuLabel>
        <div className="max-h-72 overflow-auto">
          {studies.map((m) => (
            <MenuItem
              key={m.id}
              onSelect={() => openStudy(m.id)}
              icon={m.id === study.id ? <Check size={13} className="text-accent" /> : <span />}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate">{m.name}</span>
                <span className="shrink-0 text-2xs text-fg-3 tnum">
                  {m.subjectCount} × {m.variableCount}
                </span>
              </span>
            </MenuItem>
          ))}
        </div>
        <MenuSeparator />
        <MenuItem icon={<Pencil size={13} />} onSelect={openDialog(() => setRenameOpen(true))}>
          Rename study…
        </MenuItem>
        <MenuItem icon={<Plus size={13} />} onSelect={openDialog(() => setNewStudyOpen(true))}>
          New study…
        </MenuItem>
        <MenuItem icon={<RotateCcw size={13} />} onSelect={openDialog(() => setExamplesOpen(true))}>
          Add example study…
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          danger
          icon={<Trash2 size={13} />}
          onSelect={() => {
            if (
              window.confirm(
                `Delete “${study.name}”? This cannot be undone. (Tip: Export → Backup first.)`,
              )
            ) {
              void deleteStudy(study.id).then(() =>
                showToast({ message: `Deleted “${study.name}”` }),
              );
            }
          }}
        >
          Delete this study…
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function SaveIndicator() {
  const state = useApp((s) => s.saveState);
  const err = useApp((s) => s.saveError);
  return (
    <span
      className={clsx(
        'flex min-w-[64px] items-center justify-end gap-1 text-xs transition-opacity',
        state === 'idle' ? 'opacity-0' : 'opacity-100',
        state === 'error' ? 'text-danger' : 'text-fg-3',
      )}
      role="status"
      aria-live="polite"
      title={err ?? undefined}
      data-testid="save-state"
    >
      {state === 'saving' && (
        <>
          <Loader2 size={12} className="animate-spin" /> Saving
        </>
      )}
      {state === 'saved' && (
        <>
          <Check size={12} /> Saved
        </>
      )}
      {state === 'error' && (
        <>
          <CircleAlert size={12} /> Not saved
        </>
      )}
    </span>
  );
}

const TABS: { id: Tab; label: string; key: string }[] = [
  { id: 'data', label: 'Data', key: '1' },
  { id: 'charts', label: 'Charts', key: '2' },
  { id: 'stats', label: 'Stats', key: '3' },
];

export function TopBar() {
  const study = useApp((s) => s.study);
  const tab = useApp((s) => s.tab);
  const setTab = useApp((s) => s.setTab);
  const openImport = useUi((s) => s.openImport);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const toggleTheme = useUi((s) => s.toggleTheme);

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-bg px-3">
      <Logo />
      {study && (
        <>
          <span className="text-line-strong" aria-hidden>
            /
          </span>
          <StudySwitcher />
          <nav role="tablist" aria-label="Views" className="ml-2 flex items-center gap-0.5">
            {TABS.map((t) => (
              <Tooltip
                key={t.id}
                content={
                  <span>
                    {t.label}{' '}
                    <span className="opacity-60">
                      {ALT}
                      {t.key}
                    </span>
                  </span>
                }
              >
                <button
                  role="tab"
                  type="button"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={clsx(
                    'relative h-7 touch:h-9 rounded px-2.5 text-sm font-medium',
                    tab === t.id ? 'bg-muted text-fg' : 'text-fg-2 hover:text-fg',
                  )}
                >
                  {t.label}
                </button>
              </Tooltip>
            ))}
          </nav>
        </>
      )}
      <div className="ml-auto flex items-center gap-1.5">
        {study && <SaveIndicator />}
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="hidden h-7 items-center gap-2 rounded border border-line bg-surface pl-2 pr-1 text-xs text-fg-3 hover:border-line-strong hover:text-fg-2 xl:flex"
          aria-label="Open command palette"
        >
          <Search size={12} />
          <span className="pr-4">Search or run…</span>
          <Kbd>{MOD}K</Kbd>
        </button>
        <Button
          size="sm"
          variant="ghost"
          className="xl:hidden"
          aria-label="Open command palette"
          onClick={() => setPaletteOpen(true)}
          icon={<Search size={14} />}
        />
        {study && (
          <>
            <Button
              size="sm"
              variant="ghost"
              icon={<Upload size={13} />}
              onClick={() => openImport()}
              aria-label="Import"
            >
              <span className="hidden lg:inline">Import</span>
            </Button>
            <Menu>
              <MenuTrigger asChild>
                <Button size="sm" variant="ghost" icon={<Download size={13} />} aria-label="Export">
                  <span className="hidden lg:inline">Export</span>
                </Button>
              </MenuTrigger>
              <MenuContent align="end" className="w-60">
                <MenuLabel>This study</MenuLabel>
                <MenuItem icon={<FileSpreadsheet size={13} />} onSelect={exportStudyCsv}>
                  Data as CSV
                </MenuItem>
                <MenuItem
                  icon={<FileText size={13} />}
                  onSelect={() => useUi.getState().setReportOpen(true)}
                >
                  PDF report…
                </MenuItem>
                <MenuItem icon={<FileJson size={13} />} onSelect={exportStudyJson}>
                  Study as JSON (with charts)
                </MenuItem>
                <MenuSeparator />
                <MenuLabel>All studies</MenuLabel>
                <MenuItem icon={<Archive size={13} />} onSelect={() => void backupAll()}>
                  Backup everything (JSON)
                </MenuItem>
                <MenuItem icon={<RotateCcw size={13} />} onSelect={() => void restoreBackup()}>
                  Restore from backup…
                </MenuItem>
              </MenuContent>
            </Menu>
          </>
        )}
        <Tooltip content={`Keyboard shortcuts  ${MOD}/`}>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Keyboard shortcuts"
            onClick={() => useUi.getState().setShortcutsOpen(true)}
            icon={<Keyboard size={14} />}
          />
        </Tooltip>
        <Tooltip content="Toggle theme">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Toggle theme"
            onClick={toggleTheme}
            icon={
              <>
                <Sun size={14} className="hidden dark:block" />
                <Moon size={14} className="dark:hidden" />
              </>
            }
          />
        </Tooltip>
      </div>
    </header>
  );
}
