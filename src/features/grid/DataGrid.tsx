import { useVirtualizer } from '@tanstack/react-virtual';
import clsx from 'clsx';
import { Copy, FileEdit, MoreHorizontal, Trash2 } from 'lucide-react';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  appendSubjects,
  deleteSubjects,
  duplicateSubjects,
  moveVariable,
  setCellsRaw,
  updateVariable,
  type RawEdit,
} from '@/model/ops';
import { SUBJECT_COLUMN, type Study, type Subject } from '@/model/types';
import { displayValue, isInvalid, numeric } from '@/model/values';
import { tukeyFences } from '@/stats/descriptive';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { useCoarsePointer } from '@/ui/device';
import { MOD } from '@/ui/icons';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/ui/overlays';
import { AddVariable } from './AddVariable';
import { ColumnHeader } from './ColumnHeader';
import {
  cellOf,
  computeOrder,
  gridColumns,
  parseClipboard,
  reconcileOrder,
  toTSV,
  type GridColumn,
} from './view';

export const ROW_H = 32;
const HEAD_H = 34;
/** Touch devices (iPad) get taller rows/headers for comfortable tapping. */
const ROW_H_TOUCH = 40;
const HEAD_H_TOUCH = 40;
const TAP_SLOP = 8;
const FOOT_H = 30;
const GUTTER_W = 48;
const ADD_W = 44;

interface Pos {
  r: number;
  c: number;
}
interface EditState {
  draft: string;
  /** replace = started by typing (arrows commit & move); edit = Enter/F2/double-click (arrows move caret) */
  mode: 'replace' | 'edit';
}
type Move = 'down' | 'up' | 'left' | 'right' | 'tab' | 'shiftTab' | 'none';

/** Stable function identity that always calls the latest closure (keeps memoised rows from re-rendering). */
function useEvent<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  useLayoutEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args: A) => ref.current(...args), []);
}

