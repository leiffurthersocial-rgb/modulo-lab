import { exportCsv } from '@/io/csv';
import { downloadText, pickFile, slug } from '@/io/download';
import { newChart } from '@/model/defaults';
import { upsertChart } from '@/model/ops';
import type { ChartSpec, Study } from '@/model/types';
import { repository } from '@/persistence';
import { createBackup, parseBackup } from '@/persistence/backup';
import { useApp } from './useApp';

export function exportStudyCsv() {
  const s = useApp.getState().study;
  if (!s) return;
  downloadText(exportCsv(s), `${slug(s.name)}.csv`, 'text/csv');
}

export function exportStudyJson() {
  const s = useApp.getState().study;
  if (!s) return;
  downloadText(
    JSON.stringify(createBackup([s]), null, 2),
    `${slug(s.name)}.modulo.json`,
    'application/json',
  );
}

export async function backupAll() {
  await useApp.getState().flush();
  const metas = await repository.list();
  const studies = (await Promise.all(metas.map((m) => repository.get(m.id)))).filter(
    (s): s is Study => !!s,
  );
  const date = new Date().toISOString().slice(0, 10);
  downloadText(
    JSON.stringify(createBackup(studies), null, 2),
    `modulo-lab-backup-${date}.json`,
    'application/json',
  );
  useApp
    .getState()
    .showToast({
      message: `Backed up ${studies.length} ${studies.length === 1 ? 'study' : 'studies'}`,
    });
}

export async function restoreBackup(file?: File | null) {
  const f = file ?? (await pickFile('.json,application/json'));
  if (!f) return;
  const app = useApp.getState();
  try {
    const studies = parseBackup(await f.text());
    const existing = new Set(app.studies.map((m) => m.id));
    let replaced = 0;
    for (const s of studies) {
      if (existing.has(s.id)) replaced++;
      await app.addStudy(s, { open: false });
    }
    if (studies[0]) await app.openStudy(studies[0].id);
    app.showToast({
      message: `Restored ${studies.length} ${studies.length === 1 ? 'study' : 'studies'}${replaced ? ` (${replaced} replaced)` : ''}`,
    });
  } catch (e) {
    app.showToast({ message: e instanceof Error ? e.message : 'Restore failed', tone: 'error' });
  }
}

export function createChart(partial: Partial<ChartSpec> = {}) {
  const app = useApp.getState();
  if (!app.study) return null;
  const c = newChart({ name: `Chart ${app.study.charts.length + 1}`, ...partial });
  app.commit((s) => upsertChart(s, c));
  app.setActiveChart(c.id);
  app.setTab('charts');
  return c;
}
