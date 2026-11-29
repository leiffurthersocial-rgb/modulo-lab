import { uid } from './ids';
import {
  SCHEMA_VERSION,
  type ChartSpec,
  type ChartStyle,
  type ChartType,
  type Study,
  type Variable,
  type VariableType,
} from './types';

export const defaultStyle = (): ChartStyle => ({
  palette: 'okabe',
  title: '',
  xLabel: '',
  yLabel: '',
  xMin: null,
  xMax: null,
  yMin: null,
  yMax: null,
  xLog: false,
  yLog: false,
  grid: true,
  pointSize: 4,
  pointOpacity: 0.85,
  legend: 'top',
  fontSize: 12,
  theme: 'auto',
  aspect: '4:3',
  width: 640,
  fontFamily: 'sans',
  titleAlign: 'left',
  subtitle: '',
  caption: '',
  gridX: true,
  frame: true,
  marker: 'circle',
  pointOutline: true,
  lineWidth: 1.75,
  fitDashed: false,
  ciOpacity: 0.12,
  customColor: '',
  dataLabels: false,
  categoryOrder: 'alpha',
  showN: false,
  refLine: null,
  refLabel: '',
  refAxis: 'y',
  pointLabels: 'none',
  jitter: 0.55,
});

export function newChart(partial: Partial<ChartSpec> = {}): ChartSpec {
  const now = Date.now();
  return {
    id: uid('c_'),
    name: 'Untitled chart',
    type: 'scatter',
    x: null,
    y: null,
    group: null,
    regression: true,
    ci: true,
    showStats: true,
    showPoints: true,
    errorBar: 'sd',
    bins: null,
    createdAt: now,
    updatedAt: now,
    ...partial,
    style: { ...defaultStyle(), ...(partial.style ?? {}) },
  };
}

export function newVariable(name: string, type: VariableType = 'number', unit?: string): Variable {
  return { id: uid('v_'), name, type, ...(unit ? { unit } : {}) };
}

export function newStudy(name = 'Untitled study'): Study {
  const now = Date.now();
  return {
    id: uid('s_'),
    schemaVersion: SCHEMA_VERSION,
    name,
    createdAt: now,
    updatedAt: now,
    variables: [],
    subjects: [],
    charts: [],
  };
}

/**
 * Sensible chart default for a pair of variable types (Tableau "Show Me"-style rules).
 * num×num → scatter, cat×num → box, date×num → line, num → histogram, cat → bar (count).
 */
export function suggestChartType(
  xType: VariableType | null,
  yType: VariableType | null,
): ChartType {
  if (xType === 'number' && yType === 'number') return 'scatter';
  if ((xType === 'category' || xType === 'text') && yType === 'number') return 'box';
  if (xType === 'date' && yType === 'number') return 'line';
  if (xType === 'number' && !yType) return 'histogram';
  if ((xType === 'category' || xType === 'text') && !yType) return 'bar';
  return 'scatter';
}
