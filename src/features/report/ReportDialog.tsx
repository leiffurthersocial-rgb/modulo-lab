import { FileText, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { downloadBlob, slug } from '@/io/download';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Button, Input, Label, Segmented, Switch } from '@/ui/controls';
import { Modal } from '@/ui/overlays';
import { Select } from '@/features/stats/parts';
import { buildReport, defaultReportOptions, type ReportOptions } from './model';

export default function ReportDialog() {
  const setOpen = useUi((s) => s.setReportOpen);
  const study = useApp((s) => s.study)!;
  const showToast = useApp((s) => s.showToast);
  const [o, setO] = useState<ReportOptions>(() => defaultReportOptions(study));
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => setO(defaultReportOptions(study)), [study.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nums = study.variables.filter((v) => v.type === 'number');
  const methodCount = study.variables.filter((v) => !v.trialOf && v.method?.trim()).length;
  const cats = study.variables.filter((v) => v.type === 'category' || v.type === 'text');
  const blocks = useMemo(() => buildReport(study, o), [study, o]);
  const sections = blocks.filter((b) => b.t === 'h2').map((b) => (b as { text: string }).text);

  const generate = async () => {
    setBusy('Preparing…');
    try {
      const { renderReportPdf } = await import('./pdf');
      const blob = await renderReportPdf(study, blocks, setBusy);
      downloadBlob(blob, `${slug(o.title || study.name)}-report.pdf`);
      showToast({ message: 'Report downloaded' });
      setOpen(false);
    } catch (e) {
      showToast({
        message: e instanceof Error ? e.message : 'Could not create the PDF',
        tone: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open
      onOpenChange={setOpen}
      title="PDF report"
      description="Pick what to include. Charts appear exactly as styled, on white."
      width={720}
      footer={
        <>
          <span className="mr-auto self-center text-2xs text-fg-3">
            {sections.length} sections · A4
          </span>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void generate()}
            disabled={!!busy}
            data-testid="report-download"
            icon={busy ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
          >
            {busy ?? 'Download PDF'}
          </Button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-[1fr_220px]">
        <div className="space-y-4" data-testid="report-options">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="rp-title">Title</Label>
              <Input
                id="rp-title"
                value={o.title}
                onChange={(e) => setO({ ...o, title: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="rp-author">Author (optional)</Label>
              <Input
                id="rp-author"
                value={o.author}
                onChange={(e) => setO({ ...o, author: e.target.value })}
                placeholder="Your name / lab"
              />
            </div>
          </div>
          <Switch
            label="Study overview & variables"
            checked={o.overview}
            onChange={(v) => setO({ ...o, overview: v })}
          />
          <Switch
            label={`Measurement methods${methodCount ? ` (${methodCount})` : ' (none written yet)'}`}
            checked={o.methods && methodCount > 0}
            onChange={(v) => setO({ ...o, methods: v })}
          />
          <div>
            <Switch
              label="Descriptive statistics"
              checked={o.descriptives}
              onChange={(v) => setO({ ...o, descriptives: v })}
            />
            {o.descriptives && cats.length > 0 && (
              <div className="mt-1 pl-1">
                <Select
                  id="rp-split"
                  label="Split by"
                  value={o.splitBy}
                  onChange={(v) => setO({ ...o, splitBy: v })}
                  options={cats}
                  allowNone="None"
                />
              </div>
            )}
          </div>
          {nums.length >= 2 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm">Correlation matrix</span>
              <Segmented<ReportOptions['correlation']>
                ariaLabel="Correlation"
                value={o.correlation}
                onChange={(v) => setO({ ...o, correlation: v })}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'pearson', label: 'Pearson' },
                  { value: 'spearman', label: 'Spearman' },
                ]}
              />
            </div>
          )}
          <div>
            <Switch
              label="Group comparison"
              checked={!!o.groups}
              onChange={(v) =>
                setO({
                  ...o,
                  groups:
                    v && nums.length && cats.length
                      ? { outcome: nums[nums.length - 1].id, group: cats[0].id }
                      : null,
                })
              }
            />
            {o.groups && (
              <div className="mt-1 flex flex-wrap gap-3 pl-1">
                <Select
                  id="rp-out"
                  label="Outcome"
                  value={o.groups.outcome}
                  onChange={(v) => v && setO({ ...o, groups: { ...o.groups!, outcome: v } })}
                  options={nums}
                />
                <Select
                  id="rp-grp"
                  label="By"
                  value={o.groups.group}
                  onChange={(v) => v && setO({ ...o, groups: { ...o.groups!, group: v } })}
                  options={cats}
                />
              </div>
            )}
          </div>
          <Switch
            label={`Data appendix${study.subjects.length > 500 ? ' (first 500 subjects)' : ''}`}
            checked={o.dataAppendix}
            onChange={(v) => setO({ ...o, dataAppendix: v })}
          />
        </div>
        <div>
          <div className="mb-1.5 text-xs font-medium text-fg-2">Charts</div>
          {study.charts.length === 0 ? (
            <p className="text-xs text-fg-3">No saved charts yet.</p>
          ) : (
            <div className="space-y-1">
              {study.charts.map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted touch:py-2"
                >
                  <input
                    type="checkbox"
                    className="accent-[var(--accent)]"
                    checked={o.charts.includes(c.id)}
                    onChange={(e) =>
                      setO({
                        ...o,
                        charts: e.target.checked
                          ? study.charts
                              .filter((x) => x.id === c.id || o.charts.includes(x.id))
                              .map((x) => x.id)
                          : o.charts.filter((x) => x !== c.id),
                      })
                    }
                  />
                  <span className="truncate">{c.name}</span>
                </label>
              ))}
            </div>
          )}
          <div className="mt-4 rounded-lg border border-line bg-surface p-3">
            <div className="mb-1 text-2xs font-medium uppercase tracking-wide text-fg-3">
              Contents
            </div>
            <ol className="list-decimal space-y-0.5 pl-4 text-xs text-fg-2">
              {sections.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </Modal>
  );
}
