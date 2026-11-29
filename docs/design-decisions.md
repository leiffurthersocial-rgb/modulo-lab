# Modulo Lab: design decisions (one page)

Evidence and links are in [`research.md`](./research.md). Where I've overridden the brief, it says so.

## Stack

| Area | Choice | Why |
|---|---|---|
| App | **React 18 + Vite + TypeScript** | Vercel detects Vite automatically and serves `dist/`. There's no SSR to guard against. The later DB step can add `api/*.ts` Vercel Functions to a Vite project without moving to Next.js. |
| Styling | **Tailwind CSS v3 + CSS variables (OKLCH tokens)** | Tokens live in CSS, and Tailwind classes map to them. Light and dark are two token sets. |
| Primitives | **Radix UI** (Popover, DropdownMenu, Dialog, Tooltip) + **cmdk** (palette) | These give us accessible focus handling without heavy visual opinions. |
| State | **Zustand** + a custom command-based undo stack | Undo works per *user action* (a paste is one step), not per cell. |
| Grid | **Custom DOM grid + `@tanstack/react-virtual`** (*override:* no TanStack Table) | TanStack Table provides neither editing nor keyboard handling. Our sort and filter are about 40 lines of pure code. Virtualized fixed 32 px rows handle 5k × 30. A DOM grid keeps native inputs, IME, screen readers and focus rings, which a canvas grid would cost us. |
| Charts | **Observable Plot** | It has the best defaults for research charts and built-in regression with a 95 % CI band, `boxY`, `binX` and grouping, plus a native SVG DOM. We compose our own SVG title, legend and stats overlay around Plot's `<svg>`, so export is the same root SVG as the preview (this also works around Plot's HTML-legend export gap). PNG is drawn from that SVG onto a canvas at 1×/2×/4×. |
| Stats | **Own pure-TS `src/stats/`**, no dependency | simple-statistics has no t/F distributions, so it can't give p-values for t, r or ANOVA. jStat is untyped and not tree-shakeable. Our own module can apply null handling everywhere. Every function is tested against R/SciPy and NIST StRD values. |
| CSV | **Papa Parse** (parsing only) + own type detection, BOM and decimal-comma handling | Quoted fields and embedded newlines are easy to get wrong. `dynamicTyping` is off so IDs like `007` survive. |
| Persistence | **IndexedDB** via a tiny wrapper behind `StudyRepository` | localStorage holds about 5 MB. A 5k × 30 study plus chart thumbnails exceeds that. UI prefs stay in localStorage. |
| Tests | **Vitest** (stats, io, model) + **Playwright** (4 smoke flows) | |
| Font | **Inter Variable** via `@fontsource-variable/inter` (self-hosted) | No external request and no layout shift. `font-feature-settings: "tnum","cv11"` applies to all numbers. |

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

| Token | Light | Dark |
|---|---|---|
| `--bg` | `oklch(0.992 0.003 75)` | `oklch(0.175 0.006 70)` |
| `--surface` (bars, headers) | `oklch(0.975 0.004 75)` | `oklch(0.205 0.007 70)` |
| `--muted` (hover, selection bg) | `oklch(0.955 0.005 75)` | `oklch(0.245 0.008 70)` |
| `--border` (hairline) | `oklch(0.905 0.006 75)` | `oklch(0.300 0.008 70)` |
| `--border-strong` | `oklch(0.840 0.008 75)` | `oklch(0.380 0.010 70)` |
| `--text` | `oklch(0.235 0.010 65)` | `oklch(0.930 0.006 75)` |
| `--text-2` | `oklch(0.480 0.012 65)` (AA on bg) | `oklch(0.740 0.008 75)` |
| `--text-3` (placeholder) | `oklch(0.600 0.010 65)` | `oklch(0.580 0.008 75)` |
| `--accent` | `oklch(0.505 0.145 262)` | `oklch(0.720 0.125 262)` |
| `--danger` / `--warn` | `oklch(0.56 0.18 27)` / `oklch(0.70 0.14 70)` | `oklch(0.70 0.16 27)` / `oklch(0.78 0.13 75)` |

- **Type scale (px)**: 11 caption · 12 small/labels · **13 base UI & grid** · 14 body · 16 section · 20 page title · 24 display. Weights are 400/500/600 only. Tracking is −0.01 em at 16 px and up and −0.02 em at 20 px and up.
- **Spacing**: 4 px grid (4/8/12/16/24/32/48). Top bar 48 px; grid row 32 px; control height 28 px; radius 6 px (popover 8 px).
- **Depth**: hairline borders for structure; shadow only on floating layers (`0 8px 24px -8px rgb(0 0 0 / .12)` plus a 1 px border).
- **Motion**: 140 ms `cubic-bezier(.2,.8,.2,1)` for hovers, popovers and toasts; none under `prefers-reduced-motion`.
- **Chart palettes**: *Modulo* (muted, accent-led), **Okabe–Ito** (default for groups, colour-blind safe), **Tol bright**, *Mono* (greys). Groups always also get a distinct point **shape**.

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
