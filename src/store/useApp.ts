import { create } from 'zustand';
import { newStudy } from '@/model/defaults';
import { recomputeFormulas } from '@/model/formula';
import { syncTrials } from '@/model/trials';
import { buildSample, type SampleOptions } from '@/model/samples';
import { toMeta, type Study, type StudyMeta } from '@/model/types';
import { repository } from '@/persistence';

export type Tab = 'data' | 'charts' | 'stats';
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
  tone?: 'default' | 'error';
}

export interface SortSpec {
  col: string;
  dir: 'asc' | 'desc';
}

interface AppState {
  ready: boolean;
  studies: StudyMeta[];
  study: Study | null;
  saveState: SaveState;
  saveError: string | null;
  past: Study[];
  future: Study[];
  tab: Tab;
  activeChartId: string | null;
  toast: Toast | null;
  sort: SortSpec | null;
  filters: Record<string, string>;
  /** Bumps when the grid should recompute its row order (sort/filter changes, row deletes). */
  viewVersion: number;

  init(): Promise<void>;
  openStudy(id: string): Promise<void>;
  addStudy(study: Study, opts?: { open?: boolean }): Promise<void>;
  createBlank(name?: string): Promise<Study>;
  /** Adds an example study from the catalog (default: the strength study). */
  createExample(
    sampleId?: string,
    opts?: Partial<SampleOptions> & { name?: string },
  ): Promise<Study>;
  deleteStudy(id: string): Promise<void>;
  /** Apply an update to the active study. Undoable by default; autosaves. */
  commit(fn: (s: Study) => Study, opts?: { undoable?: boolean }): void;
  undo(): void;
  redo(): void;
  setTab(tab: Tab): void;
  setActiveChart(id: string | null): void;
  showToast(t: Omit<Toast, 'id'>): void;
  dismissToast(): void;
  setSort(sort: SortSpec | null): void;
  setFilter(col: string, query: string): void;
  clearFilters(): void;
  bumpView(): void;
  flush(): Promise<void>;
}

const UNDO_LIMIT = 200;
const SAVE_DELAY = 250;
const LAST_KEY = 'modulo:lastStudy';

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pending: Study | null = null;
let toastSeq = 0;

const remember = (id: string | null) => {
  try {
    if (id) localStorage.setItem(LAST_KEY, id);
    else localStorage.removeItem(LAST_KEY);
  } catch {
    /* private mode */
  }
};

export const useApp = create<AppState>((set, get) => {
  async function writeNow() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    const s = pending;
    pending = null;
    if (!s) return;
    try {
      await repository.save(s);
      const meta = toMeta(s);
      set((st) => ({
        saveState: pending ? 'saving' : 'saved',
        saveError: null,
        studies: [meta, ...st.studies.filter((m) => m.id !== s.id)].sort(
          (a, b) => b.updatedAt - a.updatedAt,
        ),
      }));
    } catch (e) {
      set({ saveState: 'error', saveError: e instanceof Error ? e.message : String(e) });
    }
  }

  function scheduleSave(s: Study) {
    pending = s;
    set({ saveState: 'saving' });
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(writeNow, SAVE_DELAY);
  }

  const resetView = { sort: null, filters: {}, past: [], future: [] };

  return {
    ready: false,
    studies: [],
    study: null,
    saveState: 'idle',
    saveError: null,
    past: [],
    future: [],
    tab: 'data',
    activeChartId: null,
    toast: null,
    sort: null,
    filters: {},
    viewVersion: 0,

    async init() {
      const studies = await repository.list();
      let study: Study | null = null;
      let last: string | null = null;
      try {
        last = localStorage.getItem(LAST_KEY);
      } catch {
        /* ignore */
      }
      const id = studies.find((m) => m.id === last)?.id ?? studies[0]?.id;
      if (id) study = await repository.get(id);
      set({ studies, study, ready: true, activeChartId: study?.charts[0]?.id ?? null });
    },

    async openStudy(id) {
      await get().flush();
      const study = await repository.get(id);
      if (!study) return;
      remember(id);
      set((st) => ({
        ...resetView,
        study,
        activeChartId: study.charts[0]?.id ?? null,
        viewVersion: st.viewVersion + 1,
        saveState: 'idle',
      }));
    },

    async addStudy(study, opts = { open: true }) {
      await get().flush();
      await repository.save(study);
      set((st) => ({ studies: [toMeta(study), ...st.studies.filter((m) => m.id !== study.id)] }));
      if (opts.open !== false) {
        remember(study.id);
        set((st) => ({
          ...resetView,
          study,
          activeChartId: study.charts[0]?.id ?? null,
          viewVersion: st.viewVersion + 1,
          saveState: 'saved',
        }));
      }
    },

    async createBlank(name) {
      const s = newStudy(name);
      await get().addStudy(s);
      set({ tab: 'data' });
      return s;
    },

    async createExample(sampleId = 'strength', opts = {}) {
      const s = buildSample(sampleId, opts);
      if (opts.name?.trim()) s.name = opts.name.trim();
      await get().addStudy(s);
      set({ tab: 'data' });
      return s;
    },

    async deleteStudy(id) {
      if (pending?.id === id) pending = null;
      await repository.delete(id);
      const studies = get().studies.filter((m) => m.id !== id);
      set({ studies });
      if (get().study?.id === id) {
        const next = studies[0]?.id;
        if (next) await get().openStudy(next);
        else {
          remember(null);
          set({ ...resetView, study: null, activeChartId: null });
        }
      }
    },

    commit(fn, opts = {}) {
      const cur = get().study;
      if (!cur) return;
      // Calculated columns are kept up to date on every change (and are part of the undo snapshot)
      const changed = fn(cur);
      if (changed === cur) return;
      const next = recomputeFormulas(syncTrials(changed));
      const undoable = opts.undoable !== false;
      set((st) => ({
        study: next,
        past: undoable ? [...st.past.slice(-UNDO_LIMIT + 1), cur] : st.past,
        future: undoable ? [] : st.future,
      }));
      scheduleSave(next);
    },

    undo() {
      const { past, study, future } = get();
      if (!past.length || !study) return;
      const prev = past[past.length - 1];
      set((st) => ({
        study: prev,
        past: past.slice(0, -1),
        future: [study, ...future],
        viewVersion: st.viewVersion + 1,
      }));
      scheduleSave(prev);
    },

    redo() {
      const { past, study, future } = get();
      if (!future.length || !study) return;
      const next = future[0];
      set((st) => ({
        study: next,
        past: [...past, study],
        future: future.slice(1),
        viewVersion: st.viewVersion + 1,
      }));
      scheduleSave(next);
    },

    setTab: (tab) => set({ tab }),
    setActiveChart: (id) => set({ activeChartId: id }),
    showToast: (t) => set({ toast: { ...t, id: ++toastSeq } }),
    dismissToast: () => set({ toast: null }),
    setSort: (sort) => set((st) => ({ sort, viewVersion: st.viewVersion + 1 })),
    setFilter: (col, query) =>
      set((st) => {
        const filters = { ...st.filters };
        if (query.trim()) filters[col] = query;
        else delete filters[col];
        return { filters, viewVersion: st.viewVersion + 1 };
      }),
    clearFilters: () => set((st) => ({ filters: {}, viewVersion: st.viewVersion + 1 })),
    bumpView: () => set((st) => ({ viewVersion: st.viewVersion + 1 })),
    flush: writeNow,
  };
});

if (typeof window !== 'undefined') {
  const flush = () => void useApp.getState().flush();
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}
