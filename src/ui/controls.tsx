import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import clsx from 'clsx';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
}

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-fg hover:opacity-90 border border-transparent',
  secondary: 'bg-bg text-fg border border-line hover:bg-muted hover:border-line-strong',
  ghost: 'text-fg-2 hover:text-fg hover:bg-muted border border-transparent',
  danger: 'bg-bg text-danger border border-line hover:bg-muted',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={clsx(
        'inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap rounded font-medium',
        'disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' ? 'h-7 text-xs touch:h-9' : 'h-8 text-sm touch:h-10',
        children
          ? size === 'sm'
            ? 'px-2.5'
            : 'px-3'
          : size === 'sm'
            ? 'w-7 touch:w-9'
            : 'w-8 touch:w-10',
        variants[variant],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
});

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={clsx(
          'h-8 touch:h-10 w-full rounded border border-line bg-bg px-2.5 text-sm text-fg placeholder:text-fg-3',
          'outline-none transition-colors hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-[var(--sel)]',
          className,
        )}
        {...rest}
      />
    );
  },
);

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={clsx(
        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-line bg-surface px-1 font-sans text-2xs text-fg-2',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-fg-2">
      {children}
    </label>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  title?: string;
  disabled?: boolean;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'sm',
  ariaLabel,
  className,
}: {
  value: T;
  options: SegmentedOption<T>[];
  onChange: (v: T) => void;
  size?: Size;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={clsx('inline-flex rounded border border-line bg-surface p-0.5', className)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const enabled = options.filter((o) => !o.disabled);
        const i = enabled.findIndex((o) => o.value === value);
        const next =
          enabled[(i + (e.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length];
        onChange(next.value);
        e.preventDefault();
        const el = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(
          `[data-value="${next.value}"]`,
        );
        el?.focus();
      }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          data-value={o.value}
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          title={o.title}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={clsx(
            'inline-flex items-center justify-center gap-1 rounded-[4px] font-medium disabled:opacity-35',
            size === 'sm'
              ? 'h-6 px-2 text-xs touch:h-8 touch:px-2.5'
              : 'h-7 px-2.5 text-sm touch:h-9',
            o.value === value
              ? 'bg-bg text-fg shadow-[0_0_0_1px_var(--border)]'
              : 'text-fg-2 hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  id?: string;
}) {
  return (
    <label className="flex cursor-pointer select-none items-center justify-between gap-3 py-1 text-sm text-fg">
      <span>{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={clsx(
          'relative h-4 w-7 shrink-0 rounded-full transition-colors',
          checked ? 'bg-accent' : 'bg-line-strong',
        )}
      >
        <span
          className={clsx(
            'absolute left-0 top-0.5 h-3 w-3 rounded-full bg-white shadow-sm transition-transform duration-150 ease-out',
            checked ? 'translate-x-3.5' : 'translate-x-0.5',
          )}
        />
      </button>
    </label>
  );
}

export function EmptyState({
  title,
  children,
  actions,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-md font-medium text-fg">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-fg-2">{children}</p>}
      {actions && <div className="mt-5 flex gap-2">{actions}</div>}
    </div>
  );
}
