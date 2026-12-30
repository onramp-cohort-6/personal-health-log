import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MembersPage from '../app/(authenticated)/clinics/[clinicId]/members/page';
import { cedar, invitation, member, membershipAt } from './fixtures';
import { apiError, renderPage } from './render';

const lina = invitation('lina@example.test');
const admin = membershipAt(cedar, 'ADMIN');

/** Opens Cedar's members page for its only admin */
const open = (api: Record<string, object> = {}) =>
  renderPage(<MembersPage />, {
    params: { clinicId: cedar.id },
    api: {
      'GET /clinics': { memberships: [admin] },
      'GET /members': {
        members: [member(admin.id, 'Rana', ['ADMIN'])],
        total: 1,
        nextCursor: null,
      },
      'GET /invitations': { invitations: [] },
      ...api,
    },
  });

describe('Inviting someone', () => {
  async function fillIn(email: string, api?: Record<string, object>) {
    const page = open(api);
    const { user } = page;
    await user.click(
      await screen.findByRole('button', { name: 'Invite someone' }),
    );
    await user.type(screen.getByLabelText('Email'), email);
    await user.click(
      screen.getByRole('radio', { name: 'Doctor and clinic admin' }),
    );
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));
    return page;
  }

  it('sends the email and roles, then lists the invitation', async () => {
    let invitations: object[] = [];
    const { requests } = await fillIn('Lina@example.test', {
      'GET /invitations': () => ({ invitations }),
      'POST /invitations': () => {
        invitations = [lina];
        return lina;
      },
    });

    expect(
      await screen.findByRole('heading', { name: 'Pending invitations (1)' }),
    ).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(requests.filter((r) => r.method === 'POST')).toMatchObject([
      {
        path: '/invitations',
        clinicId: cedar.id,
        body: { email: 'lina@example.test', roles: ['DOCTOR', 'ADMIN'] },
      },
    ]);
  });

  it('keeps the form open and says why the API refused', async () => {
    await fillIn('lina@example.test', {
      'POST /invitations': apiError(409, 'This person already has that role'),
    });
    expect(
      await screen.findByText('This person already has that role'),
    ).toBeVisible();
    expect(screen.getByLabelText('Email')).toHaveValue('lina@example.test');
  });

  it('checks the email before asking the API', async () => {
    // POST /invitations has no fake reply, so sending would fail the test
    await fillIn('lina');
    expect(
      await screen.findByText('Enter a valid email address'),
    ).toBeVisible();
  });
});

describe('Pending invitations', () => {
  it('shows who sent each one and when it expires', async () => {
    const expired = invitation('omar@example.test', {
      id: cedar.id,
      expired: true,
    });
    open({ 'GET /invitations': { invitations: [lina, expired] } });
    expect(
      await screen.findByText('Invited 3 Sept by Rana · expires 10 Sept'),
    ).toBeVisible();
    expect(
      screen.getByText('Invited 3 Sept by Rana · expired 10 Sept'),
    ).toBeVisible();
  });

  it('sends again and cancels', async () => {
    let invitations = [lina];
    const { user } = open({
      'GET /invitations': () => ({ invitations }),
      [`POST /invitations/${lina.id}/resend`]: lina,
      [`DELETE /invitations/${lina.id}`]: () => {
        invitations = [];
        return new Response(null, { status: 204 });
      },
    });

    await user.click(
      await screen.findByRole('button', { name: /send again/i }),
    );
    expect(
      await screen.findByText('Sent again. The earlier link no longer works.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^cancel the/i }));
    await waitFor(() =>
      expect(screen.queryByText('lina@example.test')).not.toBeInTheDocument(),
    );
  });

  it('shows an error from the API', async () => {
    open({ 'GET /invitations': apiError(500, 'Invitations are down') });
    expect(
      await screen.findByText('Something went wrong. Please try again.'),
    ).toBeVisible();
  });
});

describe('Coming back to the tab', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  /** Returns to the tab after this many seconds */
  const returnAfter = (seconds: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(seconds * 1000);
      window.dispatchEvent(new Event('focus'));
    });

  it('shows who joined, at most once every 30 seconds', async () => {
    let joined = false;
    const { requests } = open({
      'GET /members': () => ({
        members: [
          member(admin.id, 'Rana', ['ADMIN']),
          ...(joined ? [member(lina.id, 'Lina', ['DOCTOR'])] : []),
        ],
        total: joined ? 2 : 1,
        nextCursor: null,
      }),
      'GET /invitations': () => ({ invitations: joined ? [] : [lina] }),
    });
    const loads = (path: string) =>
      requests.filter((r) => r.path === path).length;
    await screen.findByRole('heading', { name: 'Pending invitations (1)' });
    joined = true;

    await returnAfter(10);
    expect([loads('/members'), loads('/invitations')]).toEqual([1, 1]);

    await returnAfter(25);
    expect(
      await screen.findByRole('heading', { name: 'Members (2)' }),
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByText(/pending invitations/i)).toBeNull(),
    );
    expect([loads('/members'), loads('/invitations')]).toEqual([2, 2]);
  });
});
