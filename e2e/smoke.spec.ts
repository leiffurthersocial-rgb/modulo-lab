import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function fresh(page: Page) {
  await page.goto('/');
  await page.evaluate(
    () =>
      new Promise((r) => {
        const req = indexedDB.deleteDatabase('modulo-lab');
        req.onsuccess = req.onerror = req.onblocked = () => r(null);
      }),
  );
  await page.reload();
}

test('add subjects using only the keyboard', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('start-blank').click();
  await page.keyboard.type('Keyboard study');
  await page.keyboard.press('Enter');
  // The "add variable" popover opens straight away
  await expect(page.locator('#var-name')).toBeFocused();
  await page.keyboard.type('Weight');
  await page.keyboard.press('Tab'); // → type selector (Number)
  await page.keyboard.press('Tab'); // → unit
  await page.keyboard.type('kg');
  await page.keyboard.press('Enter');
  // second variable via command palette
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.getByPlaceholder(/Type a command/)).toBeFocused();
  await page.keyboard.type('Add variable');
  // the palette's filter highlights the action before Enter, as a person would see
  await expect(page.getByRole('option', { name: 'Add variable', selected: true })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#var-name')).toBeFocused();
  await page.keyboard.type('Squat');
  await page.keyboard.press('Enter');

  // Grid has focus on the new column; go back one column and type rows
  await expect(page.getByTestId('grid-input')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 20; i++) {
    await page.keyboard.type(String(60 + i));
    await page.keyboard.press('Tab');
    await page.keyboard.type(String(100 + i * 2));
    await page.keyboard.press('Enter'); // returns to the Weight column on the next row
  }
  await expect(page.getByTestId('row')).toHaveCount(20);
  await expect(page.getByTestId('grid-footer')).toContainText('n 20 · 69.5 ± 5.916');
  await expect(page.getByRole('gridcell', { name: 'S20' })).toBeVisible();

  // Undo removes the last edit only
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByTestId('grid-footer')).toContainText('n 19 · 118');

  // Autosaved: survives a reload
  await expect(page.getByTestId('save-state')).toHaveText(/Saved/);
  await page.reload();
  await expect(page.getByTestId('row')).toHaveCount(20);
});

test('build a scatter chart with stats and export a 2x PNG', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('start-example').click();
  await page.getByTestId('example-create').click();
  await page.getByRole('tab', { name: 'Charts' }).click();
  await page.getByTestId('new-chart').first().click();
  await page.getByTestId('chip-x').click();
  await page.getByRole('menuitemradio', { name: 'Bodyweight' }).click();
  await page.getByTestId('chip-y').click();
  await page.getByRole('menuitemradio', { name: 'Squat 1RM post' }).click();
  await expect(page.getByTestId('chip-type')).toContainText('Scatter');
  const canvas = page.getByTestId('chart-canvas');
  await expect(canvas.locator('svg').first()).toContainText('r = 0.98');
  await expect(canvas).toContainText('n = 14');

  await page.getByRole('button', { name: 'Export chart' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-png-2x').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/@2x\.png$/);
  const buf = readFileSync(await download.path());
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  expect(buf.readUInt32BE(16)).toBe(1280); // 640px chart at 2x
});

test('export CSV', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('start-example').click();
  await page.getByTestId('example-create').click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Data as CSV' }).click(),
  ]);
  const csv = readFileSync(await download.path(), 'utf8');
  const lines = csv.trim().split(/\r?\n/);
  expect(lines[0]).toBe(
    'Subject,Sex,Program,Age [y],Bodyweight [kg],Squat 1RM pre [kg],Squat 1RM post [kg],Test date',
  );
  expect(lines).toHaveLength(15);
  expect(lines[12]).toBe('S12,F,B,25,55.4,,70,2026-03-11'); // missing stays empty
});

