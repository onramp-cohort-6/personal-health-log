import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@repo/contracts';
import ClinicMedicationsPage from '../app/(authenticated)/clinics/[clinicId]/medications/page';
import { cedar, harbour, medication, membershipAt } from './fixtures';
import { apiError, pending, renderPage } from './render';

const TODAY = '2026-12-20';
const earlier = medication({
  id: '88888888-8888-4888-8888-888888888880',
  dose: '25 mg',
  startedOn: '2025-11-01',
  endedOn: '2026-12-09',
});
const antibiotic = medication({
  id: '88888888-8888-4888-8888-888888888881',
  name: 'Amoxicillin',
  dose: '500 mg',
  times: [],
  startedOn: '2026-10-01',
  endedOn: '2026-10-07',
});
const LIST = {
  medications: [
    { versions: [medication(), earlier], canDelete: false },
    { versions: [antibiotic], canDelete: true },
  ],
};

const open = (
  api: Record<string, object> = {},
  { role = 'PATIENT' as Role, clinicId = cedar.id } = {},
) =>
  renderPage(<ClinicMedicationsPage />, {
    params: { clinicId },
    pathname: `/clinics/${clinicId}/medications`,
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, role)] },
      ...(role === 'PATIENT' &&
        clinicId === cedar.id && {
          'GET /medications': LIST,
        }),
      ...api,
    },
  });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(`${TODAY}T09:00:00.000Z`));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('The Medications page', () => {
  it('lists what is taken now, with earlier doses, and what was stopped', async () => {
    const { requests } = open();
    const now = await screen.findByRole('list', { name: 'Taking now' });
    expect(now).toHaveTextContent('Propranolol 50 mg');
    expect(now).toHaveTextContent('Every day at 08:00, 20:00');
    expect(now).toHaveTextContent('Since 1 Nov 2025');
    expect(within(now).getByText('Earlier doses (1)')).toBeVisible();
    expect(now).toHaveTextContent(
      '25 mg · Every day at 08:00, 20:00, 1 Nov 2025 to 9 Dec',
    );

    const stopped = screen.getByRole('list', { name: 'Stopped' });
    expect(stopped).toHaveTextContent('Amoxicillin 500 mg');
    expect(stopped).toHaveTextContent('When needed');
    expect(stopped).toHaveTextContent('1 Oct to 7 Oct');
    expect(requests.find(({ path }) => path === '/medications')?.clinicId).toBe(
      cedar.id,
    );
  });

  it('says when there are none', async () => {
    open({ 'GET /medications': { medications: [] } });
    expect(
      await screen.findByText('You take nothing at the moment'),
    ).toBeVisible();
    expect(screen.queryByText('Stopped')).not.toBeInTheDocument();
  });

  it('shows a placeholder until the list arrives', async () => {
    const { container } = open({ 'GET /medications': pending });
    expect(
      await screen.findByRole('heading', { name: 'Medications' }),
    ).toBeVisible();
    expect(container.querySelector('[data-slot="skeleton"]')).toBeVisible();
  });

  it('says what went wrong', async () => {
    open({ 'GET /medications': apiError(429, 'Too many requests.') });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests.',
    );
  });

  // Nothing else is faked, so asking for the list would fail these tests
  it.each([
    ['a doctor', { role: 'DOCTOR' as Role }],
    ['an admin', { role: 'ADMIN' as Role }],
    ['a patient of another clinic', { clinicId: harbour.id }],
  ])('is closed to %s', async (_who, as) => {
    open({}, as);
    expect(
      await screen.findByRole('heading', { name: /don't have access/i }),
    ).toBeVisible();
  });
});
