import { Paintbrush } from 'lucide-react';
import type {
  AspectRatio,
  ChartSpec,
  ChartStyle,
  ChartTheme,
  LegendPosition,
  PaletteId,
} from '@/model/types';
import { Button, Input, Label, Segmented, Switch } from '@/ui/controls';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/overlays';
import { PALETTES } from './palettes';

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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 border-t border-line px-3 py-3 first:border-t-0">
      <h3 className="text-2xs font-medium uppercase tracking-wide text-fg-3">{title}</h3>
      {children}
    </section>
  );
}

export function StylePanel({
  spec,
  onChange,
}: {
  spec: ChartSpec;
  onChange: (s: Partial<ChartStyle>) => void;
}) {
  const s = spec.style;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="secondary" icon={<Paintbrush size={13} />}>
          Style
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[min(640px,80vh)] w-[300px] overflow-auto p-0 scrollbar-thin"
      >
        <Section title="Text">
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
          <div className="flex items-center justify-between">
            <span className="text-sm">Font size</span>
            <Segmented<string>
              ariaLabel="Font size"
              value={String(s.fontSize)}
              onChange={(v) => onChange({ fontSize: Number(v) })}
              options={['11', '12', '14', '16'].map((v) => ({ value: v, label: v }))}
            />
          </div>
        </Section>
        <Section title="Colour">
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
                    <span key={c} className="h-3 flex-1 rounded-[2px]" style={{ background: c }} />
                  ))}
                </span>
                <span className="mt-1 block text-2xs text-fg-2">{p.name}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm">Theme</span>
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
          </div>
        </Section>
        <Section title="Axes">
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
          <Switch label="Log scale X" checked={s.xLog} onChange={(v) => onChange({ xLog: v })} />
          <Switch label="Log scale Y" checked={s.yLog} onChange={(v) => onChange({ yLog: v })} />
          <Switch label="Gridlines" checked={s.grid} onChange={(v) => onChange({ grid: v })} />
        </Section>
        <Section title="Points">
          <label className="flex items-center justify-between gap-3 text-sm">
            Size
            <input
              type="range"
              min={1.5}
              max={9}
              step={0.5}
              value={s.pointSize}
              onChange={(e) => onChange({ pointSize: Number(e.target.value) })}
              className="w-36 accent-[var(--accent)]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            Opacity
            <input
              type="range"
              min={0.2}
              max={1}
              step={0.05}
              value={s.pointOpacity}
              onChange={(e) => onChange({ pointOpacity: Number(e.target.value) })}
              className="w-36 accent-[var(--accent)]"
            />
          </label>
        </Section>
        <Section title="Layout">
          <div className="flex items-center justify-between">
            <span className="text-sm">Legend</span>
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
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm">Aspect</span>
            <Segmented<AspectRatio>
              ariaLabel="Aspect ratio"
              value={s.aspect}
              onChange={(v) => onChange({ aspect: v })}
              options={(['4:3', '3:2', '16:9', '1:1'] as AspectRatio[]).map((v) => ({
                value: v,
                label: v,
              }))}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm">Export width</span>
            <Segmented<string>
              ariaLabel="Export width"
              value={String(s.width)}
              onChange={(v) => onChange({ width: Number(v) })}
              options={['480', '640', '800', '1000'].map((v) => ({ value: v, label: v }))}
            />
          </div>
        </Section>
      </PopoverContent>
    </Popover>
  );
}