test('import CSV with column mapping', async ({ page }) => {
  await fresh(page);
  await page.getByRole('button', { name: /Import a CSV/ }).click();
  const csv =
    'Participant;Age;Grip (kg);Arm\nP01;31;42,5;left\nP02;28;38,0;right\nP03;45;NA;left\n';
  await page
    .getByTestId('import-file')
    .setInputFiles({ name: 'grip.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  const table = page.getByTestId('import-mapping');
  await expect(page.getByRole('dialog')).toContainText('semicolon-separated · decimal comma');
  await expect(table.getByRole('radio', { name: 'Use Participant as subject ID' })).toBeChecked();
  await expect(table.getByLabel('Type for Grip (kg)')).toHaveValue('number');
  await expect(table.getByLabel('Unit for Grip (kg)')).toHaveValue('kg');
  await expect(table.getByLabel('Type for Arm')).toHaveValue('category');
  // Change a mapping: exclude Age
  await table.getByLabel('Include Age').uncheck();
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('toast')).toContainText('Imported 3 subjects · 2 variables');
  await expect(page.getByTestId('row')).toHaveCount(3);
  await expect(page.getByRole('gridcell', { name: '42.5' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: /Age/ })).toHaveCount(0);
  await expect(page.getByTestId('grid-footer')).toContainText('n 2 · 40.25');
});

test('example picker: choose a dataset, size and no missing values', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('start-example').click();
  await page.getByTestId('example-powerlifting').click();
  const opts = page.getByTestId('example-options');
  await opts.getByRole('radio', { name: '60', exact: true }).click();
  await opts.getByRole('switch', { name: 'Include missing values' }).click();
  await page.getByLabel('Study name').fill('Meet without bomb-outs');
  await page.getByTestId('example-create').click();
  await expect(page.getByTestId('toast')).toContainText(
    'Added “Meet without bomb-outs” · 60 subjects',
  );
  await expect(page.getByTestId('grid-footer')).toContainText('n 60');
  await expect(page.getByTestId('grid-footer').getByText(/^n 60 · /)).toHaveCount(9); // all 9 variables complete
});

test('calculated column from a formula', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('start-example').click();
  await page.getByTestId('example-create').click();
  await page.getByRole('button', { name: 'Add variable' }).click();
  await page.keyboard.type('Gain');
  await page.getByRole('button', { name: /Calculated column/ }).click();
  await page.locator('#formula-input').fill('[Squat 1RM post] - [Squat 1RM pre]');
  await expect(page.getByTestId('formula-preview')).toContainText('S01 10');
  await page.getByRole('button', { name: 'Add calculated column' }).click();
  // 13 complete pairs → n 13; S12 has no pre-test so its gain is missing
  await expect(page.getByTestId('grid-footer')).toContainText('n 13 · 6.538');
  await expect(
    page.getByRole('columnheader', { name: /Gain/ }).getByLabel('Calculated column'),
  ).toBeVisible();
  // editing an input recomputes the formula
  await page.getByRole('gridcell', { name: '150', exact: true }).first().dblclick();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('160');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('grid-footer')).toContainText('n 13 · 7.308');
});

test('PDF report download', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('start-example').click();
  await page.getByTestId('example-create').click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: 'PDF report…' }).click();
  await page.getByLabel('Author (optional)').fill('Test Lab');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20_000 }),
    page.getByTestId('report-download').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/report\.pdf$/);
  const pdf = readFileSync(await download.path());
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.length).toBeGreaterThan(50_000); // includes chart images
  await download.saveAs('test-results/report.pdf');
});

