import { useMemo, useRef } from 'react';
import { FUNCTIONS, previewFormula } from '@/model/formula';
import type { Study, VariableType } from '@/model/types';
import { displayValue } from '@/model/values';
import { Label, Segmented } from '@/ui/controls';

const QUICK_FNS = ['mean', 'sum', 'round', 'if', 'coalesce', 'zscore', 'days'];

/** Formula input with clickable variable chips, function hints and a live preview. */
export function FormulaField({
  study,
  value,
  onChange,
  resultType,
  onResultType,
  excludeId,
  autoFocus,
}: {
  study: Study;
  value: string;
  onChange: (v: string) => void;
  resultType: VariableType;
  onResultType: (t: VariableType) => void;
  /** The variable being edited (can't reference itself). */
  excludeId?: string;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const vars = study.variables.filter((v) => v.id !== excludeId);
  const preview = useMemo(
    () => (value.trim() ? previewFormula(study, value, resultType) : null),
    [study, value, resultType],
  );

  const insert = (text: string) => {
    const el = ref.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + text + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el?.focus();
      const caret = start + text.length - (text.endsWith('()') ? 1 : 0);
      el?.setSelectionRange(caret, caret);
    });
  };

  return (
    <div className="space-y-2">
      <div>
        <Label htmlFor="formula-input">Formula</Label>
        <input
          ref={ref}
          id="formula-input"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="[Squat] + [Bench] + [Deadlift]"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          className="h-8 w-full rounded border border-line bg-bg px-2.5 font-mono text-xs text-fg outline-none placeholder:text-fg-3 hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-[var(--sel)] touch:h-10"
        />
      </div>
      <div
        className="flex max-h-20 flex-wrap gap-1 overflow-auto scrollbar-thin"
        aria-label="Insert variable"
      >
        {vars.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => insert(`[${v.name}]`)}
            className="h-6 rounded border border-line px-1.5 text-2xs text-fg-2 hover:border-accent hover:text-fg touch:h-8"
            title={`Insert [${v.name}]`}
          >
            {v.name}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1" aria-label="Insert function">
        {QUICK_FNS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => insert(`${f}()`)}
            title={FUNCTIONS[f].doc}
            className="h-6 rounded bg-muted px-1.5 font-mono text-2xs text-fg-2 hover:text-fg touch:h-8"
          >
            {f}()
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-fg-2">Result</span>
        <Segmented<VariableType>
          ariaLabel="Result type"
          value={resultType === 'category' ? 'category' : 'number'}
          onChange={onResultType}
          options={[
            { value: 'number', label: 'Number' },
            { value: 'category', label: 'Category' },
          ]}
        />
      </div>
      <div
        className="min-h-[36px] rounded border border-line bg-surface px-2 py-1.5 text-2xs"
        aria-live="polite"
      >
        {!preview ? (
          <span className="text-fg-3">
            Use [Variable] names, + − × ÷ ^, comparisons and functions. Missing inputs give missing
            results (mean/sum skip them).
          </span>
        ) : preview.error ? (
          <span className="text-danger" data-testid="formula-error">
            {preview.error}
          </span>
        ) : (
          <span
            className="flex flex-wrap gap-x-3 gap-y-0.5 text-fg-2 tnum"
            data-testid="formula-preview"
          >
            {preview.samples.map((s) => (
              <span key={s.label}>
                <span className="text-fg-3">{s.label}</span> {displayValue(s.value) || '—'}
              </span>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
