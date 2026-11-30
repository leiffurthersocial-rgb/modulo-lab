# Modulo Lab

A calm, keyboard-first web app for entering, analysing and charting data from small research studies.

![Data view](docs/screenshots/data-light.png)

- **Data**: a spreadsheet-like grid. Tab/Enter flow like Google Sheets, paste blocks from Excel or Sheets, undo/redo, autosave, live n · mean ± SD per column, non-blocking validation and outlier hints.
- **Charts**: X · Y · Group · Type chips with a live preview. Scatter (regression + 95% CI), line, bar (mean ± SD/SEM/CI), box, violin, histogram and paired, with an r/R²/p/n overlay. Export PNG (1×/2×/4×) or SVG, white or transparent, exactly as shown.
- **Stats**: descriptives, a Pearson/Spearman correlation heatmap (click a cell to open the scatter), linear regression with residuals, Welch / paired t-tests, Mann–Whitney, ANOVA, Kruskal–Wallis and Shapiro–Wilk with a Q–Q plot. Every result names the test used, gives n, and has a one-line interpretation.
- **Import / export**: CSV import with column mapping (delimiter, decimal comma, header, types and units, new study or append, undo), CSV export, and JSON backup/restore.

- **Example studies**: a picker with one real dataset (every Olympic 100 m final, 1896–2024) and five simulated ones: strength, grip-strength pilot, sprint training, sleep & reaction time, and a powerlifting meet. They range from 8 to 5,000 subjects. For each you can choose the size, include or drop missing values, keep the standard data or draw a new random sample, and add or skip the preset charts. Simulated data comes from realistic distributions with a fixed seed (`src/model/samples.ts`, checked in `samples.test.ts`).

- **Multiple trials per subject**: give a measurement several attempts when you add it ("Trials per subject"), or use _Make multiple trials_ on an existing column. You get T1…Tn plus a summary column (mean, best highest, best lowest, median or last). Subjects can do different numbers of trials; empty trials are simply missing. A study-wide **Count** switch decides how analyses see the data:
  - _Each trial_ (default): every trial is one observation, with extra _Trial_ and _Person_ columns for charts.
  - _Per person_: one summary value each, which is the statistically safer choice for group comparisons. The app says so when you count trials.
- **Groups**: _Groups…_ in the Data toolbar (or ⌘K → _Assign groups_) splits subjects into Control / Training (or any names), either random but balanced or alternating, with a preview and a reshuffle button. It can fill in only subjects who don't have a group yet.
- **Calculated columns**: formulas such as `[Squat] + [Bench press] + [Deadlift]`, `([Post] - [Pre]) / [Pre] * 100` or `if([BMI] >= 25, "High", "Normal")`. Functions: `mean`, `sum`, `min`, `max`, `count`, `round`, `abs`, `sqrt`, `ln`, `log`, `exp`, `if`, `coalesce`, `zscore`, `colmean`, `colsd`, `days`, `years`, `year`. Missing inputs give missing results (`mean`/`sum` skip them). Calculated columns update live, are read-only in the grid, and can be converted to plain values.
- **Repeated measures**: a trajectory chart (one line per subject, mean ± SD/SEM/CI per group), repeated-measures ANOVA and Friedman in Stats → Compare groups → _Repeated_, and import of long-format CSVs (one row per measurement), which are turned into one row per subject.
- **More tests**: Wilcoxon signed-rank (paired, non-parametric), χ² / Fisher's exact with Cramér's V (Stats → _Categories_), and Holm-adjusted pairwise post-hoc tests after ANOVA.
- **PDF report** (Export → _PDF report…_): overview, descriptives, chosen charts with their statistics, correlation matrix, a group comparison with post-hoc tests, and a data appendix.
- **Rename a study**: the study menu in the top bar (_Rename study…_), the pencil next to the title in Data, or ⌘K → _Rename study_. The same dialog takes an optional description, printed at the top of the PDF report. You can also click the title in Data and type over it.
- **Subject form**: add or edit one subject in a form with a decimal keypad, category chips, a date picker, and previous/next navigation. Handy on iPad.
- **Chart design**: 8 palettes or a custom colour, sans/serif/mono fonts, subtitle and caption, title alignment, gridline modes, axis lines, marker shapes and outlines, line width, dashed fit, band opacity, point labels (all or outliers), value labels, category ordering, _n_ under categories, reference lines, and jitter.

Everything runs in the browser and is stored in IndexedDB. No account, no backend and no telemetry.

|                                                   |                                            |
| ------------------------------------------------- | ------------------------------------------ |
| ![Charts, dark](docs/screenshots/charts-dark.png) | ![Stats](docs/screenshots/stats-light.png) |

## Run

```bash
npm install
```

```bash
npm run dev          # http://localhost:5173
```

```bash
npm test             # unit tests (stats, io, model) — Vitest
```

