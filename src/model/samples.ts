/**
 * Example studies for onboarding and demos.
 *
 * - "Real data" studies contain published facts (official results); sources are in the description.
 * - "Simulated" studies are generated deterministically (fixed seed) from realistic distributions and
 *   effect sizes so they look and behave like real data (missing values, rounding, skew, outliers),
 *   but they are NOT measurements of real people.
 */
import { newChart, newStudy, newVariable } from './defaults';
import { uid } from './ids';
import { recomputeFormulas } from './formula';
import { addTrialGroup, syncTrials } from './trials';
import { exampleStudy } from './seed';
import type { CellValue, ChartSpec, Study, Variable } from './types';

export interface SampleOptions {
  /** Number of subjects (simulated studies only). */
  n: number;
  /** Include realistic missing values (dropouts, failed lifts, events not yet held…). */
  missing: boolean;
  /** Random seed; the default seed gives everyone the same data. */
  seed: number;
  /** Add the preset charts. */
  charts: boolean;
}

export interface SampleInfo {
  id: string;
  name: string;
  description: string;
  kind: 'real' | 'simulated';
  subjects: number;
  variables: number;
  /** Selectable subject counts (simulated only); the first entry equal to `subjects` is the default. */
  sizes?: number[];
  defaultSeed: number;
  /** What "missing values" means in this dataset (shown next to the toggle). */
  missingNote: string;
  /** What the dataset is good for demonstrating. */
  goodFor: string[];
  build(o: SampleOptions): Study;
}

// ---------- deterministic randomness ----------

function rng(seed: number) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = (mean = 0, sd = 1) => {
    const u = Math.max(uniform(), 1e-12);
    const v = uniform();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(uniform() * xs.length)];
  const chance = (p: number) => uniform() < p;
  return { uniform, normal, pick, chance };
}

