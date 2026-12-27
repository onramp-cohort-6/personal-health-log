import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import VerifyPage from '../app/auth/verify/page';
import { sampleUser } from './fixtures';
import { apiError, pending, renderPage } from './render';

const VERIFY = 'POST /auth/magic-link/verify';
const token = 'a'.repeat(64);

/** Opens the page from a link, with this answer from the API */
const open = (reply: object, hash = '') =>
  renderPage(<VerifyPage />, {
    search: `token=${token}`,
    hash,
    api: { [VERIFY]: reply },
  });

describe('VerifyPage', () => {
  it('shows that the link is being checked', () => {
    open(pending);
    expect(
      screen.getByRole('heading', { name: /verifying your magic link/i }),
    ).toBeVisible();
  });

  it('signs in once and opens the dashboard', async () => {
    const { router, requests } = open({ user: sampleUser });

    expect(
      await screen.findByRole('heading', { name: 'Successfully verified!' }),
    ).toBeVisible();
    await waitFor(
      () => expect(router.replace).toHaveBeenCalledWith('/dashboard'),
      { timeout: 2000 },
    );
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(1);
  });

  it.each([
    [
      'back to the invitation',
      'b'.repeat(64),
      `/invite#token=${'b'.repeat(64)}`,
    ],
    ['to the dashboard for anything else', '//evil.example', '/dashboard'],
  ])('goes %s', async (_label, invitation, target) => {
    const { router } = open({ user: sampleUser }, `invitation=${invitation}`);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(target), {
      timeout: 2000,
    });
  });

  it('explains a used or expired link and leads back to login', async () => {
    open(apiError(404, 'This link has expired'));

    expect(
      await screen.findByRole('heading', { name: 'Verification failed' }),
    ).toBeVisible();
    expect(screen.getAllByText('This link has expired').length).toBeGreaterThan(
      0,
    );
    expect(screen.getByRole('link', { name: 'Back to login' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('refuses an address without a token, without calling the API', async () => {
    const { requests } = renderPage(<VerifyPage />);
    expect(await screen.findByText('Invalid or missing token')).toBeVisible();
    expect(requests).toEqual([]);
  });
});
