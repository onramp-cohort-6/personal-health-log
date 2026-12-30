import { expect, test, type Page } from '@playwright/test';
import { signIn } from './e2e-helpers';

// New words each run, so older entries never match
const word = `lantern${Date.now()}`;

/** Both pages have the same buttons, so wait until the new page is there. */
async function open(page: Page, name: 'Diary' | 'Medications') {
  await page.getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

test('a patient writes an entry, adds a medication and takes it', async ({
  page,
}) => {
  await signIn(page, 'rana@example.test');
  await expect(
    page.getByRole('heading', { name: 'Diary', level: 1 }),
  ).toBeVisible();

  await page.getByLabel('Note').fill(`Slept badly ${word}`);
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByText(`Slept badly ${word}`)).toBeVisible();

  // Without times it is taken when needed, so this works at any hour
  await open(page, 'Medications');
  await page.getByRole('button', { name: 'Add medication' }).click();
  await page.getByLabel('Name').fill('Naproxen');
  await page.getByLabel('Dose', { exact: true }).fill('200 mg');
  await page.getByRole('button', { name: 'Save medication' }).click();
  const taking = page
    .getByRole('list', { name: 'Taking now' })
    .getByRole('listitem')
    .filter({ hasText: 'Naproxen 200 mg' });
  await expect(taking).toContainText('When needed');

  await open(page, 'Diary');
  await page.getByRole('button', { name: 'Record Naproxen 200 mg' }).click();
  await expect(
    page.getByRole('button', { name: 'Undo Naproxen 200 mg dose' }),
  ).toBeVisible();

  // A recorded dose keeps the medication: it can be stopped, not deleted
  await open(page, 'Medications');
  await page
    .getByRole('button', { name: 'Actions for Naproxen 200 mg' })
    .click();
  await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeDisabled();
  await page.getByRole('menuitem', { name: 'Stop' }).click();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByRole('list', { name: 'Stopped' })).toContainText(
    'Naproxen 200 mg',
  );

  await open(page, 'Diary');
  await page.getByLabel('Search').fill(word);
  await expect(
    page.getByRole('button', { name: /^Go to entry at/ }),
  ).toHaveCount(1);
});
