import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ClinicDiaryPage from '../app/(authenticated)/clinics/[clinicId]/diary/page';
import {
  cedar,
  diaryDay,
  diarySearch,
  entry,
  headache,
  membershipAt,
} from './fixtures';
import { apiError, pending, renderPage } from './render';

const today = () => '2026-12-20';

function utcEntry(note: string, date = today()) {
  return {
    ...entry(note),
    localDate: date,
    occurredAt: `${date}T13:30:00.000Z`,
    timeZone: 'UTC',
  };
}

function renderDiary({
  search,
  day,
}: {
  search?: object | ((request: { body: unknown }) => unknown);
  day?: object;
} = {}) {
  return renderPage(<ClinicDiaryPage />, {
    params: { clinicId: cedar.id },
    pathname: `/clinics/${cedar.id}/diary`,
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
      [`GET /diary/days/${today()}`]: day ?? diaryDay(today()),
      'GET /symptoms': { symptoms: [headache] },
      ...(search && { 'POST /diary/search': search }),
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

describe('Diary search', () => {
  it('waits for a pause, then shows matching entries by day', async () => {
    const saved = utcEntry('Neck pain at the desk');
    const { user, requests } = renderDiary({
      search: diarySearch([saved]),
    });

    await screen.findByLabelText('Search');
    await user.type(screen.getByLabelText('Search'), 'desk');
    expect(requests.some((request) => request.path === '/diary/search')).toBe(
      false,
    );

    await vi.advanceTimersByTimeAsync(300);
    expect(await screen.findByText('Neck pain at the desk')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Today' })).toBeVisible();
    expect(
      requests.find((request) => request.path === '/diary/search'),
    ).toMatchObject({
      clinicId: cedar.id,
      body: { words: 'desk' },
    });
  });

  it('says when nothing matches', async () => {
    const { user } = renderDiary({ search: diarySearch() });
    await screen.findByLabelText('Search');
    await user.type(screen.getByLabelText('Search'), 'migraine');
    await vi.advanceTimersByTimeAsync(300);
    expect(await screen.findByText('No matching entries')).toBeVisible();
  });

  it('opens the day with the entry highlighted, and goes back to the results', async () => {
    const saved = utcEntry('Neck pain at the desk');
    const { user, router } = renderDiary({
      search: diarySearch([saved]),
      day: diaryDay(today(), [saved]),
    });

    await screen.findByLabelText('Search');
    await user.type(screen.getByLabelText('Search'), 'desk');
    await vi.advanceTimersByTimeAsync(300);
    await user.click(
      await screen.findByRole('button', { name: 'Go to entry at 13:30' }),
    );
    expect(router.push).toHaveBeenCalledWith(
      `/clinics/${cedar.id}/diary?entry=${saved.id}`,
    );
  });

  it('shows a placeholder until the results arrive', async () => {
    const { user, container } = renderDiary({ search: pending });
    await screen.findByLabelText('Search');
    await user.type(screen.getByLabelText('Search'), 'desk');
    await vi.advanceTimersByTimeAsync(300);
    await waitFor(() =>
      expect(
        container.querySelector('[data-slot="skeleton"]'),
      ).toBeInTheDocument(),
    );
  });

  it('shows an error from the API', async () => {
    const { user } = renderDiary({
      search: apiError(500, 'Internal server error'),
    });
    await screen.findByLabelText('Search');
    await user.type(screen.getByLabelText('Search'), 'desk');
    await vi.advanceTimersByTimeAsync(300);
    expect(
      await screen.findByText('Something went wrong. Please try again.'),
    ).toBeVisible();
  });
});
