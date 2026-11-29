import clsx from 'clsx';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useApp } from '@/store/useApp';

export function ToastHost() {
  const toast = useApp((s) => s.toast);
  const dismiss = useApp((s) => s.dismissToast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(dismiss, toast.action ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [toast, dismiss]);
  if (!toast) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-5 z-[70] flex justify-center px-4"
      role="status"
      aria-live="polite"
    >
      <div
        key={toast.id}
        className={clsx(
          'pointer-events-auto flex items-center gap-3 rounded-lg border bg-fg py-2 pl-3.5 pr-1.5 text-sm text-bg shadow-pop animate-fade-in',
          toast.tone === 'error' ? 'border-danger' : 'border-transparent',
        )}
        data-testid="toast"
      >
        <span>{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            className="rounded px-2 py-0.5 font-medium text-accent-soft underline-offset-2 hover:underline"
            onClick={() => {
              toast.action!.run();
              dismiss();
            }}
          >
            {toast.action.label}
          </button>
        )}
        <button
          type="button"
          aria-label="Dismiss"
          onClick={dismiss}
          className="rounded p-1 opacity-60 hover:opacity-100"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
}
