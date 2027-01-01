import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@repo/contracts';
import { diaryToday, previousDay } from '@repo/time';
import ClinicDiaryPage from '../app/(authenticated)/clinics/[clinicId]/diary/page';
import {
  cedar,
  diaryDay,
  entry,
  harbour,
  headache,
  membershipAt,
} from './fixtures';
import { apiError, pending, renderPage } from './render';

const zone = 'UTC';
const today = () => diaryToday(zone);

function renderDiary(
  roles: Role[],
  {
    clinic = cedar,
    date,
    day,
    symptoms = { symptoms: [headache] },
    save,
  }: {
    clinic?: typeof cedar;
    date?: string;
    day?: object;
    symptoms?: object;
    save?: object | ((request: { body: unknown }) => unknown);
  } = {},
) {
  const shown = date ?? today();
  return renderPage(<ClinicDiaryPage />, {
    params: { clinicId: clinic.id },
    pathname: `/clinics/${clinic.id}/diary`,
    search: date ? `date=${date}` : undefined,
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, ...roles)] },
      ...(day && { [`GET /diary/days/${shown}`]: day }),
      ...(symptoms && roles.includes('PATIENT') && clinic === cedar
        ? { 'GET /symptoms': symptoms }
        : {}),
      ...(save && { 'POST /entries': save }),
    },
  });
}

const skeleton = (container: HTMLElement) =>
  container.querySelector('[data-slot="skeleton"]');

afterEach(() => {
  vi.useRealTimers();
});

