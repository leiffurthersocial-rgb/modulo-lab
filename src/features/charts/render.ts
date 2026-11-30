/**
 * Chart renderer: ChartSpec + Study → one self-contained <svg>.
 *
 * Observable Plot draws the data area; we compose title, stats line and legend as plain SVG around
 * it (Plot's own legends are HTML, which would be lost on export). The preview shows exactly this
 * element (scaled via viewBox), so PNG/SVG export is identical to what is on screen.
 */
import * as Plot from '@observablehq/plot';
import {
  symbol as d3symbol,
  symbolCircle,
  symbolCross,
  symbolDiamond,
  symbolSquare,
  symbolStar,
  symbolTriangle,
  symbolWye,
  symbolTimes,
} from 'd3';
import type { ChartSpec, Study } from '@/model/types';
import {
  clean,
  linearRegression,
  mean,
  median,
  quantile,
  sd,
  sem,
  tQuantile,
  tukeyFences,
} from '@/stats';
import { analysisStudy } from '@/model/trials';
import { axisLabel, chartData, chartStats, levels, varById, type Datum } from './chartData';
import { paletteColors, SYMBOLS, themeColors } from './palettes';

export const FONT_FAMILY =
  '"Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", sans-serif';
const FONTS = {
  sans: FONT_FAMILY,
  serif: 'Georgia, "Times New Roman", Times, serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
};
const NS = 'http://www.w3.org/2000/svg';
const ASPECTS: Record<string, number> = { '4:3': 4 / 3, '16:9': 16 / 9, '1:1': 1, '3:2': 3 / 2 };

export interface RenderOptions {
  /** Override the chart's background: export "white" / "transparent". */
  background?: 'theme' | 'white' | 'transparent';
  /** Resolves the "auto" chart theme (on-screen preview follows the app theme). */
  appDark?: boolean;
}

export interface RenderResult {
  svg: SVGSVGElement;
  width: number;
  height: number;
  empty: string | null;
}

const D3_SYMBOLS = {
  circle: symbolCircle,
  square: symbolSquare,
  triangle: symbolTriangle,
  diamond: symbolDiamond,
  cross: symbolCross,
  star: symbolStar,
  wye: symbolWye,
  times: symbolTimes,
};

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
  text?: string,
) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Integer-only ticks for count axes. */
const COUNT_TICKS = { ticks: 6, tickFormat: (d: number) => (Number.isInteger(d) ? String(d) : '') };

const textWidth = (s: string, fs: number) => s.length * fs * 0.56;

/** Compact value label: 4 significant digits, no trailing zeros. */
const fmtShort = (x: number) => String(Number(x.toPrecision(4)));

function errorHalfWidth(vals: number[], kind: ChartSpec['errorBar']): number {
  const n = vals.length;
  if (n < 2) return 0;
  if (kind === 'sd') return sd(vals) ?? 0;
  if (kind === 'sem') return sem(vals) ?? 0;
  return (sem(vals) ?? 0) * tQuantile(0.975, n - 1);
}

/** Gaussian KDE with Silverman's rule-of-thumb bandwidth. */
function kde(vals: number[], steps = 64) {
  const n = vals.length;
  const s = sd(vals) ?? 0;
  const iqr = (quantile(vals, 0.75) ?? 0) - (quantile(vals, 0.25) ?? 0);
  const spread = Math.min(s, iqr / 1.34) || s || 1;
  const bw = 0.9 * spread * n ** -0.2;
  const lo = Math.min(...vals) - bw;
  const hi = Math.max(...vals) + bw;
  const out: { y: number; d: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = lo + ((hi - lo) * i) / steps;
    let d = 0;
    for (const v of vals) d += Math.exp(-0.5 * ((y - v) / bw) ** 2);
    out.push({ y, d: d / (n * bw * Math.sqrt(2 * Math.PI)) });
  }
  return out;
}

function extentOf(vals: number[]): [number, number] | null {
  if (!vals.length) return null;
  return [Math.min(...vals), Math.max(...vals)];
}

function domainFor(
  vals: number[],
  min: number | null,
  max: number | null,
  zero = false,
): [number, number] | undefined {
  if (min === null && max === null) return undefined;
  const ext = extentOf(vals) ?? [0, 1];
  const lo = min ?? (zero ? Math.min(0, ext[0]) : ext[0]);
  const hi = max ?? ext[1];
  return lo < hi ? [lo, hi] : undefined;
}

