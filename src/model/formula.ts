/**
 * Calculated columns: a small, safe expression language (no eval).
 *
 *   [Squat] + [Bench] + [Deadlift]          references use the variable name in brackets
 *   ([Post] - [Pre]) / [Pre] * 100           + - * / ^, parentheses, unary minus
 *   if([BMI] >= 25, "High", "Normal")        comparisons > < >= <= = != give true/false
 *   mean([Trial 1], [Trial 2], [Trial 3])    functions (see FUNCTIONS)
 *
 * Missing values: arithmetic, comparisons and most functions return missing when an input is
 * missing; mean / sum / min / max / count skip missing inputs; coalesce(a, b) picks the first
 * present value. Division by zero and non-finite results are missing too.
 */
import type { CellValue, Study, Subject, Variable } from './types';
import { dateMs, numeric } from './values';

export type Value = number | string | boolean | null;

type Node =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'ref'; name: string; id: string | null }
  | { k: 'un'; op: '-'; a: Node }
  | { k: 'bin'; op: string; a: Node; b: Node }
  | { k: 'call'; fn: string; args: Node[] };

export class FormulaError extends Error {}

// ---------- Tokenizer ----------

type Tok =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'ref'; v: string }
  | { t: 'id'; v: string }
  | { t: 'op'; v: string }
  | { t: 'end' };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
    } else if (/[0-9.]/.test(ch)) {
      const m = src.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i);
      if (!m) throw new FormulaError(`Unexpected “${ch}”`);
      out.push({ t: 'num', v: Number(m[0]) });
      i += m[0].length;
    } else if (ch === '[') {
      const end = src.indexOf(']', i);
      if (end < 0) throw new FormulaError('Missing “]” after a variable name');
      out.push({ t: 'ref', v: src.slice(i + 1, end).trim() });
      i = end + 1;
    } else if (ch === '"' || ch === "'" || ch === '“') {
      const close = ch === '“' ? '”' : ch;
      const end = src.indexOf(close, i + 1);
      if (end < 0) throw new FormulaError('Missing closing quote');
      out.push({ t: 'str', v: src.slice(i + 1, end) });
      i = end + 1;
    } else if (/[A-Za-z_]/.test(ch)) {
      const m = src.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/)!;
      out.push({ t: 'id', v: m[0].toLowerCase() });
      i += m[0].length;
    } else {
      const two = src.slice(i, i + 2);
      if (['>=', '<=', '!=', '<>', '=='].includes(two)) {
        out.push({ t: 'op', v: two === '<>' ? '!=' : two === '==' ? '=' : two });
        i += 2;
      } else if ('+-*/^(),<>=−×÷'.includes(ch)) {
        out.push({ t: 'op', v: ch === '−' ? '-' : ch === '×' ? '*' : ch === '÷' ? '/' : ch });
        i++;
      } else throw new FormulaError(`Unexpected “${ch}”`);
    }
  }
  out.push({ t: 'end' });
  return out;
}

// ---------- Parser (precedence climbing) ----------

