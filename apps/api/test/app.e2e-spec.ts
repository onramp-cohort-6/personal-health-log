import { expect, test } from '@playwright/test';
import { emailedLink, signIn } from './e2e-helpers';

// Mailpit keeps emails between runs, so each run invites someone new
const email = `layla-${Date.now()}@example.test`;

test('an invited patient joins the clinic from the email', async ({
  page,
  browser,
}) => {
  await signIn(page, 'nour@harbour.test');
  await expect(
    page.getByRole('heading', { name: 'Members', level: 1 }),
  ).toBeVisible();

  const invitation = await emailedLink(email, async () => {
    await page.getByRole('button', { name: 'Invite someone' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByRole('radio', { name: 'Patient' }).check();
    await page.getByRole('button', { name: 'Send invitation' }).click();
  });
  const waiting = page.getByRole('button', { name: `Send again to ${email}` });
  await expect(waiting).toBeVisible();

  // The invited person has their own browser, where nobody is signed in
  const theirs = await browser.newContext();
  const patient = await theirs.newPage();
  await patient.goto(invitation);
  await expect(
    patient.getByRole('heading', { name: 'Join Harbour Clinic' }),
  ).toBeVisible();
  await patient.getByLabel('Your name').fill('Layla');
  await patient
    .getByRole('button', { name: 'Create account and join' })
    .click();

  // They land on the patient's page, without the admin's pages in the menu
  await expect(patient).toHaveURL(/\/clinics\/[0-9a-f-]+\/diary$/);
  await expect(patient.getByRole('link', { name: 'Diary' })).toBeVisible();
  await expect(patient.getByRole('link', { name: 'Members' })).toHaveCount(0);
  await theirs.close();

  // The admin now sees a member instead of an open invitation
  await page.reload();
  const member = page
    .getByRole('list', { name: 'Members' })
    .getByRole('listitem')
    .filter({ hasText: email });
  await expect(member).toContainText('Layla');
  await expect(member).toContainText('Patient');
  await expect(waiting).toHaveCount(0);
});
