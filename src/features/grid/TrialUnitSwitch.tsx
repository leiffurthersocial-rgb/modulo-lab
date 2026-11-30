import { hasTrialGroups, setTrialUnit, trialUnitOf, unitSummary } from '@/model/trials';
import { useApp } from '@/store/useApp';
import { Segmented } from '@/ui/controls';

/**
 * Study-wide switch for studies with trial groups: count every trial as an observation (default)
 * or use one summary value per person. Charts, stats and the report all follow it.
 */
export function TrialUnitSwitch({ compact }: { compact?: boolean }) {
  const study = useApp((s) => s.study);
  const commit = useApp((s) => s.commit);
  if (!study || !hasTrialGroups(study)) return null;
  const unit = trialUnitOf(study);
  const u = unitSummary(study);
  return (
    <span className="inline-flex items-center gap-2" data-testid="trial-unit">
      {!compact && <span className="text-xs text-fg-2">Count</span>}
      <Segmented<'trial' | 'person'>
        ariaLabel="Count data as"
        value={unit}
        onChange={(v) => commit((s) => setTrialUnit(s, v))}
        options={[
          {
            value: 'trial',
            label: `Each trial${u.trials ? ` (${u.trials})` : ''}`,
            title: 'Every trial is one data point (e.g. 7 trials = 7 values)',
          },
          {
            value: 'person',
            label: `Per person (${u.people})`,
            title: 'One value per person: the trial summary (mean, best, …)',
          },
        ]}
      />
    </span>
  );
}