function useRowOrder(study: Study) {
  const sort = useApp((s) => s.sort);
  const filters = useApp((s) => s.filters);
  const version = useApp((s) => s.viewVersion);
  const ref = useRef<{
    version: number;
    studyId: string;
    ids: string[];
    known: Set<string>;
  } | null>(null);
  return useMemo(() => {
    const prev = ref.current;
    let ids: string[];
    let known: Set<string>;
    if (!prev || prev.version !== version || prev.studyId !== study.id) {
      ids = computeOrder(study, sort, filters);
      known = new Set(study.subjects.map((s) => s.id));
    } else {
      known = prev.known;
      ids = reconcileOrder(prev.ids, study, known);
    }
    ref.current = { version, studyId: study.id, ids, known };
    return ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [study.subjects, study.id, version]);
}

export function DataGrid() {
  const study = useApp((s) => s.study)!;
  const commit = useApp((s) => s.commit);
  const undo = useApp((s) => s.undo);
  const redo = useApp((s) => s.redo);
  const showToast = useApp((s) => s.showToast);
  const gridFocus = useUi((s) => s.gridFocus);
  const coarse = useCoarsePointer();
  const rowH = coarse ? ROW_H_TOUCH : ROW_H;
  const headH = coarse ? HEAD_H_TOUCH : HEAD_H;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cols = useMemo(() => gridColumns(study), [study.variables]);
  const order = useRowOrder(study);
  const byId = useMemo(() => new Map(study.subjects.map((s) => [s.id, s])), [study.subjects]);
  const rows = useMemo(
    () => order.map((id) => byId.get(id)).filter((s): s is Subject => !!s),
    [order, byId],
  );
  const rowCount = rows.length + 1; // + spare "new subject" row

  const [active, setActive] = useState<Pos>({ r: 0, c: 0 });
  const [anchor, setAnchor] = useState<Pos>({ r: 0, c: 0 });
  const [edit, setEdit] = useState<EditState | null>(null);
  const editRef = useRef<EditState | null>(null);
  editRef.current = edit;
  const tabStart = useRef<number | null>(null);
  const dragging = useRef(false);
  const dragCol = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  /**
   * Keyboard + clipboard target. WebKit (all iPad browsers, desktop Safari) only fires paste on
   * editable elements, so the grid listens on a visually hidden textarea instead of a focusable div.
   * inputMode="none" keeps the iPad on-screen keyboard closed until a cell is actually edited.
   */
  const sinkRef = useRef<HTMLTextAreaElement>(null);
  const tap = useRef<{ r: number; c: number; x: number; y: number; type: string } | null>(null);

  const sel = useMemo(
    () => ({
      r0: Math.min(active.r, anchor.r),
      r1: Math.max(active.r, anchor.r),
      c0: Math.min(active.c, anchor.c),
      c1: Math.max(active.c, anchor.c),
    }),
    [active, anchor],
  );

  const template = useMemo(
    () => `${GUTTER_W}px ${cols.map((c) => `${c.width}px`).join(' ')} ${ADD_W}px minmax(0, 1fr)`,
    [cols],
  );
  const totalWidth = GUTTER_W + cols.reduce((a, c) => a + c.width, 0) + ADD_W;

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowH,
    overscan: 10,
    scrollMargin: headH,
    scrollPaddingStart: 0,
    scrollPaddingEnd: FOOT_H,
  });

  // Keep the cursor inside the grid when rows/columns change (undo, delete, filter).
  useEffect(() => {
    const clamp = (p: Pos) => ({
      r: Math.max(0, Math.min(p.r, rowCount - 1)),
      c: Math.max(0, Math.min(p.c, cols.length - 1)),
    });
    setActive((p) => {
      const n = clamp(p);
      return n.r === p.r && n.c === p.c ? p : n;
    });
    setAnchor((p) => {
      const n = clamp(p);
      return n.r === p.r && n.c === p.c ? p : n;
    });
  }, [rowCount, cols.length]);

  const focusGrid = useCallback(() => {
    // Never steal focus from an open dialog, popover or menu (e.g. a delayed focus after adding a
    // variable must not pull the cursor out of the command palette the user just opened).
    if (document.querySelector('[role=dialog][data-state=open], [role=menu][data-state=open]'))
      return;
    sinkRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (gridFocus) focusGrid();
  }, [gridFocus, focusGrid]);

  const scrollIntoView = useCallback(
    (p: Pos) => {
      virtualizer.scrollToIndex(p.r, { align: 'auto' });
      const el = scrollRef.current;
      if (!el) return;
      let left = GUTTER_W;
      for (let i = 0; i < p.c; i++) left += cols[i].width;
      const w = cols[p.c]?.width ?? 0;
      const stickyW = GUTTER_W + (p.c > 0 ? cols[0].width : 0);
      if (p.c > 0 && left < el.scrollLeft + stickyW) el.scrollLeft = left - stickyW;
      else if (left + w > el.scrollLeft + el.clientWidth)
        el.scrollLeft = left + w - el.clientWidth + 8;
    },
    [virtualizer, cols],
  );

  const moveTo = useCallback(
    (p: Pos, opts: { extend?: boolean; maxRow?: number } = {}) => {
      const maxR = (opts.maxRow ?? rowCount) - 1;
      const n = {
        r: Math.max(0, Math.min(p.r, maxR)),
        c: Math.max(0, Math.min(p.c, cols.length - 1)),
      };
      setActive(n);
      if (!opts.extend) setAnchor(n);
      requestAnimationFrame(() => scrollIntoView(n));
    },
    [rowCount, cols.length, scrollIntoView],
  );

  /** Commit the draft at the active cell. Returns number of subjects created (0/1). */
  const commitDraft = useCallback(
    (draft: string): number => {
      const { r, c } = active;
      const col = cols[c]?.id;
      if (!col) return 0;
      if (r >= rows.length) {
        if (!draft.trim()) return 0;
        commit((s) => appendSubjects(s, [{ [col]: draft }]).study);
        return 1;
      }
      const subj = rows[r];
      if (draft === displayValue(cellOf(subj, col))) return 0;
      commit((s) => setCellsRaw(s, [{ subjectId: subj.id, col, raw: draft }]));
      return 0;
    },
    [active, cols, rows, commit],
  );

  const move = useCallback(
    (m: Move, created = 0) => {
      const maxRow = rowCount + created;
      const { r, c } = active;
      const last = cols.length - 1;
      switch (m) {
        case 'down': {
          const col = tabStart.current ?? c;
          tabStart.current = null;
          return moveTo({ r: r + 1, c: col }, { maxRow });
        }
        case 'up':
          tabStart.current = null;
          return moveTo({ r: r - 1, c }, { maxRow });
        case 'tab':
          if (tabStart.current === null) tabStart.current = c;
          if (c < last) return moveTo({ r, c: c + 1 }, { maxRow });
          {
            const col = tabStart.current ?? 0;
            tabStart.current = null;
            return moveTo({ r: r + 1, c: col }, { maxRow });
          }
        case 'shiftTab':
          if (c > 0) return moveTo({ r, c: c - 1 }, { maxRow });
          if (r > 0) return moveTo({ r: r - 1, c: last }, { maxRow });
          return;
        case 'left':
          tabStart.current = null;
          return moveTo({ r, c: c - 1 }, { maxRow });
        case 'right':
          tabStart.current = null;
          return moveTo({ r, c: c + 1 }, { maxRow });
        default:
          return moveTo({ r, c }, { maxRow });
      }
    },
    [active, cols.length, rowCount, moveTo],
  );

  const finishEdit = useCallback(
    (m: Move) => {
      const e = editRef.current;
      if (!e) return;
      editRef.current = null;
      setEdit(null);
      const created = commitDraft(e.draft);
      focusGrid();
      move(m, created);
    },
    [commitDraft, focusGrid, move],
  );

  const cancelEdit = useCallback(() => {
    editRef.current = null;
    setEdit(null);
    focusGrid();
  }, [focusGrid]);

  const startEdit = useCallback(
    (mode: EditState['mode'], draft?: string) => {
      const { r, c } = active;
      const col = cols[c]?.id;
      if (!col) return;
      const v = cols[c].variable;
      if (v?.formula !== undefined) {
        showToast({
          message: `“${v.name}” is calculated: edit its formula from the column header`,
        });
        return;
      }
      const cur = r < rows.length ? displayValue(cellOf(rows[r], col)) : '';
      setAnchor(active);
      setEdit({ mode, draft: draft ?? cur });
    },
    [active, cols, rows, showToast],
  );

  // ---------- Bulk operations ----------
  const selectedSubjects = useCallback(
    () => rows.slice(sel.r0, Math.min(sel.r1, rows.length - 1) + 1),
    [rows, sel],
  );

  const clearSelection = useCallback(() => {
    const edits: RawEdit[] = [];
    for (const s of selectedSubjects()) {
      for (let c = sel.c0; c <= sel.c1; c++) {
        if (cols[c].id !== SUBJECT_COLUMN)
          edits.push({ subjectId: s.id, col: cols[c].id, raw: '' });
      }
    }
    if (edits.length) commit((st) => setCellsRaw(st, edits));
  }, [selectedSubjects, sel, cols, commit]);

  const deleteRows = useCallback(
    (ids?: string[]) => {
      const list = ids ?? selectedSubjects().map((s) => s.id);
      if (!list.length) return;
      commit((st) => deleteSubjects(st, list));
      setAnchor(active);
      showToast({
        message: list.length === 1 ? 'Deleted 1 subject' : `Deleted ${list.length} subjects`,
        action: { label: 'Undo', run: undo },
      });
    },
    [selectedSubjects, commit, showToast, undo, active],
  );

  const duplicateRows = useCallback(
    (ids?: string[]) => {
      const list = ids ?? selectedSubjects().map((s) => s.id);
      if (list.length) {
        commit((st) => duplicateSubjects(st, list).study);
        useApp.getState().bumpView();
      }
    },
    [selectedSubjects, commit],
  );

  const selectionTSV = useCallback(() => {
    const out: string[][] = [];
    for (const s of selectedSubjects()) {
      const row: string[] = [];
      for (let c = sel.c0; c <= sel.c1; c++) row.push(displayValue(cellOf(s, cols[c].id)));
      out.push(row);
    }
    return toTSV(out);
  }, [selectedSubjects, sel, cols]);

  const onPaste = (e: React.ClipboardEvent) => {
    if (editRef.current) return;
    const m = parseClipboard(e.clipboardData.getData('text/plain'));
    if (!m.length) return;
    e.preventDefault();
    const edits: RawEdit[] = [];
    const newRows: Record<string, string>[] = [];
    const single = m.length === 1 && m[0].length === 1;
    const fill = single && (sel.r1 > sel.r0 || sel.c1 > sel.c0);
    const h = fill ? sel.r1 - sel.r0 + 1 : m.length;
    const w = fill ? sel.c1 - sel.c0 + 1 : Math.max(...m.map((r) => r.length));
    for (let i = 0; i < h; i++) {
      const r = sel.r0 + i;
      const rec: Record<string, string> = {};
      for (let j = 0; j < w; j++) {
        const c = sel.c0 + j;
        if (c >= cols.length) break;
        const raw = fill ? m[0][0] : (m[i][j] ?? '');
        if (r < rows.length) edits.push({ subjectId: rows[r].id, col: cols[c].id, raw });
        else if (raw.trim()) rec[cols[c].id] = raw;
      }
      if (r >= rows.length && Object.keys(rec).length) newRows.push(rec);
    }
    commit((st) => appendSubjects(setCellsRaw(st, edits), newRows).study);
    const lastR = sel.r0 + h - 1;
    const lastC = Math.min(sel.c0 + w - 1, cols.length - 1);
    setAnchor({ r: sel.r0, c: sel.c0 });
    setActive({ r: lastR, c: lastC });
    if (newRows.length) {
      showToast({
        message: `Pasted ${h} × ${w} · added ${newRows.length} subjects`,
        action: { label: 'Undo', run: undo },
      });
    }
  };

  // ---------- Keyboard (navigate mode) ----------
  /** Put the selection into the sink as selected text so native ⌘C / ⌘X work everywhere (incl. Safari). */
  const primeCopy = () => {
    const el = sinkRef.current;
    if (!el) return;
    el.value = selectionTSV();
    el.select();
    setTimeout(() => {
      if (sinkRef.current) sinkRef.current.value = '';
    }, 0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (editRef.current || e.nativeEvent.isComposing) return;
    const mod = e.metaKey || e.ctrlKey;
    const { r, c } = active;
    const ext = e.shiftKey;
    const step = (dr: number, dc: number) => {
      e.preventDefault();
      tabStart.current = null;
      if (mod) {
        const nr = dr ? (dr > 0 ? rowCount - 1 : 0) : r;
        const nc = dc ? (dc > 0 ? cols.length - 1 : 0) : c;
        moveTo({ r: nr, c: nc }, { extend: ext });
      } else moveTo({ r: r + dr, c: c + dc }, { extend: ext });
    };
    switch (e.key) {
      case 'ArrowDown':
        return step(1, 0);
      case 'ArrowUp':
        return step(-1, 0);
      case 'ArrowLeft':
        return step(0, -1);
      case 'ArrowRight':
        return step(0, 1);
      case 'PageDown':
        e.preventDefault();
        return moveTo({ r: r + 15, c }, { extend: ext });
      case 'PageUp':
        e.preventDefault();
        return moveTo({ r: r - 15, c }, { extend: ext });
      case 'Home':
        e.preventDefault();
        return moveTo({ r: mod ? 0 : r, c: 0 }, { extend: ext });
      case 'End':
        e.preventDefault();
        return moveTo({ r: mod ? rowCount - 1 : r, c: cols.length - 1 }, { extend: ext });
      case 'Tab':
        e.preventDefault();
        return move(e.shiftKey ? 'shiftTab' : 'tab');
      case 'Enter':
        e.preventDefault();
        if (e.shiftKey) return move('up');
        if (mod) return move('down');
        return startEdit('edit');
      case 'F2':
        e.preventDefault();
        return startEdit('edit');
      case 'Escape':
        setAnchor(active);
        tabStart.current = null;
        return;
      case 'Backspace':
      case 'Delete':
        e.preventDefault();
        if (mod && e.shiftKey) return deleteRows();
        return clearSelection();
    }
    if (mod) {
      const k = e.key.toLowerCase();
      if (k === 'z') {
        e.preventDefault();
        return e.shiftKey ? redo() : undo();
      }
      if (k === 'y') {
        e.preventDefault();
        return redo();
      }
      if (k === 'a') {
        e.preventDefault();
        setAnchor({ r: 0, c: 0 });
        setActive({ r: Math.max(0, rows.length - 1), c: cols.length - 1 });
        return;
      }
      if (k === 'd') {
        e.preventDefault();
        return duplicateRows();
      }
      if (k === 'c' || k === 'x') primeCopy(); // native copy/cut event follows
      return; // let copy/paste/cut events through
    }
    if (e.key.length === 1 && !e.altKey) {
      e.preventDefault();
      startEdit('replace', e.key);
    }
  };

  // ---------- Pointer (mouse, trackpad, touch, pencil) ----------
  const selectCell = useCallback(
    (r: number, c: number, extend: boolean) => {
      if (editRef.current) finishEdit('none');
      focusGrid();
      tabStart.current = null;
      setActive({ r, c });
      if (!extend) setAnchor({ r, c });
    },
    [finishEdit, focusGrid],
  );
  const onCellDown = useCallback(
    (r: number, c: number, e: React.PointerEvent) => {
      if (e.button !== 0) return;
      if (e.pointerType === 'mouse') {
        // Mouse / iPad trackpad: select immediately, drag to extend
        e.preventDefault();
        dragging.current = true;
        selectCell(r, c, e.shiftKey);
      } else {
        // Touch / pencil: wait for pointerup so a swipe scrolls instead of selecting
        tap.current = { r, c, x: e.clientX, y: e.clientY, type: e.pointerType };
      }
    },
    [selectCell],
  );
  const onCellUp = useCallback(
    (r: number, c: number, e: React.PointerEvent) => {
      const t = tap.current;
      tap.current = null;
      if (!t || t.r !== r || t.c !== c || e.pointerType === 'mouse') return;
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > TAP_SLOP) return;
      // Tap the active cell again to edit it (like Numbers on iPad)
      if (
        !editRef.current &&
        active.r === r &&
        active.c === c &&
        anchor.r === r &&
        anchor.c === c
      ) {
        startEdit('edit');
        return;
      }
      selectCell(r, c, e.shiftKey);
    },
    [active, anchor, selectCell, startEdit],
  );
  const onCellEnter = useCallback((r: number, c: number) => {
    if (dragging.current) setActive({ r, c });
  }, []);
  const onCellDouble = useCallback(() => startEdit('edit'), [startEdit]);
  useEffect(() => {
    const up = () => (dragging.current = false);
    const cancel = () => (tap.current = null);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, []);

  const selectRow = useCallback(
    (r: number, e: React.MouseEvent) => {
      if (editRef.current) finishEdit('none');
      focusGrid();
      if (e.shiftKey) setActive({ r, c: cols.length - 1 });
      else {
        setAnchor({ r, c: 0 });
        setActive({ r, c: cols.length - 1 });
      }
    },
    [cols.length, focusGrid, finishEdit],
  );

  // ---------- Column resize / reorder ----------
  const startResize = (col: GridColumn) => (e: React.PointerEvent) => {
    if (!col.variable) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = col.width;
    const id = col.variable.id;
    const onMove = (ev: PointerEvent) => {
      const w = Math.max(64, Math.min(480, startW + ev.clientX - startX));
      useApp
        .getState()
        .commit((s) => updateVariable(s, id, { width: Math.round(w) }), { undoable: false });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const varIndex = (id: string) => study.variables.findIndex((v) => v.id === id);

  // ---------- Derived per-column info ----------
  const fencesRef = useRef(new Map<string, { lo: number; hi: number }>());
  const fenceCache = useRef(
    new Map<string, { key: string; f: { lo: number; hi: number } | null }>(),
  );
  const fences = useMemo(() => {
    const m = new Map<string, { lo: number; hi: number }>();
    for (const c of cols) {
      if (c.type !== 'number') continue;
      // Cheap fingerprint so only edited columns are re-sorted
      let n = 0;
      let sum = 0;
      let sq = 0;
      const vals: (number | null)[] = new Array(study.subjects.length);
      study.subjects.forEach((s, i) => {
        const v = numeric(s.values[c.id]);
        vals[i] = v;
        if (v !== null) {
          n++;
          sum += v;
          sq += v * v * (1 + (i % 7));
        }
      });
      const key = `${n}|${sum}|${sq}`;
      let hit = fenceCache.current.get(c.id);
      if (!hit || hit.key !== key) {
        hit = { key, f: tukeyFences(vals) };
        fenceCache.current.set(c.id, hit);
      }
      if (hit.f) m.set(c.id, hit.f);
    }
    // Reuse the previous Map when nothing changed so rows don't re-render on every edit
    const prev = fencesRef.current;
    const same =
      prev.size === m.size &&
      [...m].every(([k, v]) => prev.get(k)?.lo === v.lo && prev.get(k)?.hi === v.hi);
    if (!same) fencesRef.current = m;
    return fencesRef.current;
  }, [cols, study.subjects]);

  const levels = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of cols) {
      if (c.type !== 'category') continue;
      m.set(
        c.id,
        [
          ...new Set(
            study.subjects
              .map((s) => s.values[c.id])
              .filter((v): v is string => typeof v === 'string'),
          ),
        ].sort(),
      );
    }
    return m;
  }, [cols, study.subjects]);

  const stableCellDown = useEvent(onCellDown);
  const stableCellUp = useEvent(onCellUp);
  const stableCellDouble = useEvent(onCellDouble);
  const stableSelectRow = useEvent(selectRow);
  const stableDelete = useEvent((ids: string[]) => deleteRows(ids));
  const stableDuplicate = useEvent((ids: string[]) => duplicateRows(ids));

  // Re-measure when switching studies
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [study.id, virtualizer, rowH]);

  const items = virtualizer.getVirtualItems();
  const activeCol = cols[active.c];
  const activeId = `cell-${active.r}-${active.c}`;
  const activeLabel = (() => {
    const col = cols[active.c];
    if (!col) return '';
    const name = col.variable ? col.variable.name : 'Subject';
    const subj = rows[active.r];
    const v = subj ? displayValue(cellOf(subj, col.id)) : '';
    return `${subj ? subj.label : 'New subject row'}, ${name}: ${v || 'empty'}`;
  })();

  const editor =
    edit && activeCol ? (
      <CellEditor
        key={`${active.r}-${active.c}`}
        value={edit.draft}
        mode={edit.mode}
        numeric={activeCol.type === 'number'}
        listId={activeCol.type === 'category' ? `levels-${activeCol.id}` : undefined}
        onChange={(draft) => {
          const next = { ...editRef.current!, draft };
          editRef.current = next;
          setEdit(next);
        }}
        onFinish={finishEdit}
        onCancel={cancelEdit}
      />
    ) : null;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <textarea
        ref={sinkRef}
        data-testid="grid-input"
        aria-label={`Data grid. ${activeLabel}. Type to edit, arrows to move.`}
        aria-roledescription="spreadsheet"
        aria-controls="data-grid"
        aria-activedescendant={edit ? undefined : activeId}
        inputMode={coarse ? 'none' : undefined}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        rows={1}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onCopy={(e) => {
          if (editRef.current) return;
          e.preventDefault();
          e.clipboardData.setData('text/plain', selectionTSV());
        }}
        onCut={(e) => {
          if (editRef.current) return;
          e.preventDefault();
          e.clipboardData.setData('text/plain', selectionTSV());
          clearSelection();
        }}
        onInput={(e) => {
          // Text that slipped past keydown (dead keys, IME, dictation, autocorrect) starts an edit
          const el = e.currentTarget;
          if ((e.nativeEvent as InputEvent).isComposing || !el.value) return;
          const v = el.value;
          el.value = '';
          if (!editRef.current) startEdit('replace', v);
        }}
        onCompositionEnd={(e) => {
          const el = e.currentTarget;
          const v = el.value;
          el.value = '';
          if (v && !editRef.current) startEdit('replace', v);
        }}
        className="pointer-events-none absolute left-0 top-0 z-0 h-px w-px resize-none overflow-hidden border-0 bg-transparent p-0 text-[16px] opacity-0"
      />
      {[...levels].map(([id, opts]) => (
        <datalist key={id} id={`levels-${id}`}>
          {opts.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      ))}
      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 overflow-auto scrollbar-thin"
        data-testid="grid-scroll"
      >
        <div
          id="data-grid"
          role="grid"
          aria-label={`${study.name} data`}
          aria-rowcount={rowCount + 1}
          aria-colcount={cols.length}
          aria-multiselectable
          className="select-none [-webkit-touch-callout:none]"
          style={{ minWidth: totalWidth }}
          data-testid="data-grid"
        >
          {/* Header */}
          <div
            role="row"
            className="sticky top-0 z-30 grid"
            style={{ gridTemplateColumns: template, height: headH }}
          >
            <div className="sticky left-0 z-20 border-b border-r border-line bg-surface" />
            {cols.map((col) => (
              <ColumnHeader
                key={col.id}
                col={col}
                varIndex={varIndex(col.id)}
                varCount={study.variables.length}
                onResizeStart={startResize(col)}
                onDragStart={() => (dragCol.current = col.id)}
                onDrop={() => {
                  const from = dragCol.current;
                  dragCol.current = null;
                  if (!from || from === col.id) return;
                  commit((s) => moveVariable(s, from, varIndex(col.id)));
                }}
              />
            ))}
            <div className="border-b border-r border-line bg-surface">
              <AddVariable
                onCreated={(id) => {
                  const idx = gridColumns(useApp.getState().study!).findIndex((c) => c.id === id);
                  const p = { r: 0, c: idx };
                  setActive(p);
                  setAnchor(p);
                  setTimeout(() => {
                    focusGrid();
                    scrollIntoView(p);
                  }, 0);
                }}
              />
            </div>
            <div className="border-b border-line bg-surface" />
          </div>

          {/* Body */}
          <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
            {items.map((vi) => {
              const r = vi.index;
              const subject = rows[r] ?? null;
              const inRows = r >= sel.r0 && r <= sel.r1;
              return (
                <GridRow
                  key={subject?.id ?? 'spare'}
                  r={r}
                  top={vi.start - headH}
                  rowH={rowH}
                  subject={subject}
                  cols={cols}
                  template={template}
                  selC0={inRows ? sel.c0 : -1}
                  selC1={inRows ? sel.c1 : -1}
                  activeC={active.r === r ? active.c : -1}
                  editor={active.r === r ? editor : null}
                  fences={fences}
                  onCellDown={stableCellDown}
                  onCellUp={stableCellUp}
                  onCellEnter={onCellEnter}
                  onCellDouble={stableCellDouble}
                  onGutterDown={stableSelectRow}
                  onDelete={stableDelete}
                  onDuplicate={stableDuplicate}
                />
              );
            })}
          </div>

          <GridFooter rows={rows} cols={cols} template={template} />
        </div>
      </div>
    </div>
  );
}

