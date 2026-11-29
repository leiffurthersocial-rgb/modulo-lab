import clsx from 'clsx';
import { FileUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  buildImport,
  defaultCsvOptions,
  inferMapping,
  parseCsvText,
  type ColumnMapping,
  type CsvOptions,
  type Delimiter,
  type LongSpec,
  guessLong,
  pivotLong,
  type ImportMapping,
} from '@/io/csv';
import type { VariableType } from '@/model/types';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Button, Input, Segmented, Switch } from '@/ui/controls';
import { TYPE_LABEL } from '@/ui/icons';
import { Modal } from '@/ui/overlays';

const DELIMS: { value: CsvOptions['delimiter']; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: ',', label: ',' },
  { value: ';', label: ';' },
  { value: '\t', label: 'Tab' },
  { value: '|', label: '|' },
];
const delimName = (d: Delimiter) =>
  d === '\t' ? 'tab' : d === ',' ? 'comma' : d === ';' ? 'semicolon' : 'pipe';

export default function ImportDialog() {
  const file = useUi((s) => s.importFile);
  const close = useUi((s) => s.closeImport);
  const study = useApp((s) => s.study);
  const [text, setText] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [paste, setPaste] = useState('');
  const [opts, setOpts] = useState<CsvOptions>(defaultCsvOptions);
  const [target, setTarget] = useState<'new' | 'append'>('new');
  const [studyName, setStudyName] = useState('');
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const loadFile = async (f: File) => {
    setFileName(f.name);
    setStudyName(f.name.replace(/\.(csv|tsv|txt)$/i, ''));
    setText(await f.text());
  };
  useEffect(() => {
    if (file) void loadFile(file);
  }, [file]);

  const raw = useMemo(() => (text === null ? null : parseCsvText(text, opts)), [text, opts]);
  // Long format (one row per measurement) is pivoted to one row per subject before mapping
  const [layout, setLayout] = useState<'wide' | 'long'>('wide');
  const [longSpec, setLongSpec] = useState<LongSpec | null>(null);
  useEffect(() => {
    if (!raw) return;
    const g = guessLong(raw);
    setLongSpec(g ?? { subject: 0, time: Math.min(1, raw.headers.length - 1), values: [] });
    setLayout(g ? 'long' : 'wide');
  }, [raw]);
  const pivot = useMemo(
    () =>
      raw && layout === 'long' && longSpec && longSpec.values.length
        ? pivotLong(raw, longSpec)
        : null,
    [raw, layout, longSpec],
  );
  const parsed = pivot ? pivot.parsed : raw;
  // Re-infer mapping whenever the parse shape or target changes
  useEffect(() => {
    if (parsed) setMapping(inferMapping(parsed, target === 'append' ? study : null));
  }, [parsed, target, study]);

  const setCol = (i: number, patch: Partial<ColumnMapping>) =>
    setMapping(
      (m) => m && { ...m, columns: m.columns.map((c) => (c.index === i ? { ...c, ...patch } : c)) },
    );

  const doImport = async () => {
    if (!parsed || !mapping) return;
    const app = useApp.getState();
    if (target === 'append' && study) {
      const sum = buildImport(parsed, mapping, { kind: 'append', study });
      app.commit(() => sum.study);
      app.bumpView();
      close();
      app.showToast({
        message: `Added ${sum.subjectsAdded} subjects · ${sum.variablesMatched} matched, ${sum.variablesCreated} new variables${sum.invalidCells ? ` · ${sum.invalidCells} invalid cells flagged` : ''}`,
        action: { label: 'Undo', run: () => useApp.getState().undo() },
      });
    } else {
      const sum = buildImport(parsed, mapping, {
        kind: 'new',
        name: studyName.trim() || 'Imported study',
      });
      await app.addStudy(sum.study);
      app.setTab('data');
      close();
      app.showToast({
        message: `Imported ${sum.subjectsAdded} subjects · ${sum.variablesCreated} variables · ${sum.emptyCells} empty cells${sum.invalidCells ? ` · ${sum.invalidCells} invalid` : ''}`,
        action: { label: 'Undo', run: () => void useApp.getState().deleteStudy(sum.study.id) },
      });
    }
  };

  const included =
    mapping?.columns.filter((c) => c.include && c.index !== mapping.subjectIndex).length ?? 0;

  return (
    <Modal
      open
      onOpenChange={(o) => !o && close()}
      title="Import CSV"
      description={
        parsed
          ? `${fileName || 'Pasted data'} · ${parsed.rows.length} rows · ${parsed.headers.length} columns · ${delimName(parsed.delimiter)}-separated${parsed.decimalComma ? ' · decimal comma' : ''}`
          : 'Drop a file, choose one, or paste data from a spreadsheet.'
      }
      width={parsed ? 920 : 560}
      footer={
        parsed && mapping ? (
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setText(null);
                setMapping(null);
              }}
            >
              Back
            </Button>
            <Button
              variant="primary"
              onClick={() => void doImport()}
              disabled={!parsed.rows.length || (!included && mapping.subjectIndex === null)}
              data-testid="import-confirm"
            >
              Import {parsed.rows.length} subjects
            </Button>
          </>
        ) : undefined
      }
    >
      {!parsed ? (
        <div className="space-y-4">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void loadFile(f);
            }}
            className={clsx(
              'flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors',
              dragOver ? 'border-accent bg-accent-soft/40' : 'border-line-strong hover:bg-surface',
            )}
          >
            <FileUp size={20} className="text-fg-3" />
            <span className="mt-2 text-sm font-medium">Drop a CSV here or click to choose</span>
            <span className="mt-0.5 text-xs text-fg-3">
              Comma, semicolon or tab separated · decimal commas OK
            </span>
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/plain"
              className="sr-only"
              data-testid="import-file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void loadFile(f);
              }}
            />
          </label>
          <div>
            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder="…or paste rows copied from Excel / Sheets (first row = headers)"
              className="h-28 w-full resize-none rounded border border-line bg-bg p-2.5 font-mono text-xs text-fg outline-none placeholder:font-sans placeholder:text-fg-3 focus:border-accent"
            />
            <div className="mt-2 flex justify-end">
              <Button
                size="sm"
                disabled={!paste.trim()}
                onClick={() => {
                  setFileName('');
                  setStudyName('Pasted data');
                  setText(paste);
                }}
              >
                Use pasted data
              </Button>
            </div>
          </div>
        </div>
      ) : (
        mapping && (
          <div className="space-y-5">
            {/* Parser + target */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-xs text-fg-2">Delimiter</span>
                <Segmented
                  ariaLabel="Delimiter"
                  value={opts.delimiter}
                  onChange={(d) => setOpts({ ...opts, delimiter: d })}
                  options={DELIMS}
                />
              </div>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-xs text-fg-2">Decimal</span>
                <Segmented<string>
                  ariaLabel="Decimal separator"
                  value={String(opts.decimalComma)}
                  onChange={(v) =>
                    setOpts({ ...opts, decimalComma: v === 'auto' ? 'auto' : v === 'true' })
                  }
                  options={[
                    { value: 'auto', label: 'Auto' },
                    { value: 'false', label: '1.5' },
                    { value: 'true', label: '1,5' },
                  ]}
                />
              </div>
              <div className="w-44">
                <Switch
                  label={<span className="text-xs text-fg-2">First row is header</span>}
                  checked={opts.header}
                  onChange={(v) => setOpts({ ...opts, header: v })}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5">
              <Segmented<'new' | 'append'>
                ariaLabel="Import target"
                value={target}
                onChange={setTarget}
                options={[
                  { value: 'new', label: 'New study' },
                  {
                    value: 'append',
                    label: study ? `Append to “${study.name}”` : 'Append',
                    disabled: !study,
                  },
                ]}
              />
              {target === 'new' ? (
                <Input
                  aria-label="New study name"
                  className="h-7 max-w-xs"
                  value={studyName}
                  onChange={(e) => setStudyName(e.target.value)}
                  placeholder="Study name"
                />
              ) : (
                <span className="text-xs text-fg-2">
                  Columns are matched to existing variables by name; others become new variables.
                </span>
              )}
            </div>
            <div className="space-y-2 rounded-lg border border-line px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-fg-2">Layout</span>
                <Segmented<'wide' | 'long'>
                  ariaLabel="Data layout"
                  value={layout}
                  onChange={setLayout}
                  options={[
                    { value: 'wide', label: 'One row per subject' },
                    { value: 'long', label: 'One row per measurement' },
                  ]}
                />
                {pivot && (
                  <span className="text-xs text-fg-2" data-testid="pivot-summary">
                    → {pivot.parsed.rows.length} subjects × {pivot.times.length} time points
                    {pivot.duplicates ? ` · ${pivot.duplicates} duplicate rows ignored` : ''}
                  </span>
                )}
              </div>
              {layout === 'long' && raw && longSpec && (
                <div className="flex flex-wrap items-start gap-x-5 gap-y-2 text-sm">
                  {(['subject', 'time'] as const).map((k) => (
                    <label key={k} className="flex items-center gap-2">
                      <span className="text-xs text-fg-2">
                        {k === 'subject' ? 'Subject ID' : 'Time / visit'}
                      </span>
                      <select
                        aria-label={k === 'subject' ? 'Subject column' : 'Time column'}
                        value={longSpec[k]}
                        onChange={(e) =>
                          setLongSpec({
                            ...longSpec,
                            [k]: Number(e.target.value),
                            values: longSpec.values.filter((v) => v !== Number(e.target.value)),
                          })
                        }
                        className="h-7 rounded border border-line bg-bg px-1.5 text-sm touch:h-9"
                      >
                        {raw.headers.map((h, i) => (
                          <option key={i} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-fg-2">Measured values</span>
                    {raw.headers.map((h, i) =>
                      i === longSpec.subject || i === longSpec.time ? null : (
                        <button
                          key={i}
                          type="button"
                          aria-pressed={longSpec.values.includes(i)}
                          onClick={() =>
                            setLongSpec({
                              ...longSpec,
                              values: longSpec.values.includes(i)
                                ? longSpec.values.filter((v) => v !== i)
                                : [...longSpec.values, i].sort((a, b) => a - b),
                            })
                          }
                          className={
                            'h-6 rounded border px-2 text-xs touch:h-8 ' +
                            (longSpec.values.includes(i)
                              ? 'border-accent bg-accent-soft/50 text-fg'
                              : 'border-line text-fg-2')
                          }
                        >
                          {h}
                        </button>
                      ),
                    )}
                  </div>
                  {!longSpec.values.length && (
                    <p className="w-full text-xs text-warn">
                      Pick at least one measured value column.
                    </p>
                  )}
                </div>
              )}
            </div>
            {parsed.errors.length > 0 && (
              <p className="text-xs text-warn">{parsed.errors.join(' · ')}</p>
            )}

            {/* Mapping */}
            <div className="-mx-5 overflow-x-auto px-5 scrollbar-thin">
              <table className="w-full min-w-[760px] text-sm" data-testid="import-mapping">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-fg-2">
                    <th className="w-8 py-2 font-medium" title="Include">
                      ✓
                    </th>
                    <th className="py-2 font-medium">CSV column</th>
                    <th className="py-2 font-medium">Sample</th>
                    <th
                      className="w-16 py-2 text-center font-medium"
                      title="Use as subject name / ID"
                    >
                      Subject
                    </th>
                    <th className="py-2 font-medium">Variable name</th>
                    <th className="py-2 font-medium">Type</th>
                    <th className="w-24 py-2 font-medium">Unit</th>
                  </tr>
                </thead>
                <tbody>
                  {mapping.columns.map((c) => {
                    const isSubject = mapping.subjectIndex === c.index;
                    const samples = parsed.rows
                      .slice(0, 3)
                      .map((r) => r[c.index])
                      .filter(Boolean);
                    const existing =
                      target === 'append' && c.targetId
                        ? study?.variables.find((v) => v.id === c.targetId)
                        : null;
                    const off = !c.include && !isSubject;
                    return (
                      <tr
                        key={c.index}
                        className={clsx('border-b border-line last:border-0', off && 'opacity-45')}
                      >
                        <td className="py-1.5">
                          <input
                            type="checkbox"
                            aria-label={`Include ${c.header}`}
                            checked={c.include || isSubject}
                            disabled={isSubject}
                            onChange={(e) => setCol(c.index, { include: e.target.checked })}
                            className="accent-[var(--accent)]"
                          />
                        </td>
                        <td
                          className="max-w-[160px] truncate py-1.5 pr-3 font-medium"
                          title={c.header}
                        >
                          {c.header}
                        </td>
                        <td
                          className="max-w-[180px] truncate py-1.5 pr-3 font-mono text-xs text-fg-2"
                          title={samples.join(', ')}
                        >
                          {samples.join(' · ') || <span className="text-fg-3">empty</span>}
                        </td>
                        <td className="py-1.5 text-center">
                          <input
                            type="radio"
                            name="subject-col"
                            aria-label={`Use ${c.header} as subject ID`}
                            checked={isSubject}
                            onChange={() => setMapping({ ...mapping, subjectIndex: c.index })}
                            onClick={() =>
                              isSubject && setMapping({ ...mapping, subjectIndex: null })
                            }
                            className="accent-[var(--accent)]"
                          />
                        </td>
                        <td className="py-1.5 pr-2">
                          {isSubject ? (
                            <span className="text-xs text-fg-3">Subject ID column</span>
                          ) : existing ? (
                            <span className="text-xs text-fg-2">
                              → existing{' '}
                              <span className="font-medium text-fg">{existing.name}</span>
                            </span>
                          ) : (
                            <Input
                              aria-label={`Name for ${c.header}`}
                              className="h-7"
                              value={c.name}
                              onChange={(e) => setCol(c.index, { name: e.target.value })}
                              disabled={off}
                            />
                          )}
                        </td>
                        <td className="py-1.5 pr-2">
                          {!isSubject && (
                            <select
                              aria-label={`Type for ${c.header}`}
                              value={c.type}
                              disabled={off || !!existing}
                              onChange={(e) =>
                                setCol(c.index, { type: e.target.value as VariableType })
                              }
                              className={clsx(
                                'h-7 rounded border bg-bg px-1.5 text-sm outline-none focus:border-accent',
                                c.confidence === 'medium' && !existing
                                  ? 'border-warn/60'
                                  : 'border-line',
                              )}
                              title={
                                c.confidence === 'medium'
                                  ? 'Detected with medium confidence: please check'
                                  : 'Detected'
                              }
                            >
                              {(['number', 'category', 'text', 'date'] as VariableType[]).map(
                                (t) => (
                                  <option key={t} value={t}>
                                    {TYPE_LABEL[t]}
                                  </option>
                                ),
                              )}
                            </select>
                          )}
                        </td>
                        <td className="py-1.5">
                          {!isSubject && c.type === 'number' && !existing && (
                            <Input
                              aria-label={`Unit for ${c.header}`}
                              className="h-7"
                              value={c.unit}
                              onChange={(e) => setCol(c.index, { unit: e.target.value })}
                              placeholder="—"
                              disabled={off}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-fg-3">
              {mapping.subjectIndex === null
                ? 'No subject column selected: IDs will be generated (S01, S02, …). '
                : ''}
              Empty cells and NA / n/a / – are imported as missing. Values that don’t fit a column’s
              type are kept and flagged.
            </p>
          </div>
        )
      )}
    </Modal>
  );
}
