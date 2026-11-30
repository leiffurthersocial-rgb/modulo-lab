# Modulo Lab: design decisions (one page)

Evidence and links are in [`research.md`](./research.md). Where I've overridden the brief, it says so.

## Stack

| Area        | Choice                                                                             | Why                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App         | **React 18 + Vite + TypeScript**                                                   | Vercel detects Vite automatically and serves `dist/`. There's no SSR to guard against. The later DB step can add `api/*.ts` Vercel Functions to a Vite project without moving to Next.js.                                                                                                                                                                                               |
| Styling     | **Tailwind CSS v3 + CSS variables (OKLCH tokens)**                                 | Tokens live in CSS, and Tailwind classes map to them. Light and dark are two token sets.                                                                                                                                                                                                                                                                                                |
| Primitives  | **Radix UI** (Popover, DropdownMenu, Dialog, Tooltip) + **cmdk** (palette)         | These give us accessible focus handling without heavy visual opinions.                                                                                                                                                                                                                                                                                                                  |
| State       | **Zustand** + a custom command-based undo stack                                    | Undo works per _user action_ (a paste is one step), not per cell.                                                                                                                                                                                                                                                                                                                       |
| Grid        | **Custom DOM grid + `@tanstack/react-virtual`** (_override:_ no TanStack Table)    | TanStack Table provides neither editing nor keyboard handling. Our sort and filter are about 40 lines of pure code. Virtualized fixed 32 px rows handle 5k × 30. A DOM grid keeps native inputs, IME, screen readers and focus rings, which a canvas grid would cost us.                                                                                                                |
| Charts      | **Observable Plot**                                                                | It has the best defaults for research charts and built-in regression with a 95 % CI band, `boxY`, `binX` and grouping, plus a native SVG DOM. We compose our own SVG title, legend and stats overlay around Plot's `<svg>`, so export is the same root SVG as the preview (this also works around Plot's HTML-legend export gap). PNG is drawn from that SVG onto a canvas at 1×/2×/4×. |
| Stats       | **Own pure-TS `src/stats/`**, no dependency                                        | simple-statistics has no t/F distributions, so it can't give p-values for t, r or ANOVA. jStat is untyped and not tree-shakeable. Our own module can apply null handling everywhere. Every function is tested against R/SciPy and NIST StRD values.                                                                                                                                     |
| CSV         | **Papa Parse** (parsing only) + own type detection, BOM and decimal-comma handling | Quoted fields and embedded newlines are easy to get wrong. `dynamicTyping` is off so IDs like `007` survive.                                                                                                                                                                                                                                                                            |
| Persistence | **IndexedDB** via a tiny wrapper behind `StudyRepository`                          | localStorage holds about 5 MB. A 5k × 30 study plus chart thumbnails exceeds that. UI prefs stay in localStorage.                                                                                                                                                                                                                                                                       |
| Tests       | **Vitest** (stats, io, model) + **Playwright** (4 smoke flows)                     |                                                                                                                                                                                                                                                                                                                                                                                         |
| Font        | **Inter Variable** via `@fontsource-variable/inter` (self-hosted)                  | No external request and no layout shift. `font-feature-settings: "tnum","cv11"` applies to all numbers.                                                                                                                                                                                                                                                                                 |

## Interaction rules (data grid)

- Navigate mode: arrows / Tab move; typing **replaces** the cell and enters edit mode; Enter/F2 edits in place; Backspace/Delete clears; Cmd/Ctrl+C/V/Z/Shift+Z (and Ctrl+Y) work.
- Edit mode: **Enter** commits and moves down; after a Tab run it returns to the column where that run started (the Sheets rule). **Tab/Shift+Tab** commit and move sideways. **Esc** reverts.
- The last row is always empty. The first keystroke there creates a subject with the next free ID (`S01…`; padding grows to `S100` as needed).
- Paste: TSV/CSV block from the active cell, creating rows as needed. It is one undo step.
- Invalid number input is kept as a raw string, shown with a red underline and a tooltip, and excluded from stats. Values beyond 1.5×IQR of their column get a subtle amber dot.
- Missing value is `null`. Stats use **pairwise deletion** and always show the `n` used.

## Chart builder

The chip row is `X` · `Y` · `Group` · `Type` · `Style`, with a live preview. Defaults follow Tableau's Show Me rules: num×num → scatter + regression; cat×num → box + points; date×num → line; num → histogram; cat → bar (count). Types that don't fit the bindings stay visible but are disabled. Style lives in one popover. The stats overlay (r, R², p, n) is a toggle drawn inside the SVG.

## Design tokens

Hues are warm neutrals (OKLCH hue ≈ 75), with **one accent: ink blue**. Each theme is tuned separately, not inverted.