function parse(src: string): Node {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => {
    const t = peek();
    return t.t === 'op' && t.v === v;
  };
  const expect = (v: string) => {
    if (!isOp(v)) throw new FormulaError(`Expected “${v}”`);
    p++;
  };

  function comparison(): Node {
    let a = additive();
    const t = peek();
    if (t.t === 'op' && ['>', '<', '>=', '<=', '=', '!='].includes(t.v)) {
      p++;
      a = { k: 'bin', op: t.v, a, b: additive() };
    }
    return a;
  }
  function additive(): Node {
    let a = term();
    while (isOp('+') || isOp('-')) {
      const op = (toks[p++] as { v: string }).v;
      a = { k: 'bin', op, a, b: term() };
    }
    return a;
  }
  function term(): Node {
    let a = power();
    while (isOp('*') || isOp('/')) {
      const op = (toks[p++] as { v: string }).v;
      a = { k: 'bin', op, a, b: power() };
    }
    return a;
  }
  function power(): Node {
    const a = unary();
    if (isOp('^')) {
      p++;
      return { k: 'bin', op: '^', a, b: power() };
    }
    return a;
  }
  function unary(): Node {
    if (isOp('-')) {
      p++;
      return { k: 'un', op: '-', a: unary() };
    }
    if (isOp('+')) {
      p++;
      return unary();
    }
    return primary();
  }
  function primary(): Node {
    const t = peek();
    if (t.t === 'num') {
      p++;
      return { k: 'num', v: t.v };
    }
    if (t.t === 'str') {
      p++;
      return { k: 'str', v: t.v };
    }
    if (t.t === 'ref') {
      p++;
      if (!t.v) throw new FormulaError('Empty variable name “[]”');
      return { k: 'ref', name: t.v, id: null };
    }
    if (t.t === 'id') {
      p++;
      if (t.v === 'pi') return { k: 'num', v: Math.PI };
      if (t.v === 'true') return { k: 'num', v: 1 };
      if (t.v === 'false') return { k: 'num', v: 0 };
      if (!(t.v in FUNCTIONS))
        throw new FormulaError(
          `Unknown function “${t.v}”. Put variable names in brackets, e.g. [${t.v}]`,
        );
      expect('(');
      const args: Node[] = [];
      if (!isOp(')')) {
        args.push(comparison());
        while (isOp(',')) {
          p++;
          args.push(comparison());
        }
      }
      expect(')');
      const f = FUNCTIONS[t.v];
      if (args.length < f.min || args.length > f.max)
        throw new FormulaError(
          `${t.v}() takes ${f.min === f.max ? f.min : `${f.min}–${f.max === Infinity ? '…' : f.max}`} argument${f.max === 1 ? '' : 's'}`,
        );
      if (f.column && args[0]?.k !== 'ref')
        throw new FormulaError(`${t.v}() needs a variable, e.g. ${t.v}([Weight])`);
      return { k: 'call', fn: t.v, args };
    }
    if (isOp('(')) {
      p++;
      const e = comparison();
      expect(')');
      return e;
    }
    if (t.t === 'end') throw new FormulaError('Formula ends unexpectedly');
    throw new FormulaError(`Unexpected “${(t as { v: string }).v}”`);
  }

  const node = comparison();
  if (peek().t !== 'end') throw new FormulaError(`Unexpected “${(peek() as { v: string }).v}”`);
  return node;
}

// ---------- Evaluation ----------

const num = (v: Value): number | null =>
  typeof v === 'number'
    ? Number.isFinite(v)
      ? v
      : null
    : typeof v === 'boolean'
      ? v
        ? 1
        : 0
      : null;
const finite = (x: number): number | null => (Number.isFinite(x) ? x : null);

interface Ctx {
  get(id: string): Value;
  column(id: string): { mean: number | null; sd: number | null };
}

interface FnDef {
  min: number;
  max: number;
  /** Uses whole-column statistics of its first (reference) argument. */
  column?: boolean;
  doc: string;
  /** Lazy: receives thunks (for if / coalesce short-circuit). */
  run(args: (() => Value)[], ctx: Ctx, nodes: Node[]): Value;
}

const unaryMath = (doc: string, f: (x: number) => number): FnDef => ({
  min: 1,
  max: 1,
  doc,
  run: ([a]) => {
    const x = num(a());
    return x === null ? null : finite(f(x));
  },
});

const present = (args: (() => Value)[]) =>
  args.map((a) => num(a())).filter((x): x is number => x !== null);

const dateOf = (v: Value): number | null => (typeof v === 'string' ? dateMs(v) : null);

