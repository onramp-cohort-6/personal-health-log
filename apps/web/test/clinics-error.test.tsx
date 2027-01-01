import type { ComponentType } from 'react';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ClinicHomePage from '../app/(authenticated)/clinics/[clinicId]/page';
import ClinicDiaryPage from '../app/(authenticated)/clinics/[clinicId]/diary/page';
import ClinicMedicationsPage from '../app/(authenticated)/clinics/[clinicId]/medications/page';
import MembersPage from '../app/(authenticated)/clinics/[clinicId]/members/page';
import PatientsPage from '../app/(authenticated)/clinics/[clinicId]/patients/page';
import { cedar, harbour, membershipAt } from './fixtures';
import { apiError, renderPage } from './render';

const NO_ACCESS = { name: /don't have access/i };

describe('A clinic page when the clinics do not load', () => {
  it.each<[string, ComponentType]>([
    ['clinic home', ClinicHomePage],
    ['diary', ClinicDiaryPage],
    ['medications', ClinicMedicationsPage],
    ['members', MembersPage],
    ['patients', PatientsPage],
  ])('says so on the %s page, and tries again', async (_name, Page) => {
    let down = true;
    const { user, requests } = renderPage(<Page />, {
      params: { clinicId: cedar.id },
      api: {
        // In the end this user turns out to belong to another clinic
        'GET /clinics': () =>
          down
            ? apiError(500, 'Internal server error')
            : { memberships: [membershipAt(harbour, 'PATIENT')] },
      },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
    expect(screen.queryByRole('heading', NO_ACCESS)).toBeNull();

    down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', NO_ACCESS)).toBeVisible();
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(requests.filter(({ path }) => path === '/clinics')).toHaveLength(2);
  });
});
