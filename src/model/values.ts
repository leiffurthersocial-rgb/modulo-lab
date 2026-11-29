import type { CellValue, Variable, VariableType } from './types';

/**
 * Parse a user-typed / pasted number. Accepts decimal commas ("82,5"), thousands separators
 * ("1,234.5" / "1.234,5"), leading +, surrounding whitespace, and a trailing unit-ish suffix is NOT
 * accepted (so "82kg" is flagged invalid rather than silently truncated).
 */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/[\u00a0\u202f\s]/g, '');
  if (s === '') return null;
  s = s.replace(/^\+/, '').replace(/^−/, '-');
  const hasComma = s.includes(',');
  const hasDot = s.includes('.');
  if (hasComma && hasDot) {
    // Whichever comes last is the decimal separator.
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (hasComma) {
    // "1,234,567" (several commas) → thousands separators; a single comma is a decimal comma
    // ("82,5"). A lone "1,234" is therefore read as 1.234; documented in design-decisions.md.
    if (s.split(',').length > 2) s = s.replace(/,/g, '');
    else s = s.replace(',', '.');
  }
  if (!/^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const pad = (n: number) => String(n).padStart(2, '0');

function validYmd(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Parse a date into ISO `YYYY-MM-DD`. Accepts ISO, `YYYY/MM/DD`, `DD.MM.YYYY`, `DD/MM/YYYY` (day-first). */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (m) return validYmd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (m) {
    // Day-first by default; if the first part can't be a day-of-month position but the second can, swap.
    const a = +m[1];
    const b = +m[2];
    if (b > 12 && a <= 12) return validYmd(+m[3], a, b);
    return validYmd(+m[3], b, a);
  }
  return null;
}

/** Convert raw user input into a stored cell value for the given variable type. */
export function parseInput(raw: string, type: VariableType): CellValue {
  const s = raw.trim();
  if (s === '') return null;
  switch (type) {
    case 'number': {
      const n = parseNumber(s);
      return n === null ? s : n;
    }
    case 'date':
      return parseDate(s) ?? s;
    default:
      return s;
  }
}

/** True when a stored value doesn't match its column type (shown flagged, excluded from stats). */
export function isInvalid(v: CellValue, type: VariableType): boolean {
  if (v === null) return false;
  if (type === 'number') return typeof v !== 'number';
  if (type === 'date') return typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v);
  return false;
}

/** Numeric value for statistics; null for missing or invalid. */
export function numeric(v: CellValue | undefined): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Date as epoch ms (UTC) for charts; null if missing/invalid. */
export function dateMs(v: CellValue | undefined): number | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  return Date.UTC(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10));
}

/** Category key for grouping; null for missing. */
export function categoryKey(v: CellValue | undefined): string | null {
  if (v === null || v === undefined || v === '') return null;
  return String(v);
}

/** Format a number for display in tables (no trailing zeros noise, max 4 significant decimals). */
export function formatNumber(n: number | null | undefined, digits?: number): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  if (digits !== undefined) return n.toFixed(digits);
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e7 || abs < 1e-4)) return n.toExponential(3);
  if (Number.isInteger(n)) return String(n);
  const d = abs >= 1000 ? 1 : abs >= 100 ? 2 : abs >= 1 ? 3 : 4;
  return String(Number(n.toFixed(d)));
}

/** Text shown in a cell (and used when copying). Numbers are copied at full precision. */
export function displayValue(v: CellValue | undefined): string {
  if (v === null || v === undefined) return '';
  return typeof v === 'number' ? String(v) : v;
}

/** Re-interpret an existing value when the column type changes. */
export function convertValue(v: CellValue, to: VariableType): CellValue {
  if (v === null) return null;
  if (to === 'number') return typeof v === 'number' ? v : parseInput(v, 'number');
  if (to === 'date') return parseInput(String(v), 'date');
  return String(v);
}

export function variableLabel(v: Pick<Variable, 'name' | 'unit'>): string {
  return v.unit ? `${v.name} (${v.unit})` : v.name;
}