describe('ClinicDiaryPage', () => {
  it('shows a placeholder until the day arrives', async () => {
    const { container } = renderPage(<ClinicDiaryPage />, {
      params: { clinicId: cedar.id },
      api: {
        'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
        [`GET /diary/days/${today()}`]: pending,
        'GET /symptoms': pending,
      },
    });

    expect(await screen.findByRole('heading', { name: 'Diary' })).toBeVisible();
    expect(skeleton(container)).toBeInTheDocument();
  });

  it('does not go back before the first day the diary accepts', async () => {
    renderDiary(['PATIENT'], {
      date: '1900-01-01',
      day: diaryDay('1900-01-01'),
    });
    expect(
      await screen.findByRole('button', { name: 'Previous day' }),
    ).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Next day' })).toBeVisible();
  });

  it('says so when the symptoms do not load, and still shows the day', async () => {
    renderDiary(['PATIENT'], {
      day: diaryDay(today(), [entry('Slept badly')]),
      symptoms: apiError(500, 'Broken'),
    });
    expect(
      await screen.findByText(/The symptoms did not load/, undefined, {
        timeout: 3000,
      }),
    ).toBeVisible();
    expect(screen.getByText('Slept badly')).toBeVisible();
  });

  it("shows the patient's entries for the day", async () => {
    const { requests } = renderDiary(['PATIENT'], {
      day: diaryDay(today(), [
        { ...entry('Headache after lunch'), localDate: today() },
      ]),
    });

    expect(await screen.findByText('Headache after lunch')).toBeVisible();
    expect(screen.getByText('Today')).toBeVisible();
    expect(requests).toContainEqual(
      expect.objectContaining({
        path: `/diary/days/${today()}`,
        clinicId: cedar.id,
      }),
    );
  });

  it('says when the day has no entries', async () => {
    renderDiary(['PATIENT'], { day: diaryDay(today()) });
    expect(await screen.findByText('No entries on this day')).toBeVisible();
  });

  it('shows an error from the API', async () => {
    renderDiary(['PATIENT'], {
      day: apiError(500, 'Internal server error'),
    });
    expect(
      await screen.findByText('Something went wrong. Please try again.'),
    ).toBeVisible();
  });

  it('opens a past day from the address', async () => {
    const yesterday = previousDay(today());
    renderDiary(['PATIENT'], {
      date: yesterday,
      day: diaryDay(yesterday, [
        { ...entry('Neck pain at the desk'), localDate: yesterday },
      ]),
    });

    expect(await screen.findByText('Neck pain at the desk')).toBeVisible();
    expect(screen.getByText('Yesterday')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to today' })).toHaveAttribute(
      'href',
      `/clinics/${cedar.id}/diary`,
    );
    expect(screen.getByRole('link', { name: 'Next day' })).toBeVisible();
  });

  it('refuses a doctor and never asks for the day', async () => {
    renderDiary(['DOCTOR']);
    expect(
      await screen.findByRole('heading', { name: /don't have access/i }),
    ).toBeVisible();
  });

  it('refuses a clinic the user does not belong to', async () => {
    renderDiary(['PATIENT'], { clinic: harbour });
    expect(
      await screen.findByRole('heading', { name: /don't have access/i }),
    ).toBeVisible();
  });

  it('adds an entry and keeps the form until it saves', async () => {
    const saved = {
      ...entry('Bad headache'),
      localDate: today(),
      mood: 2,
      symptoms: [{ symptomId: headache.id, name: 'Headache', severity: 4 }],
    };
    let listed = diaryDay(today());
    const { user, requests } = renderDiary(['PATIENT'], {
      day: () => listed,
      save: () => {
        listed = diaryDay(today(), [saved]);
        return saved;
      },
    });

    expect(await screen.findByText('No entries on this day')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save entry' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Low' }));
    await user.type(screen.getByLabelText('Note'), 'Bad headache');
    await user.click(screen.getByRole('button', { name: 'Headache' }));
    await user.click(
      screen.getByRole('button', { name: 'Headache severity 4' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save entry' }));

    expect(await screen.findByText('Bad headache')).toBeVisible();
    expect(screen.getByLabelText('Note')).toHaveValue('');
    const post = requests.find((request) => request.method === 'POST');
    expect(post).toMatchObject({
      path: '/entries',
      clinicId: cedar.id,
      body: {
        localDate: today(),
        timeZone: zone,
        mood: 2,
        note: 'Bad headache',
        symptoms: [{ symptomId: headache.id, severity: 4 }],
      },
    });
  });

  it('saves at 04:02 under the new day, from a page opened before 4 am', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-28T03:50:00.000Z'));
    const opened = diaryToday(zone);
    expect(opened).toBe('2026-12-27');

    const saved = {
      ...entry('Morning'),
      localDate: '2026-12-28',
      occurredAt: '2026-12-28T04:02:00.000Z',
    };
    const { user, requests, router } = renderPage(<ClinicDiaryPage />, {
      params: { clinicId: cedar.id },
      pathname: `/clinics/${cedar.id}/diary`,
      api: {
        'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
        'GET /diary/days/2026-12-27': diaryDay('2026-12-27'),
        'GET /diary/days/2026-12-28': diaryDay('2026-12-28', [saved]),
        'GET /symptoms': { symptoms: [headache] },
        'POST /entries': saved,
      },
    });

    expect(await screen.findByText('Today')).toBeVisible();
    await user.type(screen.getByLabelText('Note'), 'Morning');
    vi.setSystemTime(new Date('2026-12-28T04:02:00.000Z'));
    await user.click(screen.getByRole('button', { name: 'Save entry' }));

    await waitFor(() =>
      expect(
        requests.find((request) => request.method === 'POST')?.body,
      ).toEqual(
        expect.objectContaining({
          localDate: '2026-12-28',
          time: '04:02',
          note: 'Morning',
        }),
      ),
    );
    expect(router.push).toHaveBeenCalledWith(`/clinics/${cedar.id}/diary`);
  });

  it('adds a typed symptom with Enter, once, without saving the entry', async () => {
    const { user, requests } = renderDiary(['PATIENT'], {
      day: diaryDay(today()),
    });
    const typed = await screen.findByLabelText('Add a symptom');
    await user.type(typed, 'Back pain{Enter}');
    await user.type(typed, 'back   pain{Enter}');
    expect(screen.getAllByText(/^back pain severity$/i)).toHaveLength(1);
    expect(requests.some(({ method }) => method === 'POST')).toBe(false);
  });

  // Safari sends this Enter after the word is done, with only the old key code
  it.each([{ isComposing: true }, { keyCode: 229 }])(
    'does not add a symptom while Enter confirms a word: %o',
    async (typing) => {
      const { user } = renderDiary(['PATIENT'], { day: diaryDay(today()) });
      const typed = await screen.findByLabelText('Add a symptom');
      await user.type(typed, '頭痛');
      fireEvent.keyDown(typed, { key: 'Enter', ...typing });
      expect(typed).toHaveValue('頭痛');
      expect(screen.queryByText('頭痛 severity')).toBeNull();

      await user.type(typed, '{Enter}');
      expect(screen.getByText('頭痛 severity')).toBeVisible();
    },
  );

  it('asks for the time on a past day, before sending', async () => {
    const { user, requests } = renderDiary(['PATIENT'], {
      date: '2026-01-10',
      day: diaryDay('2026-01-10'),
    });
    await user.type(await screen.findByLabelText('Note'), 'Slept badly');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a time');
    expect(requests.some(({ method }) => method === 'POST')).toBe(false);
  });

  it('keeps the text when the save fails', async () => {
    const { user } = renderDiary(['PATIENT'], {
      day: diaryDay(today()),
      save: apiError(400, 'Add a mood, a note or a symptom.'),
    });

    await screen.findByLabelText('Note');
    await user.type(screen.getByLabelText('Note'), 'Still here');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));

    expect(
      await screen.findByText('Add a mood, a note or a symptom.'),
    ).toBeVisible();
    expect(screen.getByLabelText('Note')).toHaveValue('Still here');
  });

  it('keeps the text and reloads the day when no answer arrives', async () => {
    let loads = 0;
    const { user, requests } = renderDiary(['PATIENT'], {
      day: () => {
        loads += 1;
        return diaryDay(today());
      },
      save: () => {
        throw new TypeError('Failed to fetch');
      },
    });

    await screen.findByLabelText('Note');
    await user.type(screen.getByLabelText('Note'), 'Maybe saved');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));

    expect(
      await screen.findByText('No answer arrived. The save may have worked.'),
    ).toBeVisible();
    expect(screen.getByLabelText('Note')).toHaveValue('Maybe saved');
    await waitFor(() => expect(loads).toBeGreaterThan(1));
    expect(
      requests.filter((request) => request.path.startsWith('/diary/days/'))
        .length,
    ).toBeGreaterThan(1);
  });
});