| Token                           | Light                                         | Dark                                          |
| ------------------------------- | --------------------------------------------- | --------------------------------------------- |
| `--bg`                          | `oklch(0.992 0.003 75)`                       | `oklch(0.175 0.006 70)`                       |
| `--surface` (bars, headers)     | `oklch(0.975 0.004 75)`                       | `oklch(0.205 0.007 70)`                       |
| `--muted` (hover, selection bg) | `oklch(0.955 0.005 75)`                       | `oklch(0.245 0.008 70)`                       |
| `--border` (hairline)           | `oklch(0.905 0.006 75)`                       | `oklch(0.300 0.008 70)`                       |
| `--border-strong`               | `oklch(0.840 0.008 75)`                       | `oklch(0.380 0.010 70)`                       |
| `--text`                        | `oklch(0.235 0.010 65)`                       | `oklch(0.930 0.006 75)`                       |
| `--text-2`                      | `oklch(0.480 0.012 65)` (AA on bg)            | `oklch(0.740 0.008 75)`                       |
| `--text-3` (placeholder)        | `oklch(0.600 0.010 65)`                       | `oklch(0.580 0.008 75)`                       |
| `--accent`                      | `oklch(0.505 0.145 262)`                      | `oklch(0.720 0.125 262)`                      |
| `--danger` / `--warn`           | `oklch(0.56 0.18 27)` / `oklch(0.70 0.14 70)` | `oklch(0.70 0.16 27)` / `oklch(0.78 0.13 75)` |

- **Type scale (px)**: 11 caption · 12 small/labels · **13 base UI & grid** · 14 body · 16 section · 20 page title · 24 display. Weights are 400/500/600 only. Tracking is −0.01 em at 16 px and up and −0.02 em at 20 px and up.
- **Spacing**: 4 px grid (4/8/12/16/24/32/48). Top bar 48 px; grid row 32 px; control height 28 px; radius 6 px (popover 8 px).
- **Depth**: hairline borders for structure; shadow only on floating layers (`0 8px 24px -8px rgb(0 0 0 / .12)` plus a 1 px border).
- **Motion**: 140 ms `cubic-bezier(.2,.8,.2,1)` for hovers, popovers and toasts; none under `prefers-reduced-motion`.
- **Chart palettes**: _Modulo_ (muted, accent-led), **Okabe–Ito** (default for groups, colour-blind safe), **Tol bright**, _Mono_ (greys). Groups always also get a distinct point **shape**.

## Persistence and schema

- `StudyRepository { list(); get(id); save(study); delete(id) }` returns Promises. `IndexedDbStudyRepository` is the only implementation that knows about storage. The planned DB version is `HttpStudyRepository` backed by Vercel Functions + Postgres (Neon/Supabase); see `data-model.md`.
- Each document has a `schemaVersion`, and `migrate(doc)` runs on load. JSON backup/restore uses the same versioned format.

## Calls I made without asking

- Kept Vite rather than Next.js. Vercel Functions cover the later DB need.
- No TanStack Table (see above).
- Stats implemented in-house rather than via a library, with heavy tests.
- Shapiro–Wilk is included (a port of AS R94, n = 3…5000).
- Skew and kurtosis use the adjusted (G1/G2, excess) definitions used by SPSS, Excel and SAS, and are labelled as such.
- Quartiles use R type 7.

## Decisions made during the build

- **Tab shortcuts are `Alt+1/2/3`**, not `Ctrl/⌘+1–3`, because browsers reserve those for switching tabs and pages can't override them.
- **The chart theme defaults to "Auto".** The on-screen preview follows the app's light or dark theme. White and transparent exports always use the light scheme, and _As shown_ exports the preview as it looks. In dark mode, dark-ish palette hues are lifted for contrast.
- **Categorical charts are laid out by hand.** Bar, box and violin use explicit category positions on a linear axis instead of Plot facets, which gave full control over grouped offsets and jitter. Box quartiles are type 7, matching the Stats tab.
- **Number parsing.** A single comma is a decimal comma (`82,5` → 82.5). Several commas are thousands separators. On CSV import the file's decimal convention is detected and can be overridden.
- **CSV missing tokens.** `NA`, `n/a`, `-`, `.`, `null` and `#N/A` import as missing. Values that don't fit a column's type are kept as text and flagged, never silently dropped.
- **Type detection.** A column is a category only when its values repeat. Numbers with leading zeros (`007`) become text.
- **Statistics references.** The NIST StRD site couldn't be reached from the build environment. The tests use SciPy 1.18 reference values instead (`scripts/stats-reference.py`), which follow the same conventions as R. All 50+ statistical assertions agree to 1e-9 relative or better; Shapiro–Wilk agrees to 1e-6 in W.
- **Added beyond the brief.** Kruskal–Wallis (the non-parametric pair to ANOVA), Hedges' g, and the rank-biserial effect size. **Not implemented:** the Wilcoxon signed-rank test for paired non-parametric comparisons.
- **Performance.** Grid rows are memoised with stable callbacks. Outlier fences are cached per column by a cheap fingerprint, and footer stats are computed in a single pass. At 5,000 × 30 in a production build this gives about 15 ms per cursor move, under 80 ms per committed edit, and about 35 fps under an aggressive synthetic scroll.

