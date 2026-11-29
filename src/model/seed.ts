import { newChart, newStudy, newVariable } from './defaults';
import { uid } from './ids';
import type { Study } from './types';

/** Example study: 14 lifters, bodyweight vs squat 1RM, two training programs (pre/post). */
export function exampleStudy(): Study {
  const s = newStudy('Strength study (example)');
  s.description = 'Example data: bodyweight and back-squat 1RM before and after an 8-week program.';
  const sex = newVariable('Sex', 'category');
  const group = newVariable('Program', 'category');
  const age = newVariable('Age', 'number', 'y');
  const bw = newVariable('Bodyweight', 'number', 'kg');
  const pre = newVariable('Squat 1RM pre', 'number', 'kg');
  const post = newVariable('Squat 1RM post', 'number', 'kg');
  const date = newVariable('Test date', 'date');
  s.variables = [sex, group, age, bw, pre, post, date];

  // label, sex, program, age, bodyweight, pre, post, date
  const rows: [string, string, string, number, number, number | null, number, string][] = [
    ['S01', 'M', 'A', 24, 82.4, 140, 150, '2026-03-02'],
    ['S02', 'F', 'A', 29, 63.1, 85, 92.5, '2026-03-02'],
    ['S03', 'M', 'B', 31, 91.7, 160, 162.5, '2026-03-03'],
    ['S04', 'F', 'B', 22, 58.9, 72.5, 75, '2026-03-03'],
    ['S05', 'M', 'A', 27, 77.2, 130, 142.5, '2026-03-04'],
    ['S06', 'F', 'A', 35, 68.4, 90, 100, '2026-03-05'],
    ['S07', 'M', 'B', 26, 99.5, 175, 177.5, '2026-03-06'],
    ['S08', 'F', 'B', 30, 61.0, 80, 80, '2026-03-06'],
    ['S09', 'M', 'A', 23, 85.3, 147.5, 160, '2026-03-09'],
    ['S10', 'F', 'A', 28, 71.6, 97.5, 105, '2026-03-10'],
    ['S11', 'M', 'B', 33, 88.0, 150, 155, '2026-03-10'],
    ['S12', 'F', 'B', 25, 55.4, null, 70, '2026-03-11'],
    ['S13', 'M', 'A', 38, 93.2, 155, 165, '2026-03-12'],
    ['S14', 'F', 'B', 21, 66.7, 82.5, 85, '2026-03-13'],
  ];
  s.subjects = rows.map(([label, sx, g, a, w, p, q, d]) => ({
    id: uid('r_'),
    label,
    values: {
      [sex.id]: sx,
      [group.id]: g,
      [age.id]: a,
      [bw.id]: w,
      [pre.id]: p,
      [post.id]: q,
      [date.id]: d,
    },
  }));

  s.charts = [
    newChart({
      name: 'Bodyweight vs squat',
      type: 'scatter',
      x: bw.id,
      y: pre.id,
      style: { ...newChart().style, title: 'Bodyweight vs squat 1RM' },
    }),
    newChart({ name: 'Post squat by program', type: 'box', x: group.id, y: post.id }),
  ];
  return s;
}
