import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MembershipResponse, Role } from '@repo/contracts';
import DashboardPage from '../app/(authenticated)/dashboard/page';
import { cedar, harbour, membershipAt } from './fixtures';
import { pending, renderPage } from './render';

const open = (...memberships: MembershipResponse[]) =>
  renderPage(<DashboardPage />, { api: { 'GET /clinics': { memberships } } });

describe('DashboardPage', () => {
  it('shows neither clinics nor the empty state while loading', () => {
    renderPage(<DashboardPage />, {
      api: { 'GET /auth/me': pending, 'GET /clinics': pending },
    });
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('tells someone without a clinic whom to ask', async () => {
    const { router } = open();

    expect(
      await screen.findByRole('heading', { name: 'No clinic yet' }),
    ).toBeVisible();
    expect(
      screen.getByText(/ask your clinic for an invitation/i),
    ).toBeVisible();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it.each<[Role, string]>([
    ['PATIENT', `/clinics/${cedar.id}/diary`],
    ['DOCTOR', `/clinics/${cedar.id}/patients`],
    ['ADMIN', `/clinics/${cedar.id}/members`],
  ])('sends a %s with one clinic straight there', async (role, home) => {
    const { router } = open(membershipAt(cedar, role));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(home));
  });

  it('opens the clinic last used in this browser', async () => {
    window.localStorage.setItem('phl:last-clinic', harbour.id);
    const { router } = open(
      membershipAt(cedar, 'PATIENT'),
      membershipAt(harbour, 'PATIENT'),
    );
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(
        `/clinics/${harbour.id}/diary`,
      ),
    );
  });

  it('lets a doctor with several clinics choose one', async () => {
    const { router } = open(
      membershipAt(cedar, 'DOCTOR', 'ADMIN'),
      membershipAt(harbour, 'PATIENT'),
    );

    expect(
      await screen.findByRole('heading', { name: 'Your clinics' }),
    ).toBeVisible();
    expect(screen.getByText('Doctor, Clinic admin')).toBeVisible();
    const links = screen
      .getAllByRole('link')
      .map((a) => [a.textContent, a.getAttribute('href')]);
    expect(links).toEqual([
      ['My patients', `/clinics/${cedar.id}/patients`],
      ['Members', `/clinics/${cedar.id}/members`],
      ['My diary', `/clinics/${harbour.id}/diary`],
    ]);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