export const FUNCTIONS: Record<string, FnDef> = {
  abs: unaryMath('abs(x): absolute value', Math.abs),
  sqrt: unaryMath('sqrt(x): square root', Math.sqrt),
  ln: unaryMath('ln(x): natural logarithm', Math.log),
  log: unaryMath('log(x): base-10 logarithm', Math.log10),
  exp: unaryMath('exp(x): e to the power x', Math.exp),
  floor: unaryMath('floor(x): round down', Math.floor),
  ceil: unaryMath('ceil(x): round up', Math.ceil),
  round: {
    min: 1,
    max: 2,
    doc: 'round(x, digits): round to digits (default 0)',
    run: ([a, d]) => {
      const x = num(a());
      const k = d ? num(d()) : 0;
      if (x === null || k === null) return null;
      const f = 10 ** Math.round(k);
      return Math.round(x * f) / f;
    },
  },
  min: {
    min: 1,
    max: Infinity,
    doc: 'min(a, b, …): smallest present value',
    run: (a) => {
      const v = present(a);
      return v.length ? Math.min(...v) : null;
    },
  },
  max: {
    min: 1,
    max: Infinity,
    doc: 'max(a, b, …): largest present value',
    run: (a) => {
      const v = present(a);
      return v.length ? Math.max(...v) : null;
    },
  },
  sum: {
    min: 1,
    max: Infinity,
    doc: 'sum(a, b, …): sum of present values',
    run: (a) => {
      const v = present(a);
      return v.length ? v.reduce((s, x) => s + x, 0) : null;
    },
  },
  mean: {
    min: 1,
    max: Infinity,
    doc: 'mean(a, b, …): mean of present values',
    run: (a) => {
      const v = present(a);
      return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
    },
  },
  median: {
    min: 1,
    max: Infinity,
    doc: 'median(a, b, …): median of present values',
    run: (a) => {
      const v = present(a).sort((x, y) => x - y);
      if (!v.length) return null;
      const h = (v.length - 1) / 2;
      return (v[Math.floor(h)] + v[Math.ceil(h)]) / 2;
    },
  },
  count: {
    min: 1,
    max: Infinity,
    doc: 'count(a, b, …): how many are present',
    run: (a) => a.map((f) => f()).filter((v) => v !== null && v !== '').length,
  },
  if: {
    min: 2,
    max: 3,
    doc: 'if(condition, then, else): else defaults to missing',
    run: ([c, t, e]) => {
      const cv = c();
      if (cv === null) return null;
      const truthy = typeof cv === 'string' ? cv !== '' : num(cv) !== 0;
      return truthy ? t() : e ? e() : null;
    },
  },
  coalesce: {
    min: 1,
    max: Infinity,
    doc: 'coalesce(a, b, …): first present value',
    run: (args) => {
      for (const a of args) {
        const v = a();
        if (v !== null && v !== '') return v;
      }
      return null;
    },
  },
  zscore: {
    min: 1,
    max: 1,
    column: true,
    doc: 'zscore([X]): (x − column mean) / column SD',
    run: ([a], ctx, nodes) => {
      const x = num(a());
      const ref = nodes[0] as Extract<Node, { k: 'ref' }>;
      const { mean, sd } = ctx.column(ref.id!);
      return x === null || mean === null || !sd ? null : (x - mean) / sd;
    },
  },
  colmean: {
    min: 1,
    max: 1,
    column: true,
    doc: 'colmean([X]): mean of the whole column',
    run: (_a, ctx, nodes) => ctx.column((nodes[0] as Extract<Node, { k: 'ref' }>).id!).mean,
  },
  colsd: {
    min: 1,
    max: 1,
    column: true,
    doc: 'colsd([X]): sample SD of the whole column',
    run: (_a, ctx, nodes) => ctx.column((nodes[0] as Extract<Node, { k: 'ref' }>).id!).sd,
  },
  days: {
    min: 2,
    max: 2,
    doc: 'days(start, end): days between two dates',
    run: ([a, b]) => {
      const x = dateOf(a());
      const y = dateOf(b());
      return x === null || y === null ? null : (y - x) / 86400000;
    },
  },
  years: {
    min: 2,
    max: 2,
    doc: 'years(start, end): years between two dates (365.25-day years)',
    run: ([a, b]) => {
      const x = dateOf(a());
      const y = dateOf(b());
      return x === null || y === null ? null : (y - x) / (86400000 * 365.25);
    },
  },
  year: {
    min: 1,
    max: 1,
    doc: 'year(date): calendar year',
    run: ([a]) => {
      const x = dateOf(a());
      return x === null ? null : new Date(x).getUTCFullYear();
    },
  },
};

