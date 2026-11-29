/**
 * Core domain model. Framework-free and serialisable (stored as-is in IndexedDB / JSON backup).
 *
 * Missing values are `null`. Never use 0 or '' to mean "missing".
 */

export const SCHEMA_VERSION = 1;

export type VariableType = 'number' | 'category' | 'text' | 'date';

export interface Variable {
  id: string;
  name: string;
  type: VariableType;
  /** Optional unit, e.g. "kg". Shown in headers and axis labels. */
  unit?: string;
  hidden?: boolean;
  /** Column width in px (UI preference persisted with the study). */
  width?: number;
  /**
   * Calculated column: an expression over other variables (see model/formula.ts). Values are
   * recomputed on every change and cannot be edited by hand.
   */
  formula?: string;
}

/**
 * Stored cell value.
 *  - number column: a finite number, or a raw string that failed to parse (flagged invalid, excluded from stats)
 *  - category / text: a non-empty string
 *  - date: ISO `YYYY-MM-DD` string, or a raw string that failed to parse (flagged invalid)
 *  - null: missing
 */
export type CellValue = number | string | null;

export interface Subject {
  /** Stable internal id (never shown). */
  id: string;
  /** User-facing subject name / ID, e.g. "S01". */
  label: string;
  values: Record<string, CellValue>;
}

export type ChartType =
  | 'scatter'
  | 'line'
  | 'bar'
  | 'box'
  | 'violin'
  | 'histogram'
  | 'paired'
  /** Repeated measures: one line per subject across `series` (time points). */
  | 'trajectory';

export type PaletteId = 'okabe' | 'tol' | 'modulo' | 'mono';
/** auto = follow the app theme on screen; exports default to light on white. */
export type ChartTheme = 'auto' | 'light' | 'dark' | 'transparent';
export type LegendPosition = 'top' | 'right' | 'bottom' | 'none';
export type ErrorBarKind = 'sd' | 'sem' | 'ci95';
export type AspectRatio = '4:3' | '16:9' | '1:1' | '3:2';

export interface ChartStyle {
  palette: PaletteId;
  title: string;
  xLabel: string; // '' = automatic
  yLabel: string;
  xMin: number | null;
  xMax: number | null;
  yMin: number | null;
  yMax: number | null;
  xLog: boolean;
  yLog: boolean;
  grid: boolean;
  pointSize: number;
  pointOpacity: number;
  legend: LegendPosition;
  fontSize: number;
  theme: ChartTheme;
  aspect: AspectRatio;
  width: number; // export width in CSS px
}

export interface ChartSpec {
  id: string;
  name: string;
  type: ChartType;
  x: string | null; // variable id
  y: string | null;
  group: string | null;
  /** Ordered time-point variables for trajectory charts. */
  series?: string[];
  regression: boolean;
  ci: boolean;
  showStats: boolean;
  showPoints: boolean;
  errorBar: ErrorBarKind;
  bins: number | null; // null = auto
  style: ChartStyle;
  createdAt: number;
  updatedAt: number;
}

export interface Study {
  id: string;
  schemaVersion: number;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
  variables: Variable[];
  subjects: Subject[];
  charts: ChartSpec[];
}

export interface StudyMeta {
  id: string;
  name: string;
  updatedAt: number;
  subjectCount: number;
  variableCount: number;
}

export const toMeta = (s: Study): StudyMeta => ({
  id: s.id,
  name: s.name,
  updatedAt: s.updatedAt,
  subjectCount: s.subjects.length,
  variableCount: s.variables.length,
});

/** Pseudo-variable id for the built-in subject label column (usable as a chart/category axis). */
export const SUBJECT_COLUMN = '__subject__';