// ---------- Row ----------

interface RowProps {
  r: number;
  top: number;
  rowH: number;
  subject: Subject | null;
  cols: GridColumn[];
  template: string;
  selC0: number;
  selC1: number;
  activeC: number;
  editor: React.ReactNode;
  fences: Map<string, { lo: number; hi: number }>;
  onCellDown: (r: number, c: number, e: React.PointerEvent) => void;
  onCellUp: (r: number, c: number, e: React.PointerEvent) => void;
  onCellEnter: (r: number, c: number) => void;
  onCellDouble: () => void;
  onGutterDown: (r: number, e: React.MouseEvent) => void;
  onDelete: (ids: string[]) => void;
  onDuplicate: (ids: string[]) => void;
}

const GridRow = memo(function GridRow({
  r,
  top,
  rowH,
  subject,
  cols,
  template,
  selC0,
  selC1,
  activeC,
  editor,
  fences,
  onCellDown,
  onCellUp,
  onCellEnter,
  onCellDouble,
  onGutterDown,
  onDelete,
  onDuplicate,
}: RowProps) {
  const spare = !subject;
  const rowSelected = selC0 === 0 && selC1 === cols.length - 1;
  return (
    <div
      role="row"
      aria-rowindex={r + 2}
      className={clsx('group/row absolute left-0 grid w-full', spare && 'text-fg-3')}
      style={{ gridTemplateColumns: template, height: rowH, transform: `translateY(${top}px)` }}
      data-testid={spare ? 'spare-row' : 'row'}
    >
      <div
        className={clsx(
          'sticky left-0 z-10 flex items-center justify-between border-b border-r border-line pl-2 pr-0.5 text-2xs tnum',
          rowSelected ? 'bg-accent-soft text-fg' : 'bg-surface text-fg-3',
        )}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => !spare && onGutterDown(r, e)}
      >
        <span>{spare ? '' : r + 1}</span>
        {!spare && (
          <Menu modal={false}>
            <MenuTrigger asChild>
              <button
                type="button"
                aria-label={`Row ${r + 1} actions`}
                onClick={(e) => e.stopPropagation()}
                className="rounded p-0.5 text-fg-3 opacity-0 hover:bg-muted hover:text-fg focus-visible:opacity-100 group-hover/row:opacity-100 data-[state=open]:opacity-100 hoverless:p-1.5 hoverless:opacity-100"
              >
                <MoreHorizontal size={13} />
              </button>
            </MenuTrigger>
            <MenuContent align="start">
              <MenuItem
                icon={<FileEdit size={13} />}
                onSelect={() => useUi.getState().setSubjectForm({ mode: 'edit', id: subject.id })}
              >
                Edit in form…
              </MenuItem>
              <MenuItem
                icon={<Copy size={13} />}
                shortcut={`${MOD}D`}
                onSelect={() => onDuplicate([subject.id])}
              >
                Duplicate subject
              </MenuItem>
              <MenuItem
                danger
                icon={<Trash2 size={13} />}
                shortcut={`${MOD}⇧⌫`}
                onSelect={() => onDelete([subject.id])}
              >
                Delete subject
              </MenuItem>
            </MenuContent>
          </Menu>
        )}
      </div>
      {cols.map((col, c) => {
        const selected = c >= selC0 && c <= selC1;
        const isActive = c === activeC;
        const v = subject ? cellOf(subject, col.id) : null;
        const type = col.type;
        const invalid = col.variable ? isInvalid(v, col.variable.type) : false;
        const f = fences.get(col.id);
        const outlier = f && typeof v === 'number' && (v < f.lo || v > f.hi);
        const right = type === 'number';
        return (
          <div
            key={col.id}
            id={`cell-${r}-${c}`}
            role="gridcell"
            aria-selected={selected}
            aria-invalid={invalid || undefined}
            className={clsx(
              'relative flex min-w-0 items-center border-b border-r border-line px-2.5',
              right ? 'justify-end tnum' : 'justify-start',
              type === 'date' && 'tnum',
              col.variable?.formula !== undefined && 'text-fg-2',
              c === 0 && 'sticky left-12 z-10 font-medium',
              c === 0
                ? selected
                  ? 'bg-[color-mix(in_srgb,var(--accent)_8%,var(--bg))]'
                  : 'bg-bg'
                : selected && 'bg-[var(--sel)]',
              isActive && 'z-[11]',
            )}
            onPointerDown={(e) => onCellDown(r, c, e)}
            // Touch taps emit a compatibility mousedown that would blur the grid's keyboard target
            onMouseDown={(e) => e.preventDefault()}
            onPointerUp={(e) => onCellUp(r, c, e)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && onCellEnter(r, c)}
            onDoubleClick={onCellDouble}
            title={
              invalid
                ? `“${String(v)}” is not a valid ${type}; excluded from statistics`
                : outlier
                  ? 'Possible outlier (outside 1.5 × IQR)'
                  : undefined
            }
          >
            {isActive && editor ? (
              editor
            ) : spare ? (
              c === 0 ? (
                <span className="text-fg-3">New…</span>
              ) : null
            ) : (
              <>
                {outlier && (
                  <span
                    className={clsx(
                      'absolute top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-warn',
                      right ? 'left-2' : 'right-2',
                    )}
                    aria-label="Possible outlier"
                  />
                )}
                <span
                  className={clsx(
                    'truncate',
                    invalid &&
                      'text-danger underline decoration-danger/60 decoration-wavy underline-offset-4',
                  )}
                >
                  {displayValue(v)}
                </span>
              </>
            )}
            {isActive && (
              <span
                className="pointer-events-none absolute -inset-px rounded-[2px] ring-2 ring-inset ring-accent"
                aria-hidden
              />
            )}
          </div>
        );
      })}
      <div className="border-b border-r border-line" />
      <div className="border-b border-line" />
    </div>
  );
});

