import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LoginPage from '../app/login/page';
import { renderPage } from './render';

const email = () => screen.getByLabelText(/email address/i);
const send = () => screen.getByRole('button', { name: 'Send Magic Link' });

describe('LoginPage', () => {
  it('asks for a link with the cleaned email, then starts the countdown', async () => {
    const { user, requests } = renderPage(<LoginPage />, {
      api: { 'POST /auth/magic-link': { success: true } },
    });

    await user.type(email(), 'Rana@Example.test');
    await user.click(send());

    expect(
      await screen.findByText(/if that email has an account/i),
    ).toBeVisible();
    expect(requests).toMatchObject([
      { path: '/auth/magic-link', body: { email: 'rana@example.test' } },
    ]);
    expect(
      screen.getByRole('button', { name: /send again in/i }),
    ).toBeDisabled();
  });

  it('refuses something that is not an email, without calling the API', async () => {
    const { user, requests } = renderPage(<LoginPage />);

    await user.type(email(), 'rana@nowhere');
    await user.click(send());

    expect(await screen.findByText(/invalid email/i)).toBeVisible();
    expect(email()).toHaveAttribute('aria-invalid', 'true');
    expect(requests).toEqual([]);
  });

  it('waits as long as the API says, for that email only', async () => {
    const { user } = renderPage(<LoginPage />, {
      api: {
        'POST /auth/magic-link': Response.json(
          { message: 'Wait before asking again', retryAfter: 42 },
          { status: 429 },
        ),
      },
    });

    await user.type(email(), 'rana@example.test');
    await user.click(send());

    expect(await screen.findByText('Wait before asking again')).toBeVisible();
    expect(
      screen.getByRole('button', { name: /send again in 4\ds/i }),
    ).toBeDisabled();

    await user.clear(email());
    await user.type(email(), 'maya@example.test');
    expect(send()).toBeEnabled();
  });
});
