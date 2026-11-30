# Data model

## Today (browser)

A **study** is one document (`src/model/types.ts`) holding its variables, subjects and saved charts:

```ts
Study    { id, schemaVersion, name, description?, createdAt, updatedAt,
           variables: Variable[], subjects: Subject[], charts: ChartSpec[] }
Variable { id, name, type: 'number'|'category'|'text'|'date', unit?, hidden?, width?, formula?,
           trialOf?, trialIndex?, trialSummary? /* trial groups */ }
Subject  { id, label /* "S01", editable */, values: Record<variableId, CellValue> }
CellValue = number | string | null   // null = missing. Never 0 or ''.
ChartSpec { id, name, type, x, y, group, series? /* trajectory time points */, regression, ci, showStats, showPoints,
            errorBar, bins, style: ChartStyle, createdAt, updatedAt }
```

- **Missing vs invalid.** `null` (or an absent key) means missing. In a `number` column, a non-numeric string is _invalid_: it is kept so nothing the user typed is lost, flagged in the grid, and excluded from stats. Dates are stored as ISO `YYYY-MM-DD`.
- **Calculated columns.** A variable with `formula` (see `src/model/formula.ts`) is recomputed in dependency order after every change, inside the same undoable commit. Its values are stored like any other column, so stats, charts, export and the SQL schema need no special case. Renaming a variable rewrites references in other formulas.
- **Storage.** IndexedDB database `modulo-lab` has two object stores: `studies` (full documents) and `meta` (list rows). See `src/persistence/indexedDb.ts`.
- **Versioning.** `schemaVersion` is stored on every document. `migrateStudy()` (`src/model/migrations.ts`) runs ordered `n → n+1` migrations on every read, and on restoring a JSON backup. A document from a newer schema is refused with a clear message.
- **Access.** Everything goes through `StudyRepository` (`list/get/save/delete`, all async). `src/persistence/index.ts` is the single place that picks the implementation.

## Planned relational schema (Postgres: Vercel Postgres / Neon / Supabase)

The document model maps onto five tables. Cell values go in a narrow `observation` table, so adding a variable never needs DDL and missing values are simply absent rows.

```sql
create table study (
  id            text primary key,
  owner_id      text not null,              -- added with auth
  name          text not null,
  description   text,
  schema_version int  not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table variable (
  id         text primary key,
  study_id   text not null references study(id) on delete cascade,
  position   int  not null,
  name       text not null,
  type       text not null check (type in ('number','category','text','date')),
  unit       text,
  hidden     boolean not null default false,
  width      int,
  formula    text            -- calculated column expression (values still stored in observation)
);

create table subject (
  id         text primary key,
  study_id   text not null references study(id) on delete cascade,
  position   int  not null,
  label      text not null
);

-- One row per non-missing cell. Exactly one value column is set.
create table observation (
  subject_id  text not null references subject(id)  on delete cascade,
  variable_id text not null references variable(id) on delete cascade,
  num_value   double precision,
  text_value  text,            -- category / text / invalid raw input
  date_value  date,
  primary key (subject_id, variable_id)
);

create table chart (
  id         text primary key,
  study_id   text not null references study(id) on delete cascade,
  name       text not null,
  spec       jsonb not null,   -- ChartSpec minus id/name; versioned with the study schema
  updated_at timestamptz not null default now()
);

create index on variable (study_id, position);
create index on subject  (study_id, position);
create index on chart    (study_id);
```

### Swapping the store

1. Add Vercel Functions under `api/` (for example `api/studies/[id].ts`) that read and write the tables above. A Vite project can host `api/*.ts` functions on Vercel with no extra config. The connection string comes from Vercel's Postgres/Neon integration env var.
2. Implement `HttpStudyRepository implements StudyRepository`. `get` assembles the document from the tables; `save` upserts the document in one transaction. A later optimisation could send per-cell patches.
3. Return it from `src/persistence/index.ts`. **No other file changes.** The store, grid, charts and stats only see `Study` objects.
4. One-time move: use _Backup_ in the current app, then _Restore_ in the DB-backed app, which goes through the same `migrateStudy` path.
