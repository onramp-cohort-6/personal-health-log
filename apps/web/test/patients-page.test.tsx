import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PatientListResponse, Role } from '@repo/contracts';
import PatientsPage from '../app/(authenticated)/clinics/[clinicId]/patients/page';
import { cedar, harbour, membershipAt } from './fixtures';
import { apiError, renderPage } from './render';

/** Opens Cedar's patients page for someone with these roles there */
function renderPatients(roles: Role[], patientsReply?: object) {
  return renderPage(<PatientsPage />, {
    params: { clinicId: cedar.id },
    pathname: `/clinics/${cedar.id}/patients`,
    api: {
      'GET /clinics': {
        // Also a doctor at Harbour, which must not count at Cedar
        memberships: [
          membershipAt(harbour, 'DOCTOR'),
          membershipAt(cedar, ...roles),
        ],
      },
      ...(patientsReply && { 'GET /patients': patientsReply }),
    },
  });
}

const skeleton = (container: HTMLElement) =>
  container.querySelector('[data-slot="skeleton"]');

describe('PatientsPage', () => {
  it('shows a placeholder until the patients arrive', async () => {
    let arrive!: (response: PatientListResponse) => void;
    const reply = new Promise<PatientListResponse>((resolve) => {
      arrive = resolve;
    });
    const { container } = renderPatients(['DOCTOR'], reply);

    await screen.findByRole('heading', { name: 'My patients' });
    expect(skeleton(container)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    arrive({
      patients: [
        {
          id: '00000000-0000-4000-8000-0000000000b1',
          name: 'Rana',
          assignedAt: '2025-09-03T12:00:00.000Z',
        },
      ],
    });
    expect(await screen.findByRole('cell', { name: 'Rana' })).toBeVisible();
    expect(skeleton(container)).not.toBeInTheDocument();
  });

  it('finds a patient by name', async () => {
    const patient = (id: string, name: string) => ({
      id,
      name,
      assignedAt: '2026-09-03T12:00:00.000Z',
    });
    const { user } = renderPatients(['DOCTOR'], {
      patients: [patient(cedar.id, 'Rana'), patient(harbour.id, 'Karim')],
    });
    expect(await screen.findByRole('cell', { name: 'Rana' })).toBeVisible();

    const search = screen.getByLabelText('Search patients');
    await user.type(search, 'kar');
    expect(screen.queryByText('Rana')).not.toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Karim' })).toBeVisible();

    await user.type(search, 'x');
    expect(screen.getByText(/no patients match/i)).toBeVisible();
  });

  it('says so when no patients are assigned', async () => {
    const { requests } = renderPatients(['DOCTOR'], { patients: [] });

    expect(
      await screen.findByText(
        'No patients are assigned to you at this clinic.',
      ),
    ).toBeVisible();
    expect(requests).toContainEqual(
      expect.objectContaining({ path: '/patients', clinicId: cedar.id }),
    );
  });

  it('shows the error the API sends', async () => {
    renderPatients(['DOCTOR'], apiError(500, 'Internal server error'));

    expect(
      await screen.findByText('Something went wrong. Please try again.'),
    ).toBeVisible();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it.each<Role>(['PATIENT', 'ADMIN'])(
    'refuses the role %s and never asks for the patients',
    async (role) => {
      const { requests } = renderPatients([role]);

      expect(
        await screen.findByRole('heading', {
          name: "You don't have access to this page",
        }),
      ).toBeVisible();
      expect(requests.map((r) => r.path)).toEqual(['/clinics']);
    },
  );
});
