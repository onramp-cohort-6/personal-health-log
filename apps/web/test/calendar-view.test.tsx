import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { previousDay } from '@repo/time';
import ClinicDiaryPage from '../app/(authenticated)/clinics/[clinicId]/diary/page';
import {
  cedar,
  diaryCalendar,
  diaryDay,
  dueDose,
  entry,
  headache,
  membershipAt,
  sleep,
} from './fixtures';
import { apiError, pending, renderPage } from './render';

const today = () => '2026-12-20';
const monthOf = (date: string) => date.slice(0, 7);

function utcEntry(note: string, date: string) {
  return {
    ...entry(note),
    localDate: date,
    occurredAt: `${date}T13:30:00.000Z`,
    timeZone: 'UTC',
  };
}

function renderCalendar({
  date,
  calendar,
  day,
  api = {},
}: {
  date?: string;
  calendar?: object | (() => object);
  day?: object | (() => object);
  api?: Record<string, object | ((request: { body: unknown }) => unknown)>;
} = {}) {
  const shown = date ?? today();
  const month = monthOf(shown);
  return renderPage(<ClinicDiaryPage />, {
    params: { clinicId: cedar.id },
    pathname: `/clinics/${cedar.id}/diary`,
    search: date ? `view=calendar&date=${date}` : 'view=calendar',
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
      'GET /diary/calendar': calendar ?? diaryCalendar(month),
      [`GET /diary/days/${shown}`]: day ?? diaryDay(shown),
      'GET /symptoms': { symptoms: [headache] },
      ...api,
    },
  });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-20T12:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Calendar view', () => {
  it('shows a placeholder until the month arrives', async () => {
    const { container } = renderPage(<ClinicDiaryPage />, {
      params: { clinicId: cedar.id },
      pathname: `/clinics/${cedar.id}/diary`,
      search: 'view=calendar',
      api: {
        'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
        'GET /diary/calendar': pending,
        [`GET /diary/days/${today()}`]: pending,
        'GET /symptoms': pending,
      },
    });

    expect(await screen.findByRole('heading', { name: 'Diary' })).toBeVisible();
    expect(
      container.querySelector('[data-slot="skeleton"]'),
    ).toBeInTheDocument();
  });

  it('does not go back before the first month the diary accepts', async () => {
    renderCalendar({ date: '1900-01-15' });
    expect(
      await screen.findByRole('button', { name: 'Previous month' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeEnabled();
  });

  it('shows entry counts, marks today, and closes later days', async () => {
    const shown = today();
    renderCalendar({
      calendar: diaryCalendar(monthOf(shown), [{ date: shown, count: 2 }]),
    });

    expect(
      await screen.findByRole('button', { name: 'Show day' }),
    ).toBeVisible();
    const todayButton = screen.getByRole('button', {
      name: new RegExp(`${Number(shown.slice(8))} .*, 2 entries`),
    });
    expect(todayButton).toHaveAttribute('aria-current', 'date');
    expect(todayButton).toHaveTextContent('2');

    const tomorrow = new Date(`${shown}T12:00:00Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const next = tomorrow.toISOString().slice(0, 10);
    if (next.startsWith(monthOf(shown))) {
      expect(
        screen.getByRole('button', {
          name: new RegExp(`^${Number(next.slice(8))} `),
        }),
      ).toBeDisabled();
    }
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });

  it('opens a chosen day with its summary and entries', async () => {
    const yesterday = previousDay(today());
    const saved = utcEntry('Neck pain at the desk', yesterday);
    renderCalendar({
      date: yesterday,
      calendar: diaryCalendar(monthOf(yesterday), [
        { date: yesterday, count: 1 },
      ]),
      day: diaryDay(
        yesterday,
        [saved],
        [
          sleep({
            localDate: yesterday,
            bedAt: `${previousDay(yesterday)}T23:30:00.000Z`,
            wokeAt: `${yesterday}T07:00:00.000Z`,
            timeZone: 'UTC',
          }),
        ],
        [
          dueDose({
            scheduledTime: '08:00',
            record: {
              id: '99999999-9999-4999-8999-999999999999',
              status: 'TAKEN',
              takenAt: `${yesterday}T08:10:00.000Z`,
              timeZone: 'UTC',
            },
          }),
          dueDose({
            scheduledTime: '20:00',
            record: {
              id: '99999999-9999-4999-8999-999999999998',
              status: 'SKIPPED',
              takenAt: null,
              timeZone: 'UTC',
            },
          }),
        ],
      ),
    });

    expect(await screen.findByText('Neck pain at the desk')).toBeVisible();
    expect(screen.getByText('Slept 7 h 30 min')).toBeVisible();
    expect(screen.getByText('1 of 2 doses taken')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open day' })).toHaveAttribute(
      'href',
      `/clinics/${cedar.id}/diary?date=${yesterday}`,
    );
  });

  it('asks for another day when a date is chosen', async () => {
    const yesterday = previousDay(today());
    const { user, router } = renderCalendar();

    await screen.findByRole('button', { name: 'Show day' });
    await user.click(
      screen.getByRole('button', {
        name: new RegExp(`^${Number(yesterday.slice(8))} `),
      }),
    );
    expect(router.push).toHaveBeenCalledWith(
      `/clinics/${cedar.id}/diary?date=${yesterday}&view=calendar`,
    );
  });

  it('keeps the month while the chosen day loads', async () => {
    const { container } = renderCalendar({ day: pending });

    expect(
      await screen.findByRole('button', { name: 'Previous month' }),
    ).toBeVisible();
    expect(container.querySelector('[data-slot="skeleton"]')).toBeVisible();
  });

  it('keeps the month when the chosen day does not load', async () => {
    const { container } = renderCalendar({
      day: apiError(500, 'Internal server error'),
    });

    expect(
      await screen.findByText('Something went wrong. Please try again.'),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Previous month' }),
    ).toBeVisible();
    expect(
      container.querySelector('[data-slot="skeleton"]'),
    ).not.toBeInTheDocument();
  });

  it('edits an entry on the chosen day', async () => {
    const saved = utcEntry('Headache after lunch', today());
    const { user } = renderCalendar({
      calendar: diaryCalendar(monthOf(today()), [{ date: today(), count: 1 }]),
      day: diaryDay(today(), [saved]),
    });

    await user.click(
      await screen.findByRole('button', { name: 'Edit entry at 13:30' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Edit entry' }),
    ).toBeVisible();
  });

  it('deletes an entry and reloads the month counts', async () => {
    const saved = utcEntry('Headache after lunch', today());
    let listed = diaryDay(today(), [saved]);
    let counts = diaryCalendar(monthOf(today()), [{ date: today(), count: 1 }]);
    const { user, requests } = renderCalendar({
      calendar: () => counts,
      day: () => listed,
      api: {
        [`DELETE /entries/${saved.id}`]: () => {
          listed = diaryDay(today());
          counts = diaryCalendar(monthOf(today()));
          return new Response(null, { status: 204 });
        },
      },
    });

    await user.click(
      await screen.findByRole('button', { name: 'Delete entry at 13:30' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete this entry?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('No entries on this day')).toBeVisible();
    await waitFor(() =>
      expect(
        requests.filter((request) => request.path === '/diary/calendar').length,
      ).toBeGreaterThan(1),
    );
  });

  it('shows an error from the API', async () => {
    renderCalendar({
      calendar: apiError(500, 'Internal server error'),
    });
    expect(
      await screen.findByText('Something went wrong. Please try again.'),
    ).toBeVisible();
  });

  it('switches from the day view to the calendar', async () => {
    const { user, router } = renderPage(<ClinicDiaryPage />, {
      params: { clinicId: cedar.id },
      pathname: `/clinics/${cedar.id}/diary`,
      api: {
        'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
        [`GET /diary/days/${today()}`]: diaryDay(today()),
        'GET /symptoms': { symptoms: [headache] },
      },
    });

    await user.click(
      await screen.findByRole('button', { name: 'Show calendar' }),
    );
    expect(router.push).toHaveBeenCalledWith(
      `/clinics/${cedar.id}/diary?view=calendar`,
    );
  });
});
