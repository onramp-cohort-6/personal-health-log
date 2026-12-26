import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Role } from '@repo/contracts';
import ClinicDashboardPage from '../app/(authenticated)/clinics/[clinicId]/page';
import { cedar, entry, harbour, membershipAt } from './fixtures';
import { apiError, pending, renderPage } from './render';

/** Opens a clinic's page for someone with these roles at Cedar */
const open = (
  roles: Role[],
  { clinic = cedar, entries }: { clinic?: typeof cedar; entries?: object } = {},
) =>
  renderPage(<ClinicDashboardPage />, {
    params: { clinicId: clinic.id },
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, ...roles)] },
      ...(entries && { 'GET /entries': entries }),
    },
  });

describe('ClinicDashboardPage', () => {
  it('shows nothing personal while loading', () => {
    renderPage(<ClinicDashboardPage />, {
      params: { clinicId: cedar.id },
      api: { 'GET /auth/me': pending, 'GET /clinics': pending },
    });
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it("shows the patient's entries at this clinic", async () => {
    const { requests } = open(['PATIENT'], {
      entries: { entries: [entry('Headache after lunch')] },
    });

    expect(await screen.findByText('Headache after lunch')).toBeVisible();
    expect(screen.getByText('Sun 6 Sept, 10:30')).toBeVisible();
    expect(requests).toContainEqual(
      expect.objectContaining({ path: '/entries', clinicId: cedar.id }),
    );
  });

  it('says when there are no entries', async () => {
    open(['PATIENT'], { entries: { entries: [] } });
    expect(
      await screen.findByText('You have no entries at this clinic yet.'),
    ).toBeVisible();
  });

  it('shows an error from the API', async () => {
    open(['PATIENT'], {
      entries: apiError(403, 'Not a member of this clinic'),
    });
    expect(
      await screen.findByText('Not a member of this clinic'),
    ).toBeVisible();
  });

  // Neither test fakes GET /entries, so asking for it would fail them
  it('points staff to their own pages and never asks for entries', async () => {
    open(['DOCTOR', 'ADMIN']);

    expect(
      await screen.findByRole('link', { name: 'See your patients' }),
    ).toHaveAttribute('href', `/clinics/${cedar.id}/patients`);
    expect(
      screen.getByRole('link', { name: 'See the members' }),
    ).toHaveAttribute('href', `/clinics/${cedar.id}/members`);
  });

  it('refuses a clinic the user does not belong to', async () => {
    open(['PATIENT'], { clinic: harbour });
    expect(
      await screen.findByRole('heading', { name: /don't have access/i }),
    ).toBeVisible();
  });
});
