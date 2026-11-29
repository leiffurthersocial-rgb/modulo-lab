import type { ChartTheme, PaletteId } from '@/model/types';

export interface PaletteDef {
  id: PaletteId;
  name: string;
  note: string;
  colors: string[];
}

/** Okabe–Ito reordered so the first (single-series) colour is the calm blue and yellow comes late. */
export const PALETTES: PaletteDef[] = [
  {
    id: 'okabe',
    name: 'Okabe–Ito',
    note: 'Colour-blind safe',
    colors: [
      '#0072B2',
      '#E69F00',
      '#009E73',
      '#CC79A7',
      '#56B4E9',
      '#D55E00',
      '#F0E442',
      '#000000',
    ],
  },
  {
    id: 'tol',
    name: 'Tol bright',
    note: 'Colour-blind safe',
    colors: ['#4477AA', '#EE6677', '#228833', '#CCBB44', '#66CCEE', '#AA3377', '#BBBBBB'],
  },
  {
    id: 'tolMuted',
    name: 'Tol muted',
    note: 'Colour-blind safe, many groups',
    colors: [
      '#332288',
      '#88CCEE',
      '#44AA99',
      '#117733',
      '#999933',
      '#DDCC77',
      '#CC6677',
      '#882255',
      '#AA4499',
    ],
  },
  {
    id: 'viridis',
    name: 'Viridis',
    note: 'Perceptually ordered, colour-blind safe',
    colors: ['#440154', '#414487', '#2A788E', '#22A884', '#7AD151', '#FDE725'],
  },
  {
    id: 'modulo',
    name: 'Modulo',
    note: 'Muted, accent-led',
    colors: ['#3d5fc4', '#c0793a', '#4e9a7c', '#a95d8f', '#7a8aa3', '#b5a04a', '#5a5852'],
  },
  {
    id: 'pastel',
    name: 'Pastel',
    note: 'Soft, for slides',
    colors: ['#7aa6c2', '#e5a88f', '#9cc5a1', '#c7a3cf', '#e8cf8a', '#a7b5c4'],
  },
  {
    id: 'bold',
    name: 'Bold',
    note: 'High contrast, for print',
    colors: ['#1f5fbf', '#d62d20', '#1b9e3a', '#7b3fbf', '#f39c12', '#111111'],
  },
  {
    id: 'mono',
    name: 'Mono',
    note: 'Greys + shapes, print-friendly',
    colors: ['#2b2a28', '#77726a', '#a8a399', '#4d4a45', '#c9c4bb'],
  },
];

export function paletteColors(id: PaletteId, theme: Exclude<ChartTheme, 'auto'>): string[] {
  const p = PALETTES.find((x) => x.id === id) ?? PALETTES[0];
  if (theme !== 'dark') return p.colors;
  // Lift dark hues, near-black and greys so they keep contrast on a dark background
  const DARK_SWAP: Record<string, string> = {
    '#0072B2': '#3d9be0',
    '#000000': '#e5e3df',
    '#4477AA': '#6f9bd1',
    '#3d5fc4': '#7d95e6',
    '#5a5852': '#b3aea5',
    '#AA3377': '#cc5c9c',
    '#440154': '#8e6bbf',
    '#414487': '#7c86cf',
    '#332288': '#7a6fd6',
    '#882255': '#c75b8c',
    '#111111': '#e5e3df',
    '#1f5fbf': '#5f95e6',
  };
  if (id === 'mono') return ['#ecebe8', '#b3aea5', '#8a857d', '#d4d0c9', '#6e6a63'];
  return p.colors.map((c) => DARK_SWAP[c] ?? c);
}

export interface ChartColors {
  bg: string;
  fg: string;
  muted: string;
  grid: string;
  rule: string;
}

export function themeColors(theme: Exclude<ChartTheme, 'auto'>): ChartColors {
  if (theme === 'dark')
    return { bg: '#1c1b19', fg: '#ecebe8', muted: '#a19d95', grid: '#34322e', rule: '#57534d' };
  return { bg: '#ffffff', fg: '#23211e', muted: '#6b665e', grid: '#ebe8e2', rule: '#b9b4ab' };
}

export const SYMBOLS = [
  'circle',
  'square',
  'triangle',
  'diamond',
  'cross',
  'star',
  'wye',
  'times',
] as const;
