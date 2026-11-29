import { useUi } from '@/store/useUi';
import { Kbd } from '@/ui/controls';
import { ALT, isMac, MOD } from '@/ui/icons';
import { Modal } from '@/ui/overlays';

const SHIFT = '⇧';

const GROUPS: { title: string; items: [string[], string][] }[] = [
  {
    title: 'Anywhere',
    items: [
      [[MOD, 'K'], 'Command palette (studies, actions, export…)'],
      [[ALT, '1 / 2 / 3'], 'Data / Charts / Stats'],
      [[MOD, 'Z'], 'Undo'],
      [[MOD, SHIFT, 'Z'], 'Redo'],
      [[MOD, '/'], 'This list'],
      [[MOD, '.'], 'Escape (iPad keyboards without an Esc key)'],
    ],
  },
  {
    title: 'Grid: moving around',
    items: [
      [['↑ ↓ ← →'], 'Move'],
      [[SHIFT, '↑ ↓ ← →'], 'Extend selection'],
      [[MOD, '↑ ↓ ← →'], 'Jump to first / last row or column'],
      [['Tab', `${SHIFT} Tab`], 'Next / previous cell'],
      [[MOD, 'A'], 'Select all'],
    ],
  },
  {
    title: 'Grid: entering data',
    items: [
      [['Type'], 'Overwrite the selected cell'],
      [['Return'], 'Edit cell · while editing: save and go down'],
      [['Tab … Return'], 'Fill a row, then jump to the start of the next one'],
      [[`${MOD} .`, 'Esc'], 'Cancel edit'],
      [['Delete'], 'Clear selected cells'],
      [[MOD, 'C / X / V'], 'Copy, cut, paste blocks (from Excel / Sheets / Numbers)'],
      [[MOD, 'D'], 'Duplicate selected subjects'],
      [[MOD, SHIFT, 'Delete'], 'Delete selected subjects'],
    ],
  },
  {
    title: 'Touch',
    items: [
      [['Tap'], 'Select a cell'],
      [['Tap again'], 'Edit it (the on-screen keyboard opens)'],
      [[`${SHIFT} + tap`], 'Extend selection (with a keyboard attached)'],
      [['Tap row number'], 'Select the whole subject'],
    ],
  },
];

export function ShortcutsDialog() {
  const open = useUi((s) => s.shortcutsOpen);
  const setOpen = useUi((s) => s.setShortcutsOpen);
  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title="Keyboard shortcuts"
      description={
        isMac ? 'Works with the iPad Magic Keyboard and any Bluetooth keyboard.' : undefined
      }
      width={640}
    >
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {GROUPS.map((g) => (
          <section key={g.title}>
            <h3 className="mb-2 text-2xs font-medium uppercase tracking-wide text-fg-3">
              {g.title}
            </h3>
            <dl className="space-y-1.5">
              {g.items.map(([keys, label]) => (
                <div key={label} className="flex items-start justify-between gap-4 text-sm">
                  <dt className="text-fg-2">{label}</dt>
                  <dd className="flex shrink-0 gap-1">
                    {keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