// ---------- Editor ----------

function CellEditor({
  value,
  mode,
  numeric: isNum,
  listId,
  onChange,
  onFinish,
  onCancel,
}: {
  value: string;
  mode: EditState['mode'];
  numeric: boolean;
  listId?: string;
  onChange: (v: string) => void;
  onFinish: (m: Move) => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, []);
  return (
    <input
      ref={ref}
      value={value}
      list={listId}
      aria-label="Edit cell"
      data-testid="cell-editor"
      inputMode={isNum ? 'decimal' : undefined}
      enterKeyHint="next"
      autoComplete="off"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => onFinish('none')}
      onKeyDown={(e) => {
        e.stopPropagation();
        const k = e.key;
        if (k === 'Enter') {
          e.preventDefault();
          onFinish(e.shiftKey ? 'up' : 'down');
        } else if (k === 'Tab') {
          e.preventDefault();
          onFinish(e.shiftKey ? 'shiftTab' : 'tab');
        } else if (k === 'Escape') {
          e.preventDefault();
          onCancel();
        } else if (
          mode === 'replace' &&
          (k === 'ArrowDown' || k === 'ArrowUp' || k === 'ArrowLeft' || k === 'ArrowRight')
        ) {
          e.preventDefault();
          onFinish(
            k === 'ArrowDown'
              ? 'down'
              : k === 'ArrowUp'
                ? 'up'
                : k === 'ArrowLeft'
                  ? 'left'
                  : 'right',
          );
        }
      }}
      className={clsx(
        'absolute inset-0 h-full w-full bg-bg px-2.5 text-sm text-fg outline-none touch:text-base',
        isNum && 'text-right tnum',
      )}
    />
  );
}

