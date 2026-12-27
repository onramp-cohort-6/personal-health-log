import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MembersPage from '../app/(authenticated)/clinics/[clinicId]/members/page';
import { cedar, harbour, member, membershipAt } from './fixtures';
import { apiError, renderPage } from './render';

const RANA = '55555555-5555-4555-8555-555555555555';
const SAAB = '77777777-7777-4777-8777-777777777777';
const HADDAD = '88888888-8888-4888-8888-888888888888';
const path = `/members/${RANA}/assignments`;

const admin = membershipAt(cedar, 'ADMIN');
const saab = { id: SAAB, name: 'Dr Saab', assigned: true };
const haddad = { id: HADDAD, name: 'Dr Haddad', assigned: false };

const listing = (doctors: string[]) => ({
  members: [
    member(admin.id, 'Nour', ['ADMIN']),
    member(harbour.id, 'Saab', ['DOCTOR'], { patientCount: 2 }),
    member(RANA, 'Rana', ['PATIENT'], { doctors }),
  ],
  total: 3,
  nextCursor: null,
});

const open = (api: Record<string, object> = {}) =>
  renderPage(<MembersPage />, {
    params: { clinicId: cedar.id },
    api: {
      'GET /clinics': { memberships: [admin] },
      'GET /members': listing(['Dr Saab']),
      'GET /invitations': { invitations: [] },
      [`GET ${path}`]: { options: [haddad, saab] },
      ...api,
    },
  });

async function openDialog(api?: Record<string, object>) {
  const page = open(api);
  await page.user.click(
    await screen.findByRole('button', { name: 'Assign doctors for Rana' }),
  );
  return { ...page, dialog: within(await screen.findByRole('dialog')) };
}

describe('Assigning doctors', () => {
  it('shows who is assigned, and no button for an admin', async () => {
    open();
    expect(await screen.findByText('Doctor: Dr Saab')).toBeVisible();
    expect(screen.getByText('2 patients')).toBeVisible();
    expect(screen.getByText('Manages this clinic')).toBeVisible();
    expect(screen.getAllByRole('button', { name: /^assign/i })).toHaveLength(2);
  });

  it('shows the date someone joined before their role', async () => {
    open();
    const row = (await screen.findByText('Rana')).closest('li');
    expect(row).toHaveTextContent(/Joined 3 Sep.*Patient.*Doctor: Dr Saab/);
  });

  it('sends only the changes, then refreshes the list', async () => {
    let doctors = ['Dr Saab'];
    const { user, dialog, requests } = await openDialog({
      'GET /members': () => listing(doctors),
      [`PATCH ${path}`]: () => {
        doctors = ['Dr Haddad'];
        return { options: [] };
      },
    });

    const save = dialog.getByRole('button', { name: 'Save' });
    const before = await dialog.findByRole('checkbox', { name: 'Dr Saab' });
    expect(before).toBeChecked();
    expect(save).toBeDisabled();
    await user.click(before);
    await user.click(dialog.getByRole('checkbox', { name: 'Dr Haddad' }));
    await user.click(save);

    expect(await screen.findByText('Doctor: Dr Haddad')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(requests.filter((r) => r.method === 'PATCH')).toMatchObject([
      { path, clinicId: cedar.id, body: { add: [HADDAD], remove: [SAAB] } },
    ]);
  });

  it('keeps the choices when saving fails', async () => {
    const { user, dialog } = await openDialog({
      [`PATCH ${path}`]: apiError(400, 'Not a doctor any more'),
    });
    await user.click(
      await dialog.findByRole('checkbox', { name: 'Dr Haddad' }),
    );
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Not a doctor any more')).toBeVisible();
    expect(dialog.getByRole('checkbox', { name: 'Dr Haddad' })).toBeChecked();
  });

  it('says when there is nobody to assign', async () => {
    const { dialog } = await openDialog({ [`GET ${path}`]: { options: [] } });
    expect(
      await dialog.findByText('This clinic has no doctors yet.'),
    ).toBeVisible();
  });

  it('shows an error from the API', async () => {
    const { dialog } = await openDialog({
      [`GET ${path}`]: apiError(404, 'Member not found'),
    });
    expect(await dialog.findByText('Member not found')).toBeVisible();
  });

  it('has a search box when the list is long', async () => {
    const options = Array.from({ length: 9 }, (_, i) => ({
      id: RANA.replace(/.$/, String(i)),
      name: `Dr ${i}`,
      assigned: false,
    }));
    const { user, dialog } = await openDialog({ [`GET ${path}`]: { options } });
    await user.type(await dialog.findByLabelText('Search doctors'), 'dr 7');
    expect(dialog.getAllByRole('checkbox')).toHaveLength(1);
  });
});