## iPad (touch + hardware keyboard)

- **Keyboard and clipboard target.** The grid listens on a visually hidden `<textarea>`, not a focusable `<div>`. WebKit (every iPad browser, and desktop Safari) only fires `paste` on editable elements. `⌘C` puts the selection into the textarea as selected text, so the native copy works everywhere. `inputMode="none"` keeps the on-screen keyboard closed until a cell is actually edited. Text that slips past `keydown` (dead keys, IME, dictation) starts an edit instead of being lost. The textarea announces the active cell for screen readers.
- **Pointer types.** The grid tells them apart. Mouse and trackpad select on press and drag to extend. Touch and Pencil select on a tap within an 8 px slop, so swipes scroll; tapping the active cell again edits it, the way Numbers does. The compatibility `mousedown` that follows a touch is cancelled so it can't blur the grid.
- **Menus.** Radix dropdowns open on `pointerdown`, which pops menus at the start of a scroll. A thin wrapper (`ui/overlays.tsx`) keeps that for mouse and opens on a real tap for touch.
- **`⌘.` is Esc** app-wide, the iPadOS convention, because the Magic Keyboard has no Esc key. `⌘/` opens a shortcut sheet.
- **`(pointer: coarse)` and `(hover: none)` variants** (`touch:` / `hoverless:`) enlarge hit targets: 40 px rows, 36–40 px controls and menu items. They also reveal hover-only affordances and widen the column-resize handle.
- **Focus.** The grid never steals focus while a dialog, popover or menu is open.
- **Verification.** Tested with Chromium touch emulation (`e2e/ipad.spec.ts`). Real-device Safari still needs a manual check.

## Round 3: formulas, repeated measures, reports

- **Formulas.** A hand-written parser with no `eval`. References look like `[Name]` so names can contain spaces. Values are _materialised_ (stored), not computed on read: the grid, stats, charts, CSV and the future SQL schema all treat calculated columns as ordinary columns. Cycles and unknown names leave the column empty and show the error on the column header.
- **Repeated measures stay in wide format.** Each time point is a variable (`Week 0`, `Week 4`, …), which keeps the data model, grid and CSV simple. Long CSVs are pivoted on import. Trajectory charts and repeated-measures tests take an ordered list of time-point variables. RM-ANOVA assumes sphericity without a Greenhouse–Geisser correction; the UI says so and offers Friedman as the alternative.
- **Post-hoc tests.** Pairwise Welch t-tests or Mann–Whitney with Holm correction, rather than Tukey HSD. Tukey needs the studentized range distribution; Holm is simpler, valid under unequal variances, and easy to verify.
- **χ² test.** Yates continuity correction is applied for 2×2 tables (R's default). Fisher's exact test is shown for 2×2 tables, and the interpretation uses it when expected counts are small.
- **PDF.** jsPDF is loaded on demand (≈130 KB gzip). Text uses the built-in Helvetica, so the few non-Latin symbols are spelled out (η² → eta², χ² → chi²). Charts are embedded as 2× PNGs from the same renderer as the preview. Headings stay with the block that follows them.
- **Subject form.** An alternative to the grid for touch devices. Calculated columns are excluded and recompute after saving.

## Multiple trials and analysis unit

- **Storage stays one row per subject.** A trial group is T1…Tn number columns (`trialOf`, `trialIndex`) plus a summary column (`trialSummary`) whose formula is generated (`mean(...)`, `max(...)`, `coalesce(Tn,…)` for _last_). `syncTrials` keeps names, numbering and the formula consistent on every change. Unequal attempt counts are just missing trials.
- **The analysis unit is a study setting** (`trialUnit`, default `'trial'`, which is what the user asked for). `analysisStudy()` builds the view that charts, stats and the report use:
  - _each trial_: one row per subject × trial; the summary column holds that trial's value; _Trial_ and _Person_ columns are added; person-level values repeat on each row.
  - _per person_: one row per subject, using the summary column.

  The same variable id works in both modes, so one switch flips every chart and test.

- **Being honest about pseudo-replication.** Counting trials as observations inflates n and makes p-values look better than they are. Stats shows a short note and offers _Per person_; chart and report captions state how data was counted. With the example data the group test gives p = 0.03 per trial vs p = 0.06 per person.
- **Trajectory charts and repeated-measures tests** always use the stored trial columns (T1…Tn as time points).
- **Group assignment** is random but balanced: each next subject goes to the currently smallest group, with a shuffled order and a reproducible seed. Alternating assignment follows row order.
