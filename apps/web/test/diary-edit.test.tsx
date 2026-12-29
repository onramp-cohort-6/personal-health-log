import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { diaryToday } from '@repo/time';
import ClinicDiaryPage from '../app/(authenticated)/clinics/[clinicId]/diary/page';
import { cedar, diaryDay, entry, headache, membershipAt } from './fixtures';
import { apiError, renderPage } from './render';

const zone = 'UTC';
const today = () => diaryToday(zone);

const saved = {
  ...entry('Headache after lunch'),
  localDate: today(),
  occurredAt: `${today()}T13:30:00.000Z`,
  timeZone: 'UTC',
  mood: 2 as const,
  symptoms: [{ symptomId: headache.id, name: 'Headache', severity: 4 }],
};

function renderDiary({
  day,
  edit,
  remove,
}: {
  day: object | (() => object);
  edit?: object | ((request: { body: unknown }) => unknown);
  remove?: object | (() => unknown);
}) {
  return renderPage(<ClinicDiaryPage />, {
    params: { clinicId: cedar.id },
    pathname: `/clinics/${cedar.id}/diary`,
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
      [`GET /diary/days/${today()}`]: day,
      'GET /symptoms': { symptoms: [headache] },
      ...(edit && { [`PUT /entries/${saved.id}`]: edit }),
      ...(remove && { [`DELETE /entries/${saved.id}`]: remove }),
    },
  });
}

describe('Editing and deleting a diary entry', () => {
  it('opens the panel with the saved fields, including the time', async () => {
    const { user } = renderDiary({ day: diaryDay(today(), [saved]) });

    await user.click(
      await screen.findByRole('button', { name: 'Edit entry at 13:30' }),
    );
    const panel = await screen.findByRole('dialog', { name: 'Edit entry' });
    expect(within(panel).getByLabelText('Note')).toHaveValue(
      'Headache after lunch',
    );
    expect(within(panel).getByLabelText('Time')).toHaveValue('13:30');
    expect(within(panel).getByRole('button', { name: 'Low' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      within(panel).getByRole('button', { name: 'Headache' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('saves the whole entry, without the date or the zone', async () => {
    const updated = { ...saved, note: 'Better now', mood: 3 as const };
    let listed = diaryDay(today(), [saved]);
    const { user, requests } = renderDiary({
      day: () => listed,
      edit: () => {
        listed = diaryDay(today(), [updated]);
        return updated;
      },
    });

    await user.click(
      await screen.findByRole('button', { name: 'Edit entry at 13:30' }),
    );
    const panel = await screen.findByRole('dialog', { name: 'Edit entry' });
    await user.clear(within(panel).getByLabelText('Note'));
    await user.type(within(panel).getByLabelText('Note'), 'Better now');
    await user.click(within(panel).getByRole('button', { name: 'Okay' }));
    await user.click(
      within(panel).getByRole('button', { name: 'Save changes' }),
    );

    expect(await screen.findByText('Better now')).toBeVisible();
    expect(
      screen.queryByRole('dialog', { name: 'Edit entry' }),
    ).not.toBeInTheDocument();
    expect(requests.find((request) => request.method === 'PUT')).toMatchObject({
      path: `/entries/${saved.id}`,
      clinicId: cedar.id,
      body: {
        time: '13:30',
        mood: 3,
        note: 'Better now',
        symptoms: [{ symptomId: headache.id, severity: 4 }],
      },
    });
  });

  it('keeps the panel and the text when the save fails', async () => {
    const { user } = renderDiary({
      day: diaryDay(today(), [saved]),
      edit: apiError(400, 'Add a mood, a note or a symptom.'),
    });

    await user.click(
      await screen.findByRole('button', { name: 'Edit entry at 13:30' }),
    );
    const panel = await screen.findByRole('dialog', { name: 'Edit entry' });
    await user.clear(within(panel).getByLabelText('Note'));
    await user.type(within(panel).getByLabelText('Note'), 'Still here');
    await user.click(
      within(panel).getByRole('button', { name: 'Save changes' }),
    );

    expect(
      await screen.findByText('Add a mood, a note or a symptom.'),
    ).toBeVisible();
    expect(within(panel).getByLabelText('Note')).toHaveValue('Still here');
  });

  it('asks before deleting, and leaves the entry if cancelled', async () => {
    const { user } = renderDiary({ day: diaryDay(today(), [saved]) });

    await user.click(
      await screen.findByRole('button', { name: 'Delete entry at 13:30' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete this entry?',
    });
    expect(within(dialog).getByText('This cannot be undone.')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Delete this entry?' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Headache after lunch')).toBeVisible();
  });

  it('deletes the entry after confirmation and reloads the day', async () => {
    let listed = diaryDay(today(), [saved]);
    const { user, requests } = renderDiary({
      day: () => listed,
      remove: () => {
        listed = diaryDay(today());
        return new Response(null, { status: 204 });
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
    expect(
      requests.find((request) => request.method === 'DELETE'),
    ).toMatchObject({
      path: `/entries/${saved.id}`,
      clinicId: cedar.id,
    });
  });
});
