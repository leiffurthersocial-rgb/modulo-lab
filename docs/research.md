# Modulo Lab: Phase 0 research

This is a working summary, not an essay. Each section ends with what we take from it. Decisions are in [`design-decisions.md`](./design-decisions.md).

---

## 1. Fast tabular data entry

### What the best grids do

| Tool | Keyboard model | Paste | New rows | Missing values |
|---|---|---|---|---|
| **Google Sheets / Excel** | Arrows move selection. Typing replaces the cell; Enter commits and moves **down**. Tab commits and moves right. After a run of Tabs, Enter jumps back to the **column where the Tab run started**, one row down. Shift+Enter moves up. ([guide](https://thebricks.com/resources/guide-how-to-use-the-enter-key-in-google-sheets), [Zoho](https://help.zoho.com/portal/ja/community/topic/tip-1-handy-shortcuts-to-move-around-your-spreadsheet?page=4)) | TSV from the clipboard, spread from the active cell | Infinite sheet | Blank cell is blank (not 0) |
| **Airtable** | Enter or F2 edits the selected cell, Esc closes, Shift+Enter inserts a record below, Space expands a record ([Airtable shortcuts](https://support.airtable.com/docs/airtable-keyboard-shortcuts)) | Pasting a block appends records when it runs past the end ([copy & paste](https://support.airtable.com/docs/an-overview-of-airtable-s-copy-and-paste-functions)) | "+" row at the bottom | Empty field, typed per column |
| **Glide Data Grid** | Canvas grid with Excel shortcuts: Ctrl/Cmd+Home/End, Shift to extend selection ([input interaction](https://docs.grid.glideapps.com/api/dataeditor/input-interaction)) | `onPaste` splits on tabs/newlines. The grid **does not add rows** for overflow; the host app has to ([editing](https://docs.grid.glideapps.com/api/dataeditor/editing)) | Up to the app (`trailingRowOptions`) | Up to the app |
| **AG Grid** | Full keyboard nav; Excel-compatible TSV clipboard; `processCellFromClipboard` hook for coercion ([clipboard](https://www.ag-grid.com/react-data-grid/clipboard/)). Paste needs a real user paste event; JS can't read the clipboard on its own. | Yes | App-managed | App-managed |
| **Handsontable** | Excel/Sheets shortcut set ([shortcuts](https://handsontable.com/docs/14.6/react-data-grid/keyboard-shortcuts/)) | Yes | `minSpareRows` keeps an empty row at the bottom. Their changelog shows years of bugs around undo + spare rows + paste ([changelog](https://handsontable.com/docs/15.3/react-data-grid/changelog/), [forum](https://forum.handsontable.com/t/beforecreaterow-on-paste-multi-row/5875)). | — |
| **TanStack Table + Virtual** | Headless: no editing or keyboard model at all. TanStack Virtual renders only visible rows; the docs show a 10,000-row fixed-height setup and warn against expensive cell renderers ([virtualization guide](https://tanstack.com/table/latest/docs/framework/react/guide/virtualization), [Virtual](https://tanstack.com/virtual/docs)) | — | — | — |
| **Notion tables / Linear** | Mouse-first, slow for numeric entry. Linear's speed comes from the command palette and single-key shortcuts rather than its tables. | | | |

### What we take from this

1. **Two modes, like a spreadsheet.** *Navigate mode* (a cell is selected): arrows move, typing starts an edit that replaces the value, Enter/F2 edits in place, Delete clears. *Edit mode*: the input owns the keys; Enter commits and moves down, Tab commits and moves right, Esc cancels.
2. **Use the Sheets "Tab run, then Enter" rule.** It matters most here, because entering one subject means typing a row of values. After `S03 ⇥ 82.5 ⇥ 140 ⏎` the cursor lands on the *first* edited column of the next row.
3. **There is always a spare row.** Typing into it creates the subject on the first keystroke (an optimistic update). Pasting past the end creates rows; Glide's docs and Handsontable's bug history show that apps must handle this themselves.
4. **Undo covers the whole paste.** One paste, one fill or one row delete is one undo step. Handsontable's bugs come from undo working per cell when the user's action was a block.
5. **Coerce on input, never block.** Accept "82,5" as 82.5, keep "abc" as an *invalid raw string*, flag it, and leave it out of stats. AG Grid's `processCellFromClipboard` follows the same idea.
6. **Empty means missing, and it is never 0.** Every tool above keeps blank distinct from zero.
7. **Use a DOM grid with row virtualization.** At 5,000 × 30 a virtualized DOM grid with fixed 32 px rows and cheap cells is well within budget, and it keeps native text inputs, IME, accessibility and focus. A canvas grid such as Glide is faster at 100k+ rows but costs accessibility and styling control we want.

---

## 2. Calm, minimal analytics UI

| Source | Concrete patterns |
|---|---|
| **Linear** | Theme built in **LCH** so colours of equal lightness *look* equally light. Themes are generated from 3 inputs: base, accent, contrast ([Linear blog](https://linear.app/blog/how-we-redesigned-the-linear-ui)). Inter for text, Inter Display for headings with tighter tracking at large sizes ([secondary](https://sspai.com/post/104449)). 13 px UI text, hairline separators, almost no shadows except on floating layers. |
| **Vercel / Geist** | 10-step grey ramp with assigned roles: step ~900 for primary text, ~600 for secondary, ~100–200 for borders ([Geist](https://vercel.com/geist), [extraction](https://www.shadcn.io/design/vercel)). Type tokens 12–48 px, weights 400–600. Elevation by border plus background step, not by shadow. |
| **Plausible** | One screen with no sub-menus; you filter by clicking a metric ([guided tour](https://plausible.github.io/docs/guided-tour)). Numbers in tabular figures, subtle gridlines, custom SVG charts ([roundup](https://adminlte.io/blog/25-best-dashboard-design-examples-for-2026-real-products-principles/)). |
| **Observable / Plot** | Charts default to light-grey axes, no frame, small (10–12 px) tick labels, and colour only where it carries data. |
| **Datawrapper / Flourish** | Restraint is the product: one accent, labels next to data instead of legends where possible, footnote-sized source lines. |
| **Raycast / Things** | Keyboard-first command palette; ~150 ms ease-out transitions; empty states as one friendly line plus one primary action. |

### What we take from this

- **Type**: Inter Variable with `tnum` + `cv11` (single-storey a off, straight-edged digits). Scale 11 / 12 / **13 (base UI)** / 14 / 16 / 20 / 24, with tighter tracking at 20 px and up. Weights 400 / 500 / 600 only.
- **Spacing**: 4 px base: 4, 8, 12, 16, 24, 32, 48. Grid rows 32 px, top bar 48 px.
- **Colour**: warm neutral ramp (stone/sand hue ~60–80° in OKLCH) for chrome; **one** accent; semantic red/amber only for validation. Define tokens in OKLCH so light and dark are each tuned for perceived lightness, not inverted.
- **Depth**: 1 px hairline borders (`--border`) for structure. Shadows only on floating layers (popover, palette), and very soft.
- **Density**: data density is high, chrome density is low. Hide controls until they're relevant (Style popover, column menu).
- **Empty states**: one sentence plus one or two actions. No illustrations.

---

## 3. Chart-builder UX

| Tool | Pattern |
|---|---|
| **Datawrapper** | Linear tabs: *Chart type → Refine → Annotate → Layout* ([docs](https://www.datawrapper.de/docs/how-to-create-your-first-datawrapper-chart)). Defaults to a line chart. Safe but four tabs deep. |
| **Flourish** | "Select columns to visualise" panel with one binding per role (X, Y, colour, size). Bindings auto-assign by column type ([data typing](https://flourish.studio/blog/announcing-data-typing/), [bindings API](https://developers.flourish.studio/sdk/api-reference/template-yml-automatic-binding)). |
| **Tableau Show Me** | Rule-based recommendation from the *count and kind* of selected fields: 2 measures → scatter, date + measure → line, dimension + measure → bar. Viable types are shown in colour, the best one outlined ([help](https://help.tableau.com/current/pro/desktop/en-us/buildauto_showme.htm), [Mackinlay et al. 2007](https://tableau.com/sites/default/files/2023-01/200711-infovis-showme.pdf)). |
| **Observable Plot** | Code, but the mental model is the same: marks bound to channels x / y / fill. |
| **Google Sheets / Plotly Chart Studio** | Side panel with Setup/Customize tabs; picking a range infers series. Plotly has a trace-type picker plus per-axis dropdowns. |

### What we take from this

Use a **single row of chips**: `X ▾` `Y ▾` `Group ▾` `Type ▾` `Style ⋯`, with a live preview below. It combines Flourish's bindings with Tableau's rules:

- num × num → **scatter** (regression on)
- cat × num → **box** (with points); bar (mean ± SD) one click away
- date × num → **line**
- num only → **histogram**
- cat only → **bar (count)**

The type chip lists every type and greys out the ones that aren't valid for the current bindings, like Show Me. Style settings live in one popover so they never crowd the chart.

---

## 4. Charting library

| | Observable Plot | Recharts | visx | ECharts | Chart.js | uPlot |
|---|---|---|---|---|---|---|
| Look out of the box | **Excellent**, journal-like | Good, "dashboard" | Whatever you build | Busy by default | OK | Utilitarian |
| Scatter + regression + **CI band** | **Built-in** `linearRegressionY` with 95 % band ([docs](https://observablehq.com/plot/marks/linear-regression)) | Manual | Manual | Via ecStat ext., no CI | Plugin | Manual |
| Box plot | **Built-in** `boxY` (Tukey, outlier dots) ([docs](https://observablehq.com/plot/marks/box)) | None | `@visx/stats` | Built-in | Plugin | None |
| Histogram | **`binX`** transform | Manual binning | Manual | Manual | Manual | Manual |
| Error bars | `ruleX` / `tick` from computed stats | `ErrorBar` | Manual | Custom series | Plugin | Manual |
| Styling control | Full (SVG + CSS, every mark option) | Props | Full | Big option tree | Options | Limited |
| SVG/PNG export | **Native SVG DOM**: serialise it as is; PNG by drawing to canvas | SVG (React) | SVG | Canvas/SVG renderer | Canvas only (no SVG) | Canvas only |
| Bundle (min+gz, approx.) | ~85–90 KB incl. d3 parts | ~150 KB | modular | ~160 KB+ | ~70 KB | ~20 KB |

Bundle figures are from TanStack's comparison page ([tanstack](https://tanstack.com/charts/latest/docs/comparison)). Treat them as indicative, since it is a vendor page.

**Caveat found**: when Plot draws a legend, it returns a `<figure>` with an HTML legend, and exporting only the inner `<svg>` drops the legend ([forum](https://talk.observablehq.com/t/missing-legend-when-exporting-to-png-and-svg-plot/7361), [toSVG notebook](https://observablehq.com/@observablehq/plot-figure-to-svg)). **Mitigation**: we draw title, legend and stats overlay as our own SVG elements, compose them with Plot's `<svg>` into one root `<svg>`, and export that root. The preview *is* the export, so "exactly as rendered" holds.

---

## 5. Statistics

### Library survey

- **simple-statistics**: well tested and readable. It has `sampleCorrelation`, `tTestTwoSample` (pooled, returns t only), `sampleSkewness`, `sampleKurtosis` and the standard normal CDF ([API](https://tessl.io/registry/tessl/npm-simple-statistics/files/docs/testing.md)). It has **no Student-t / F CDF**, so no p-values for t, r or ANOVA, and no Welch, Mann–Whitney or Shapiro–Wilk.
- **jStat**: has `studentt.cdf`, `ibeta` and `centralF` ([function list](https://my.che.utah.edu/~tony/course/material/Statistics/all_funcs.php)). It is untyped and not tree-shakeable, and its tail accuracy at extreme parameters is not documented.

**Decision**: write a small pure-TS `stats/` module. The special functions are well known and short: log-gamma (Lanczos), regularized incomplete beta (Lentz continued fraction, *Numerical Recipes* §6.4), and normal CDF/quantile (Acklam / AS241). Every function is tested against R/SciPy reference values and the NIST StRD certified datasets. Doing it ourselves also lets every function take `(number | null)[]` and apply missing-value rules consistently.

### Formulas verified (and the pitfalls)

| Statistic | Formula / reference | Pitfall noted |
|---|---|---|
| Sample SD | divisor **n − 1** (R `sd`, SciPy `ddof=1`). Population SD is not shown by default. | Excel `STDEV.P` vs `STDEV.S` confusion |
| Skewness / kurtosis | Adjusted Fisher–Pearson G1 and excess kurtosis G2 (the definitions used by SPSS, Excel and SAS) | Differs from the biased g1/g2 SciPy uses by default; we label it |
| Quartiles | R type 7 (linear interpolation, the default in R, NumPy and Excel `QUARTILE.INC`) | Tukey hinges differ for small n; Plot's `boxY` uses its own quantiles, so we compute boxes ourselves |
| Pearson r p-value | t = r·√((n−2)/(1−r²)), df = n−2; **p = 2·P(T ≤ −\|t\|)**, computed from the tail directly. Apache Commons had a bug computing `1 − (cdf(t) − cdf(−t))`, which returns exactly 0 for large t ([MATH-371](https://issues.apache.org/jira/browse/MATH-371)) | Use the tail, not 1 − cdf |
| Spearman ρ | Pearson on average ranks (ties averaged); p-value with the same t approximation (R `cor.test(method="spearman", exact=FALSE)`) | The 1 − 6Σd²/… shortcut is wrong when there are ties |
| Linear regression | OLS; SE(b) = s/√Sxx; CI = b ± t₀.₉₇₅,ₙ₋₂·SE; mean-response band ŷ ± t·s·√(1/n + (x−x̄)²/Sxx). Checked against **NIST StRD Norris** (slope 1.00211681802045, intercept −0.262323073774029, R² 0.999993745883712) ([NIST](https://itl.nist.gov/div898/strd/lls/data/LINKS/v-Norris.shtml)) | Plot's regression band uses the same mean-response formula ([docs](https://observablehq.com/plot/marks/linear-regression)) |
| Welch t-test | t = (x̄₁−x̄₂)/√(s₁²/n₁+s₂²/n₂); df from Welch–Satterthwaite ([Wikipedia](https://en.wikipedia.org/wiki/Welch%27s_t-test), [NIST Dataplot](https://itl.nist.gov/div898/software/dataplot/refman2/auxillar/welchsat.htm)). Default in R `t.test`. | Pooled t is wrong when variances differ; Welch is the safer default |
| Paired t | one-sample t on the differences, pairwise complete cases, df = n−1 | Rows missing either value are dropped; we show the n used |
| One-way ANOVA | F = MS_between / MS_within, df (k−1, N−k); p from the F upper tail via the incomplete beta. Effect size η². | — |
| Mann–Whitney U | U = W − n₁(n₁+1)/2 (R calls it W) ([UVA](https://library.virginia.edu/data/articles/the-wilcoxon-rank-sum-test)); exact p when n < 50 and there are no ties, otherwise the normal approximation with tie-corrected variance and continuity correction, the same as R `wilcox.test` ([R docs](https://search.r-project.org/R/refmans/stats/html/wilcox.test.html)) | Effect size: rank-biserial r = 1 − 2U/(n₁n₂) |
| Cohen's d | (x̄₁−x̄₂)/s_pooled; Hedges' g correction shown for small n | — |
| Shapiro–Wilk | Royston 1995 algorithm **AS R94**, the C translation used by R `shapiro.test`; 3 ≤ n ≤ 5000 ([R docs](https://search.r-project.org/R/refmans/stats/html/shapiro.test.html), [AS R94](https://link.springer.com/article/10.1007/BF01891203)). We port from R's `swilk.c`. Royston says the p-value is adequate for p < 0.1. | Very sensitive for large n; we say so in the UI |

---

## 6. CSV import and column mapping

- **Flatfile**: auto-matches headers with fuzzy matching and puts a human in the loop for the rest ([CSS-Tricks](https://css-tricks.com/?p=319544), [Smashing](https://smashingmagazine.com/2019/11/flatfile-seamless-spreadsheet-import-experience)).
- **Mapping UX patterns**: show each proposed column next to a sample value and auto-match aggressively; a bare mapping table with no auto-matching is an anti-pattern ([saasui](https://www.saasui.design/blog/saas-data-import-mapping-ux-patterns)). Salesforce shows high/medium/low confidence per mapping ([Trailhead](https://trailhead.salesforce.com/es-MX/content/learn/modules/data-import/configure-map-and-submit-your-import)). Steps: upload → map → review ([Dromo](https://dromo.io/blog/5-best-practices-to-streamline-your-csv-import-process)).
- **Notion**: preview with auto-detected property types that you can change. "Merge with CSV" appends rows without matching existing ones; undo is via page history ([guide](https://thebricks.com/resources/how-to-import-csv-into-notion), [Super](https://super.so/blog/import-csv-into-notion)).
- **Parsing**: Papa Parse auto-detects the delimiter (`,` `;` tab `|`), handles quoted fields and embedded newlines, and reports `meta.delimiter`. `dynamicTyping` breaks IDs with leading zeros ([docs](https://www.papaparse.com/docs)), so we keep it off and run our own type detection. We strip a BOM ourselves (`﻿`) before parsing.

### What we take from this

Use one dialog with three short steps, **Drop → Map → Done**. The mapping table has one row per CSV column: header, 3 sample values, detected type (editable), unit, and an include toggle. One radio picks the *Subject ID* column. A target picker chooses "New study" or "Append to …"; when appending, columns are matched to existing variables by normalised name. Parser options (delimiter, decimal comma, header row) are detected automatically and shown as small editable chips. The summary reads like "Imported 42 subjects, 5 variables, 3 empty cells", with **Undo** in the toast.

---

## 7. Persistence

- localStorage is about **5 MB per origin**, synchronous, and strings only ([web.dev](https://web.dev/articles/storage-for-the-web), [Mozilla](https://support.mozilla.org/en-US/questions/818987)). A 5,000 × 30 study serialised as JSON is ~2–4 MB, and saved charts with thumbnails come on top, so localStorage would hit the limit.
- IndexedDB quota is a share of free disk (Chrome up to ~60 % of disk), it is async, and it stores structured clones. Both stores throw `QuotaExceededError` when full ([RxDB](https://rxdb.info/articles/indexeddb-max-storage-limit.html)).

**Decision**: IndexedDB through a ~60-line wrapper behind `StudyRepository`. Tiny UI preferences (theme, last study) stay in localStorage.

---

## 8. Palettes (colour-blind safe)

- **Okabe–Ito**: `#E69F00 #56B4E9 #009E73 #F0E442 #0072B2 #D55E00 #CC79A7 #000000` ([reference](https://conceptviz.app/blog/okabe-ito-palette-hex-codes-complete-reference)). Popularised by Wong (Nature Methods 2011).
- **Paul Tol "bright"**: `#4477AA #EE6677 #228833 #CCBB44 #66CCEE #AA3377 #BBBBBB` (Tol, SRON/EPS/TN/09-002).
- Shape is also encoded per group (`symbol` channel) so that colour is never the only cue.
