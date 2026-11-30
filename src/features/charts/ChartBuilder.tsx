import clsx from 'clsx';
import { ChevronDown, Download } from 'lucide-react';
import { useState } from 'react';
import { upsertChart } from '@/model/ops';
import type { ChartSpec, ChartStyle, ChartType, ErrorBarKind, Study } from '@/model/types';
import { analysisStudy } from '@/model/trials';
import { useApp } from '@/store/useApp';
import { Button, Segmented, Switch } from '@/ui/controls';
import { TypeIcon } from '@/ui/icons';
import {
  Menu,
  MenuContent,
  MenuCheckboxItem,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/ui/overlays';
import {
  CHART_TYPES,
  defaultSeries,
  invalidReason,
  isValidType,
  rebind,
  varById,
} from './chartData';
import { downloadChart, type ExportBackground } from './export';
import { StylePanel } from './StylePanel';

function Chip({
  label,
  value,
  children,
  testId,
}: {
  label: string;
  value: React.ReactNode;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          data-testid={testId}
          className="inline-flex h-7 touch:h-9 max-w-[220px] items-center gap-1.5 rounded border border-line bg-bg pl-2 pr-1.5 text-sm hover:border-line-strong data-[state=open]:border-accent"
        >
          <span className="text-2xs font-medium uppercase tracking-wide text-fg-3">{label}</span>
          <span className="truncate text-fg">{value}</span>
          <ChevronDown size={12} className="shrink-0 text-fg-3" />
        </button>
      </MenuTrigger>
      <MenuContent align="start" className="max-h-80 overflow-auto">
        {children}
      </MenuContent>
    </Menu>
  );
}

function VarChip({
  study,
  label,
  value,
  allowNone,
  onlyCategory,
  onChange,
  testId,
}: {
  study: Study;
  label: string;
  value: string | null;
  allowNone?: boolean;
  onlyCategory?: boolean;
  onChange: (id: string | null) => void;
  testId?: string;
}) {
  const v = varById(study, value);
  const vars = study.variables.filter((x) =>
    onlyCategory ? x.type === 'category' || x.type === 'text' : true,
  );
  return (
    <Chip
      label={label}
      testId={testId}
      value={v ? v.name : <span className="text-fg-3">None</span>}
    >
      <MenuRadioGroup
        value={value ?? '__none'}
        onValueChange={(id) => onChange(id === '__none' ? null : id)}
      >
        {allowNone && <MenuRadioItem value="__none">None</MenuRadioItem>}
        {vars.map((x) => (
          <MenuRadioItem key={x.id} value={x.id}>
            <span className="flex w-full items-center gap-2">
              <span className="text-fg-3">
                <TypeIcon type={x.type} size={12} />
              </span>
              <span className="flex-1 truncate">{x.name}</span>
              {x.unit && <span className="text-2xs text-fg-3">{x.unit}</span>}
            </span>
          </MenuRadioItem>
        ))}
        {!vars.length && <MenuLabel>No {onlyCategory ? 'category ' : ''}variables yet</MenuLabel>}
      </MenuRadioGroup>
    </Chip>
  );
}

export function ExportMenu({
  study,
  spec,
  compact,
}: {
  study: Study;
  spec: ChartSpec;
  compact?: boolean;
}) {
  const [bg, setBg] = useState<ExportBackground>('white');
  const [busy, setBusy] = useState(false);
  const showToast = useApp((s) => s.showToast);
  const run = (format: 'png' | 'svg', scale?: number) => {
    setBusy(true);
    downloadChart(study, spec, format, { scale, background: bg })
      .catch((e) =>
        showToast({ message: e instanceof Error ? e.message : 'Export failed', tone: 'error' }),
      )
      .finally(() => setBusy(false));
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant={compact ? 'ghost' : 'secondary'}
          icon={<Download size={13} />}
          disabled={busy}
          aria-label="Export chart"
        >
          {compact ? undefined : 'Export'}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 space-y-3">
        <div>
          <div className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-fg-3">
            Background
          </div>
          <Segmented<ExportBackground>
            ariaLabel="Export background"
            value={bg}
            onChange={setBg}
            className="w-full [&>button]:flex-1"
            options={[
              { value: 'white', label: 'White' },
              { value: 'transparent', label: 'Transparent' },
              { value: 'theme', label: 'As shown' },
            ]}
          />
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[1, 2, 4].map((s) => (
            <Button
              key={s}
              size="sm"
              variant={s === 2 ? 'primary' : 'secondary'}
              onClick={() => run('png', s)}
              data-testid={`export-png-${s}x`}
            >
              PNG {s}×
            </Button>
          ))}
          <Button size="sm" onClick={() => run('svg')} data-testid="export-svg">
            SVG
          </Button>
        </div>
        <p className="text-2xs text-fg-3">
          Exactly as previewed, {spec.style.width}px wide. Inter is embedded in the SVG.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/** Multi-select of numeric variables used as ordered time points (study column order). */
function SeriesChip({
  study,
  value,
  onChange,
}: {
  study: Study;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const nums = study.variables.filter((v) => v.type === 'number');
  const chosen = nums.filter((v) => value.includes(v.id));
  const label =
    chosen.length === 0
      ? 'None'
      : chosen.length <= 2
        ? chosen.map((v) => v.name).join(', ')
        : `${chosen[0].name} → ${chosen[chosen.length - 1].name} (${chosen.length})`;
  return (
    <Chip label="Times" value={label} testId="chip-series">
      <MenuLabel>Same measurement at each time, in column order</MenuLabel>
      {nums.map((v) => (
        <MenuCheckboxItem
          key={v.id}
          checked={value.includes(v.id)}
          onSelect={(e) => e.preventDefault()}
          onCheckedChange={(on) =>
            onChange(
              nums.filter((x) => (x.id === v.id ? on : value.includes(x.id))).map((x) => x.id),
            )
          }
        >
          {v.name}
          {v.unit && <span className="ml-auto pl-3 text-2xs text-fg-3">{v.unit}</span>}
        </MenuCheckboxItem>
      ))}
    </Chip>
  );
}

export function ChartBuilder({
  study,
  spec,
  compact,
}: {
  study: Study;
  spec: ChartSpec;
  compact?: boolean;
}) {
  const commit = useApp((s) => s.commit);
  const save = (next: ChartSpec) => commit((s) => upsertChart(s, next));
  const setStyle = (patch: Partial<ChartStyle>) =>
    save({ ...spec, style: { ...spec.style, ...patch } });
  // X / Y / Group pick from the data as analysed (each trial or per person); time points use stored columns
  const astudy = analysisStudy(study);
  const xType = varById(astudy, spec.x)?.type ?? null;
  const yType = varById(astudy, spec.y)?.type ?? null;
  const typeLabel = CHART_TYPES.find((t) => t.id === spec.type)?.label;

  return (
    <div
      className={clsx('flex flex-wrap items-center gap-1.5', compact && 'gap-1')}
      data-testid="chart-builder"
    >
      {spec.type === 'trajectory' ? (
        <SeriesChip
          study={study}
          value={spec.series ?? []}
          onChange={(series) => save({ ...spec, series })}
        />
      ) : (
        <>
          <VarChip
            study={astudy}
            label="X"
            testId="chip-x"
            value={spec.x}
            allowNone
            onChange={(id) => save(rebind(astudy, spec, { x: id }))}
          />
          <VarChip
            study={astudy}
            label="Y"
            testId="chip-y"
            value={spec.y}
            allowNone
            onChange={(id) => save(rebind(astudy, spec, { y: id }))}
          />
        </>
      )}
      <VarChip
        study={astudy}
        label="Group"
        testId="chip-group"
        value={spec.group}
        allowNone
        onlyCategory
        onChange={(id) => save(rebind(astudy, spec, { group: id }))}
      />
      <Chip label="Type" value={typeLabel} testId="chip-type">
        <MenuRadioGroup
          value={spec.type}
          onValueChange={(t) =>
            save({
              ...spec,
              type: t as ChartType,
              // first switch to a trajectory: pick time points automatically
              series:
                t === 'trajectory' && !spec.series?.length ? defaultSeries(study) : spec.series,
            })
          }
        >
          {CHART_TYPES.map((t) => {
            const ok = isValidType(t.id, xType, yType);
            return (
              <MenuRadioItem
                key={t.id}
                value={t.id}
                disabled={!ok}
                title={ok ? undefined : invalidReason(t.id)}
              >
                <span className="flex w-full items-center justify-between gap-4">
                  {t.label}
                  {!ok && (
                    <span className="text-2xs text-fg-3">{invalidReason(t.id).split(' (')[0]}</span>
                  )}
                </span>
              </MenuRadioItem>
            );
          })}
        </MenuRadioGroup>
      </Chip>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex h-7 touch:h-9 items-center gap-1 rounded px-2 text-sm text-fg-2 hover:bg-muted hover:text-fg"
          >
            Options <ChevronDown size={12} className="text-fg-3" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 space-y-1">
          <Switch
            label="Stats overlay (r, R², p, n)"
            checked={spec.showStats}
            onChange={(v) => save({ ...spec, showStats: v })}
          />
          {spec.type === 'scatter' && (
            <>
              <Switch
                label="Regression line"
                checked={spec.regression}
                onChange={(v) => save({ ...spec, regression: v })}
              />
              <Switch
                label="95% confidence band"
                checked={spec.ci}
                onChange={(v) => save({ ...spec, ci: v })}
              />
            </>
          )}
          {spec.type === 'trajectory' && (
            <Switch
              label="Show individual subjects"
              checked={spec.showPoints}
              onChange={(v) => save({ ...spec, showPoints: v })}
            />
          )}
          {(spec.type === 'box' || spec.type === 'bar' || spec.type === 'violin') && (
            <Switch
              label="Show individual points"
              checked={spec.showPoints}
              onChange={(v) => save({ ...spec, showPoints: v })}
            />
          )}
          {((spec.type === 'bar' && spec.y) || spec.type === 'trajectory') && (
            <div className="flex items-center justify-between pt-1 text-sm">
              Error bars
              <Segmented<ErrorBarKind>
                ariaLabel="Error bars"
                value={spec.errorBar}
                onChange={(v) => save({ ...spec, errorBar: v })}
                options={[
                  { value: 'sd', label: 'SD' },
                  { value: 'sem', label: 'SEM' },
                  { value: 'ci95', label: '95% CI' },
                ]}
              />
            </div>
          )}
          {spec.type === 'histogram' && (
            <div className="flex items-center justify-between pt-1 text-sm">
              Bins
              <Segmented<string>
                ariaLabel="Bins"
                value={String(spec.bins ?? 'auto')}
                onChange={(v) => save({ ...spec, bins: v === 'auto' ? null : Number(v) })}
                options={['auto', '5', '10', '20'].map((v) => ({
                  value: v,
                  label: v === 'auto' ? 'Auto' : v,
                }))}
              />
            </div>
          )}
        </PopoverContent>
      </Popover>
      <div className="ml-auto flex items-center gap-1.5">
        {!compact && <StylePanel spec={spec} onChange={setStyle} />}
        <ExportMenu study={study} spec={spec} compact={compact} />
      </div>
    </div>
  );
}

export function ChartMenuItems({
  onDuplicate,
  onDelete,
}: {
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <>
      <MenuItem onSelect={onDuplicate}>Duplicate</MenuItem>
      <MenuSeparator />
      <MenuItem danger onSelect={onDelete}>
        Delete chart
      </MenuItem>
    </>
  );
}
