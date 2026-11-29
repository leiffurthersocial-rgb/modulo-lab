import clsx from 'clsx';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Variable } from '@/model/types';

export function Select({
  label,
  value,
  onChange,
  options,
  allowNone,
  id,
}: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  options: Pick<Variable, 'id' | 'name' | 'unit'>[];
  allowNone?: string;
  id: string;
}) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <span className="text-2xs font-medium uppercase tracking-wide text-fg-3">{label}</span>
      <select
        id={id}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className="h-7 max-w-[220px] rounded border border-line bg-bg px-2 text-sm text-fg outline-none hover:border-line-strong focus:border-accent"
      >
        {allowNone !== undefined && <option value="">{allowNone}</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
            {o.unit ? ` (${o.unit})` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Card({
  title,
  test,
  children,
  className,
}: {
  title: string;
  test?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={clsx('rounded-lg border border-line bg-bg', className)}>
      <header className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-2.5">
        <h3 className="text-sm font-semibold">{title}</h3>
        {test && <span className="text-xs text-fg-3">{test}</span>}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

/** Two-column key/value list with tabular numbers. */
export function KV({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
      {rows.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-fg-2">{k}</dt>
          <dd className="text-right tnum">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Interpretation({
  children,
  tone = 'default',
}: {
  children: ReactNode;
  tone?: 'default' | 'warn';
}) {
  return (
    <p
      className={clsx(
        'border-l-2 py-0.5 pl-3 text-sm leading-relaxed',
        tone === 'warn' ? 'border-warn text-fg' : 'border-accent text-fg',
      )}
    >
      {children}
    </p>
  );
}

export function Assumption({ children }: { children: ReactNode }) {
  return <p className="text-xs leading-relaxed text-fg-3">{children}</p>;
}

/** Mounts a DOM node produced by a plotting function. */
export function PlotHost({
  make,
  deps,
  className,
}: {
  make: () => Element;
  deps: unknown[];
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    ref.current.replaceChildren(make());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return <div ref={ref} className={className} />;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-fg-3">{children}</p>;
}