// ---------- Footer ----------

function GridFooter({
  rows,
  cols,
  template,
}: {
  rows: Subject[];
  cols: GridColumn[];
  template: string;
}) {
  const summaries = useMemo(
    () =>
      cols.map((col) => {
        if (col.type === 'subject') return `n ${rows.length}`;
        const vals = rows.map((s) => s.values[col.id] ?? null);
        if (col.type === 'number') {
          // single pass (Welford): n, mean, sample SD
          let n = 0;
          let m = 0;
          let m2 = 0;
          for (const raw of vals) {
            const x = numeric(raw);
            if (x === null) continue;
            n++;
            const d = x - m;
            m += d / n;
            m2 += d * (x - m);
          }
          if (!n) return 'n 0';
          const f = (x: number) => String(Number(x.toPrecision(4)));
          return `n ${n} · ${f(m)}${n > 1 ? ` ± ${f(Math.sqrt(m2 / (n - 1)))}` : ''}`;
        }
        const present = vals.filter((v) => v !== null && v !== '');
        if (col.type === 'category')
          return `n ${present.length} · ${new Set(present.map(String)).size} levels`;
        return `n ${present.length}`;
      }),
    [rows, cols],
  );
  return (
    <div
      role="row"
      className="sticky bottom-0 z-30 grid border-t border-line bg-surface text-2xs text-fg-2"
      style={{ gridTemplateColumns: template, height: FOOT_H }}
      data-testid="grid-footer"
    >
      <div className="sticky left-0 z-10 border-r border-line bg-surface" />
      {cols.map((col, i) => (
        <div
          key={col.id}
          className={clsx(
            'truncate border-r border-line px-2.5 leading-[30px] tnum',
            col.type === 'number' ? 'text-right' : 'text-left',
            i === 0 && 'sticky left-12 z-10 bg-surface',
          )}
          title={col.type === 'number' ? `${summaries[i]}  (n · mean ± sample SD)` : summaries[i]}
        >
          {summaries[i]}
        </div>
      ))}
      <div className="border-r border-line" />
      <div />
    </div>
  );
}
