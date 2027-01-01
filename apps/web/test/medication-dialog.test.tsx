import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { diaryToday } from '@repo/time';
import ClinicDiaryPage from '../app/(authenticated)/clinics/[clinicId]/diary/page';
import {
  cedar,
  diaryDay,
  dueDose,
  headache,
  medication,
  medicationCurrent,
  membershipAt,
} from './fixtures';
import { apiError, pending, renderPage } from './render';

const zone = 'UTC';
const today = () => diaryToday(zone);
const MED = '77777777-7777-4777-8777-777777777777';

function renderDiary({
  day,
  api = {},
}: {
  day: object | (() => object);
  api?: Record<string, object | ((request: { body: unknown }) => unknown)>;
}) {
  return renderPage(<ClinicDiaryPage />, {
    params: { clinicId: cedar.id },
    pathname: `/clinics/${cedar.id}/diary`,
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, 'PATIENT')] },
      [`GET /diary/days/${today()}`]: day,
      'GET /symptoms': { symptoms: [headache] },
      'GET /medications': { medications: [] },
      ...api,
    },
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Medication dialog', () => {
  it('adds a medication and reloads the day', async () => {
    let listed = diaryDay(today());
    const { user, requests } = renderDiary({
      day: () => listed,
      api: {
        'POST /medications': () => {
          listed = diaryDay(today(), [], [], [dueDose()]);
          return { id: MED };
        },
      },
    });

    await user.click(
      await screen.findByRole('button', { name: 'Add medication' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Add medication',
    });
    await user.type(within(dialog).getByLabelText('Name'), 'Propranolol');
    await user.type(within(dialog).getByLabelText('Dose'), '50 mg');
    await user.type(
      within(dialog).getByLabelText('Instructions'),
      'After a meal',
    );
    await user.clear(within(dialog).getByLabelText('Time 1'));
    await user.type(within(dialog).getByLabelText('Time 1'), '08:00');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save medication' }),
    );

    expect(
      await screen.findByText('Propranolol 50 mg, due 08:00'),
    ).toBeVisible();
    expect(requests.find((request) => request.method === 'POST')).toMatchObject(
      {
        path: '/medications',
        body: {
          localDate: today(),
          timeZone: zone,
          name: 'Propranolol',
          dose: '50 mg',
          instructions: 'After a meal',
          times: ['08:00'],
          reason: null,
        },
      },
    );
  });

  it('edits the instructions, and sends null once they are empty', async () => {
    const { user, requests } = renderDiary({
      day: diaryDay(
        today(),
        [],
        [],
        [
          dueDose({
            current: medicationCurrent({ instructions: 'After a meal' }),
          }),
        ],
      ),
      api: { [`PUT /medications/${MED}`]: { id: MED } },
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Actions for Propranolol 50 mg',
      }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const field = await screen.findByLabelText('Instructions');
    expect(field).toHaveValue('After a meal');
    await user.clear(field);
    await user.click(screen.getByRole('button', { name: 'Save medication' }));
    await waitFor(() => expect(field).not.toBeInTheDocument());
    expect(requests.find(({ method }) => method === 'PUT')?.body).toMatchObject(
      {
        name: 'Propranolol',
        instructions: null,
      },
    );
  });

  it('warns about a dose that is not recorded yet', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${today()}T09:00:00.000Z`));
    const { user } = renderDiary({
      day: diaryDay(today(), [], [], [dueDose()]),
    });
    await user.click(
      await screen.findByRole('button', {
        name: 'Actions for Propranolol 50 mg',
      }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(
      await screen.findByText(/Today's 08:00 dose isn't recorded/),
    ).toBeVisible();
  });

  it.each(['Add', 'Edit'])(
    'says what is wrong before sending: %s',
    async (action) => {
      const { user, requests } = renderDiary({
        day: diaryDay(today(), [], [], [dueDose()]),
      });
      if (action === 'Add') {
        await user.click(
          await screen.findByRole('button', { name: 'Add medication' }),
        );
      } else {
        await user.click(
          await screen.findByRole('button', {
            name: 'Actions for Propranolol 50 mg',
          }),
        );
        await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
      }
      const dialog = await screen.findByRole('dialog');
      await user.clear(within(dialog).getByLabelText('Name'));
      await user.click(
        within(dialog).getByRole('button', { name: 'Save medication' }),
      );
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'Enter a medication name',
      );
      expect(requests.some(({ method }) => method !== 'GET')).toBe(false);
    },
  );

  it.each([
    ['taken', null, true],
    ['stopped', '2026-12-01', false],
  ])('asks before adding one twice: %s', async (_label, endedOn, asks) => {
    const { user, requests } = renderDiary({
      day: diaryDay(today()),
      api: {
        'GET /medications': {
          medications: [
            { versions: [medication({ endedOn })], canDelete: true },
          ],
        },
        'POST /medications': { id: MED },
      },
    });
    const added = () => requests.filter(({ method }) => method === 'POST');
    const button = await screen.findByRole('button', {
      name: 'Add medication',
    });
    // The list is loaded only once the patient adds something
    expect(requests.some(({ path }) => path === '/medications')).toBe(false);
    await user.click(button);
    const name = await screen.findByLabelText('Name');
    await user.type(name, ' propranolol ');
    const save = screen.getByRole('button', { name: 'Save medication' });
    await user.click(save);

    if (asks) {
      const question = await screen.findByRole('dialog', {
        name: 'You already take Propranolol 50 mg',
      });
      expect(question).toHaveTextContent(
        'Every day at 08:00, 20:00. Add it anyway?',
      );
      await user.click(
        within(question).getByRole('button', { name: 'Cancel' }),
      );
      await waitFor(() => expect(question).not.toBeInTheDocument());
      expect(name).toHaveValue(' propranolol ');
      expect(added()).toHaveLength(0);
      await user.click(save);
      await user.click(
        await screen.findByRole('button', { name: 'Add anyway' }),
      );
    }
    await waitFor(() => expect(name).not.toBeInTheDocument());
    expect(added()).toHaveLength(1);
  });

  it('adds nothing until the list to compare it with has loaded', async () => {
    let down = true;
    const { user, requests } = renderDiary({
      day: diaryDay(today()),
      api: {
        'GET /medications': () =>
          down
            ? apiError(500, 'Internal server error')
            : { medications: [{ versions: [medication()], canDelete: true }] },
      },
    });
    await user.click(
      await screen.findByRole('button', { name: 'Add medication' }),
    );
    const name = await screen.findByLabelText('Name');
    await user.type(name, 'Propranolol{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your medications did not load',
    );
    const save = screen.getByRole('button', { name: 'Save medication' });
    expect(save).toBeDisabled();

    down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(save).toBeEnabled());
    expect(name).toHaveValue('Propranolol');
    await user.click(save);
    expect(
      await screen.findByRole('dialog', {
        name: 'You already take Propranolol 50 mg',
      }),
    ).toBeVisible();
    expect(requests.some(({ method }) => method === 'POST')).toBe(false);
  });

  it('compares with a fresh list each time, not with the one from before', async () => {
    let loads = 0;
    const { user } = renderDiary({
      day: diaryDay(today()),
      api: {
        'GET /medications': () =>
          (loads += 1) === 1 ? { medications: [] } : pending,
      },
    });
    const open = async () => {
      await user.click(
        await screen.findByRole('button', { name: 'Add medication' }),
      );
      return screen.findByRole('button', { name: 'Save medication' });
    };
    const save = await open();
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(save).not.toBeInTheDocument());

    expect(await open()).toBeDisabled();
  });

  it('keeps the form when the save fails', async () => {
    const { user } = renderDiary({
      day: diaryDay(today()),
      api: {
        'POST /medications': apiError(400, 'Enter a medication name'),
      },
    });
    await user.click(
      await screen.findByRole('button', { name: 'Add medication' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Add medication',
    });
    await user.type(within(dialog).getByLabelText('Name'), 'Propranolol');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save medication' }),
    );
    expect(await screen.findByText('Enter a medication name')).toBeVisible();
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Propranolol');
  });
});