function evaluate(node: Node, ctx: Ctx): Value {
  switch (node.k) {
    case 'num':
      return node.v;
    case 'str':
      return node.v;
    case 'ref':
      return ctx.get(node.id!);
    case 'un': {
      const x = num(evaluate(node.a, ctx));
      return x === null ? null : -x;
    }
    case 'call': {
      const f = FUNCTIONS[node.fn];
      return f.run(
        node.args.map((a) => () => evaluate(a, ctx)),
        ctx,
        node.args,
      );
    }
    case 'bin': {
      const av = evaluate(node.a, ctx);
      const bv = evaluate(node.b, ctx);
      if (['=', '!='].includes(node.op) && (typeof av === 'string' || typeof bv === 'string')) {
        if (av === null || bv === null) return null;
        const eq = String(av).toLowerCase() === String(bv).toLowerCase();
        return node.op === '=' ? eq : !eq;
      }
      const a = num(av);
      const b = num(bv);
      if (a === null || b === null) return null;
      switch (node.op) {
        case '+':
          return finite(a + b);
        case '-':
          return finite(a - b);
        case '*':
          return finite(a * b);
        case '/':
          return b === 0 ? null : finite(a / b);
        case '^':
          return finite(a ** b);
        case '>':
          return a > b;
        case '<':
          return a < b;
        case '>=':
          return a >= b;
        case '<=':
          return a <= b;
        case '=':
          return a === b;
        case '!=':
          return a !== b;
      }
      return null;
    }
  }
}

// ---------- Compilation against a study ----------

export interface Compiled {
  ok: boolean;
  error: string | null;
  refs: string[]; // variable ids referenced
  node: Node | null;
}

function resolve(node: Node, vars: Variable[], refs: Set<string>): void {
  if (node.k === 'ref') {
    const v = vars.find((x) => x.name.toLowerCase() === node.name.toLowerCase());
    if (!v) throw new FormulaError(`No variable named “${node.name}”`);
    node.id = v.id;
    refs.add(v.id);
  } else if (node.k === 'un') resolve(node.a, vars, refs);
  else if (node.k === 'bin') {
    resolve(node.a, vars, refs);
    resolve(node.b, vars, refs);
  } else if (node.k === 'call') node.args.forEach((a) => resolve(a, vars, refs));
}

export function compile(formula: string, vars: Variable[]): Compiled {
  try {
    if (!formula.trim()) throw new FormulaError('Formula is empty');
    const node = parse(formula);
    const refs = new Set<string>();
    resolve(node, vars, refs);
    return { ok: true, error: null, refs: [...refs], node };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), refs: [], node: null };
  }
}

/** Store a computed value for the target type. Booleans become 1/0 (number) or "TRUE"/"FALSE". */
function toCell(v: Value, type: Variable['type']): CellValue {
  if (v === null) return null;
  if (type === 'number') {
    const n = typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? Number(n.toPrecision(12)) : null;
  }
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return String(Number(v.toPrecision(12)));
  return v === '' ? null : v;
}

/** Errors per formula variable from the last recompute (cycle / unknown name / syntax). */
export function formulaErrors(study: Study): Map<string, string> {
  return recomputePlan(study).errors;
}

