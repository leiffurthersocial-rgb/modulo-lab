/** Pure grid view helpers: columns, sort, filter, clipboard. No React. */
import Papa from 'papaparse';
import { dateMs, displayValue, numeric, parseNumber } from '@/model/values';
import {
  SUBJECT_COLUMN,
  type CellValue,
  type Study,
  type Subject,
  type Variable,
  type VariableType,
} from '@/model/types';

export interface GridColumn {
  id: string; // SUBJECT_COLUMN or variable id
  variable: Variable | null;
  type: VariableType | 'subject';
  width: number;
}

export const DEFAULT_WIDTH: Record<GridColumn['type'], number> = {
  subject: 104,
  number: 120,
  category: 116,
  text: 168,
  date: 124,
};

/** Default width: wide enough for the header (icon + name + unit + menu affordance). */
export function autoWidth(v: Variable): number {
  const header = 54 + v.name.length * 7.6 + (v.unit ? v.unit.length * 7 + 8 : 0);
  return Math.round(Math.min(260, Math.max(DEFAULT_WIDTH[v.type], header)));
}

export function gridColumns(study: Study): GridColumn[] {
  return [
    { id: SUBJECT_COLUMN, variable: null, type: 'subject', width: DEFAULT_WIDTH.subject },
    ...study.variables
      .filter((v) => !v.hidden)
      .map((v) => ({ id: v.id, variable: v, type: v.type, width: v.width ?? autoWidth(v) })),
  ];
}

export function cellOf(s: Subject, col: string): CellValue {
  return col === SUBJECT_COLUMN ? s.label : (s.values[col] ?? null);
}

// ---------- Filtering ----------

/**
 * Filter query language (kept tiny and discoverable via placeholder text):
 *   number: `>80`  `>=80`  `<=100`  `=82.5`  `80..100` (inclusive)  `82.5`
 *   text/category: substring (case-insensitive); `A, B` = any of (exact, category); `!x` = not containing
 *   any type: `empty` / `!empty`
 */
export function matchFilter(value: CellValue, query: string, type: GridColumn['type']): boolean {
  const q = query.trim();
  if (!q) return true;
  const isEmpty = value === null || value === '';
  if (/^(empty|blank|missing)$/i.test(q)) return isEmpty;
  if (/^!(empty|blank|missing)$/i.test(q)) return !isEmpty;
  if (type === 'number' || type === 'date') {
    const toN = (s: string) => (type === 'date' ? dateMs(s.trim()) : parseNumber(s));
    const v = type === 'date' ? dateMs(value) : numeric(value);
    const range = q.split(/\s*\.\.\s*/);
    if (range.length === 2) {
      const lo = toN(range[0]);
      const hi = toN(range[1]);
      if (lo !== null && hi !== null) return v !== null && v >= lo && v <= hi;
    }
    const m = q.match(/^(>=|<=|>|<|=|!=)\s*(.+)$/);
    if (m) {
      const t = toN(m[2]);
      if (t !== null) {
        if (v === null) return m[1] === '!=';
        switch (m[1]) {
          case '>':
            return v > t;
          case '>=':
            return v >= t;
          case '<':
            return v < t;
          case '<=':
            return v <= t;
          case '=':
            return v === t;
          case '!=':
            return v !== t;
        }
      }
    }
    const eq = toN(q);
    if (eq !== null) return v === eq;
  }
  const text = displayValue(value).toLowerCase();
  if (q.startsWith('!')) return !text.includes(q.slice(1).trim().toLowerCase());
  if (type === 'category' && q.includes(',')) {
    const opts = q
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return opts.includes(text);
  }
  return text.includes(q.toLowerCase());
}

// ---------- Sorting ----------

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function compareCells(a: CellValue, b: CellValue, type: GridColumn['type']): number {
  const ae = a === null || a === '';
  const be = b === null || b === '';
  if (ae || be) return ae && be ? 0 : ae ? 1 : -1; // missing last (caller flips only non-missing)
  if (type === 'number') {
    const na = numeric(a);
    const nb = numeric(b);
    if (na !== null && nb !== null) return na - nb;
    if (na !== null) return -1; // invalid after valid
    if (nb !== null) return 1;
  }
  return collator.compare(String(a), String(b));
}

export function computeOrder(
  study: Study,
  sort: { col: string; dir: 'asc' | 'desc' } | null,
  filters: Record<string, string>,
): string[] {
  const types = new Map<string, GridColumn['type']>(study.variables.map((v) => [v.id, v.type]));
  types.set(SUBJECT_COLUMN, 'subject');
  const active = Object.entries(filters).filter(([c, q]) => q.trim() && types.has(c));
  let rows = study.subjects;
  if (active.length) {
    rows = rows.filter((s) =>
      active.every(([c, q]) => matchFilter(cellOf(s, c), q, types.get(c)!)),
    );
  }
  if (sort && types.has(sort.col)) {
    const t = types.get(sort.col)!;
    const sign = sort.dir === 'asc' ? 1 : -1;
    rows = [...rows].sort((a, b) => {
      const va = cellOf(a, sort.col);
      const vb = cellOf(b, sort.col);
      const ae = va === null || va === '';
      const be = vb === null || vb === '';
      if (ae || be) return ae && be ? 0 : ae ? 1 : -1;
      return sign * compareCells(va, vb, t);
    });
  }
  return rows.map((s) => s.id);
}

/**
 * Keep the previous order stable while typing: drop deleted ids and append new ones at the end.
 * The full sort/filter is only re-applied when the view version changes.
 */
export function reconcileOrder(prev: string[], study: Study, known: Set<string>): string[] {
  const exists = new Set(study.subjects.map((s) => s.id));
  const kept = prev.filter((id) => exists.has(id));
  // Only subjects created since the last full sort/filter are appended (filtered-out rows stay hidden)
  for (const s of study.subjects) {
    if (!known.has(s.id)) {
      kept.push(s.id);
      known.add(s.id);
    }
  }
  return kept;
}

// ---------- Clipboard ----------

/** Parse clipboard text from Excel / Sheets / Numbers (TSV, quoted fields with newlines). */
export function parseClipboard(text: string): string[][] {
  const t = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  if (!t) return [];
  if (!t.includes('\t') && !t.includes('"')) return t.split('\n').map((l) => [l]);
  const res = Papa.parse<string[]>(t, { delimiter: '\t', quoteChar: '"', skipEmptyLines: false });
  return res.data;
}

export function toTSV(rows: string[][]): string {
  const esc = (s: string) => (/[\t\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return rows.map((r) => r.map(esc).join('\t')).join('\n');
}
