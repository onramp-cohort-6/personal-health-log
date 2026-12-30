import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { diaryToday, previousDay } from '@repo/time';
import ClinicDiaryPage from '../app/(authenticated)/clinics/[clinicId]/diary/page';
import {
  cedar,
  diaryDay,
  dueDose,
  headache,
  medicationCurrent,
  membershipAt,
} from './fixtures';
import { renderPage } from './render';

const zone = 'UTC';
const today = () => diaryToday(zone);
const MED = '77777777-7777-4777-8777-777777777777';

function renderDiary({
  date,
  day,
  api = {},
}: {
  date?: string;
  day: object | (() => object);
  api?: Record<string, object | (() => unknown)>;
}) {
  const shown = date ?? today();
  return renderPage(<ClinicDiaryPage />, {
    params: { clinicId: cedar.id },
    pathname: `/clinics/${cedar.id}/diary`,
    search: date ? `date=${date}` : undefined,
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
      [`GET /diary/days/${shown}`]: day,
      'GET /symptoms': { symptoms: [headache] },
      ...api,
    },
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Medication menu', () => {
  it('offers only Delete on a past day', async () => {
    const yesterday = previousDay(today());
    const { user } = renderDiary({
      date: yesterday,
      day: diaryDay(yesterday, [], [], [dueDose()]),
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Actions for Propranolol 50 mg',
      }),
    );
    expect(
      await screen.findByRole('menuitem', { name: 'Delete' }),
    ).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Stop' })).toBeNull();
  });

  it('greys out Delete when a dose is recorded', async () => {
    const { user } = renderDiary({
      day: diaryDay(today(), [], [], [dueDose({ canDelete: false })]),
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Actions for Propranolol 50 mg',
      }),
    );
    expect(
      await screen.findByRole('menuitem', { name: 'Delete' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Has recorded doses')).toBeVisible();
  });

  it('warns before stopping, including an unrecorded dose', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${today()}T09:00:00.000Z`));
    const { user } = renderDiary({
      day: diaryDay(
        today(),
        [],
        [],
        [
          dueDose({
            current: medicationCurrent({ startedOn: today() }),
          }),
        ],
      ),
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Actions for Propranolol 50 mg',
      }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Stop' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Stop Propranolol 50 mg?',
    });
    expect(
      within(dialog).getByText(/Nothing more will be due from now on/),
    ).toBeVisible();
    expect(
      within(dialog).getByText(/Today's 08:00 dose isn't recorded/),
    ).toBeVisible();
    expect(
      within(dialog).getByText(/will be removed from your diary/),
    ).toBeVisible();
  });

  it('deletes a medication with no recorded doses', async () => {
    let listed = diaryDay(today(), [], [], [dueDose()]);
    const { user, requests } = renderDiary({
      day: () => listed,
      api: {
        [`DELETE /medications/${MED}`]: () => {
          listed = diaryDay(today());
          return {};
        },
      },
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Actions for Propranolol 50 mg',
      }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete this medication?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Nothing due this day')).toBeVisible();
    expect(
      requests.find((request) => request.method === 'DELETE'),
    ).toMatchObject({ path: `/medications/${MED}` });
  });
});
