import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AccountCache } from '@/components/account-cache';
import SettingsPage from '../app/(authenticated)/settings/page';
import GlobalError from '../app/error';
import Loading from '../app/loading';
import NotFound from '../app/not-found';
import { apiError, pending, renderPage } from './render';

describe('Signed-in pages', () => {
  const page = (
    <AccountCache>
      <p>Private page</p>
    </AccountCache>
  );

  it('render nothing private until the account is known', () => {
    renderPage(page, { api: { 'GET /auth/me': pending } });
    expect(screen.queryByText('Private page')).not.toBeInTheDocument();
  });

  it('render once the account is known', async () => {
    renderPage(page);
    expect(await screen.findByText('Private page')).toBeVisible();
  });

  it('go to login when the session has ended', async () => {
    const { router } = renderPage(page, {
      pathname: '/dashboard',
      api: { 'GET /auth/me': apiError(401, 'Unauthorized') },
    });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('Private page')).not.toBeInTheDocument();
  });
});

describe('Shared pages', () => {
  it('settings says it is coming soon', () => {
    render(<SettingsPage />);
    expect(screen.getByRole('heading', { name: 'Coming Soon' })).toBeVisible();
  });

  it('not found leads home', () => {
    render(<NotFound />);
    expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('error can be retried and hides the details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reset = vi.fn();
    const error = Object.assign(new Error('secret'), { digest: 'abc123' });
    render(<GlobalError error={error} reset={reset} />);

    expect(screen.getByText('id: abc123')).toBeVisible();
    expect(screen.queryByText(/secret/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reset).toHaveBeenCalledOnce();
  });

  it('loading renders', () => {
    const { container } = render(<Loading />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
