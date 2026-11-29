import { Paintbrush, RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { defaultStyle } from '@/model/defaults';
import type {
  AspectRatio,
  ChartSpec,
  ChartStyle,
  ChartTheme,
  LegendPosition,
  MarkerShape,
  PaletteId,
} from '@/model/types';
import { Button, Input, Label, Segmented, Switch } from '@/ui/controls';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/overlays';
import { PALETTES } from './palettes';

type Tab = 'text' | 'colour' | 'axes' | 'marks' | 'layout';

function NumberInput({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <Input
      aria-label={label}
      className="h-7 tnum"
      inputMode="decimal"
      placeholder={placeholder}
      defaultValue={value ?? ''}
      key={String(value)}
      onBlur={(e) => {
        const t = e.target.value.trim().replace(',', '.');
        const n = t === '' ? null : Number(t);
        if (n === null || Number.isFinite(n)) onChange(n);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      {children}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-36 accent-[var(--accent)]"
      />
    </label>
  );
}

const MARKERS: { value: MarkerShape; label: string }[] = [
  { value: 'circle', label: '●' },
  { value: 'square', label: '■' },
  { value: 'triangle', label: '▲' },
  { value: 'diamond', label: '◆' },
];

export function StylePanel({
  spec,
  onChange,
}: {
  spec: ChartSpec;
  onChange: (s: Partial<ChartStyle>) => void;
}) {
  const s = spec.style;
  const [tab, setTab] = useState<Tab>('text');
  const categorical = spec.type === 'bar' || spec.type === 'box' || spec.type === 'violin';
  const hasPoints = spec.type !== 'histogram' && spec.type !== 'violin';
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="secondary" icon={<Paintbrush size={13} />}>
          Style
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex max-h-[min(640px,80vh)] w-[330px] flex-col p-0"
        data-testid="style-panel"
      >
        <div className="border-b border-line p-2">
          <Segmented<Tab>
            ariaLabel="Style section"
            value={tab}
            onChange={setTab}
            className="w-full [&>button]:flex-1"
            options={[
              { value: 'text', label: 'Text' },
              { value: 'colour', label: 'Colour' },
              { value: 'axes', label: 'Axes' },
              { value: 'marks', label: 'Marks' },
              { value: 'layout', label: 'Layout' },
            ]}
          />
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3 scrollbar-thin">
          {tab === 'text' && (
            <>
              <div>
                <Label htmlFor="st-title">Title</Label>
                <Input
                  id="st-title"
                  className="h-7"
                  defaultValue={s.title}
                  key={`t${spec.id}`}
                  onChange={(e) => onChange({ title: e.target.value })}
                  placeholder="No title"
                />
              </div>
              <div>
                <Label htmlFor="st-sub">Subtitle</Label>
                <Input
                  id="st-sub"
                  className="h-7"
                  defaultValue={s.subtitle}
                  key={`s${spec.id}`}
                  onChange={(e) => onChange({ subtitle: e.target.value })}
                  placeholder="Optional"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="st-xl">X label</Label>
                  <Input
                    id="st-xl"
                    className="h-7"
                    defaultValue={s.xLabel}
                    key={`x${spec.id}`}
                    onChange={(e) => onChange({ xLabel: e.target.value })}
                    placeholder="Auto"
                  />
                </div>
                <div>
                  <Label htmlFor="st-yl">Y label</Label>
                  <Input
                    id="st-yl"
                    className="h-7"
                    defaultValue={s.yLabel}
                    key={`y${spec.id}`}
                    onChange={(e) => onChange({ yLabel: e.target.value })}
                    placeholder="Auto"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="st-cap">Caption / source</Label>
                <Input
                  id="st-cap"
                  className="h-7"
                  defaultValue={s.caption}
                  key={`c${spec.id}`}
                  onChange={(e) => onChange({ caption: e.target.value })}
                  placeholder="e.g. Source: lab data, March 2026"
                />
              </div>
              <Row label="Align">
                <Segmented<'left' | 'center'>
                  ariaLabel="Title alignment"
                  value={s.titleAlign}
                  onChange={(v) => onChange({ titleAlign: v })}
                  options={[
                    { value: 'left', label: 'Left' },
                    { value: 'center', label: 'Centre' },
                  ]}
                />
              </Row>
              <Row label="Font">
                <Segmented<'sans' | 'serif' | 'mono'>
                  ariaLabel="Font family"
                  value={s.fontFamily}
                  onChange={(v) => onChange({ fontFamily: v })}
                  options={[
                    { value: 'sans', label: 'Sans' },
                    { value: 'serif', label: 'Serif' },
                    { value: 'mono', label: 'Mono' },
                  ]}
                />
              </Row>
              <Row label="Size">
                <Segmented<string>
                  ariaLabel="Font size"
                  value={String(s.fontSize)}
                  onChange={(v) => onChange({ fontSize: Number(v) })}
                  options={['10', '11', '12', '14', '16', '18'].map((v) => ({
                    value: v,
                    label: v,
                  }))}
                />
              </Row>
            </>
          )}

          {tab === 'colour' && (
            <>
              <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Palette">
                {PALETTES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={s.palette === p.id}
                    onClick={() => onChange({ palette: p.id as PaletteId })}
                    className={
                      'rounded border p-1.5 text-left ' +
                      (s.palette === p.id
                        ? 'border-accent ring-2 ring-[var(--sel)]'
                        : 'border-line hover:border-line-strong')
                    }
                    title={p.note}
                  >
                    <span className="flex gap-0.5">
                      {p.colors.slice(0, 6).map((c) => (
                        <span
                          key={c}
                          className="h-3 flex-1 rounded-[2px]"
                          style={{ background: c }}
                        />
                      ))}
                    </span>
                    <span className="mt-1 block text-2xs text-fg-2">{p.name}</span>
                  </button>
                ))}
              </div>
              <Row label="Main colour">
                <span className="flex items-center gap-1.5">
                  <input
                    type="color"
                    aria-label="Main colour"
                    value={
                      s.customColor ||
                      PALETTES.find((p) => p.id === s.palette)?.colors[0] ||
                      '#0072b2'
                    }
                    onChange={(e) => onChange({ customColor: e.target.value })}
                    className="h-7 w-10 cursor-pointer rounded border border-line bg-bg p-0.5"
                  />
                  {s.customColor && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Use palette colour"
                      title="Use palette colour"
                      icon={<RotateCcw size={12} />}
                      onClick={() => onChange({ customColor: '' })}
                    />
                  )}
                </span>
              </Row>
              <p className="-mt-1 text-2xs text-fg-3">
                Used when there is no group; groups use the palette.
              </p>
              <Row label="Theme">
                <Segmented<ChartTheme>
                  ariaLabel="Chart theme"
                  value={s.theme}
                  onChange={(v) => onChange({ theme: v })}
                  options={[
                    { value: 'auto', label: 'Auto', title: 'Follows the app theme; exports light' },
                    { value: 'light', label: 'Light' },
                    { value: 'dark', label: 'Dark' },
                    { value: 'transparent', label: 'None' },
                  ]}
                />
              </Row>
            </>
          )}

          {tab === 'axes' && (
            <>
              <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-x-2 gap-y-1.5 text-sm">
                <span className="text-fg-2">X</span>
                <NumberInput
                  label="X min"
                  value={s.xMin}
                  placeholder="min"
                  onChange={(v) => onChange({ xMin: v })}
                />
                <NumberInput
                  label="X max"
                  value={s.xMax}
                  placeholder="max"
                  onChange={(v) => onChange({ xMax: v })}
                />
                <span className="text-fg-2">Y</span>
                <NumberInput
                  label="Y min"
                  value={s.yMin}
                  placeholder="min"
                  onChange={(v) => onChange({ yMin: v })}
                />
                <NumberInput
                  label="Y max"
                  value={s.yMax}
                  placeholder="max"
                  onChange={(v) => onChange({ yMax: v })}
                />
              </div>
              <Switch
                label="Log scale X"
                checked={s.xLog}
                onChange={(v) => onChange({ xLog: v })}
              />
              <Switch
                label="Log scale Y"
                checked={s.yLog}
                onChange={(v) => onChange({ yLog: v })}
              />
              <Row label="Gridlines">
                <Segmented<string>
                  ariaLabel="Gridlines"
                  value={!s.grid ? 'off' : s.gridX ? 'both' : 'h'}
                  onChange={(v) => onChange({ grid: v !== 'off', gridX: v === 'both' })}
                  options={[
                    { value: 'both', label: 'Both' },
                    { value: 'h', label: 'Horizontal' },
                    { value: 'off', label: 'Off' },
                  ]}
                />
              </Row>
              <Switch
                label="Axis lines"
                checked={s.frame}
                onChange={(v) => onChange({ frame: v })}
              />
              {categorical && (
                <>
                  <Row label="Category order">
                    <Segmented<ChartStyle['categoryOrder']>
                      ariaLabel="Category order"
                      value={s.categoryOrder}
                      onChange={(v) => onChange({ categoryOrder: v })}
                      options={[
                        { value: 'alpha', label: 'A–Z' },
                        { value: 'asc', label: 'Low → high' },
                        { value: 'desc', label: 'High → low' },
                      ]}
                    />
                  </Row>
                  <Switch
                    label="Show n under categories"
                    checked={s.showN}
                    onChange={(v) => onChange({ showN: v })}
                  />
                </>
              )}
              <div className="space-y-1.5 border-t border-line pt-3">
                <div className="text-2xs font-medium uppercase tracking-wide text-fg-3">
                  Reference line
                </div>
                <div className="grid grid-cols-[1fr_1.4fr_auto] gap-1.5">
                  <NumberInput
                    label="Reference value"
                    value={s.refLine}
                    placeholder="value"
                    onChange={(v) => onChange({ refLine: v })}
                  />
                  <Input
                    aria-label="Reference label"
                    className="h-7"
                    defaultValue={s.refLabel}
                    key={`r${spec.id}`}
                    onChange={(e) => onChange({ refLabel: e.target.value })}
                    placeholder="label, e.g. Target"
                  />
                  <Segmented<'x' | 'y'>
                    ariaLabel="Reference axis"
                    value={s.refAxis}
                    onChange={(v) => onChange({ refAxis: v })}
                    options={[
                      { value: 'y', label: 'Y' },
                      { value: 'x', label: 'X', disabled: categorical },
                    ]}
                  />
                </div>
              </div>
            </>
          )}

          {tab === 'marks' && (
            <>
              {hasPoints && (
                <>
                  <Row label="Marker">
                    <Segmented<MarkerShape>
                      ariaLabel="Marker shape"
                      value={s.marker}
                      onChange={(v) => onChange({ marker: v })}
                      options={MARKERS}
                    />
                  </Row>
                  <Slider
                    label="Point size"
                    value={s.pointSize}
                    min={1.5}
                    max={10}
                    step={0.5}
                    onChange={(v) => onChange({ pointSize: v })}
                  />
                  <Slider
                    label="Opacity"
                    value={s.pointOpacity}
                    min={0.15}
                    max={1}
                    step={0.05}
                    onChange={(v) => onChange({ pointOpacity: v })}
                  />
                  <Switch
                    label="Point outline"
                    checked={s.pointOutline}
                    onChange={(v) => onChange({ pointOutline: v })}
                  />
                </>
              )}
              <Slider
                label="Line width"
                value={s.lineWidth}
                min={0.75}
                max={4}
                step={0.25}
                onChange={(v) => onChange({ lineWidth: v })}
              />
              {spec.type === 'scatter' && (
                <>
                  <Switch
                    label="Dashed fit line"
                    checked={s.fitDashed}
                    onChange={(v) => onChange({ fitDashed: v })}
                  />
                  <Slider
                    label="Band opacity"
                    value={s.ciOpacity}
                    min={0}
                    max={0.4}
                    step={0.02}
                    onChange={(v) => onChange({ ciOpacity: v })}
                  />
                  <Row label="Point labels">
                    <Segmented<ChartStyle['pointLabels']>
                      ariaLabel="Point labels"
                      value={s.pointLabels}
                      onChange={(v) => onChange({ pointLabels: v })}
                      options={[
                        { value: 'none', label: 'None' },
                        {
                          value: 'outliers',
                          label: 'Outliers',
                          title: '|standardised residual| > 2',
                        },
                        { value: 'all', label: 'All' },
                      ]}
                    />
                  </Row>
                </>
              )}
              {(spec.type === 'bar' ||
                spec.type === 'line' ||
                spec.type === 'histogram' ||
                spec.type === 'trajectory') && (
                <Switch
                  label="Value labels"
                  checked={s.dataLabels}
                  onChange={(v) => onChange({ dataLabels: v })}
                />
              )}
              {categorical && (
                <Slider
                  label="Point jitter"
                  value={s.jitter}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(v) => onChange({ jitter: v })}
                />
              )}
            </>
          )}

          {tab === 'layout' && (
            <>
              <Row label="Legend">
                <Segmented<LegendPosition>
                  ariaLabel="Legend position"
                  value={s.legend}
                  onChange={(v) => onChange({ legend: v })}
                  options={[
                    { value: 'top', label: 'Top' },
                    { value: 'right', label: 'Right' },
                    { value: 'bottom', label: 'Bottom' },
                    { value: 'none', label: 'Off' },
                  ]}
                />
              </Row>
              <Row label="Aspect">
                <Segmented<AspectRatio>
                  ariaLabel="Aspect ratio"
                  value={s.aspect}
                  onChange={(v) => onChange({ aspect: v })}
                  options={(['4:3', '3:2', '16:9', '1:1'] as AspectRatio[]).map((v) => ({
                    value: v,
                    label: v,
                  }))}
                />
              </Row>
              <Row label="Export width">
                <Segmented<string>
                  ariaLabel="Export width"
                  value={String(s.width)}
                  onChange={(v) => onChange({ width: Number(v) })}
                  options={['480', '640', '800', '1000', '1200'].map((v) => ({
                    value: v,
                    label: v,
                  }))}
                />
              </Row>
              <div className="border-t border-line pt-3">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<RotateCcw size={12} />}
                  onClick={() => {
                    const d = defaultStyle();
                    onChange({
                      ...d,
                      title: s.title,
                      xLabel: s.xLabel,
                      yLabel: s.yLabel,
                      subtitle: s.subtitle,
                      caption: s.caption,
                    });
                  }}
                >
                  Reset style (keeps text)
                </Button>
              </div>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