test('multiple trials per subject, counted per trial or per person, with groups', async ({
  page,
}) => {
  await fresh(page);
  await page.getByTestId('start-blank').click();
  await page.keyboard.type('Reflex week');
  await page.keyboard.press('Enter');
  // A measurement with 5 trials, summary = mean
  await expect(page.locator('#var-name')).toBeFocused();
  await page.keyboard.type('Reflex');
  await page.getByLabel('Trials per subject').fill('5');
  await page.getByRole('button', { name: 'Add 5 trials' }).click();
  await expect(page.getByRole('columnheader', { name: /T5/ })).toBeVisible();
  // Jovan did 5 trials, Robin 2 (he skipped T2); subject name first, then trials across
  const grid = page.getByTestId('grid-input');
  await grid.focus();
  await page.keyboard.press('ControlOrMeta+ArrowLeft');
  for (const [name, trials] of [
    ['Jovan', ['250', '240', '238', '230', '226']],
    ['Robin', ['262', '', '255']],
  ] as const) {
    await page.keyboard.type(name);
    for (const t of trials) {
      await page.keyboard.press('Tab');
      if (t) await page.keyboard.type(t);
    }
    await page.keyboard.press('Enter');
  }
  await expect(page.getByTestId('row')).toHaveCount(2);
  await expect(page.getByTestId('trial-unit')).toContainText('Each trial (7)');
  await expect(page.getByTestId('trial-unit')).toContainText('Per person (2)');
  // Groups: alternate assignment → Jovan Control, Robin Training
  await page.getByTestId('assign-groups-open').click();
  await page.getByRole('radio', { name: 'Alternate in row order' }).click();
  await page.getByTestId('groups-apply').click();
  await expect(page.getByRole('gridcell', { name: 'Training' })).toBeVisible();
  // Stats: each trial counts by default (n = 5 + 2), per person gives n = 1 + 1
  await page.getByRole('tab', { name: 'Stats' }).click();
  await expect(page.getByTestId('trial-unit-note')).toContainText('7 trials from 2 people');
  await expect(page.getByTestId('descriptives')).toContainText('Reflex');
  await expect(page.getByTestId('descriptives').getByRole('row', { name: /Reflex/ })).toContainText(
    '7',
  );
  await page
    .getByTestId('trial-unit')
    .getByRole('radio', { name: /Per person/ })
    .click();
  await expect(page.getByTestId('trial-unit-note')).toHaveCount(0);
  // per-person means: Jovan 236.8, Robin 258.5 → mean 247.65
  await expect(page.getByTestId('descriptives').getByRole('row', { name: /Reflex/ })).toContainText(
    '247.65',
  );
});

test('rename a study from the top-bar menu and from the toolbar pencil', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('start-blank').click();
  await page.keyboard.type('Draft');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape'); // skip "add variable"
  await page.getByRole('button', { name: 'Switch study' }).click();
  await page.getByRole('menuitem', { name: 'Rename study…' }).click();
  // the old name is selected, so typing replaces it
  await expect(page.locator('#rename-study')).toBeFocused();
  await page.keyboard.type('Reaction time 4b');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('toast')).toContainText('Renamed to “Reaction time 4b”');
  await expect(page.getByRole('button', { name: 'Switch study' })).toContainText(
    'Reaction time 4b',
  );
  // pencil next to the title: add a description, which is kept
  await page.getByRole('button', { name: 'Rename study', exact: true }).click();
  await expect(page.locator('#rename-study')).toHaveValue('Reaction time 4b');
  await page.locator('#study-description').fill('Human Benchmark, 5 clicks each');
  await page.getByTestId('rename-save').click();
  await page.getByRole('button', { name: 'Rename study', exact: true }).click();
  await expect(page.locator('#study-description')).toHaveValue('Human Benchmark, 5 clicks each');
});

test('typing over the study title saves on Enter and cancels on Esc', async ({ page }) => {
  await fresh(page);
  await page.getByTestId('start-example').click();
  await page.getByTestId('example-create').click();
  const title = page.getByLabel('Study name');
  await title.fill('Changed then cancelled');
  await page.keyboard.press('Escape');
  await expect(title).toHaveValue('Strength study');
  await title.fill('Squat block 2026');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Switch study' })).toContainText(
    'Squat block 2026',
  );
});
