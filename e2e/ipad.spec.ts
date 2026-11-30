import { expect, test } from '@playwright/test';

// iPad Air landscape with touch + a hardware keyboard. (Chromium touch emulation; the WebKit
// paste/copy rules are handled by the hidden-textarea keyboard target this exercises.)
test.use({
  viewport: { width: 1180, height: 820 },
  hasTouch: true,
  isMobile: true,
  permissions: ['clipboard-read', 'clipboard-write'],
});

test('iPad: tap to select, tap again to edit, keyboard entry, paste, menus by tap', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(
    () =>
      new Promise((r) => {
        const req = indexedDB.deleteDatabase('modulo-lab');
        req.onsuccess = req.onerror = req.onblocked = () => r(null);
      }),
  );
  await page.reload();
  await page.getByTestId('start-example').tap();
  await page.getByTestId('example-create').tap();

  const cell = page.getByRole('gridcell', { name: '91.7' });
  expect((await cell.boundingBox())!.height).toBe(40); // taller touch rows
  await cell.tap();
  await expect(cell).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('grid-input')).toBeFocused(); // hardware keyboard goes to the grid
  await expect(page.getByTestId('cell-editor')).toHaveCount(0);

  await cell.tap(); // second tap edits
  await expect(page.getByTestId('cell-editor')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('92');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('gridcell', { name: '92', exact: true })).toBeVisible();
  await expect(page.getByTestId('grid-input')).toBeFocused();

  // ⌘. acts as Esc (Magic Keyboard for iPad has no Esc key)
  await page.keyboard.type('999');
  await page.keyboard.press('ControlOrMeta+.');
  await expect(page.getByTestId('cell-editor')).toHaveCount(0);
  await expect(page.getByRole('gridcell', { name: '999' })).toHaveCount(0);

  // ⌘V pastes a block into the new-subject row
  await page.evaluate(() => navigator.clipboard.writeText('1\t2\n3\t4'));
  await page.getByTestId('spare-row').getByRole('gridcell').nth(4).tap();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(page.getByTestId('row')).toHaveCount(16);

  // Menus open on tap; row actions are visible without hover
  await page
    .getByRole('columnheader', { name: /Bodyweight/ })
    .getByRole('button')
    .first()
    .tap();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+.');
  await expect(page.getByRole('menu')).toHaveCount(0);
  const rowActions = page.getByRole('button', { name: 'Row 3 actions' });
  await expect(rowActions).toHaveCSS('opacity', '1');
  await rowActions.tap();
  await expect(page.getByRole('menuitem', { name: 'Duplicate subject' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+.');

  // Shortcuts sheet
  await page.keyboard.press('ControlOrMeta+/');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
});

test('iPad: add and edit a subject with the form', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(
    () =>
      new Promise((r) => {
        const req = indexedDB.deleteDatabase('modulo-lab');
        req.onsuccess = req.onerror = req.onblocked = () => r(null);
      }),
  );
  await page.reload();
  await page.getByTestId('start-example').tap();
  await page.getByTestId('example-create').tap();
  await page.getByTestId('add-subject-form').tap();
  const form = page.getByTestId('subject-form');
  await expect(form.getByLabel('Subject ID')).toHaveValue('S15');
  await form.getByRole('button', { name: 'F', exact: true }).tap(); // category chip
  await form.getByRole('button', { name: 'B', exact: true }).tap();
  await form.getByLabel('Bodyweight').fill('70,5'); // decimal comma accepted
  await form.getByLabel('Squat 1RM post').fill('95');
  await page.getByTestId('form-save').tap();
  await expect(page.getByTestId('row')).toHaveCount(15);
  await expect(page.getByRole('gridcell', { name: '70.5' })).toBeVisible();

  await page.getByRole('button', { name: 'Row 15 actions' }).tap();
  await page.getByRole('menuitem', { name: 'Edit in form…' }).tap();
  await expect(page.getByTestId('subject-form').getByLabel('Bodyweight')).toHaveValue('70.5');
  await page.getByTestId('subject-form').getByLabel('Squat 1RM pre').fill('90');
  await page.getByTestId('form-save').tap();
  await expect(page.getByRole('gridcell', { name: '90', exact: true }).first()).toBeVisible();
});

test('iPhone: open an example from the picker', async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 560 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  await page.goto('/');
  await page.getByTestId('start-example').tap();
  // footer button fits inside a short (toolbar-visible) iPhone viewport
  const box = (await page.getByTestId('example-create').boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(560);
  await page.getByTestId('example-sprint-training').tap();
  await expect(page.getByTestId('example-options')).toBeInViewport();
  await expect(page.getByTestId('example-create')).toBeInViewport(); // footer always reachable
  await page.getByTestId('example-create').tap();
  await expect(page.getByText('Sprint training study').first()).toBeVisible();
  await expect(page.getByTestId('toast')).toContainText('32 subjects');
  await ctx.close();
});
