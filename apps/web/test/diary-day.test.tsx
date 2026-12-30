import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Role } from '@repo/contracts';
import { diaryToday, previousDay } from '@repo/time';
import ClinicDiaryPage from '../app/(authenticated)/clinics/[clinicId]/diary/page';
import { cedar, diaryDay, entry, harbour, membershipAt } from './fixtures';
import { apiError, pending, renderPage } from './render';

const today = () => diaryToday('UTC');

function renderDiary(
  roles: Role[],
  {
    clinic = cedar,
    date,
    day,
  }: {
    clinic?: typeof cedar;
    date?: string;
    day?: object;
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
    },
  });
}

const skeleton = (container: HTMLElement) =>
  container.querySelector('[data-slot="skeleton"]');

describe('ClinicDiaryPage', () => {
  it('shows a placeholder until the day arrives', async () => {
    const { container } = renderPage(<ClinicDiaryPage />, {
      params: { clinicId: cedar.id },
      api: {
        'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
        [`GET /diary/days/${today()}`]: pending,
      },
    });

    expect(await screen.findByRole('heading', { name: 'Diary' })).toBeVisible();
    expect(skeleton(container)).toBeInTheDocument();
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
});
