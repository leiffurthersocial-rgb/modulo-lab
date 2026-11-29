import * as Dialog from '@radix-ui/react-dialog';
import * as DM from '@radix-ui/react-dropdown-menu';
import * as Pop from '@radix-ui/react-popover';
import * as Tip from '@radix-ui/react-tooltip';
import clsx from 'clsx';
import { Check, ChevronRight, X } from 'lucide-react';
import {
  createContext,
  forwardRef,
  useContext,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react';

const floating =
  'z-50 rounded-lg border border-line bg-bg text-fg shadow-pop animate-fade-in outline-none';

// ---------- Menu ----------
/**
 * Radix opens dropdowns on pointerdown, which on iPad means a scroll that starts on a header or
 * chip pops a menu. These wrappers keep mouse behaviour and open on a real tap (click) for touch/pen.
 */
const MenuToggle = createContext<((fn: (o: boolean) => boolean) => void) | null>(null);

export function Menu({
  open: openProp,
  onOpenChange,
  defaultOpen,
  ...p
}: ComponentPropsWithoutRef<typeof DM.Root>) {
  const [inner, setInner] = useState(defaultOpen ?? false);
  const open = openProp ?? inner;
  const set = (o: boolean) => {
    setInner(o);
    onOpenChange?.(o);
  };
  return (
    <MenuToggle.Provider value={(fn) => set(fn(open))}>
      <DM.Root open={open} onOpenChange={set} {...p} />
    </MenuToggle.Provider>
  );
}

export const MenuTrigger = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<typeof DM.Trigger>
>(function MenuTrigger({ onPointerDown, onClick, ...p }, ref) {
  const toggle = useContext(MenuToggle);
  const pointer = useRef<string>('mouse');
  return (
    <DM.Trigger
      ref={ref}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        pointer.current = e.pointerType;
        // Skip Radix's pointerdown-open for touch; we open on click instead
        if (e.pointerType !== 'mouse' && toggle) e.preventDefault();
      }}
      onClick={(e) => {
        onClick?.(e);
        if (pointer.current !== 'mouse' && toggle && e.detail > 0) toggle((o) => !o);
        pointer.current = 'mouse';
      }}
      {...p}
    />
  );
});
export const MenuSub = DM.Sub;
export const MenuRadioGroup = DM.RadioGroup;

export function MenuContent({ className, ...p }: ComponentPropsWithoutRef<typeof DM.Content>) {
  return (
    <DM.Portal>
      <DM.Content
        sideOffset={4}
        collisionPadding={8}
        className={clsx(floating, 'min-w-[180px] p-1', className)}
        {...p}
      />
    </DM.Portal>
  );
}

const itemCls =
  'relative flex h-7 touch:h-10 cursor-default select-none items-center gap-2 rounded px-2 text-sm outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-muted';

export function MenuItem({
  className,
  icon,
  shortcut,
  danger,
  children,
  ...p
}: ComponentPropsWithoutRef<typeof DM.Item> & {
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
}) {
  return (
    <DM.Item className={clsx(itemCls, danger && 'text-danger', className)} {...p}>
      {icon && <span className="flex w-4 justify-center text-fg-2">{icon}</span>}
      <span className="flex-1">{children}</span>
      {shortcut && <span className="text-2xs text-fg-3">{shortcut}</span>}
    </DM.Item>
  );
}

export function MenuRadioItem({ children, ...p }: ComponentPropsWithoutRef<typeof DM.RadioItem>) {
  return (
    <DM.RadioItem className={clsx(itemCls, 'pl-7')} {...p}>
      <DM.ItemIndicator className="absolute left-2 flex w-4 justify-center text-accent">
        <Check size={14} />
      </DM.ItemIndicator>
      {children}
    </DM.RadioItem>
  );
}

export function MenuCheckboxItem({
  children,
  ...p
}: ComponentPropsWithoutRef<typeof DM.CheckboxItem>) {
  return (
    <DM.CheckboxItem className={clsx(itemCls, 'pl-7')} {...p}>
      <DM.ItemIndicator className="absolute left-2 flex w-4 justify-center text-accent">
        <Check size={14} />
      </DM.ItemIndicator>
      {children}
    </DM.CheckboxItem>
  );
}

export function MenuSubTrigger({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <DM.SubTrigger className={clsx(itemCls, 'data-[state=open]:bg-muted')}>
      {icon && <span className="flex w-4 justify-center text-fg-2">{icon}</span>}
      <span className="flex-1">{children}</span>
      <ChevronRight size={14} className="text-fg-3" />
    </DM.SubTrigger>
  );
}

export function MenuSubContent(p: ComponentPropsWithoutRef<typeof DM.SubContent>) {
  return (
    <DM.Portal>
      <DM.SubContent sideOffset={6} className={clsx(floating, 'min-w-[160px] p-1')} {...p} />
    </DM.Portal>
  );
}

export const MenuSeparator = () => <DM.Separator className="-mx-1 my-1 h-px bg-line" />;
export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <DM.Label className="px-2 pb-1 pt-1.5 text-2xs font-medium uppercase tracking-wide text-fg-3">
    {children}
  </DM.Label>
);

// ---------- Popover ----------
export const Popover = Pop.Root;
export const PopoverTrigger = Pop.Trigger;
export const PopoverAnchor = Pop.Anchor;
export const PopoverClose = Pop.Close;

export function PopoverContent({ className, ...p }: ComponentPropsWithoutRef<typeof Pop.Content>) {
  return (
    <Pop.Portal>
      <Pop.Content
        sideOffset={6}
        collisionPadding={8}
        className={clsx(floating, 'p-3', className)}
        {...p}
      />
    </Pop.Portal>
  );
}

// ---------- Tooltip ----------
export const TooltipProvider = ({ children }: { children: ReactNode }) => (
  <Tip.Provider delayDuration={400} skipDelayDuration={150}>
    {children}
  </Tip.Provider>
);

export function Tooltip({
  content,
  children,
  side = 'bottom',
}: {
  content: ReactNode;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
}) {
  if (!content) return <>{children}</>;
  return (
    <Tip.Root>
      <Tip.Trigger asChild>{children}</Tip.Trigger>
      <Tip.Portal>
        <Tip.Content
          side={side}
          sideOffset={6}
          className="z-[60] max-w-xs rounded border border-line bg-fg px-2 py-1 text-xs text-bg animate-fade-in"
        >
          {content}
        </Tip.Content>
      </Tip.Portal>
    </Tip.Root>
  );
}

// ---------- Dialog ----------
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  width = 560,
  footer,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  width?: number;
  footer?: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/20 animate-fade-in dark:bg-black/50" />
        <Dialog.Content
          style={{ width: `min(${width}px, calc(100vw - 32px))` }}
          className={clsx(
            floating,
            'fixed left-1/2 top-[10vh] flex max-h-[80vh] -translate-x-1/2 flex-col',
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <Dialog.Title className="text-md font-semibold">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-0.5 text-sm text-fg-2">
                  {description}
                </Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close
              className="-mr-1 rounded p-1 text-fg-3 hover:bg-muted hover:text-fg"
              aria-label="Close"
            >
              <X size={16} />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-5 py-4 scrollbar-thin">{children}</div>
          {footer && (
            <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
