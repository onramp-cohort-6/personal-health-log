import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Role } from '@repo/contracts';
import ClinicHomePage from '../app/(authenticated)/clinics/[clinicId]/page';
import { cedar, harbour, membershipAt } from './fixtures';
import { pending, renderPage } from './render';

/** Opens a clinic's address for someone with these roles at Cedar */
const open = (roles: Role[], clinic = cedar) =>
  renderPage(<ClinicHomePage />, {
    params: { clinicId: clinic.id },
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, ...roles)] },
    },
  });

describe('ClinicHomePage', () => {
  it('shows a placeholder while loading', () => {
    renderPage(<ClinicHomePage />, {
      params: { clinicId: cedar.id },
      api: { 'GET /auth/me': pending, 'GET /clinics': pending },
    });
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it.each<[Role[], string]>([
    [['PATIENT'], `/clinics/${cedar.id}/diary`],
    [['DOCTOR'], `/clinics/${cedar.id}/patients`],
    [['ADMIN'], `/clinics/${cedar.id}/members`],
    [['DOCTOR', 'ADMIN'], `/clinics/${cedar.id}/patients`],
  ])('sends %j to %s', async (roles, home) => {
    const { router } = open(roles);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(home));
  });

  it('refuses a clinic the user does not belong to', async () => {
    open(['PATIENT'], harbour);
    expect(
      await screen.findByRole('heading', { name: /don't have access/i }),
    ).toBeVisible();
  });
});