function recomputePlan(study: Study) {
  const errors = new Map<string, string>();
  const compiled = new Map<string, Compiled>();
  const fvars = study.variables.filter((v) => v.formula !== undefined);
  for (const v of fvars) {
    const c = compile(v.formula!, study.variables);
    compiled.set(v.id, c);
    if (!c.ok) errors.set(v.id, c.error!);
    else if (c.refs.includes(v.id)) errors.set(v.id, 'A formula can’t refer to its own column');
  }
  // Topological order (Kahn); anything left over is part of a cycle
  const order: Variable[] = [];
  const pending = new Set(fvars.filter((v) => !errors.has(v.id)).map((v) => v.id));
  let progress = true;
  while (pending.size && progress) {
    progress = false;
    for (const id of [...pending]) {
      const deps = compiled.get(id)!.refs.filter((r) => fvars.some((f) => f.id === r));
      if (deps.every((d) => !pending.has(d) && !errors.has(d))) {
        order.push(fvars.find((f) => f.id === id)!);
        pending.delete(id);
        progress = true;
      }
    }
  }
  for (const id of pending) errors.set(id, 'Circular reference between calculated columns');
  return { order, compiled, errors, fvars };
}

/**
 * Recompute every calculated column (in dependency order). Unchanged subjects keep their object
 * identity. Columns with errors become missing.
 */
export function recomputeFormulas(study: Study): Study {
  const { order, compiled, errors, fvars } = recomputePlan(study);
  if (!fvars.length) return study;
  const values = study.subjects.map((s) => ({ ...s.values }));
  const colCache = new Map<string, { mean: number | null; sd: number | null }>();
  const column = (id: string) => {
    let c = colCache.get(id);
    if (!c) {
      const xs = values.map((v) => numeric(v[id])).filter((x): x is number => x !== null);
      const mean = xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
      const sd =
        xs.length > 1 && mean !== null
          ? Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / (xs.length - 1))
          : null;
      c = { mean, sd };
      colCache.set(id, c);
    }
    return c;
  };
  const types = new Map(study.variables.map((v) => [v.id, v.type]));
  for (const v of order) {
    const node = compiled.get(v.id)!.node!;
    values.forEach((vals, i) => {
      const ctx: Ctx = {
        get: (id) => {
          const raw = vals[id] ?? null;
          if (raw === null) return null;
          return types.get(id) === 'number' ? numeric(raw) : raw;
        },
        column,
      };
      let out: Value;
      try {
        out = evaluate(node, ctx);
      } catch {
        out = null;
      }
      values[i][v.id] = toCell(out, v.type);
    });
    colCache.delete(v.id);
  }
  for (const id of errors.keys()) values.forEach((vals) => (vals[id] = null));
  let changed = false;
  const subjects: Subject[] = study.subjects.map((s, i) => {
    const same = fvars.every((v) => (s.values[v.id] ?? null) === (values[i][v.id] ?? null));
    if (same) return s;
    changed = true;
    return { ...s, values: values[i] };
  });
  return changed ? { ...study, subjects } : study;
}

/** Rewrite references after a variable is renamed: [Old] → [New] (case-insensitive). */
export function renameInFormula(formula: string, oldName: string, newName: string): string {
  return formula.replace(/\[([^\]]*)\]/g, (m, inner: string) =>
    inner.trim().toLowerCase() === oldName.toLowerCase() ? `[${newName}]` : m,
  );
}

/** Preview the first few results while typing a formula. */
export function previewFormula(
  study: Study,
  formula: string,
  type: Variable['type'],
  limit = 4,
): { error: string | null; samples: { label: string; value: CellValue }[] } {
  const temp: Variable = { id: '__preview__', name: '__preview__', type, formula };
  const c = compile(formula, study.variables);
  if (!c.ok) return { error: c.error, samples: [] };
  const s2 = recomputeFormulas({
    ...study,
    variables: [...study.variables, temp],
    subjects: study.subjects.slice(0, Math.max(limit, 200)),
  });
  return {
    error: null,
    samples: s2.subjects
      .slice(0, limit)
      .map((s) => ({ label: s.label, value: s.values['__preview__'] ?? null })),
  };
}
