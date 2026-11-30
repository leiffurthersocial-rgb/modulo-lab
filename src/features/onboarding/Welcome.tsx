import { FlaskConical, Plus, Upload } from 'lucide-react';
import { useUi } from '@/store/useUi';
import { Kbd } from '@/ui/controls';
import { MOD } from '@/ui/icons';
import { LogoMark } from '@/features/shell/TopBar';

function Option({
  icon,
  title,
  body,
  onClick,
  primary,
  testId,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  onClick: () => void;
  primary?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={
        'group flex w-full items-start gap-3 rounded-lg border p-4 text-left transition-colors ' +
        (primary
          ? 'border-accent/40 bg-accent-soft/40 hover:border-accent'
          : 'border-line hover:border-line-strong hover:bg-surface')
      }
    >
      <span className={'mt-0.5 ' + (primary ? 'text-accent' : 'text-fg-2')}>{icon}</span>
      <span>
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="mt-0.5 block text-sm text-fg-2">{body}</span>
      </span>
    </button>
  );
}

export function Welcome() {
  const setExamplesOpen = useUi((s) => s.setExamplesOpen);
  const setNewStudyOpen = useUi((s) => s.setNewStudyOpen);
  const openImport = useUi((s) => s.openImport);
  return (
    <div className="flex flex-1 items-start justify-center overflow-auto px-4 pt-[12vh]">
      <div className="w-full max-w-md">
        <LogoMark size={40} />
        <h1 className="mt-4 text-xl font-semibold text-fg">Welcome to Modulo Lab</h1>
        <p className="mt-1.5 text-base text-fg-2">
          Enter data from small studies, see it charted instantly, and run the right test, all on
          your device.
        </p>
        <div className="mt-8 space-y-2">
          <Option
            primary
            testId="start-example"
            icon={<FlaskConical size={18} />}
            title="Start with an example"
            body="Strength, sprint, sleep, powerlifting or real Olympic results, from 8 to 5,000 subjects."
            onClick={() => setExamplesOpen(true)}
          />
          <Option
            testId="start-blank"
            icon={<Plus size={18} />}
            title="Create a blank study"
            body="Name it, add variables, and start typing."
            onClick={() => setNewStudyOpen(true)}
          />
          <Option
            icon={<Upload size={18} />}
            title="Import a CSV"
            body="From Excel, Sheets or any lab tool; map columns in one step."
            onClick={() => openImport()}
          />
        </div>
        <p className="mt-8 text-xs text-fg-3">
          Everything stays in this browser. Use Export → Backup to keep a copy. Press{' '}
          <Kbd>{MOD}K</Kbd> anytime.
        </p>
      </div>
    </div>
  );
}
