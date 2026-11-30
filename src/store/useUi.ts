import { create } from 'zustand';

export type ThemePref = 'light' | 'dark' | 'system';
const THEME_KEY = 'modulo:theme';

function readTheme(): ThemePref {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'light' || t === 'dark') return t;
  } catch {
    /* ignore */
  }
  return 'system';
}

export function applyTheme(pref: ThemePref) {
  const dark =
    pref === 'dark' ||
    (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}

interface UiState {
  theme: ThemePref;
  paletteOpen: boolean;
  importOpen: boolean;
  importFile: File | null;
  addVarOpen: boolean;
  newStudyOpen: boolean;
  shortcutsOpen: boolean;
  examplesOpen: boolean;
  groupsOpen: boolean;
  reportOpen: boolean;
  renameOpen: boolean;
  /** Subject form: add a new subject, or edit one by id. */
  subjectForm: { mode: 'new' } | { mode: 'edit'; id: string } | null;
  sidePanel: boolean;
  /** Incremented to ask the grid to take keyboard focus. */
  gridFocus: number;
  setTheme(t: ThemePref): void;
  toggleTheme(): void;
  setPaletteOpen(o: boolean): void;
  openImport(file?: File | null): void;
  closeImport(): void;
  setAddVarOpen(o: boolean): void;
  setNewStudyOpen(o: boolean): void;
  setShortcutsOpen(o: boolean): void;
  setExamplesOpen(o: boolean): void;
  setGroupsOpen(o: boolean): void;
  setReportOpen(o: boolean): void;
  setRenameOpen(o: boolean): void;
  setSubjectForm(f: UiState['subjectForm']): void;
  toggleSidePanel(): void;
  focusGrid(): void;
}

export const useUi = create<UiState>((set, get) => ({
  theme: typeof window === 'undefined' ? 'system' : readTheme(),
  paletteOpen: false,
  importOpen: false,
  importFile: null,
  addVarOpen: false,
  newStudyOpen: false,
  shortcutsOpen: false,
  examplesOpen: false,
  groupsOpen: false,
  reportOpen: false,
  renameOpen: false,
  subjectForm: null,
  sidePanel: true,
  gridFocus: 0,
  setTheme(theme) {
    try {
      if (theme === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
    applyTheme(theme);
    set({ theme });
  },
  toggleTheme() {
    const isDark = document.documentElement.classList.contains('dark');
    get().setTheme(isDark ? 'light' : 'dark');
  },
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  openImport: (file = null) => set({ importOpen: true, importFile: file }),
  closeImport: () => set({ importOpen: false, importFile: null }),
  setAddVarOpen: (addVarOpen) => set({ addVarOpen }),
  setNewStudyOpen: (newStudyOpen) => set({ newStudyOpen }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  setExamplesOpen: (examplesOpen) => set({ examplesOpen }),
  setGroupsOpen: (groupsOpen) => set({ groupsOpen }),
  setReportOpen: (reportOpen) => set({ reportOpen }),
  setRenameOpen: (renameOpen) => set({ renameOpen }),
  setSubjectForm: (subjectForm) => set({ subjectForm }),
  toggleSidePanel: () => set((s) => ({ sidePanel: !s.sidePanel })),
  focusGrid: () => set((s) => ({ gridFocus: s.gridFocus + 1 })),
}));