```bash
npm run e2e          # Playwright smoke tests incl. an iPad touch + keyboard scenario
```

```bash
npm run build        # type-check + production build to dist/
```

Other scripts: `npm run lint`, `npm run format`, `npm run preview`.

## Keyboard

| Where           | Keys                                                                                                                                                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anywhere        | `Ctrl/⌘ K` command palette · `Alt 1/2/3` Data / Charts / Stats · `Ctrl/⌘ Z`, `Ctrl/⌘ ⇧ Z` undo / redo · `Ctrl/⌘ /` shortcuts · `Ctrl/⌘ .` = Esc                                                                                   |
| Grid (navigate) | arrows move (`⇧` extends, `Ctrl/⌘` jumps to edge) · type to overwrite · `Enter`/`F2` edit · `Delete` clear · `Ctrl/⌘ C/X/V` copy, cut, paste blocks · `Ctrl/⌘ D` duplicate row · `Ctrl/⌘ ⇧ ⌫` delete rows · `Ctrl/⌘ A` select all |
| Grid (editing)  | `Enter` commit ↓ (after a Tab run, returns to the starting column) · `Tab`/`⇧Tab` commit →/← · `Esc` cancel · arrows commit + move when you started by typing                                                                     |

The last row is always a blank "New…" row. Typing into it creates a subject with the next ID (S01, S02, …).

Press `⌘/` (or the keyboard icon in the top bar) for the full shortcut sheet.

### iPad

Modulo Lab works on iPad with touch alone or with a Magic Keyboard / Bluetooth keyboard:

- **Tap** a cell to select it, **tap it again** to edit; the on-screen keyboard only opens when you edit. Swiping scrolls and never selects.
- **With a keyboard**, every grid shortcut works, including `⌘C / ⌘V` of whole blocks from Numbers or Excel. **`⌘.` works as Esc** because the Magic Keyboard for iPad has no Esc key. Use `⌘↑/↓/←/→` in place of Home/End.
- Touch gets 40 px rows and larger buttons, chips and menu items. Menus open on a tap, not when a scroll starts. Row actions (`…`) and column menus are always visible.
- Drag-to-reorder columns is mouse-only; on iPad use the column menu → _Move left / right_.
- The live chart panel appears next to the grid from 1024 px wide (iPad landscape).

## Project structure

```
src/
  model/         types, pure study operations, value parsing, ids, seed, schema migrations
  persistence/   StudyRepository interface + IndexedDB / in-memory implementations, backup format
  stats/         framework-free statistics (special functions, distributions, tests) + tests
  io/            CSV parse / type detection / mapping / export (+ tests), downloads
  store/         Zustand app store (undo stack, autosave), UI store, shared actions
  features/
    grid/        DataGrid (virtualised, keyboard model), headers, toolbar, add-variable
    charts/      Observable Plot renderer, builder chips, style popover, export, gallery
    stats/       Stats tab sections
    import/      CSV import dialog
    shell/       top bar, command palette, toast
    onboarding/  welcome screen, new-study dialog
  ui/            small design-system primitives on top of Radix
e2e/             Playwright smoke tests
docs/            research.md, design-decisions.md, data-model.md, screenshots/
scripts/         stats-reference.py (regenerates SciPy reference values for tests)
```

## Deploy to Vercel

The app is a standard Vite SPA, so no configuration is needed.

1. Push the repository to GitHub.
2. In Vercel choose **Add New → Project**, import the repo, and keep the detected settings (Framework _Vite_, build `npm run build`, output `dist`).
3. Deploy. There are no environment variables or secrets.

Or with the CLI:

```bash
npx vercel --prod
```

## Swapping persistence for a real database

All storage goes through one interface, `src/persistence/StudyRepository.ts`:

```ts
interface StudyRepository {
  list(): Promise<StudyMeta[]>;
  get(id: string): Promise<Study | null>;
  save(study: Study): Promise<void>;
  delete(id: string): Promise<void>;
}
```

`src/persistence/index.ts` is the **only** file that chooses the implementation. To move to Postgres (Vercel Postgres/Neon or Supabase):

1. Add Vercel Functions in `api/` (for example `api/studies/index.ts` and `api/studies/[id].ts`) that read and write the tables in [`docs/data-model.md`](docs/data-model.md). Vercel serves `api/*.ts` next to a Vite build automatically. The connection string comes from the integration's env var.
2. Write `HttpStudyRepository implements StudyRepository` that calls those endpoints, running `migrateStudy()` on every document it reads.
3. Return it from `src/persistence/index.ts`. Nothing else changes.
4. To move existing data, use **Export → Backup everything** in the old app, then **Restore** in the new one.

## Docs

- [`docs/research.md`](docs/research.md): Phase 0 research with sources.
- [`docs/design-decisions.md`](docs/design-decisions.md): one-page summary of the decisions.
- [`docs/data-model.md`](docs/data-model.md): document model, versioning, planned SQL schema.
