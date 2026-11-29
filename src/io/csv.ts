/**
 * CSV import / export. Pure and framework-free.
 *
 * Import pipeline:  text → parseCsvText → inferMapping → (user edits mapping) → buildImport
 */
import Papa from 'papaparse';
import { newStudy, newVariable } from '@/model/defaults';
import { nextSubjectLabel, uid } from '@/model/ids';
import {
  SUBJECT_COLUMN,
  type CellValue,
  type Study,
  type Subject,
  type VariableType,
} from '@/model/types';
import { parseDate, parseInput, parseNumber } from '@/model/values';

export type Delimiter = ',' | ';' | '\t' | '|';

export interface CsvOptions {
  delimiter: 'auto' | Delimiter;
  decimalComma: 'auto' | boolean;
  header: boolean;
}

export const defaultCsvOptions: CsvOptions = {
  delimiter: 'auto',
  decimalComma: 'auto',
  header: true,
};

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
  delimiter: Delimiter;
  decimalComma: boolean;
  errors: string[];
}

/** Tokens treated as missing on import (case-insensitive). */
const MISSING = new Set(['', 'na', 'n/a', 'nan', 'null', 'none', '-', '.', '—', '#n/a']);
export const isMissingToken = (s: string) => MISSING.has(s.trim().toLowerCase());

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function detectDecimalComma(rows: string[][], delimiter: Delimiter): boolean {
  if (delimiter === ',') return false; // a comma-delimited file can't use unquoted decimal commas
  let comma = 0;
  let dot = 0;
  for (const r of rows.slice(0, 200)) {
    for (const c of r) {
      const s = c.trim();
      if (/^-?\d+,\d+$/.test(s) || /^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) comma++;
      else if (/^-?\d+\.\d+$/.test(s)) dot++;
    }
  }
  return comma > dot;
}

export function parseCsvText(text: string, opts: CsvOptions = defaultCsvOptions): ParsedCsv {
  const src = stripBom(text);
  const res = Papa.parse<string[]>(src, {
    delimiter: opts.delimiter === 'auto' ? '' : opts.delimiter,
    delimitersToGuess: [',', ';', '\t', '|'],
    skipEmptyLines: 'greedy',
  });
  const delimiter = (res.meta.delimiter || ',') as Delimiter;
  const all = res.data.map((r) => r.map((c) => (c ?? '').trim()));
  const width = all.reduce((m, r) => Math.max(m, r.length), 0);
  const padded = all.map((r) =>
    r.length < width ? [...r, ...new Array(width - r.length).fill('')] : r,
  );
  let headers: string[];
  let rows: string[][];
  if (opts.header && padded.length) {
    headers = padded[0].map((h, i) => h || `Column ${i + 1}`);
    rows = padded.slice(1);
  } else {
    headers = Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
    rows = padded;
  }
  // De-duplicate header names
  const seen = new Map<string, number>();
  headers = headers.map((h) => {
    const n = seen.get(h) ?? 0;
    seen.set(h, n + 1);
    return n ? `${h} (${n + 1})` : h;
  });
  const decimalComma =
    opts.decimalComma === 'auto' ? detectDecimalComma(rows, delimiter) : opts.decimalComma;
  const errors = res.errors
    .filter((e) => e.code !== 'UndetectableDelimiter')
    .slice(0, 5)
    .map((e) => `Row ${(e.row ?? 0) + 1}: ${e.message}`);
  return { headers, rows, delimiter, decimalComma, errors };
}

/** Normalise a raw numeric string given the file's decimal convention. */
export function normaliseNumber(raw: string, decimalComma: boolean): number | null {
  const s = raw.trim();
  if (decimalComma) return parseNumber(s.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  // Dot-decimal file: commas can only be thousands separators.
  return parseNumber(/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s);
}

export interface DetectedType {
  type: VariableType;
  confidence: 'high' | 'medium';
}

export function detectType(values: string[], decimalComma: boolean): DetectedType {
  const present = values.filter((v) => !isMissingToken(v));
  if (!present.length) return { type: 'number', confidence: 'medium' };
  const nums = present.filter((v) => normaliseNumber(v, decimalComma) !== null).length;
  if (nums === present.length) {
    // Leading zeros ("007") suggest identifiers, not quantities
    const leadingZero = present.some((v) => /^0\d/.test(v.trim()));
    return leadingZero
      ? { type: 'text', confidence: 'medium' }
      : { type: 'number', confidence: 'high' };
  }
  if (nums / present.length >= 0.8) return { type: 'number', confidence: 'medium' };
  const dates = present.filter((v) => parseDate(v) !== null).length;
  if (dates === present.length) return { type: 'date', confidence: 'high' };
  const distinct = new Set(present.map((v) => v.trim())).size;
  const avgLen = present.reduce((a, v) => a + v.length, 0) / present.length;
  // Categories repeat: require at least one repeated value (all-unique short strings are names/IDs → text)
  if (
    avgLen <= 24 &&
    distinct < present.length &&
    (distinct <= 12 || distinct <= present.length * 0.5)
  ) {
    return { type: 'category', confidence: distinct <= 6 ? 'high' : 'medium' };
  }
  return { type: 'text', confidence: 'medium' };
}

/** "Bodyweight (kg)" / "Bodyweight [kg]" → { name, unit } */
export function splitUnit(header: string): { name: string; unit?: string } {
  const m = header.trim().match(/^(.*?)\s*[[(]\s*([^\])]{1,16})\s*[\])]\s*$/);
  if (m && m[1]) return { name: m[1], unit: m[2] };
  return { name: header.trim() };
}

