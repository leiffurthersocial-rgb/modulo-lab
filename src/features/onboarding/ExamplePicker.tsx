import clsx from 'clsx';
import { Check, Database, FlaskConical, Shuffle } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { SAMPLES, defaultOptions, type SampleInfo, type SampleOptions } from '@/model/samples';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Button, Input, Label, Segmented, Switch } from '@/ui/controls';
import { Modal } from '@/ui/overlays';

const sizeLabel = (n: number) =>
  n <= 10 ? 'Tiny' : n <= 40 ? 'Small' : n <= 150 ? 'Medium' : n <= 1000 ? 'Large' : 'Very large';

function KindBadge({ kind }: { kind: SampleInfo['kind'] }) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-2xs font-medium',
        kind === 'real' ? 'bg-ok/15 text-ok' : 'bg-muted text-fg-2',
      )}
      title={
        kind === 'real'
          ? 'Published results (official records)'
          : 'Generated from realistic distributions; not real people'
      }
    >
      {kind === 'real' ? <Database size={10} /> : <FlaskConical size={10} />}
      {kind === 'real' ? 'Real data' : 'Simulated'}
    </span>
  );
}

function Card({
  s,
  selected,
  onSelect,
  onQuickCreate,
}: {
  s: SampleInfo;
  selected: boolean;
  onSelect: () => void;
  onQuickCreate: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      onDoubleClick={onQuickCreate}
      aria-pressed={selected}
      data-testid={`example-${s.id}`}
      className={clsx(
        'relative flex h-full flex-col rounded-lg border p-3.5 text-left transition-colors',
        selected
          ? 'border-accent bg-accent-soft/40 ring-2 ring-[var(--sel)]'
          : 'border-line hover:border-line-strong hover:bg-surface',
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-fg">{s.name}</span>
        {selected ? (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-fg">
            <Check size={12} />
          </span>
        ) : (
          <KindBadge kind={s.kind} />
        )}
      </span>
      <span className="mt-1 text-xs leading-relaxed text-fg-2">{s.description}</span>
      <span className="mt-auto pt-2.5">
        <span className="block text-2xs text-fg-3 tnum">
          {sizeLabel(s.subjects)} · {s.subjects} × {s.variables}
          {s.sizes ? ` · up to ${s.sizes[s.sizes.length - 1].toLocaleString()}` : ''}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-1">
          {s.goodFor.map((g) => (
            <span key={g} className="rounded border border-line px-1.5 py-0.5 text-2xs text-fg-2">
              {g}
            </span>
          ))}
        </span>
      </span>
    </button>
  );
}

function OptionsPanel({
  s,
  opts,
  setOpts,
  name,
  setName,
}: {
  s: SampleInfo;
  opts: SampleOptions;
  setOpts: (o: SampleOptions) => void;
  name: string;
  setName: (n: string) => void;
}) {
  const random = opts.seed !== s.defaultSeed;
  return (
    <div className="space-y-4" data-testid="example-options">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{s.name}</h3>
        <KindBadge kind={s.kind} />
      </div>
      <div>
        <Label htmlFor="example-name">Study name</Label>
        <Input id="example-name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>

      <div>
        <div className="mb-1.5 text-xs font-medium text-fg-2">Subjects</div>
        {s.sizes ? (
          <Segmented<string>
            ariaLabel="Number of subjects"
            value={String(opts.n)}
            onChange={(v) => setOpts({ ...opts, n: Number(v) })}
            className="w-full [&>button]:flex-1"
            options={s.sizes.map((n) => ({ value: String(n), label: n.toLocaleString() }))}
          />
        ) : (
          <p className="text-sm text-fg-2">
            {s.subjects} (fixed{s.kind === 'real' ? ': real records' : ': hand-made example'})
          </p>
        )}
        {opts.n >= 1000 && (
          <p className="mt-1.5 text-2xs text-fg-3">
            Large: good for testing speed and stats at scale.
          </p>
        )}
      </div>

      <div>
        <Switch
          id="example-missing"
          label="Include missing values"
          checked={opts.missing}
          onChange={(missing) => setOpts({ ...opts, missing })}
        />
        <p className="mt-0.5 text-2xs leading-relaxed text-fg-3">
          {s.missingNote}
          {opts.missing ? '' : ' Off: every value is filled in.'}
        </p>
      </div>

      {s.kind === 'simulated' && s.sizes && (
        <div>
          <div className="mb-1.5 text-xs font-medium text-fg-2">Data</div>
          <div className="flex items-center gap-2">
            <Segmented<'standard' | 'random'>
              ariaLabel="Data variation"
              value={random ? 'random' : 'standard'}
              onChange={(v) =>
                setOpts({
                  ...opts,
                  seed: v === 'standard' ? s.defaultSeed : Math.floor(Math.random() * 1e9),
                })
              }
              options={[
                { value: 'standard', label: 'Standard', title: 'Same data every time' },
                { value: 'random', label: 'Random sample', title: 'A new random draw' },
              ]}
            />
            {random && (
              <Button
                size="sm"
                variant="ghost"
                aria-label="Draw another random sample"
                title="Draw another random sample"
                icon={<Shuffle size={13} />}
                onClick={() => setOpts({ ...opts, seed: Math.floor(Math.random() * 1e9) })}
              />
            )}
          </div>
          <p className="mt-1 text-2xs text-fg-3">
            {random
              ? `Seed ${opts.seed}: same population, a different sample of people.`
              : 'Everyone gets identical data, handy for teaching or comparing.'}
          </p>
        </div>
      )}

      <Switch
        id="example-charts"
        label="Add example charts"
        checked={opts.charts}
        onChange={(charts) => setOpts({ ...opts, charts })}
      />
    </div>
  );
}

export function ExamplePicker() {
  const open = useUi((s) => s.examplesOpen);
  const setOpen = useUi((s) => s.setExamplesOpen);
  const createExample = useApp((s) => s.createExample);
  const showToast = useApp((s) => s.showToast);
  const [sel, setSel] = useState<SampleInfo>(SAMPLES[0]);
  const [opts, setOpts] = useState<SampleOptions>(defaultOptions(SAMPLES[0]));
  const [name, setName] = useState(SAMPLES[0].name);
  const [busy, setBusy] = useState(false);
  // Phones / narrow screens: options open right under the tapped card instead of a side panel
  const narrow = useNarrow();
  const inlineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) select(SAMPLES[0]);
  }, [open]);

  const select = (s: SampleInfo, scroll = false) => {
    setSel(s);
    setOpts(defaultOptions(s));
    setName(s.name);
    if (narrow && scroll) {
      // Bring the tapped card to the top; its options follow right below it
      requestAnimationFrame(() =>
        inlineRef.current?.previousElementSibling?.scrollIntoView({
          block: 'start',
          behavior: 'smooth',
        }),
      );
    }
  };

  const create = async (s: SampleInfo, o: SampleOptions, n: string) => {
    setBusy(true);
    try {
      const study = await createExample(s.id, { ...o, name: n });
      setOpen(false);
      showToast({
        message: `Added “${study.name}” · ${study.subjects.length.toLocaleString()} subjects`,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title="Start with an example"
      description="Pick a dataset, adjust it, and it opens as its own study. Delete it anytime from the study menu."
      width={1000}
      footer={
        <>
          <span className="mr-auto hidden self-center text-2xs text-fg-3 sm:inline touch:hidden">
            Tip: double-click a card to create it with default options.
          </span>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            data-testid="example-create"
            onClick={() => void create(sel, opts, name)}
          >
            Create study
          </Button>
        </>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
        <div className="grid content-start gap-2.5 sm:grid-cols-2">
          {SAMPLES.map((s) => (
            <Fragment key={s.id}>
              <Card
                s={s}
                selected={s.id === sel.id}
                onSelect={() => select(s, true)}
                onQuickCreate={() => void create(s, defaultOptions(s), s.name)}
              />
              {narrow && s.id === sel.id && (
                <div
                  ref={inlineRef}
                  className="scroll-mb-4 rounded-lg border border-line bg-surface p-4 sm:col-span-2"
                >
                  <OptionsPanel
                    s={sel}
                    opts={opts}
                    setOpts={setOpts}
                    name={name}
                    setName={setName}
                  />
                  <Button
                    variant="primary"
                    className="mt-4 w-full"
                    disabled={busy}
                    onClick={() => void create(sel, opts, name)}
                    data-testid="example-create-inline"
                  >
                    Create “{name || sel.name}”
                  </Button>
                </div>
              )}
            </Fragment>
          ))}
        </div>
        {!narrow && (
          <aside className="rounded-lg border border-line bg-surface p-4 lg:sticky lg:top-0 lg:self-start">
            <OptionsPanel s={sel} opts={opts} setOpts={setOpts} name={name} setName={setName} />
          </aside>
        )}
      </div>
      <p className="mt-4 text-2xs text-fg-3">
        Simulated studies come from realistic distributions and effect sizes; they are for exploring
        the app, not for citing. Real data comes from official records (sources in the study
        description).
      </p>
    </Modal>
  );
}

const NARROW = '(max-width: 1023px)';
function useNarrow(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(NARROW);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}