const roundTo = (x: number, step: number) => Math.round(x / step) * step;
const fix = (x: number, d: number) => Number(x.toFixed(d));
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const pad = (n: number, w: number) => String(n).padStart(w, '0');
/** Label width that fits n subjects (min `min` digits). */
const width = (n: number, min: number) => Math.max(min, String(n).length);
const isoDay = (start: string, offset: number) => {
  const d = new Date(start + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

/** Builds a study from variable definitions and row objects keyed by variable key. */
function assemble(
  o: Pick<SampleOptions, 'charts'>,
  name: string,
  description: string,
  defs: Record<string, Omit<Variable, 'id'>>,
  rows: { label: string; values: Record<string, CellValue | undefined> }[],
  charts: (v: Record<string, Variable>) => Partial<ChartSpec>[],
): Study {
  const s = newStudy(name);
  s.description = description;
  const vars: Record<string, Variable> = {};
  for (const [key, d] of Object.entries(defs)) {
    vars[key] = newVariable(d.name, d.type, d.unit);
    if (d.formula) vars[key].formula = d.formula;
    if (d.method) vars[key].method = d.method;
  }
  s.variables = Object.values(vars);
  s.subjects = rows.map((r) => {
    const values: Record<string, CellValue> = {};
    for (const [key, v] of Object.entries(r.values)) {
      if (v !== undefined && v !== null && vars[key]) values[vars[key].id] = v;
    }
    return { id: uid('r_'), label: r.label, values };
  });
  s.charts = o.charts ? charts(vars).map((c) => newChart(c)) : [];
  return recomputeFormulas(s);
}

// ---------- Real data: Olympic 100 m winners ----------

// [year, host, men's winner, men's time, women's winner, women's time]
// Official winning times. Hand-timed to 0.1 s up to 1964; electronic from 1968.
// Women's 100 m first held in 1928. 2000 women's title vacated after the winner's result was annulled.
const OLYMPIC_100M: [number, string, string, number, string | null, number | null][] = [
  [1896, 'Athens', 'Thomas Burke', 12.0, null, null],
  [1900, 'Paris', 'Frank Jarvis', 11.0, null, null],
  [1904, 'St. Louis', 'Archie Hahn', 11.0, null, null],
  [1908, 'London', 'Reggie Walker', 10.8, null, null],
  [1912, 'Stockholm', 'Ralph Craig', 10.8, null, null],
  [1920, 'Antwerp', 'Charley Paddock', 10.8, null, null],
  [1924, 'Paris', 'Harold Abrahams', 10.6, null, null],
  [1928, 'Amsterdam', 'Percy Williams', 10.8, 'Betty Robinson', 12.2],
  [1932, 'Los Angeles', 'Eddie Tolan', 10.3, 'Stanisława Walasiewicz', 11.9],
  [1936, 'Berlin', 'Jesse Owens', 10.3, 'Helen Stephens', 11.5],
  [1948, 'London', 'Harrison Dillard', 10.3, 'Fanny Blankers-Koen', 11.9],
  [1952, 'Helsinki', 'Lindy Remigino', 10.4, 'Marjorie Jackson', 11.5],
  [1956, 'Melbourne', 'Bobby Morrow', 10.5, 'Betty Cuthbert', 11.5],
  [1960, 'Rome', 'Armin Hary', 10.2, 'Wilma Rudolph', 11.0],
  [1964, 'Tokyo', 'Bob Hayes', 10.0, 'Wyomia Tyus', 11.4],
  [1968, 'Mexico City', 'Jim Hines', 9.95, 'Wyomia Tyus', 11.08],
  [1972, 'Munich', 'Valeriy Borzov', 10.14, 'Renate Stecher', 11.07],
  [1976, 'Montreal', 'Hasely Crawford', 10.06, 'Annegret Richter', 11.08],
  [1980, 'Moscow', 'Allan Wells', 10.25, 'Lyudmila Kondratyeva', 11.06],
  [1984, 'Los Angeles', 'Carl Lewis', 9.99, 'Evelyn Ashford', 10.97],
  [1988, 'Seoul', 'Carl Lewis', 9.92, 'Florence Griffith-Joyner', 10.54],
  [1992, 'Barcelona', 'Linford Christie', 9.96, 'Gail Devers', 10.82],
  [1996, 'Atlanta', 'Donovan Bailey', 9.84, 'Gail Devers', 10.94],
  [2000, 'Sydney', 'Maurice Greene', 9.87, null, null],
  [2004, 'Athens', 'Justin Gatlin', 9.85, 'Yuliya Nesterenko', 10.93],
  [2008, 'Beijing', 'Usain Bolt', 9.69, 'Shelly-Ann Fraser', 10.78],
  [2012, 'London', 'Usain Bolt', 9.63, 'Shelly-Ann Fraser-Pryce', 10.75],
  [2016, 'Rio de Janeiro', 'Usain Bolt', 9.81, 'Elaine Thompson', 10.71],
  [2020, 'Tokyo', 'Marcell Jacobs', 9.8, 'Elaine Thompson-Herah', 10.61],
  [2024, 'Paris', 'Noah Lyles', 9.79, 'Julien Alfred', 10.72],
];

function olympic100m(o: SampleOptions): Study {
  // Without missing values: only Games where both finals have an official winner (1928+, excl. 2000)
  const rows = o.missing ? OLYMPIC_100M : OLYMPIC_100M.filter((r) => r[5] !== null);
  return assemble(
    o,
    'Olympic 100 m winners 1896–2024',
    'Real data: official winning times of the Olympic 100 m final (World Athletics / IOC records). ' +
      'Hand-timed (0.1 s) until 1964, electronic from 1968. Women’s event since 1928; the 2000 women’s title was vacated. ' +
      'Tokyo 2020 was held in 2021.',
    {
      year: { name: 'Year', type: 'number' },
      host: { name: 'Host city', type: 'text' },
      men: { name: 'Men winning time', type: 'number', unit: 's' },
      menName: { name: 'Men winner', type: 'text' },
      women: { name: 'Women winning time', type: 'number', unit: 's' },
      womenName: { name: 'Women winner', type: 'text' },
      timing: { name: 'Timing', type: 'category' },
    },
    rows.map(([year, host, mName, mTime, wName, wTime]) => ({
      label: `${host} ${year}`,
      values: {
        year,
        host,
        men: mTime,
        menName: mName,
        women: wTime,
        womenName: wName,
        timing: year <= 1964 ? 'Hand' : 'Electronic',
      },
    })),
    (v) => [
      {
        name: 'Men’s winning time by year',
        type: 'scatter',
        x: v.year.id,
        y: v.men.id,
        group: v.timing.id,
        regression: false,
        style: { ...newChart().style, title: 'Olympic 100 m: men’s winning time' },
      },
      {
        name: 'Women’s winning time by year',
        type: 'scatter',
        x: v.year.id,
        y: v.women.id,
        style: { ...newChart().style, title: 'Olympic 100 m: women’s winning time' },
      },
      { name: 'Men vs women (same Games)', type: 'scatter', x: v.men.id, y: v.women.id },
    ],
  );
}

// ---------- Simulated: grip strength pilot (tiny, n = 8) ----------

function gripPilot(o: SampleOptions): Study {
  const r = rng(o.seed);
  const w = width(o.n, 2);
  const rows = Array.from({ length: o.n }, (_, i) => {
    const sex = i % 2 ? 'F' : 'M';
    const base = sex === 'M' ? 46 : 29;
    const person = r.normal(0, sex === 'M' ? 6 : 4);
    const dom = base + person;
    const hand = r.chance(0.15) ? 'Left' : 'Right';
    return {
      label: `P${pad(i + 1, w)}`,
      values: {
        sex,
        hand,
        age: Math.round(clamp(r.normal(34, 9), 21, 58)),
        dominant: fix(roundTo(dom + r.normal(0, 1), 0.5), 1),
        nondominant:
          o.missing && i % 8 === 5 ? null : fix(roundTo(dom * 0.92 + r.normal(0, 1.2), 0.5), 1),
      },
    };
  });
  return assemble(
    o,
    'Grip strength pilot',
    `Simulated: a ${o.n}-person pilot (Jamar dynamometer, best of 3 per hand).${o.missing ? ' Some measurements missing.' : ''} ` +
      'Useful to see how statistics behave, and warn, at very small n.',
    {
      sex: { name: 'Sex', type: 'category' },
      hand: { name: 'Dominant hand', type: 'category' },
      age: { name: 'Age', type: 'number', unit: 'y' },
      dominant: { name: 'Grip dominant', type: 'number', unit: 'kg' },
      nondominant: { name: 'Grip non-dominant', type: 'number', unit: 'kg' },
    },
    rows,
    (v) => [
      { name: 'Dominant vs non-dominant', type: 'paired', x: v.nondominant.id, y: v.dominant.id },
    ],
  );
}

// ---------- Simulated: sprint training intervention (n = 32) ----------

function sprintTraining(o: SampleOptions): Study {
  const r = rng(o.seed);
  const w = width(o.n, 2);
  const rows = Array.from({ length: o.n }, (_, i) => {
    const sex = i < Math.round(o.n * 0.56) ? 'M' : 'F';
    const group = i % 2 ? 'Resisted sprints' : 'Control';
    const m = sex === 'M';
    const cmj = clamp(r.normal(m ? 44 : 32, m ? 5 : 4), 22, 62);
    const cmjZ = (cmj - (m ? 44 : 32)) / (m ? 5 : 4);
    // Better jumpers are faster: r ≈ -0.6 within sex
    const t100 = (m ? 11.35 : 12.75) - 0.22 * cmjZ + r.normal(0, 0.24);
    const t30 = 0.367 * t100 + r.normal(0, 0.035);
    // 8-week effect: resisted sprints ≈ −0.12 s, control ≈ −0.03 s
    const gain = (group === 'Control' ? -0.03 : -0.12) + r.normal(0, 0.07);
    const dropout = o.missing && (i % 16 === 9 || i % 16 === 10);
    return {
      label: `A${pad(i + 1, w)}`,
      values: {
        sex,
        group,
        age: Math.round(clamp(r.normal(20.5, 1.8), 17, 25)),
        mass: fix(clamp(r.normal(m ? 76 : 61, m ? 7 : 6), 48, 98), 1),
        cmj: fix(roundTo(cmj, 0.5), 1),
        t30: fix(t30, 2),
        pre: fix(t100, 2),
        post: dropout ? null : fix(t100 + gain, 2),
        date: isoDay('2026-02-02', i % 5),
      },
    };
  });
  return assemble(
    o,
    'Sprint training study',
    `Simulated: ${o.n} club sprinters, 8 weeks of resisted sprint training vs control. Electronic 100 m and 30 m times, ` +
      `countermovement jump (CMJ).${o.missing ? ' Dropouts have no post-test.' : ''}`,
    {
      sex: { name: 'Sex', type: 'category' },
      group: { name: 'Group', type: 'category' },
      age: { name: 'Age', type: 'number', unit: 'y' },
      mass: { name: 'Body mass', type: 'number', unit: 'kg' },
      cmj: {
        name: 'CMJ height',
        type: 'number',
        unit: 'cm',
        method:
          'Countermovement jump on a contact mat (flight-time method), hands on hips. Best of 3.',
      },
      t30: { name: '30 m sprint', type: 'number', unit: 's' },
      pre: {
        name: '100 m pre',
        type: 'number',
        unit: 's',
        method:
          'Electronic timing gates at 0 and 100 m, standing start 0.5 m behind the first gate, spikes, indoor track. Best of 2 runs with 8 min rest.',
      },
      post: { name: '100 m post', type: 'number', unit: 's' },
      change: {
        name: '100 m change',
        type: 'number',
        unit: 's',
        formula: '[100 m post] - [100 m pre]',
      },
      date: { name: 'Baseline test', type: 'date' },
    },
    rows,
    (v) => [
      {
        name: 'Jump height vs 100 m',
        type: 'scatter',
        x: v.cmj.id,
        y: v.pre.id,
        group: v.sex.id,
        style: { ...newChart().style, title: 'Higher jumpers run faster' },
      },
      { name: '100 m pre vs post', type: 'paired', x: v.pre.id, y: v.post.id, group: v.group.id },
      { name: 'Post-test by group', type: 'box', x: v.group.id, y: v.post.id },
    ],
  );
}

// ---------- Simulated: sleep & reaction time (n = 180) ----------

function sleepReaction(o: SampleOptions): Study {
  const r = rng(o.seed);
  const w = width(o.n, 3);
  const perDay = Math.max(1, Math.ceil(o.n / 14));
  const chronotypes = ['Morning', 'Intermediate', 'Intermediate', 'Evening'] as const;
  const rows = Array.from({ length: o.n }, (_, i) => {
    const age = Math.round(clamp(r.normal(38, 12), 18, 69));
    const chrono = r.pick(chronotypes);
    const sleep = clamp(r.normal(chrono === 'Evening' ? 6.6 : 7.1, 1.05), 3.5, 10);
    const caffeine = r.chance(0.3) ? 0 : Math.round(clamp(r.normal(170, 90), 40, 600) / 10) * 10;
    const debt = Math.max(0, 7.5 - sleep);
    // Psychomotor vigilance: slower and right-skewed with sleep debt and age
    const rtMean =
      265 +
      9 * debt +
      4 * debt * debt +
      0.9 * (age - 35) -
      0.035 * caffeine +
      Math.exp(r.normal(2.6, 0.6));
    const lapses = Math.max(0, Math.round(Math.exp(r.normal(0.2 + 0.35 * debt, 0.6)) - 1));
    const failed = r.chance(0.02); // always drawn so toggling missing values keeps the same data
    const missingRt = o.missing && failed;
    return {
      label: `S${pad(i + 1, w)}`,
      values: {
        sex: r.chance(0.52) ? 'F' : 'M',
        age,
        chrono,
        sleep: fix(roundTo(sleep, 0.25), 2),
        caffeine,
        rt: missingRt ? null : Math.round(rtMean),
        lapses: missingRt ? null : lapses,
        date: isoDay('2026-01-12', Math.floor(i / perDay)),
      },
    };
  });
  return assemble(
    o,
    'Sleep & reaction time',
    `Simulated: ${o.n} adults. Actigraphy sleep the night before a 10-min psychomotor vigilance test (PVT). ` +
      `Reaction times are right-skewed (try Spearman and the normality check)${o.missing ? '; a few tests failed to record' : ''}.`,
    {
      sex: { name: 'Sex', type: 'category' },
      age: { name: 'Age', type: 'number', unit: 'y' },
      chrono: { name: 'Chronotype', type: 'category' },
      sleep: { name: 'Sleep', type: 'number', unit: 'h' },
      caffeine: { name: 'Caffeine', type: 'number', unit: 'mg' },
      rt: { name: 'Mean reaction time', type: 'number', unit: 'ms' },
      lapses: { name: 'Lapses (>500 ms)', type: 'number' },
      date: { name: 'Test date', type: 'date' },
    },
    rows,
    (v) => [
      {
        name: 'Sleep vs reaction time',
        type: 'scatter',
        x: v.sleep.id,
        y: v.rt.id,
        style: { ...newChart().style, title: 'Less sleep, slower reactions', pointOpacity: 0.6 },
      },
      { name: 'Reaction time distribution', type: 'histogram', x: v.rt.id },
      { name: 'Reaction time by chronotype', type: 'violin', x: v.chrono.id, y: v.rt.id },
    ],
  );
}

// ---------- Simulated: powerlifting meet results (n = 240) ----------

const MEN_CLASSES = [59, 66, 74, 83, 93, 105, 120];
const WOMEN_CLASSES = [47, 52, 57, 63, 69, 76, 84];
const weightClass = (bw: number, classes: number[]) => {
  const c = classes.find((x) => bw <= x);
  return c ? `${c} kg` : `${classes[classes.length - 1]}+ kg`;
};

function powerlifting(o: SampleOptions): Study {
  const r = rng(o.seed);
  const w = width(o.n, 3);
  const rows = Array.from({ length: o.n }, (_, i) => {
    const m = r.chance(0.62);
    const bw = clamp(
      Math.exp(r.normal(Math.log(m ? 88 : 66), m ? 0.17 : 0.17)),
      m ? 54 : 43,
      m ? 165 : 125,
    );
    const age = Math.round(clamp(Math.exp(r.normal(Math.log(29), 0.3)), 15, 72));
    // Strength scales ~ bodyweight^0.67; shared individual factor + lift-specific noise; masters decline
    const scale = Math.pow(bw / (m ? 88 : 66), 0.67);
    const talent = Math.exp(r.normal(0, 0.16));
    const ageF = age > 40 ? 1 - 0.011 * (age - 40) : age < 20 ? 0.9 + 0.02 * (age - 15) : 1;
    const lift = (ref: number, sd: number) =>
      roundTo(ref * scale * talent * ageF * Math.exp(r.normal(0, sd)), 2.5);
    const squat = lift(m ? 205 : 130, 0.07);
    const bench = lift(m ? 137.5 : 72.5, 0.08);
    const dead = lift(m ? 235 : 150, 0.06);
    // ~4% bomb out of one lift (no successful attempt) → that lift and the total are missing
    const bombed = r.chance(0.04) ? r.pick(['squat', 'bench', 'dead'] as const) : null;
    const bomb = o.missing ? bombed : null;
    const v = {
      squat: bomb === 'squat' ? null : squat,
      bench: bomb === 'bench' ? null : bench,
      dead: bomb === 'dead' ? null : dead,
    };
    const total = bomb ? null : squat + bench + dead;
    return {
      label: `L${pad(i + 1, w)}`,
      values: {
        sex: m ? 'M' : 'F',
        division: age < 19 ? 'Sub-junior' : age < 24 ? 'Junior' : age < 40 ? 'Open' : 'Masters',
        wclass: weightClass(bw, m ? MEN_CLASSES : WOMEN_CLASSES),
        age,
        bw: fix(bw, 1),
        ...v,
        total,
      },
    };
  });
  return assemble(
    o,
    'Powerlifting meet results',
    `Simulated: ${o.n} raw (unequipped) lifters. Best squat, bench press and deadlift in 2.5 kg steps, ` +
      `IPF weight classes. Strength scales with bodyweight^0.67 and declines after 40.${o.missing ? ' A few lifters bombed out of a lift.' : ''}`,
    {
      sex: { name: 'Sex', type: 'category' },
      division: { name: 'Division', type: 'category' },
      wclass: { name: 'Weight class', type: 'category' },
      age: { name: 'Age', type: 'number', unit: 'y' },
      bw: { name: 'Bodyweight', type: 'number', unit: 'kg' },
      squat: { name: 'Squat', type: 'number', unit: 'kg' },
      bench: { name: 'Bench press', type: 'number', unit: 'kg' },
      dead: { name: 'Deadlift', type: 'number', unit: 'kg' },
      total: {
        name: 'Total',
        type: 'number',
        unit: 'kg',
        formula: '[Squat] + [Bench press] + [Deadlift]',
      },
    },
    rows,
    (v) => [
      {
        name: 'Bodyweight vs total',
        type: 'scatter',
        x: v.bw.id,
        y: v.total.id,
        group: v.sex.id,
        style: {
          ...newChart().style,
          title: 'Heavier lifters lift more',
          pointSize: 3,
          pointOpacity: 0.7,
        },
      },
      { name: 'Squat vs deadlift', type: 'scatter', x: v.squat.id, y: v.dead.id, group: v.sex.id },
      { name: 'Total by division', type: 'box', x: v.division.id, y: v.total.id, group: v.sex.id },
    ],
  );
}

// ---------- Simulated: knee rehabilitation, repeated measures (n = 40) ----------

function kneeRehab(o: SampleOptions): Study {
  const r = rng(o.seed);
  const w = width(o.n, 2);
  const weeks = [0, 4, 8, 12, 24];
  const rows = Array.from({ length: o.n }, (_, i) => {
    const group = i % 2 ? 'Accelerated' : 'Standard';
    const sex = r.chance(0.45) ? 'F' : 'M';
    const start = clamp(r.normal(56, 9), 35, 78);
    // Exponential recovery of quadriceps limb-symmetry index (LSI) toward a personal plateau
    const plateau = clamp(r.normal(group === 'Accelerated' ? 93 : 89, 5), 75, 105);
    const tau = clamp(r.normal(group === 'Accelerated' ? 7 : 10, 2), 4, 16);
    const lsi = weeks.map(
      (t) => start + (plateau - start) * (1 - Math.exp(-t / tau)) + r.normal(0, 3),
    );
    // Loss to follow-up grows over time; once lost, later visits are missing too
    const lostAt = r.uniform();
    const visit = (k: number) =>
      o.missing &&
      ((k >= 2 && lostAt < 0.05) || (k >= 3 && lostAt < 0.1) || (k >= 4 && lostAt < 0.16))
        ? null
        : fix(clamp(lsi[k], 20, 110), 1);
    const hop = clamp(lsi[4] - 4 + r.normal(0, 5), 50, 110);
    return {
      label: `K${pad(i + 1, w)}`,
      values: {
        group,
        sex,
        age: Math.round(clamp(r.normal(27, 7), 16, 48)),
        w0: visit(0),
        w4: visit(1),
        w8: visit(2),
        w12: visit(3),
        w24: visit(4),
        hop: visit(4) === null ? null : fix(hop, 1),
        surgery: isoDay('2025-09-01', Math.floor(r.uniform() * 60)),
      },
    };
  });
  return assemble(
    o,
    'Knee rehab recovery (ACL)',
    `Simulated: ${o.n} patients after ACL reconstruction, standard vs accelerated rehab. Quadriceps strength as ` +
      `limb-symmetry index (% of the healthy leg) at weeks 0, 4, 8, 12 and 24, plus a hop test at week 24.` +
      (o.missing ? ' Some patients were lost to follow-up.' : ''),
    {
      group: { name: 'Rehab', type: 'category' },
      sex: { name: 'Sex', type: 'category' },
      age: { name: 'Age', type: 'number', unit: 'y' },
      w0: { name: 'Week 0', type: 'number', unit: '%' },
      w4: { name: 'Week 4', type: 'number', unit: '%' },
      w8: { name: 'Week 8', type: 'number', unit: '%' },
      w12: { name: 'Week 12', type: 'number', unit: '%' },
      w24: { name: 'Week 24', type: 'number', unit: '%' },
      gain: { name: 'Gain week 0→24', type: 'number', unit: '%', formula: '[Week 24] - [Week 0]' },
      hop: { name: 'Hop test week 24', type: 'number', unit: '%' },
      surgery: { name: 'Surgery date', type: 'date' },
    },
    rows,
    (v) => [
      {
        name: 'Recovery by rehab program',
        type: 'trajectory',
        series: [v.w0.id, v.w4.id, v.w8.id, v.w12.id, v.w24.id],
        group: v.group.id,
        errorBar: 'ci95',
        style: { ...newChart().style, title: 'Quadriceps strength recovery (% of healthy leg)' },
      },
      { name: 'Week 24 by program', type: 'box', x: v.group.id, y: v.w24.id },
    ],
  );
}

// ---------- Simulated: class reaction tests, multiple trials per person (n = 9) ----------

const CLASS_NAMES = [
  'Luca',
  'Ben',
  'Noah',
  'Elias',
  'Finn',
  'Leon',
  'Paul',
  'Jonas',
  'Emil',
  'Tim',
  'Moritz',
  'David',
];

function classReaction(o: SampleOptions): Study {
  const r = rng(o.seed);
  // Person-level columns first (assemble), then trial groups
  const people = Array.from({ length: o.n }, (_, i) => {
    const group = i % 2 ? 'Training' : 'Control';
    return {
      label:
        CLASS_NAMES[i % CLASS_NAMES.length] +
        (i >= CLASS_NAMES.length ? ` ${Math.floor(i / CLASS_NAMES.length) + 1}` : ''),
      values: {
        group,
        age: Math.round(clamp(r.normal(18, 0.6), 17, 19)),
        sport: Math.round(clamp(r.normal(4, 2.5), 0, 12)),
      },
    };
  });
  let s = assemble(
    { charts: false },
    'Class reaction tests',
    `Simulated: ${o.n} 18-year-olds, ruler-drop reaction test up to 7 times in one week (not everyone came every day), ` +
      'and a jump test with 3 attempts. Training group did a daily 5-minute reaction drill.' +
      (o.missing ? ' Missed sessions are empty trials.' : ''),
    {
      group: { name: 'Group', type: 'category' },
      age: { name: 'Age', type: 'number', unit: 'y' },
      sport: { name: 'Sport per week', type: 'number', unit: 'h' },
    },
    people,
    () => [],
  );
  const rt = addTrialGroup(s, { name: 'Reaction', unit: 'ms', count: 7, summary: 'mean' });
  s = rt.study;
  const jump = addTrialGroup(s, { name: 'Jump', unit: 'cm', count: 3, summary: 'max' });
  s = jump.study;
  const METHODS: Record<string, string> = {
    Reaction:
      'Ruler-drop test: a 50 cm ruler is held vertically with its zero mark between the thumb and index finger of the dominant hand; it is dropped without warning and caught as fast as possible. Catch distance d (cm) is converted to reaction time t = √(2d/g). One test per school day, after 3 practice drops, seated, same tester.',
    Jump: 'Countermovement jump with hands on hips, measured with a jump-and-reach chalk wall (difference between standing reach and jump reach). 3 attempts with 30 s rest; the best attempt counts.',
  };
  s = {
    ...s,
    variables: s.variables.map((v) => (METHODS[v.name] ? { ...v, method: METHODS[v.name] } : v)),
  };
  s = {
    ...s,
    subjects: s.subjects.map((subj, i) => {
      const training = people[i].values.group === 'Training';
      const base = clamp(r.normal(225, 18), 180, 280) - 1.2 * (people[i].values.sport as number);
      // How many of the 7 sessions this person attended (4–7)
      const attended = o.missing ? 4 + Math.floor(r.uniform() * 4) : 7;
      const skip = new Set<number>();
      while (7 - skip.size > attended) skip.add(1 + Math.floor(r.uniform() * 7));
      const values = { ...subj.values };
      rt.trialIds.forEach((id, k) => {
        const learn = training ? -5 * k : -1.2 * k; // drill helps; everyone learns a little
        const v = base + learn + r.normal(0, 9);
        if (!skip.has(k + 1)) values[id] = Math.round(v);
      });
      const jbase = clamp(r.normal(42, 6), 28, 60) + 0.3 * (people[i].values.sport as number);
      jump.trialIds.forEach((id) => (values[id] = fix(roundTo(jbase + r.normal(0, 1.5), 0.5), 1)));
      return { ...subj, values };
    }),
  };
  if (o.charts) {
    const v = (n: string) => s.variables.find((x) => x.name === n)!.id;
    s.charts = [
      newChart({
        name: 'Reaction over the week',
        type: 'trajectory',
        series: rt.trialIds,
        group: v('Group'),
        errorBar: 'sem',
        style: { ...newChart().style, title: 'Reaction time per session (mean ± SEM)' },
      }),
      newChart({ name: 'Reaction by group', type: 'box', x: v('Group'), y: rt.summaryId }),
      newChart({
        name: 'Reaction vs trial number',
        type: 'scatter',
        x: '__trial__',
        y: rt.summaryId,
        group: v('Group'),
      }),
    ];
  }
  return recomputeFormulas(syncTrials(s));
}

// ---------- Catalog ----------

export const SAMPLES: SampleInfo[] = [
  {
    id: 'strength',
    name: 'Strength study',
    description: '14 lifters: bodyweight and back-squat 1RM before and after an 8-week program.',
    kind: 'simulated',
    subjects: 14,
    variables: 7,
    defaultSeed: 14,
    missingNote: 'One subject has no pre-test squat.',
    goodFor: ['Scatter + regression', 'Paired t-test', 'Welch t-test'],
    build: (o) => {
      const s = exampleStudy();
      if (!o.missing) {
        // Fill the one missing pre-test with a plausible value (≈ post − 2.5 kg)
        const pre = s.variables.find((v) => v.name === 'Squat 1RM pre')!;
        for (const subj of s.subjects) if (subj.values[pre.id] === null) subj.values[pre.id] = 67.5;
      }
      if (!o.charts) s.charts = [];
      return s;
    },
  },
  {
    id: 'olympic-100m',
    name: 'Olympic 100 m winners',
    description: 'Every Olympic 100 m final 1896–2024: winning times and names, men and women.',
    kind: 'real',
    subjects: 30,
    variables: 7,
    defaultSeed: 0,
    missingNote:
      'Women’s 100 m not held before 1928; 2000 title vacated. Off = only Games with both finals (22 rows).',
    goodFor: ['Trend over time', 'Missing values', 'Hand vs electronic timing'],
    build: olympic100m,
  },
  {
    id: 'grip-pilot',
    name: 'Grip strength pilot',
    description: '8 participants, both hands on a dynamometer. A deliberately tiny dataset.',
    kind: 'simulated',
    subjects: 8,
    variables: 5,
    sizes: [8, 20, 50],
    defaultSeed: 8,
    missingNote: 'Some non-dominant-hand measurements missing.',
    goodFor: ['Small-n caveats', 'Paired comparison'],
    build: gripPilot,
  },
  {
    id: 'sprint-training',
    name: 'Sprint training study',
    description:
      '32 sprinters: 100 m and 30 m times, jump height, resisted-sprint training vs control.',
    kind: 'simulated',
    subjects: 32,
    variables: 10,
    sizes: [16, 32, 64, 120],
    defaultSeed: 100,
    missingNote: 'About 1 in 8 athletes dropped out before the post-test.',
    goodFor: ['Pre/post by group', 'Correlation', 'Box plots'],
    build: sprintTraining,
  },
  {
    id: 'class-reaction',
    name: 'Class reaction tests',
    description:
      '9 classmates, ruler-drop reaction test up to 7× in a week (unequal attempts), Control vs Training.',
    kind: 'simulated',
    subjects: 9,
    variables: 15,
    sizes: [6, 9, 12, 24],
    defaultSeed: 9,
    missingNote: 'Not everyone came every day: 4–7 of 7 reaction trials filled. Off = all 7.',
    goodFor: ['Multiple trials', 'Control vs training', 'Each trial vs per person'],
    build: classReaction,
  },
  {
    id: 'knee-rehab',
    name: 'Knee rehab recovery',
    description:
      'ACL patients measured at 5 time points over 24 weeks, standard vs accelerated rehab.',
    kind: 'simulated',
    subjects: 40,
    variables: 11,
    sizes: [12, 40, 100, 300],
    defaultSeed: 40,
    missingNote: 'Some patients lost to follow-up; later visits are then missing.',
    goodFor: ['Repeated measures', 'Trajectory chart', 'Friedman'],
    build: kneeRehab,
  },
  {
    id: 'sleep-rt',
    name: 'Sleep & reaction time',
    description: '180 adults: sleep, caffeine and psychomotor vigilance test results.',
    kind: 'simulated',
    subjects: 180,
    variables: 8,
    sizes: [60, 180, 500, 1000],
    defaultSeed: 180,
    missingNote: 'About 2% of vigilance tests failed to record.',
    goodFor: ['Skewed data', 'Spearman', 'ANOVA / Kruskal–Wallis'],
    build: sleepReaction,
  },
  {
    id: 'powerlifting',
    name: 'Powerlifting meet',
    description:
      '240 raw lifters: squat, bench, deadlift and total across weight classes and divisions.',
    kind: 'simulated',
    subjects: 240,
    variables: 9,
    sizes: [60, 240, 1000, 5000],
    defaultSeed: 240,
    missingNote: 'About 4% of lifters bombed out of one lift (no total).',
    goodFor: ['Larger n', 'Correlation matrix', 'Grouped box plots'],
    build: powerlifting,
  },
];

export function defaultOptions(s: SampleInfo): SampleOptions {
  return { n: s.subjects, missing: true, seed: s.defaultSeed, charts: true };
}

export function buildSample(id: string, opts: Partial<SampleOptions> = {}): Study {
  const s = SAMPLES.find((x) => x.id === id) ?? SAMPLES[0];
  return s.build({ ...defaultOptions(s), ...opts });
}