export const normaliseName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

export interface ColumnMapping {
  index: number;
  header: string;
  include: boolean;
  name: string;
  unit: string;
  type: VariableType;
  confidence: 'high' | 'medium';
  /** When appending: existing variable id it maps to (null = create new). */
  targetId: string | null;
}

export interface ImportMapping {
  subjectIndex: number | null; // null = auto-generate IDs
  columns: ColumnMapping[];
}

const SUBJECT_HEADER =
  /^(subject|subj|participant|person|id|pid|sid|name|code)\b|(_|\s)id$|^subject.?id$/i;

export function inferMapping(parsed: ParsedCsv, appendTo?: Study | null): ImportMapping {
  const cols = parsed.headers.map((_h, i) => parsed.rows.map((r) => r[i] ?? ''));
  let subjectIndex: number | null = parsed.headers.findIndex((h) => SUBJECT_HEADER.test(h.trim()));
  if (subjectIndex < 0) {
    // First column whose values are unique, non-empty and not all numeric
    subjectIndex = cols.findIndex((vals) => {
      const p = vals.filter((v) => v.trim());
      return (
        p.length === vals.length &&
        p.length > 0 &&
        new Set(p).size === p.length &&
        p.some((v) => normaliseNumber(v, parsed.decimalComma) === null)
      );
    });
    if (subjectIndex < 0) subjectIndex = null;
  }
  const existing = new Map((appendTo?.variables ?? []).map((v) => [normaliseName(v.name), v]));
  return {
    subjectIndex,
    columns: parsed.headers.map((header, index) => {
      const { name, unit } = splitUnit(header);
      const det = detectType(cols[index], parsed.decimalComma);
      const match = existing.get(normaliseName(name)) ?? existing.get(normaliseName(header));
      return {
        index,
        header,
        include: true,
        name,
        unit: match?.unit ?? unit ?? '',
        type: match?.type ?? det.type,
        confidence: det.confidence,
        targetId: match?.id ?? null,
      };
    }),
  };
}

export type ImportTarget = { kind: 'new'; name: string } | { kind: 'append'; study: Study };

export interface ImportSummary {
  study: Study;
  isNew: boolean;
  subjectsAdded: number;
  variablesCreated: number;
  variablesMatched: number;
  emptyCells: number;
  invalidCells: number;
}

function cellFrom(raw: string, type: VariableType, decimalComma: boolean): CellValue {
  if (isMissingToken(raw)) return null;
  if (type === 'number') return normaliseNumber(raw, decimalComma) ?? raw.trim();
  return parseInput(raw, type);
}

export function buildImport(
  parsed: ParsedCsv,
  mapping: ImportMapping,
  target: ImportTarget,
): ImportSummary {
  const base = target.kind === 'new' ? newStudy(target.name || 'Imported study') : target.study;
  const variables = [...base.variables];
  const colToVar = new Map<number, { id: string; type: VariableType }>();
  let created = 0;
  let matched = 0;
  for (const c of mapping.columns) {
    if (!c.include || c.index === mapping.subjectIndex) continue;
    const existing =
      target.kind === 'append' && c.targetId ? variables.find((v) => v.id === c.targetId) : null;
    if (existing) {
      colToVar.set(c.index, { id: existing.id, type: existing.type });
      matched++;
    } else {
      const v = newVariable(
        c.name.trim() || c.header,
        c.type,
        c.type === 'number' ? c.unit.trim() || undefined : undefined,
      );
      variables.push(v);
      colToVar.set(c.index, { id: v.id, type: v.type });
      created++;
    }
  }
  const subjects: Subject[] = [...base.subjects];
  let empty = 0;
  let invalid = 0;
  for (const row of parsed.rows) {
    const values: Subject['values'] = {};
    for (const [idx, v] of colToVar) {
      const cell = cellFrom(row[idx] ?? '', v.type, parsed.decimalComma);
      if (cell === null) empty++;
      else {
        values[v.id] = cell;
        if (
          (v.type === 'number' && typeof cell !== 'number') ||
          (v.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(String(cell)))
        )
          invalid++;
      }
    }
    const rawLabel = mapping.subjectIndex !== null ? (row[mapping.subjectIndex] ?? '').trim() : '';
    subjects.push({ id: uid('r_'), label: rawLabel || nextSubjectLabel(subjects), values });
  }
  const study: Study = { ...base, variables, subjects, updatedAt: Date.now() };
  return {
    study,
    isNew: target.kind === 'new',
    subjectsAdded: parsed.rows.length,
    variablesCreated: created,
    variablesMatched: matched,
    emptyCells: empty,
    invalidCells: invalid,
  };
}

// ---------- Export ----------

export function exportCsv(study: Study, delimiter: Delimiter = ','): string {
  const headers = [
    'Subject',
    ...study.variables.map((v) => (v.unit ? `${v.name} [${v.unit}]` : v.name)),
  ];
  const rows = study.subjects.map((s) => [
    s.label,
    ...study.variables.map((v) => {
      const x = s.values[v.id];
      return x === null || x === undefined ? '' : String(x);
    }),
  ]);
  return Papa.unparse([headers, ...rows], { delimiter, newline: '\r\n' });
}

export { SUBJECT_COLUMN };
