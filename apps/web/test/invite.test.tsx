import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import InvitePage from '../app/invite/page';
import { cedar, membershipAt, sampleUser } from './fixtures';
import { apiError, pending, renderPage } from './render';

const token = 'a'.repeat(64);
const joined = membershipAt(cedar, 'PATIENT');
const PREVIEW = 'POST /invitations/preview';

interface Visit {
  /** Who was invited. By default someone new */
  email?: string;
  hasAccount?: boolean;
  /** Whether the sample user is signed in */
  signedIn?: boolean;
  api?: Record<string, object>;
}

/** Opens the link from an invitation */
const open = ({
  email = 'lina@example.test',
  hasAccount = false,
  signedIn = false,
  api = {},
}: Visit = {}) =>
  renderPage(<InvitePage />, {
    pathname: '/invite',
    hash: `token=${token}`,
    api: {
      [PREVIEW]: {
        clinicName: cedar.name,
        email,
        roles: ['PATIENT'],
        hasAccount,
      },
      'GET /auth/me': signedIn ? sampleUser : apiError(401, 'Not signed in'),
      'GET /clinics': { memberships: [joined] },
      ...api,
    },
  });

/** The invited person already has an account */
const known = { email: sampleUser.email, hasAccount: true };

describe('InvitePage', () => {
  it('shows no form while the invitation loads', () => {
    open({ api: { [PREVIEW]: pending } });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('creates an account for a new person and opens the clinic', async () => {
    const { user, router, requests } = open({
      api: {
        'POST /auth/register/invitation': {
          user: sampleUser,
          membership: joined,
        },
      },
    });

    expect(
      await screen.findByRole('heading', { name: 'Join Cedar Clinic' }),
    ).toBeVisible();
    await user.type(screen.getByLabelText('Your name'), ' Lina ');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(`/clinics/${cedar.id}/diary`),
    );
    // Signing in empties the cache; that must not look like a broken link
    expect(screen.queryByText(/can't be opened/)).not.toBeInTheDocument();
    expect(requests).toContainEqual(
      expect.objectContaining({
        path: '/auth/register/invitation',
        body: { token, name: 'Lina' },
      }),
    );
  });

  it('asks for a name before calling the API', async () => {
    // Registering has no fake reply, so sending would fail the test
    const { user } = open();
    await user.click(
      await screen.findByRole('button', { name: /create account/i }),
    );
    expect(
      await screen.findByText('Enter at least 2 characters'),
    ).toBeVisible();
  });

  it('lets the invited person accept with one click', async () => {
    const { user, router } = open({
      ...known,
      signedIn: true,
      api: { 'POST /invitations/accept': joined },
    });
    await user.click(
      await screen.findByRole('button', { name: 'Accept invitation' }),
    );
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(`/clinics/${cedar.id}/diary`),
    );
  });

  it('sends a sign-in link to someone with an account', async () => {
    const { user, requests } = open({
      ...known,
      api: { 'POST /auth/magic-link': { success: true } },
    });
    await user.click(
      await screen.findByRole('button', { name: 'Email me a sign-in link' }),
    );
    expect(await screen.findByText(/check your inbox/i)).toBeVisible();
    expect(requests).toContainEqual(
      expect.objectContaining({
        path: '/auth/magic-link',
        body: { email: sampleUser.email, invitationToken: token },
      }),
    );
  });

  it('warns someone who is signed in to another account', async () => {
    open({ signedIn: true });
    expect(
      await screen.findByText(/signed in as sample@example.test/i),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Accept invitation' }),
    ).not.toBeInTheDocument();
  });

  it('says why an invitation cannot be accepted', async () => {
    const { user } = open({
      ...known,
      signedIn: true,
      api: { 'POST /invitations/accept': apiError(409, 'A patient here') },
    });
    await user.click(
      await screen.findByRole('button', { name: 'Accept invitation' }),
    );
    expect(await screen.findByText('A patient here')).toBeVisible();
  });

  it('explains a link that does not work any more', async () => {
    open({ api: { [PREVIEW]: apiError(404, 'Not valid any more') } });
    expect(await screen.findByText('Not valid any more')).toBeVisible();
  });

  it('offers to try again when the problem is not the link', async () => {
    let replies = 0;
    const { user } = open({
      api: {
        [PREVIEW]: () =>
          replies++ === 0
            ? apiError(503, 'Unavailable')
            : {
                clinicName: cedar.name,
                email: 'lina@example.test',
                roles: ['PATIENT'],
                hasAccount: false,
              },
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { name: 'Join Cedar Clinic' }),
    ).toBeVisible();
  });

  it('explains a link without a token, without calling the API', async () => {
    const { requests } = renderPage(<InvitePage />);
    expect(await screen.findByText('The link is incomplete.')).toBeVisible();
    expect(requests.filter((r) => r.method === 'POST')).toEqual([]);
  });
});
