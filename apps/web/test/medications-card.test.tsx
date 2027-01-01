import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { diaryToday, previousDay } from '@repo/time';
import ClinicDiaryPage from '../app/(authenticated)/clinics/[clinicId]/diary/page';
import {
  cedar,
  diaryDay,
  dueDose,
  headache,
  membershipAt,
  whenNeededDose,
} from './fixtures';
import { apiError, renderPage } from './render';

const zone = 'UTC';
const today = () => diaryToday(zone);
const MED = '77777777-7777-4777-8777-777777777777';
const NEEDED = '88888888-8888-4888-8888-888888888888';
const DOSE = '99999999-9999-4999-8999-999999999999';

function renderDiary({
  date,
  day,
  api = {},
}: {
  date?: string;
  day: object | (() => object);
  api?: Record<string, object | ((request: { body: unknown }) => unknown)>;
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

describe('Medications on the day view', () => {
  it('says when nothing is due', async () => {
    renderDiary({ day: diaryDay(today()) });
    expect(await screen.findByText('Nothing due this day')).toBeVisible();
    expect(screen.getByText('No when-needed medications')).toBeVisible();
  });

  it('shows the instructions until the dose is recorded', async () => {
    const record = {
      id: DOSE,
      status: 'SKIPPED' as const,
      takenAt: null,
      timeZone: zone,
    };
    renderDiary({
      day: diaryDay(
        today(),
        [],
        [],
        [
          dueDose({ instructions: 'After a meal' }),
          dueDose({
            instructions: 'After a meal',
            scheduledTime: '20:00',
            record,
          }),
        ],
        [whenNeededDose({ instructions: 'On an empty stomach' })],
      ),
    });
    const row = (time: string) =>
      screen.getByText(`Propranolol 50 mg, due ${time}`).closest('li');
    await screen.findByText('Propranolol 50 mg, due 20:00');
    expect(row('08:00')).toHaveTextContent('After a meal');
    expect(row('20:00')).not.toHaveTextContent('After a meal');
    expect(screen.getByText('On an empty stomach')).toBeVisible();
  });

  it('records a due dose as taken with the current time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${today()}T08:05:00.000Z`));
    const row = dueDose();
    let listed = diaryDay(today(), [], [], [row]);
    const { user, requests } = renderDiary({
      day: () => listed,
      api: {
        [`PUT /medications/${MED}/doses/due`]: () => {
          listed = diaryDay(
            today(),
            [],
            [],
            [
              dueDose({
                record: {
                  id: DOSE,
                  status: 'TAKEN',
                  takenAt: `${today()}T08:05:00.000Z`,
                  timeZone: zone,
                },
                canDelete: false,
              }),
            ],
          );
          return { id: DOSE };
        },
      },
    });

    await user.click(
      await screen.findByRole('button', {
        name: 'Taken Propranolol 50 mg 08:00',
      }),
    );
    expect(await screen.findByText('Taken at 08:05')).toBeVisible();
    expect(requests.find((request) => request.method === 'PUT')).toMatchObject({
      path: `/medications/${MED}/doses/due`,
      body: {
        localDate: today(),
        timeZone: zone,
        scheduledTime: '08:00',
        status: 'TAKEN',
        time: '08:05',
      },
    });
  });

  it.each([
    ['2026-12-21T00:30:00.000Z', { time: '00:30', nextMorning: false }],
    ['2026-12-21T04:02:00.000Z', { time: '04:02', nextMorning: true }],
  ])(
    'saves a dose ticked late on a page left open: %s',
    async (later, expected) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.setSystemTime(new Date('2026-12-20T23:10:00.000Z'));
      const { user, requests } = renderDiary({
        day: diaryDay(
          '2026-12-20',
          [],
          [],
          [dueDose({ scheduledTime: '23:00' })],
        ),
        api: { [`PUT /medications/${MED}/doses/due`]: { id: DOSE } },
      });
      const taken = await screen.findByRole('button', {
        name: 'Taken Propranolol 50 mg 23:00',
      });

      vi.setSystemTime(new Date(later));
      await user.click(taken);
      await waitFor(() =>
        expect(
          requests.find((request) => request.method === 'PUT')?.body,
        ).toMatchObject({ localDate: '2026-12-20', ...expected }),
      );
    },
  );

  it('asks for the time on a page left open for days', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-20T23:10:00.000Z'));
    const { user, requests } = renderDiary({
      day: diaryDay(
        '2026-12-20',
        [],
        [],
        [dueDose({ scheduledTime: '23:00' })],
      ),
    });
    const taken = await screen.findByRole('button', {
      name: 'Taken Propranolol 50 mg 23:00',
    });

    vi.setSystemTime(new Date('2026-12-23T09:00:00.000Z'));
    await user.click(taken);
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'Enter the time it was taken',
    );
    expect(requests.some((request) => request.method === 'PUT')).toBe(false);
  });

  it('records a due dose as skipped', async () => {
    const row = dueDose();
    let listed = diaryDay(today(), [], [], [row]);
    const { user, requests } = renderDiary({
      day: () => listed,
      api: {
        [`PUT /medications/${MED}/doses/due`]: () => {
          listed = diaryDay(
            today(),
            [],
            [],
            [
              dueDose({
                record: {
                  id: DOSE,
                  status: 'SKIPPED',
                  takenAt: null,
                  timeZone: zone,
                },
                canDelete: false,
              }),
            ],
          );
          return { id: DOSE };
        },
      },
    });

    await user.click(
      await screen.findByRole('button', {
        name: 'Skipped Propranolol 50 mg 08:00',
      }),
    );
    expect(await screen.findByText('Skipped')).toBeVisible();
    expect(requests.find((request) => request.method === 'PUT')).toMatchObject({
      path: `/medications/${MED}/doses/due`,
      body: {
        localDate: today(),
        timeZone: zone,
        scheduledTime: '08:00',
        status: 'SKIPPED',
      },
    });
  });

  it('asks for the time on a past day', async () => {
    const yesterday = previousDay(today());
    const { user } = renderDiary({
      date: yesterday,
      day: diaryDay(yesterday, [], [], [dueDose()]),
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Taken Propranolol 50 mg 08:00',
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Taken Propranolol 50 mg',
    });
    expect(within(dialog).getByLabelText('Taken at')).toHaveValue('08:00');
  });

  it('shows the real date of a time after midnight, and keeps it when the save fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-22T12:00:00.000Z'));
    let fail = true;
    const { user, requests } = renderDiary({
      date: '2026-12-20',
      day: diaryDay(
        '2026-12-20',
        [],
        [],
        [dueDose({ scheduledTime: '23:00' })],
      ),
      api: {
        [`PUT /medications/${MED}/doses/due`]: () =>
          fail ? apiError(500, 'Broken') : { id: DOSE },
      },
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Taken Propranolol 50 mg 23:00',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    const time = within(dialog).getByLabelText('Taken at');
    await user.clear(time);
    await user.type(time, '00:20');
    expect(dialog).toHaveTextContent('Saved as 00:20 on 2026-12-21');

    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Something went wrong/)).toBeVisible();
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(time).toHaveValue('00:20');

    fail = false;
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(requests.filter(({ method }) => method === 'PUT')).toHaveLength(2);
  });

  it('asks when a dose is ticked more than 4 hours early', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${today()}T09:00:00.000Z`));
    const yesterday = previousDay(today());
    const { user } = renderDiary({
      day: diaryDay(today(), [], [], [dueDose({ scheduledTime: '20:00' })]),
      api: {
        [`GET /diary/days/${yesterday}`]: diaryDay(
          yesterday,
          [],
          [],
          [dueDose({ scheduledTime: '20:00' })],
        ),
      },
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Taken Propranolol 50 mg 20:00',
      }),
    );
    expect(
      await screen.findByRole('dialog', {
        name: 'This dose is due tonight at 20:00.',
      }),
    ).toBeVisible();
    expect(
      await screen.findByRole('button', { name: "It was last night's" }),
    ).toBeVisible();
  });

  it('records a when-needed dose', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${today()}T09:00:00.000Z`));
    let listed = diaryDay(today(), [], [], [], [whenNeededDose()]);
    const { user, requests } = renderDiary({
      day: () => listed,
      api: {
        [`POST /medications/${NEEDED}/doses`]: () => {
          listed = diaryDay(
            today(),
            [],
            [],
            [],
            [
              whenNeededDose({
                records: [
                  {
                    id: DOSE,
                    takenAt: `${today()}T09:00:00.000Z`,
                    timeZone: zone,
                  },
                ],
                canDelete: false,
              }),
            ],
          );
          return { id: DOSE };
        },
      },
    });
    await user.click(
      await screen.findByRole('button', { name: 'Record Ibuprofen 200 mg' }),
    );
    expect(await screen.findByText('Taken at 09:00')).toBeVisible();
    expect(requests.find((request) => request.method === 'POST')).toMatchObject(
      {
        path: `/medications/${NEEDED}/doses`,
        body: { localDate: today(), timeZone: zone, time: '09:00' },
      },
    );
  });

  it('asks before undoing a dose that cannot be recorded again', async () => {
    const row = dueDose({
      dose: '50 mg',
      record: {
        id: DOSE,
        status: 'TAKEN',
        takenAt: `${today()}T08:05:00.000Z`,
        timeZone: zone,
      },
      replacedBy: { dose: '100 mg', times: ['08:00', '20:00'] },
      canDelete: false,
    });
    const { user } = renderDiary({
      day: diaryDay(today(), [], [], [row]),
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Undo Propranolol 50 mg 08:00',
      }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Undo this 50 mg dose?' }),
    ).toBeVisible();
    expect(screen.getByText(/can't be recorded as 50 mg again/)).toBeVisible();
  });

  it('reloads the day when no answer arrives', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${today()}T08:05:00.000Z`));
    let loads = 0;
    const { user } = renderDiary({
      day: () => {
        loads += 1;
        return diaryDay(today(), [], [], [dueDose()]);
      },
      api: {
        [`PUT /medications/${MED}/doses/due`]: () => {
          throw new TypeError('Failed to fetch');
        },
      },
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Taken Propranolol 50 mg 08:00',
      }),
    );
    expect(
      await screen.findByText('No answer arrived. The save may have worked.'),
    ).toBeVisible();
    await waitFor(() => expect(loads).toBeGreaterThan(1));
  });
});
