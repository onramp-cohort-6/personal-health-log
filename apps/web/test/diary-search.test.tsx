import { screen, waitFor } from '@testing-library/react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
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
  api = {},
}: {
  search?: object | ((request: { body: unknown }) => unknown);
  day?: object | (() => unknown);
  api?: Record<string, object>;
} = {}) {
  return renderPage(<ClinicDiaryPage />, {
    params: { clinicId: cedar.id },
    pathname: `/clinics/${cedar.id}/diary`,
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
      [`GET /diary/days/${today()}`]: day ?? diaryDay(today()),
      'GET /symptoms': { symptoms: [headache] },
      ...(search && { 'POST /diary/search': search }),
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

  it('scrolls to the entry again when the same result is opened twice', async () => {
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    onTestFinished(() => scrolled.mockRestore());
    const saved = utcEntry('Neck pain at the desk');
    const { user, visit } = renderDiary({
      search: diarySearch([saved]),
      day: diaryDay(today(), [saved]),
    });
    const open = async () => {
      await user.type(await screen.findByLabelText('Search'), ' desk');
      await vi.advanceTimersByTimeAsync(300);
      await user.click(
        await screen.findByRole('button', { name: 'Go to entry at 13:30' }),
      );
      visit(`entry=${saved.id}`);
    };
    await open();
    expect(scrolled).toHaveBeenCalledTimes(1);

    await open();
    expect(scrolled).toHaveBeenCalledTimes(2);
    expect(scrolled.mock.contexts[1]).toHaveAttribute(
      'id',
      `entry-${saved.id}`,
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

  it('loads the next page once, and shows a failure', async () => {
    const [one, two] = [utcEntry('Desk one'), utcEntry('Desk two')];
    let fail = true;
    const { user, requests } = renderDiary({
      search: ({ body }) => {
        if (!(body as { cursor?: string }).cursor) {
          return { entries: [one], nextCursor: one.id };
        }
        return fail
          ? apiError(409, 'The results have changed. Search again.')
          : { entries: [two], nextCursor: null };
      },
    });
    await user.type(await screen.findByLabelText('Search'), 'desk');
    await vi.advanceTimersByTimeAsync(300);
    const more = await screen.findByRole('button', { name: 'More results' });
    await user.click(more);
    expect(
      await screen.findByText('The results have changed. Search again.'),
    ).toBeVisible();

    fail = false;
    await user.dblClick(more);
    expect(await screen.findByText('Desk two')).toBeVisible();
    expect(screen.getAllByText('Desk two')).toHaveLength(1);
    expect(
      requests.filter(
        ({ body }) => (body as { cursor?: string } | undefined)?.cursor,
      ),
    ).toHaveLength(2);
  });

  it('keeps an unsaved entry while searching', async () => {
    const { user } = renderDiary({ search: diarySearch() });
    await user.type(await screen.findByLabelText('Note'), 'Half written');
    await user.type(screen.getByLabelText('Search'), 'desk');
    await vi.advanceTimersByTimeAsync(300);
    expect(await screen.findByText('No matching entries')).toBeVisible();
    expect(screen.getByLabelText('Note')).not.toBeVisible();

    await user.clear(screen.getByLabelText('Search'));
    expect(screen.getByLabelText('Note')).toBeVisible();
    expect(screen.getByLabelText('Note')).toHaveValue('Half written');
  });

  it('does not carry an unsaved entry to another day', async () => {
    const before = '2026-12-19';
    const { user, visit } = renderDiary({
      api: { [`GET /diary/days/${before}`]: diaryDay(before) },
    });
    // Both days are loaded, so nothing but the day changes below
    await screen.findByLabelText('Note');
    visit(`date=${before}`);
    expect(await screen.findByText('Back to today')).toBeVisible();
    visit('');
    await user.type(await screen.findByLabelText('Note'), 'Half written');

    visit(`date=${before}`);
    expect(await screen.findByText('Back to today')).toBeVisible();
    expect(screen.getByLabelText('Note')).toHaveValue('');
  });

  it('keeps an unsaved entry when a reload of the day fails', async () => {
    let down = false;
    const { user } = renderDiary({
      day: () =>
        down ? apiError(500, 'Internal server error') : diaryDay(today()),
    });
    await user.type(await screen.findByLabelText('Note'), 'Half written');
    down = true;
    await vi.advanceTimersByTimeAsync(10_000);
    window.dispatchEvent(new Event('focus'));
    expect(
      await screen.findByText('Something went wrong. Please try again.'),
    ).toBeVisible();
    expect(screen.getByLabelText('Note')).toHaveValue('Half written');
  });

  it('says when there are too many words, without asking the API', async () => {
    const { user, requests } = renderDiary({ search: diarySearch() });
    await user.type(
      await screen.findByLabelText('Search'),
      'a b c d e f g h i j k',
    );
    await vi.advanceTimersByTimeAsync(300);
    expect(
      await screen.findByText('Search for at most 10 words'),
    ).toBeVisible();
    expect(requests.some(({ path }) => path === '/diary/search')).toBe(false);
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