export function renderChart(study: Study, spec: ChartSpec, opts: RenderOptions = {}): RenderResult {
  // Trial studies: analyse each trial (default) or one value per person, per the study's setting
  // (trajectories plot the individual trial columns themselves, so they use the stored layout)
  if (spec.type !== 'trajectory') study = analysisStudy(study);
  const st = spec.style;
  const W = Math.round(st.width);
  const H = Math.round(W / (ASPECTS[st.aspect] ?? 4 / 3));
  const bgOverride = opts.background ?? 'theme';
  // "auto" follows the app on screen; explicit white/transparent exports always use the light scheme
  const theme =
    st.theme === 'auto' ? (opts.appDark && bgOverride === 'theme' ? 'dark' : 'light') : st.theme;
  const c = themeColors(theme);
  const pal = paletteColors(st.palette, theme);
  const primary = /^#[0-9a-f]{6}$/i.test(st.customColor) ? st.customColor : pal[0];
  const fs = st.fontSize;
  const ff = FONTS[st.fontFamily] ?? FONT_FAMILY;
  const lw = st.lineWidth;
  const outline = st.pointOutline;
  const bgMode = bgOverride;
  const bg =
    bgMode === 'transparent' || (bgMode === 'theme' && theme === 'transparent')
      ? null
      : bgMode === 'white'
        ? '#ffffff'
        : c.bg;

  const root = el('svg', {
    xmlns: NS,
    width: W,
    height: H,
    viewBox: `0 0 ${W} ${H}`,
    'font-family': ff,
    role: 'img',
  });
  root.setAttribute('style', `font-family:${ff};font-variant-numeric:tabular-nums`);
  if (bg) root.append(el('rect', { width: W, height: H, fill: bg }));

  const data = chartData(study, spec);
  const xv = varById(study, spec.x);
  const yv = varById(study, spec.y);
  const gv = varById(study, spec.group);
  const groupKeys = gv ? levels(data.map((d) => d.g)) : [];
  const hasMissingGroup = !!gv && data.some((d) => d.g === null);
  const gKeys = hasMissingGroup ? [...groupKeys, '(missing)'] : groupKeys;
  const rows: Datum[] = gv ? data.map((d) => ({ ...d, g: d.g ?? '(missing)' })) : data;
  const colorOf = (g: string) => pal[Math.max(0, gKeys.indexOf(g)) % pal.length];

  const xLabel = axisLabel(study, spec.x, st.xLabel);
  const yLabel = axisLabel(study, spec.y, st.yLabel);
  const pad = 16;

  // ---------- Header: title + stats ----------
  let y0 = pad;
  const title = st.title.trim();
  const centered = st.titleAlign === 'center';
  const tx = centered ? W / 2 : pad;
  const anchor = centered ? 'middle' : 'start';
  if (title) {
    root.append(
      el(
        'text',
        {
          x: tx,
          'text-anchor': anchor,
          y: y0 + fs * 1.3,
          fill: c.fg,
          'font-size': Math.round(fs * 1.34),
          'font-weight': 600,
          'letter-spacing': '-0.01em',
        },
        title,
      ),
    );
    y0 += fs * 1.34 + 10;
  }
  if (st.subtitle.trim()) {
    root.append(
      el(
        'text',
        { x: tx, 'text-anchor': anchor, y: y0 + fs, fill: c.fg, 'font-size': fs, opacity: 0.8 },
        st.subtitle.trim(),
      ),
    );
    y0 += fs + 8;
  }
  const stats = spec.showStats ? chartStats(study, spec) : null;
  if (stats) {
    const t = el(
      'text',
      {
        x: tx,
        'text-anchor': anchor,
        y: y0 + fs,
        fill: c.muted,
        'font-size': Math.round(fs * 0.95),
        'xml:space': 'preserve',
      },
      stats.text,
    );
    t.append(el('title', {}, stats.detail));
    root.append(t);
    y0 += fs + 10;
  }

  // ---------- Legend ----------
  const showLegend = gKeys.length > 0 && st.legend !== 'none' && spec.type !== 'violin';
  const useSymbols =
    spec.type === 'scatter' ||
    spec.type === 'line' ||
    spec.type === 'paired' ||
    spec.type === 'trajectory';
  const legendH = fs + 12;
  let legendRightW = 0;
  if (showLegend && st.legend === 'right') {
    legendRightW = Math.min(180, Math.max(...gKeys.map((k) => textWidth(k, fs))) + 40);
  }
  const drawLegend = (x: number, y: number, vertical: boolean) => {
    const g = el('g', { transform: `translate(${x},${y})`, 'font-size': fs });
    if (gv)
      g.append(
        el(
          'text',
          { x: 0, y: vertical ? 0 : fs * 0.85, fill: c.muted, 'font-weight': 500 },
          vertical ? gv.name : '',
        ),
      );
    let cx = 0;
    let cy = vertical ? fs + 8 : 0;
    gKeys.forEach((k, i) => {
      const col = colorOf(k);
      const sym = useSymbols ? SYMBOLS[i % SYMBOLS.length] : 'square';
      const path = d3symbol(D3_SYMBOLS[sym], 64)()!;
      const item = el('g', { transform: `translate(${cx + 6},${cy + fs * 0.5})` });
      item.append(el('path', { d: path, fill: col, transform: 'scale(0.9)' }));
      g.append(item);
      g.append(el('text', { x: cx + 16, y: cy + fs * 0.85, fill: c.fg }, k));
      if (vertical) cy += fs + 8;
      else cx += textWidth(k, fs) + 34;
    });
    root.append(g);
  };
  if (showLegend && st.legend === 'top') {
    const label = gv ? `${gv.name}` : '';
    root.append(
      el(
        'text',
        { x: pad, y: y0 + fs * 0.85, fill: c.muted, 'font-size': fs, 'font-weight': 500 },
        label,
      ),
    );
    drawLegend(pad + textWidth(label, fs) + 14, y0, false);
    y0 += legendH;
  }
  const legendBottomH = showLegend && st.legend === 'bottom' ? legendH + 4 : 0;
  const caption = st.caption.trim();
  const captionH = caption ? fs + 10 : 0;
  const plotW = W - legendRightW;
  const plotH = Math.max(80, H - y0 - legendBottomH - captionH - 6);

  // ---------- Marks ----------
  const marks: Plot.Markish[] = [];
  const xNum = xv?.type === 'number';
  const xDate = xv?.type === 'date';
  const opt: Plot.PlotOptions = {};
  let empty: string | null = null;
  const fill = gv ? 'g' : primary;
  const r = st.pointSize;
  const op = st.pointOpacity;
  const colorScale = { domain: gKeys, range: gKeys.map(colorOf) };
  const symbolScale = { domain: gKeys, range: gKeys.map((_, i) => SYMBOLS[i % SYMBOLS.length]) };
  let xScale: Plot.ScaleOptions = {};
  let yScale: Plot.ScaleOptions = {};
  let categorical = false;

  switch (spec.type) {
    case 'scatter': {
      const pts = rows.filter((d) => d.x !== null && d.y !== null);
      if (!pts.length) empty = 'No complete pairs to plot';
      const logs = st.xLog || st.yLog;
      if (spec.regression && xNum && !logs && pts.length >= 3) {
        const groups = gv
          ? gKeys.map((k) => pts.filter((d) => d.g === k)).filter((g) => g.length >= 3)
          : [pts];
        for (const g of groups) {
          const col = gv ? colorOf(g[0].g!) : primary;
          marks.push(
            Plot.linearRegressionY(g, {
              x: 'x',
              y: 'y',
              stroke: col,
              fill: col,
              fillOpacity: st.ciOpacity,
              strokeWidth: lw,
              strokeDasharray: st.fitDashed ? '6 4' : undefined,
              ci: spec.ci ? 0.95 : 0,
            }),
          );
        }
      }
      marks.push(
        Plot.dot(pts, {
          x: 'x',
          y: 'y',
          r,
          fill,
          fillOpacity: op,
          symbol: gv ? 'g' : st.marker,
          stroke: outline ? (bg ?? 'none') : 'none',
          strokeWidth: outline && bg ? 0.75 : 0,
          title: (d: Datum) =>
            `${d.label}${d.g ? ` · ${d.g}` : ''}\n${xLabel}: ${d.x instanceof Date ? d.x.toISOString().slice(0, 10) : d.x}\n${yLabel}: ${d.y}`,
        }),
      );
      if (st.pointLabels !== 'none' && pts.length) {
        let labelled = pts;
        if (st.pointLabels === 'outliers') {
          // |standardised residual| > 2 from the overall linear fit (or outside Tukey fences on y)
          const reg = xNum
            ? linearRegression(
                pts.map((d) => d.x as number),
                pts.map((d) => d.y),
              )
            : null;
          if (reg && reg.s > 0) {
            labelled = pts.filter((_, i) => Math.abs(reg.residuals[i] / reg.s) > 2);
          } else {
            const f = tukeyFences(pts.map((d) => d.y));
            labelled = f ? pts.filter((d) => d.y! < f.lo || d.y! > f.hi) : [];
          }
        }
        marks.push(
          Plot.text(labelled, {
            x: 'x',
            y: 'y',
            text: 'label',
            dy: -(r + 6),
            fontSize: Math.max(9, fs - 2),
            fill: c.fg,
            stroke: bg ?? 'none',
            strokeWidth: bg ? 3 : 0,
          }),
        );
      }
      const xs = pts.map((d) => d.x as number);
      const ys = pts.map((d) => d.y as number);
      xScale = {
        label: xLabel,
        type: st.xLog && xNum ? 'log' : xDate ? 'utc' : 'linear',
        domain: domainFor(xs, st.xMin, st.xMax),
        nice: true,
      };
      yScale = {
        label: yLabel,
        type: st.yLog ? 'log' : 'linear',
        domain: domainFor(ys, st.yMin, st.yMax),
        nice: true,
      };
      break;
    }
    case 'line': {
      const pts = rows.filter((d) => d.x !== null && d.y !== null);
      if (!pts.length) empty = 'No complete pairs to plot';
      const key = (d: { x: Datum['x'] }) =>
        (d.x instanceof Date ? d.x.getTime() : d.x) as string | number;
      const agg = new Map<string, { x: Datum['x']; g: string | null; ys: number[] }>();
      for (const d of pts) {
        const k = `${key(d)}|${d.g}`;
        const a = agg.get(k) ?? { x: d.x, g: d.g, ys: [] };
        a.ys.push(d.y!);
        agg.set(k, a);
      }
      const isCat = !xNum && !xDate;
      const xLevels = isCat ? levels(pts.map((d) => d.x as string)) : [];
      const series = [...agg.values()]
        .map((a) => ({ x: a.x, g: a.g, y: mean(a.ys)!, n: a.ys.length }))
        .sort((p, q) =>
          isCat
            ? xLevels.indexOf(p.x as string) - xLevels.indexOf(q.x as string)
            : (key(p) as number) - (key(q) as number),
        );
      marks.push(
        Plot.line(series, {
          x: 'x',
          y: 'y',
          z: gv ? 'g' : undefined,
          stroke: fill,
          strokeWidth: lw,
          curve: 'linear',
        }),
      );
      if (st.dataLabels)
        marks.push(
          Plot.text(series, {
            x: 'x',
            y: 'y',
            text: (d: { y: number }) => fmtShort(d.y),
            dy: -(r + 7),
            fontSize: Math.max(9, fs - 2),
            fill: c.fg,
          }),
        );
      marks.push(
        Plot.dot(series, {
          x: 'x',
          y: 'y',
          r: Math.max(2, r - 1),
          fill,
          symbol: gv ? 'g' : st.marker,
          stroke: outline ? (bg ?? 'none') : 'none',
          strokeWidth: outline && bg ? 0.75 : 0,
          title: (d: { y: number; n: number }) => `mean ${d.y.toFixed(2)} (n = ${d.n})`,
        }),
      );
      xScale = isCat
        ? { label: xLabel, type: 'point', domain: xLevels, padding: 0.3 }
        : {
            label: xLabel,
            type: st.xLog && xNum ? 'log' : xDate ? 'utc' : 'linear',
            domain: domainFor(
              series.map((s) => s.x as number),
              st.xMin,
              st.xMax,
            ),
            nice: true,
          };
      yScale = {
        label: yLabel,
        type: st.yLog ? 'log' : 'linear',
        domain: domainFor(
          series.map((s) => s.y),
          st.yMin,
          st.yMax,
        ),
        nice: true,
      };
      break;
    }
    case 'bar':
    case 'box':
    case 'violin': {
      // Categorical layout on a linear axis: category i sits at x = i; groups are offset within it.
      const pts = rows
        .filter((d) => (spec.type === 'bar' && !yv ? true : d.y !== null) && (!xv || d.x !== null))
        .map((d) => ({ ...d, x: xv ? (d.x as string) : 'All' }));
      if (!pts.length)
        empty = spec.type === 'bar' && !yv ? 'No categories to plot' : 'No values to plot';
      let xLevels = xv ? levels(pts.map((d) => d.x)) : ['All'];
      if (st.categoryOrder !== 'alpha' && xv) {
        const score = (x: string) => {
          const v = pts.filter((d) => d.x === x);
          return yv ? (mean(v.map((d) => d.y)) ?? 0) : v.length;
        };
        xLevels = [...xLevels].sort(
          (a, b) => (st.categoryOrder === 'asc' ? 1 : -1) * (score(a) - score(b)),
        );
      }
      const nPer = new Map(
        xLevels.map((x) => [
          x,
          pts.filter((d) => d.x === x && (spec.type === 'bar' && !yv ? true : d.y !== null)).length,
        ]),
      );
      const sub: (string | null)[] = gv ? gKeys : [null];
      const k = sub.length;
      const slot = 0.78 / k;
      const hw = (slot / 2) * (spec.type === 'violin' ? 0.95 : spec.type === 'box' ? 0.62 : 0.8);
      const pos = (x: string, g: string | null) =>
        xLevels.indexOf(x) + (k > 1 ? (sub.indexOf(g) - (k - 1) / 2) * slot : 0);
      const colorFor = (x: string, g: string | null) =>
        gv ? colorOf(g!) : spec.type === 'violin' ? pal[xLevels.indexOf(x) % pal.length] : primary;
      type Cell = { x: string; g: string | null; p: number; vals: number[]; col: string };
      const cells: Cell[] = [];
      for (const x of xLevels) {
        for (const g of sub) {
          const inCell = pts.filter((d) => d.x === x && (!gv || d.g === g));
          if (!inCell.length) continue;
          cells.push({
            x,
            g,
            p: pos(x, g),
            vals: clean(inCell.map((d) => d.y)),
            col: colorFor(x, g),
          });
          if (spec.type === 'bar' && !yv) cells[cells.length - 1].vals = inCell.map(() => 1);
        }
      }
      const jitter = (id: string) => {
        let h = 2166136261;
        for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
        return ((h >>> 0) / 4294967295) * 2 - 1;
      };
      const pointMark = (spread: number) =>
        Plot.dot(
          pts.filter((d) => d.y !== null),
          {
            x: (d: Datum & { x: string }) =>
              pos(d.x, d.g) + jitter(d.id) * spread * (st.jitter / 0.55),
            y: 'y',
            r: Math.max(1.75, r - 1.25),
            fill: spec.type === 'box' ? (gv ? 'g' : primary) : c.fg,
            fillOpacity: spec.type === 'box' ? op : 0.45,
            stroke: bg ?? 'none',
            strokeWidth: bg ? 0.5 : 0,
            title: (d: Datum) => `${d.label}: ${d.y}`,
          },
        );
      let yVals: number[];
      if (spec.type === 'bar') {
        const bars = cells.map((cl) => {
          const m = yv ? mean(cl.vals)! : cl.vals.length;
          const e = yv ? errorHalfWidth(cl.vals, spec.errorBar) : 0;
          return { ...cl, m, lo: m - e, hi: m + e, n: cl.vals.length };
        });
        marks.push(
          Plot.rectY(bars, {
            x1: (b: (typeof bars)[number]) => b.p - hw,
            x2: (b: (typeof bars)[number]) => b.p + hw,
            y1: 0,
            y2: 'm',
            fill: (b: (typeof bars)[number]) => b.col,
            fillOpacity: 0.85,
            title: (b: (typeof bars)[number]) =>
              yv
                ? `${b.x}${b.g ? ` · ${b.g}` : ''}\nmean ${b.m.toFixed(2)} (n = ${b.n})`
                : `${b.x}: ${b.n}`,
          }),
        );
        marks.push(Plot.ruleY([0], { stroke: c.rule }));
        if (st.dataLabels)
          marks.push(
            Plot.text(bars, {
              x: 'p',
              y: (b: (typeof bars)[number]) => (yv ? b.hi : b.m),
              text: (b: (typeof bars)[number]) => (yv ? fmtShort(b.m) : String(b.n)),
              dy: -8,
              fontSize: Math.max(9, fs - 1),
              fill: c.fg,
            }),
          );
        if (yv) {
          const eb = bars.filter((b) => b.n > 1);
          marks.push(
            Plot.ruleX(eb, { x: 'p', y1: 'lo', y2: 'hi', stroke: c.fg, strokeWidth: 1.25 }),
          );
          for (const yk of ['lo', 'hi'] as const) {
            marks.push(
              Plot.ruleY(eb, {
                y: yk,
                x1: (b: (typeof eb)[number]) => b.p - hw * 0.35,
                x2: (b: (typeof eb)[number]) => b.p + hw * 0.35,
                stroke: c.fg,
                strokeWidth: 1.25,
              }),
            );
          }
          if (spec.showPoints) marks.push(pointMark(hw * 0.5));
        }
        yVals = [0, ...bars.map((b) => b.hi)];
        const eLabel = spec.errorBar === 'ci95' ? '95% CI' : spec.errorBar.toUpperCase();
        yScale = {
          label: st.yLabel.trim() || (yv ? `${yLabel} · mean ± ${eLabel}` : 'Count'),
          type: st.yLog ? 'log' : 'linear',
          domain: domainFor(yVals, st.yMin, st.yMax, true),
          nice: true,
          ...(yv ? {} : COUNT_TICKS),
        };
      } else if (spec.type === 'box') {
        const boxes = cells
          .filter((cl) => cl.vals.length)
          .map((cl) => {
            const q1 = quantile(cl.vals, 0.25)!;
            const q3 = quantile(cl.vals, 0.75)!;
            const f = 1.5 * (q3 - q1);
            const inside = cl.vals.filter((v) => v >= q1 - f && v <= q3 + f);
            return {
              ...cl,
              q1,
              q3,
              med: median(cl.vals)!,
              lo: Math.min(...inside),
              hi: Math.max(...inside),
              out: cl.vals.filter((v) => v < q1 - f || v > q3 + f),
            };
          });
        type B = (typeof boxes)[number];
        marks.push(Plot.ruleX(boxes, { x: 'p', y1: 'lo', y2: 'q1', stroke: c.fg, strokeWidth: 1 }));
        marks.push(Plot.ruleX(boxes, { x: 'p', y1: 'q3', y2: 'hi', stroke: c.fg, strokeWidth: 1 }));
        for (const yk of ['lo', 'hi'] as const)
          marks.push(
            Plot.ruleY(boxes, {
              y: yk,
              x1: (b: B) => b.p - hw * 0.3,
              x2: (b: B) => b.p + hw * 0.3,
              stroke: c.fg,
              strokeWidth: 1,
            }),
          );
        marks.push(
          Plot.rectY(boxes, {
            x1: (b: B) => b.p - hw,
            x2: (b: B) => b.p + hw,
            y1: 'q1',
            y2: 'q3',
            fill: (b: B) => b.col,
            fillOpacity: 0.2,
            stroke: c.fg,
            strokeWidth: 1,
            title: (b: B) =>
              `${b.x}${b.g ? ` · ${b.g}` : ''}\nmedian ${b.med}  IQR ${b.q1}–${b.q3}\nn = ${b.vals.length}`,
          }),
        );
        marks.push(
          Plot.ruleY(boxes, {
            y: 'med',
            x1: (b: B) => b.p - hw,
            x2: (b: B) => b.p + hw,
            stroke: c.fg,
            strokeWidth: 2,
          }),
        );
        if (spec.showPoints) marks.push(pointMark(hw * 0.55));
        else
          marks.push(
            Plot.dot(
              boxes.flatMap((b) => b.out.map((v) => ({ p: b.p, v }))),
              { x: 'p', y: 'v', r: 2.5, stroke: c.fg, fill: 'none' },
            ),
          );
        yVals = pts.map((d) => d.y!);
        yScale = {
          label: yLabel,
          type: st.yLog ? 'log' : 'linear',
          domain: domainFor(yVals, st.yMin, st.yMax),
          nice: true,
        };
      } else {
        const shapes: { key: string; p: number; y: number; d: number; col: string }[] = [];
        let maxD = 0;
        for (const cl of cells) {
          if (cl.vals.length < 2) continue;
          for (const s of kde(cl.vals)) {
            shapes.push({ key: `${cl.x}|${cl.g}`, p: cl.p, col: cl.col, ...s });
            maxD = Math.max(maxD, s.d);
          }
        }
        const sc = maxD ? hw / maxD : 0;
        type S = (typeof shapes)[number];
        marks.push(
          Plot.areaX(shapes, {
            z: 'key',
            y: 'y',
            x1: (s: S) => s.p - s.d * sc,
            x2: (s: S) => s.p + s.d * sc,
            fill: (s: S) => s.col,
            fillOpacity: 0.25,
            stroke: (s: S) => s.col,
            strokeWidth: 1,
            curve: 'basis',
          }),
        );
        const summ = cells
          .filter((cl) => cl.vals.length)
          .map((cl) => ({
            p: cl.p,
            med: median(cl.vals)!,
            q1: quantile(cl.vals, 0.25)!,
            q3: quantile(cl.vals, 0.75)!,
          }));
        marks.push(Plot.ruleX(summ, { x: 'p', y1: 'q1', y2: 'q3', stroke: c.fg, strokeWidth: 3 }));
        marks.push(
          Plot.dot(summ, {
            x: 'p',
            y: 'med',
            r: 3,
            fill: bg ?? c.bg,
            stroke: c.fg,
            strokeWidth: 1.25,
          }),
        );
        if (spec.showPoints) marks.push(pointMark(hw * 0.15));
        yVals = pts.map((d) => d.y!);
        yScale = {
          label: yLabel,
          type: st.yLog ? 'log' : 'linear',
          domain: domainFor(yVals, st.yMin, st.yMax),
          nice: true,
        };
      }
      xScale = {
        type: 'linear',
        label: xv ? xLabel : null,
        domain: [-0.5, xLevels.length - 0.5],
        ticks: xLevels.map((_, i) => i),
        tickFormat: (i: number) =>
          xLevels[i] === undefined
            ? ''
            : st.showN
              ? `${xLevels[i]}\nn = ${nPer.get(xLevels[i]) ?? 0}`
              : xLevels[i],
      };
      categorical = true;
      break;
    }
    case 'histogram': {
      const useX = xNum;
      const label = useX ? xLabel : yLabel;
      const pts = rows
        .map((d) => ({ ...d, v: useX ? (d.x as number | null) : d.y }))
        .filter((d) => d.v !== null);
      if (!pts.length) empty = 'No values to plot';
      marks.push(
        Plot.rectY(
          pts,
          Plot.binX({ y: 'count' }, {
            x: 'v',
            fill,
            fillOpacity: 0.85,
            inset: 0.5,
            thresholds: spec.bins ?? 'sturges',
          } as Plot.BinXInputs<Plot.RectYOptions>),
        ),
      );
      marks.push(Plot.ruleY([0], { stroke: c.rule }));
      if (st.dataLabels)
        marks.push(
          Plot.text(
            pts,
            Plot.binX({ y: 'count', text: 'count' }, {
              x: 'v',
              thresholds: spec.bins ?? 'sturges',
              dy: -7,
              fontSize: Math.max(9, fs - 2),
              fill: c.fg,
            } as Plot.BinXInputs<Plot.TextOptions>),
          ),
        );
      xScale = {
        label: st.xLabel.trim() || label,
        type: st.xLog ? 'log' : 'linear',
        domain: domainFor(
          pts.map((d) => d.v!),
          st.xMin,
          st.xMax,
        ),
        nice: true,
      };
      yScale = {
        label: st.yLabel.trim() || 'Count',
        domain: domainFor([0], st.yMin, st.yMax, true),
        nice: true,
        ...COUNT_TICKS,
      };
      break;
    }
    case 'paired': {
      const both = rows.filter((d) => typeof d.x === 'number' && d.y !== null);
      if (!both.length) empty = 'No subjects with both values';
      const a = xv?.name ?? 'X';
      const b = yv && yv.id !== xv?.id ? yv.name : `${yv?.name ?? 'Y'} `;
      const long = both.flatMap((d) => [
        { id: d.id, label: d.label, g: d.g, cond: a, v: d.x as number },
        { id: d.id, label: d.label, g: d.g, cond: b, v: d.y as number },
      ]);
      marks.push(
        Plot.line(long, {
          x: 'cond',
          y: 'v',
          z: 'id',
          stroke: gv ? 'g' : c.muted,
          strokeOpacity: gv ? 0.55 : 0.4,
          strokeWidth: 1,
        }),
      );
      marks.push(
        Plot.dot(long, {
          x: 'cond',
          y: 'v',
          r,
          fill,
          fillOpacity: op,
          symbol: gv ? 'g' : st.marker,
          stroke: outline ? (bg ?? 'none') : 'none',
          strokeWidth: outline && bg ? 0.75 : 0,
          title: (d: { label: string; v: number }) => `${d.label}: ${d.v}`,
        }),
      );
      const means = [
        { cond: a, v: mean(both.map((d) => d.x as number))! },
        { cond: b, v: mean(both.map((d) => d.y as number))! },
      ];
      if (both.length) {
        marks.push(Plot.line(means, { x: 'cond', y: 'v', stroke: c.fg, strokeWidth: lw + 0.5 }));
        marks.push(
          Plot.dot(means, { x: 'cond', y: 'v', r: r + 1.5, fill: c.fg, symbol: 'diamond' }),
        );
      }
      const unit = xv?.unit && xv.unit === yv?.unit ? ` (${xv.unit})` : '';
      xScale = { label: st.xLabel.trim() || null, type: 'point', domain: [a, b], padding: 0.45 };
      yScale = {
        label: st.yLabel.trim() || `Value${unit}`,
        type: st.yLog ? 'log' : 'linear',
        domain: domainFor(
          long.map((d) => d.v),
          st.yMin,
          st.yMax,
        ),
        nice: true,
      };
      break;
    }
    case 'trajectory': {
      // Repeated measures: one thin line per subject across the time points, bold mean ± error
      const seriesVars = (spec.series ?? [])
        .map((id) => study.variables.find((v) => v.id === id))
        .filter((v): v is NonNullable<typeof v> => !!v && v.type === 'number');
      // One trial group (Reaction T1…T7): label ticks "T1…T7" and name the measurement on the axis
      const oneGroup =
        seriesVars.length > 1 &&
        seriesVars.every((v) => v.trialOf && v.trialOf === seriesVars[0].trialOf);
      const groupName = oneGroup
        ? study.variables.find((v) => v.id === seriesVars[0].trialOf)?.name
        : undefined;
      const times = seriesVars.map((v) => (oneGroup ? `T${v.trialIndex}` : v.name));
      if (seriesVars.length < 2) {
        empty = 'Pick 2+ time points';
        break;
      }
      const long = study.subjects.flatMap((subj, i) =>
        seriesVars
          .map((v) => ({
            id: subj.id,
            label: subj.label,
            g: rows[i].g,
            t: oneGroup ? `T${v.trialIndex}` : v.name,
            v: typeof subj.values[v.id] === 'number' ? (subj.values[v.id] as number) : null,
          }))
          .filter((d): d is typeof d & { v: number } => d.v !== null),
      );
      if (!long.length) empty = 'No values at these time points';
      if (spec.showPoints) {
        marks.push(
          Plot.line(long, {
            x: 't',
            y: 'v',
            z: 'id',
            stroke: gv ? 'g' : c.muted,
            strokeOpacity: gv ? 0.35 : 0.3,
            strokeWidth: 1,
          }),
        );
        marks.push(
          Plot.dot(long, {
            x: 't',
            y: 'v',
            r: Math.max(1.5, r - 2),
            fill: gv ? 'g' : c.muted,
            fillOpacity: 0.5,
            title: (d: { label: string; t: string; v: number }) => `${d.label} · ${d.t}: ${d.v}`,
          }),
        );
      }
      const keys: (string | null)[] = gv ? gKeys : [null];
      const summary = keys
        .flatMap((g) =>
          times.map((t) => {
            const vals = long.filter((d) => d.t === t && (!gv || d.g === g)).map((d) => d.v);
            const m = vals.length ? mean(vals)! : NaN;
            const e = errorHalfWidth(vals, spec.errorBar);
            return { g, t, m, lo: m - e, hi: m + e, n: vals.length };
          }),
        )
        .filter((d) => d.n > 0);
      const meanColor = gv ? 'g' : primary;
      marks.push(
        Plot.line(summary, {
          x: 't',
          y: 'm',
          z: gv ? 'g' : undefined,
          stroke: meanColor,
          strokeWidth: lw + 0.75,
        }),
      );
      if (st.dataLabels)
        marks.push(
          Plot.text(summary, {
            x: 't',
            y: 'hi',
            text: (d: { m: number }) => fmtShort(d.m),
            dy: -8,
            fontSize: Math.max(9, fs - 2),
            fill: c.fg,
          }),
        );
      marks.push(
        Plot.ruleX(
          summary.filter((d) => d.n > 1),
          { x: 't', y1: 'lo', y2: 'hi', stroke: meanColor, strokeWidth: 1.5 },
        ),
      );
      marks.push(
        Plot.dot(summary, {
          x: 't',
          y: 'm',
          r: r + 0.5,
          fill: meanColor,
          stroke: bg ?? 'none',
          strokeWidth: bg ? 1 : 0,
          symbol: gv ? 'g' : undefined,
          title: (d: { t: string; m: number; n: number; g: string | null }) =>
            `${d.g ? `${d.g} · ` : ''}${d.t}: mean ${d.m.toFixed(2)} (n = ${d.n})`,
        }),
      );
      const units = [...new Set(seriesVars.map((v) => v.unit).filter(Boolean))];
      const eLabel = spec.errorBar === 'ci95' ? '95% CI' : spec.errorBar.toUpperCase();
      xScale = {
        label: st.xLabel.trim() || (groupName ? `${groupName} trial` : null),
        type: 'point',
        domain: times,
        padding: 0.3,
      };
      yScale = {
        label:
          st.yLabel.trim() ||
          `${units.length === 1 ? `Value (${units[0]})` : 'Value'} · mean ± ${eLabel}`,
        type: st.yLog ? 'log' : 'linear',
        domain: domainFor(
          [...long.map((d) => d.v), ...summary.flatMap((d) => [d.lo, d.hi])],
          st.yMin,
          st.yMax,
        ),
        nice: true,
      };
      break;
    }
  }

  if (!xv && !yv && spec.type !== 'trajectory') empty = 'Pick variables for X and Y';
  const xContinuous =
    !categorical && (xScale.type === 'linear' || xScale.type === 'log' || xScale.type === 'utc');

  if (st.refLine !== null && Number.isFinite(st.refLine) && !empty) {
    const v = st.refLine;
    const label = st.refLabel.trim();
    if (st.refAxis === 'x' && !categorical) {
      marks.push(
        Plot.ruleX([v], {
          stroke: c.fg,
          strokeOpacity: 0.65,
          strokeDasharray: '5 4',
          strokeWidth: 1.25,
        }),
      );
      if (label)
        marks.push(
          Plot.text([v], {
            x: (d: number) => d,
            frameAnchor: 'top',
            text: () => label,
            dx: 4,
            dy: 4,
            textAnchor: 'start',
            fill: c.fg,
            stroke: bg ?? c.bg,
            strokeWidth: 3,
            fontSize: Math.max(9, fs - 1),
          }),
        );
    } else {
      marks.push(
        Plot.ruleY([v], {
          stroke: c.fg,
          strokeOpacity: 0.65,
          strokeDasharray: '5 4',
          strokeWidth: 1.25,
        }),
      );
      if (label)
        marks.push(
          Plot.text([v], {
            y: (d: number) => d,
            frameAnchor: 'right',
            text: () => label,
            dy: -7,
            textAnchor: 'end',
            fill: c.fg,
            stroke: bg ?? c.bg,
            strokeWidth: 3,
            fontSize: Math.max(9, fs - 1),
          }),
        );
    }
  }

  const plot = Plot.plot({
    ...opt,
    width: plotW,
    height: plotH,
    marginTop: 14,
    marginRight: 20,
    marginBottom: categorical && st.showN ? 58 : 46,
    marginLeft: 60,
    style: {
      fontFamily: ff,
      fontSize: `${fs}px`,
      color: c.muted,
      background: 'transparent',
      overflow: 'visible',
    },
    x: {
      ...xScale,
      grid: st.grid && st.gridX && xContinuous,
      labelAnchor: 'center',
      labelArrow: 'none',
      labelOffset: categorical && st.showN ? 50 : 38,
      ...(xScale.axis === null ? {} : { tickSize: 0, tickPadding: 8 }),
    } as Plot.ScaleOptions,
    y: {
      ...yScale,
      grid: st.grid,
      labelAnchor: 'center',
      labelArrow: 'none',
      labelOffset: 48,
      tickSize: 0,
      tickPadding: 8,
    } as Plot.ScaleOptions,
    color: gv ? colorScale : undefined,
    symbol: gv ? symbolScale : undefined,
    marks: [
      ...(st.frame
        ? [
            Plot.frame({ anchor: 'bottom', stroke: c.rule }),
            Plot.frame({ anchor: 'left', stroke: c.rule }),
          ]
        : []),
      ...marks,
    ],
  }) as unknown as SVGSVGElement;

  plot.setAttribute('x', '0');
  plot.setAttribute('y', String(Math.round(y0)));
  // Grid lines: softer than Plot's default
  plot.querySelectorAll('[aria-label$="grid"] line, [aria-label$="grid"] path').forEach((n) => {
    n.setAttribute('stroke', c.grid);
    n.setAttribute('stroke-opacity', '1');
  });
  root.append(plot);

  if (showLegend && st.legend === 'right') drawLegend(plotW + 4, y0 + 14, true);
  if (showLegend && st.legend === 'bottom') {
    drawLegend(60, H - legendH - captionH - 2, false);
  }
  if (caption) {
    root.append(
      el(
        'text',
        {
          x: centered ? W / 2 : pad,
          'text-anchor': anchor,
          y: H - 8,
          fill: c.muted,
          'font-size': Math.round(fs * 0.85),
        },
        caption,
      ),
    );
  }

  if (empty) {
    root.append(
      el(
        'text',
        {
          x: W / 2,
          y: y0 + plotH / 2,
          'text-anchor': 'middle',
          fill: c.muted,
          'font-size': fs + 1,
        },
        empty,
      ),
    );
  }
  return { svg: root, width: W, height: H, empty };
}
