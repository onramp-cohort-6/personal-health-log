import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { diaryToday } from '@repo/time';
import ClinicDiaryPage from '../app/(authenticated)/clinics/[clinicId]/diary/page';
import { cedar, diaryDay, headache, membershipAt, sleep } from './fixtures';
import { apiError, renderPage } from './render';

const zone = 'UTC';
const today = () => diaryToday(zone);

function nightOn(date: string) {
  const bed = new Date(`${date}T00:00:00.000Z`);
  bed.setUTCDate(bed.getUTCDate() - 1);
  bed.setUTCHours(23, 30);
  return sleep({
    bedAt: bed.toISOString(),
    wokeAt: `${date}T07:00:00.000Z`,
    localDate: date,
    timeZone: 'UTC',
  });
}

function renderDiary({
  day,
  save,
  edit,
  remove,
}: {
  day: object | (() => object);
  save?: object | ((request: { body: unknown }) => unknown);
  edit?: object | ((request: { body: unknown }) => unknown);
  remove?: object | (() => unknown);
}) {
  const period = nightOn(today());
  return renderPage(<ClinicDiaryPage />, {
    params: { clinicId: cedar.id },
    pathname: `/clinics/${cedar.id}/diary`,
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
      [`GET /diary/days/${today()}`]: day,
      'GET /symptoms': { symptoms: [headache] },
      ...(save && { 'POST /sleep': save }),
      ...(edit && { [`PUT /sleep/${period.id}`]: edit }),
      ...(remove && { [`DELETE /sleep/${period.id}`]: remove }),
    },
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Sleep on the day view', () => {
  it('says when no sleep is recorded', async () => {
    renderDiary({ day: diaryDay(today()) });
    expect(await screen.findByText('No sleep recorded')).toBeVisible();
  });

  it('shows each period and the total', async () => {
    const period = nightOn(today());
    renderDiary({ day: diaryDay(today(), [], [period]) });
    expect(await screen.findByText('Slept 7 h 30 min')).toBeVisible();
    expect(screen.getByText(/23:30 to .* 07:00 · 7 h 30 min/)).toBeVisible();
  });

  it('shows how the times were read before saving', async () => {
    const { user } = renderDiary({ day: diaryDay(today()) });
    await user.click(await screen.findByRole('button', { name: 'Add sleep' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add sleep' });
    await user.type(within(dialog).getByLabelText('Fell asleep'), '23:30');
    await user.type(within(dialog).getByLabelText('Woke up'), '07:00');
    expect(
      within(dialog).getByText(/23:30 to .* 07:00 · 7 h 30 min/),
    ).toBeVisible();
  });

  it('adds a period and reloads the day', async () => {
    const period = nightOn(today());
    let listed = diaryDay(today());
    const { user, requests } = renderDiary({
      day: () => listed,
      save: () => {
        listed = diaryDay(today(), [], [period]);
        return period;
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Add sleep' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add sleep' });
    await user.type(within(dialog).getByLabelText('Fell asleep'), '23:30');
    await user.type(within(dialog).getByLabelText('Woke up'), '07:00');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save sleep' }),
    );

    expect(await screen.findByText('Slept 7 h 30 min')).toBeVisible();
    expect(requests.find((request) => request.method === 'POST')).toMatchObject(
      {
        path: '/sleep',
        body: {
          localDate: today(),
          timeZone: zone,
          bedTime: '23:30',
          wokeTime: '07:00',
        },
      },
    );
  });

  it("says tonight's sleep waits until 4 am", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-28T01:00:00.000Z'));
    expect(diaryToday(zone)).toBe('2026-12-27');

    const { user } = renderPage(<ClinicDiaryPage />, {
      params: { clinicId: cedar.id },
      pathname: `/clinics/${cedar.id}/diary`,
      api: {
        'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
        'GET /diary/days/2026-12-27': diaryDay('2026-12-27'),
        'GET /symptoms': { symptoms: [headache] },
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Add sleep' }));
    expect(
      await screen.findByText(
        'Woke up after midnight tonight? You can add that sleep from 4 am.',
      ),
    ).toBeVisible();
  });

  it('opens the saved times for editing', async () => {
    const period = nightOn(today());
    const { user } = renderDiary({
      day: diaryDay(today(), [], [period]),
      edit: period,
    });
    await user.click(await screen.findByRole('button', { name: /Edit sleep/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit sleep' });
    expect(within(dialog).getByLabelText('Fell asleep')).toHaveValue('23:30');
    expect(within(dialog).getByLabelText('Woke up')).toHaveValue('07:00');
  });

  it('asks before deleting, then reloads the day', async () => {
    const period = nightOn(today());
    let listed = diaryDay(today(), [], [period]);
    const { user } = renderDiary({
      day: () => listed,
      remove: () => {
        listed = diaryDay(today());
        return {};
      },
    });

    await user.click(
      await screen.findByRole('button', { name: /Delete sleep/ }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete this sleep?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('No sleep recorded')).toBeVisible();
  });

  it('keeps the times when the save fails', async () => {
    const { user } = renderDiary({
      day: diaryDay(today()),
      save: apiError(409, 'This overlaps sleep from 23:30 to 07:00.'),
    });
    await user.click(await screen.findByRole('button', { name: 'Add sleep' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add sleep' });
    await user.type(within(dialog).getByLabelText('Fell asleep'), '23:30');
    await user.type(within(dialog).getByLabelText('Woke up'), '07:00');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save sleep' }),
    );
    expect(
      await screen.findByText('This overlaps sleep from 23:30 to 07:00.'),
    ).toBeVisible();
    expect(within(dialog).getByLabelText('Fell asleep')).toHaveValue('23:30');
  });

  it('reloads the day when no answer arrives', async () => {
    let loads = 0;
    const { user } = renderDiary({
      day: () => {
        loads += 1;
        return diaryDay(today());
      },
      save: () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Add sleep' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add sleep' });
    await user.type(within(dialog).getByLabelText('Fell asleep'), '23:30');
    await user.type(within(dialog).getByLabelText('Woke up'), '07:00');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save sleep' }),
    );
    expect(
      await screen.findByText('No answer arrived. The save may have worked.'),
    ).toBeVisible();
    await waitFor(() => expect(loads).toBeGreaterThan(1));
  });
});
