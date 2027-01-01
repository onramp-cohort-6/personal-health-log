import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@repo/contracts';
import ClinicMedicationsPage from '../app/(authenticated)/clinics/[clinicId]/medications/page';
import {
  cedar,
  diaryDay,
  dueDose,
  harbour,
  medication,
  membershipAt,
} from './fixtures';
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
    {
      versions: [medication({ instructions: 'After a meal' }), earlier],
      canDelete: false,
    },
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
          [`GET /diary/days/${TODAY}`]: diaryDay(TODAY, [], [], [dueDose()]),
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
    expect(within(now).getByText('After a meal')).toBeVisible();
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

  it('stops one, after a warning about a dose that is not recorded', async () => {
    const { user, requests } = open({
      [`POST /medications/${medication().id}/stop`]: new Response(null, {
        status: 204,
      }),
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Actions for Propranolol 50 mg',
      }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Stop' }));
    expect(
      await screen.findByText(/Today's 08:00 dose isn't recorded/),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    // The list is loaded again afterwards
    await waitFor(() =>
      expect(
        requests.filter(({ path }) => path === '/medications'),
      ).toHaveLength(2),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  // Otherwise the warning about a dose that is not recorded would be missing
  it('keeps Edit and Stop closed until the doses of today are known', async () => {
    let down = true;
    const { user } = open({
      [`GET /diary/days/${TODAY}`]: () =>
        down
          ? apiError(500, 'Internal server error')
          : diaryDay(TODAY, [], [], [dueDose()]),
    });
    const actions = { name: 'Actions for Propranolol 50 mg' };
    await user.click(await screen.findByRole('button', actions));
    for (const name of ['Edit', 'Stop']) {
      expect(await screen.findByRole('menuitem', { name })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    }
    await user.keyboard('{Escape}');
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Today's doses did not load",
    );
    expect(
      screen.getByRole('button', { name: 'Add medication' }),
    ).toBeEnabled();

    down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    await user.click(screen.getByRole('button', actions));
    await user.click(await screen.findByRole('menuitem', { name: 'Stop' }));
    expect(
      await screen.findByText(/Today's 08:00 dose isn't recorded/),
    ).toBeVisible();
  });

  it('offers only Delete for a stopped one', async () => {
    const { user } = open();
    await user.click(
      await screen.findByRole('button', {
        name: 'Actions for Amoxicillin 500 mg',
      }),
    );
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['Delete']);
  });

  it('says when there are none, and adds one from today', async () => {
    const { user } = open({ 'GET /medications': { medications: [] } });
    expect(
      await screen.findByText('You take nothing at the moment'),
    ).toBeVisible();
    expect(screen.queryByText('Stopped')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add medication' }));
    expect(await screen.findByText(/Start day: Today\./)).toBeVisible();
  });

  it('shows a placeholder until the list arrives', async () => {
    const { container } = open({ 'GET /medications': pending });
    expect(
      await screen.findByRole('heading', { name: 'Medications' }),
    ).toBeVisible();
    expect(container.querySelector('[data-slot="skeleton"]')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Add medication' }),
    ).toBeDisabled();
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
