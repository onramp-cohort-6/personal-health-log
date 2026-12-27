import { expect, type Page } from '@playwright/test';
import { MailpitClient } from 'mailpit-api';

const mailpit = new MailpitClient(
  process.env.MAILPIT_URL ?? 'http://localhost:8025',
);

async function newestEmail(address: string) {
  const { messages } = await mailpit.searchMessages({
    query: `to:"${address}"`,
    limit: 1,
  });
  return messages[0]?.ID;
}

/**
 * Does something that sends an email, waits for it and returns the link in it.
 * Mailpit also holds older emails, so it waits for one that was not there yet.
 */
export async function emailedLink(address: string, send: () => Promise<void>) {
  const before = await newestEmail(address);
  await send();
  await expect
    .poll(() => newestEmail(address), {
      message: `a new email to ${address}`,
    })
    .not.toBe(before);
  const email = await mailpit.getMessageSummary(await newestEmail(address));
  const link = /http:\/\/localhost:3000\/\S+/.exec(email.Text)?.[0];
  if (!link) throw new Error(`No link in "${email.Subject}"`);
  return link;
}

/** Signs in with an emailed link, like a person. */
export async function signIn(page: Page, address: string) {
  await page.goto('/login');
  const link = await emailedLink(address, async () => {
    await page.getByLabel('Email Address').fill(address);
    await page.getByRole('button', { name: 'Send Magic Link' }).click();
  });
  await page.goto(link);
}
