import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MembershipResponse, Role } from '@repo/contracts';
import AuthenticatedLayout from '../app/(authenticated)/layout';
import { cedar, harbour, membershipAt } from './fixtures';
import { renderPage } from './render';

/** Opens a page of a clinic, inside the layout */
const open = (memberships: MembershipResponse[], clinic = cedar) =>
  renderPage(
    <AuthenticatedLayout>
      <p>The page</p>
    </AuthenticatedLayout>,
    {
      params: { clinicId: clinic.id },
      pathname: `/clinics/${clinic.id}/diary`,
      api: {
        'GET /clinics': { memberships },
        'POST /auth/logout': { success: true },
      },
    },
  );

const width = window.innerWidth;
afterEach(() => {
  window.innerWidth = width;
});

const navLinks = async (count: number) => {
  const nav = await screen.findByRole('navigation', { name: 'Main' });
  await waitFor(() =>
    expect(within(nav).getAllByRole('link')).toHaveLength(count),
  );
  return within(nav)
    .getAllByRole('link')
    .map((a) => a.textContent);
};

describe('Side menu', () => {
  it.each<[Role[], string[]]>([
    [['PATIENT'], ['Diary', 'Medications']],
    [['DOCTOR'], ['My patients']],
    [['ADMIN'], ['Members']],
    [
      ['DOCTOR', 'ADMIN'],
      ['My patients', 'Members'],
    ],
  ])('shows %j the pages of that role', async (roles, titles) => {
    open([membershipAt(cedar, ...roles)]);
    expect(await navLinks(titles.length)).toEqual(titles);
  });

  it('follows the role at the chosen clinic', async () => {
    open(
      [membershipAt(cedar, 'DOCTOR'), membershipAt(harbour, 'PATIENT')],
      harbour,
    );
    expect(await navLinks(3)).toEqual(['Diary', 'Medications', 'Your clinics']);
  });

  it('marks the current page', async () => {
    open([membershipAt(cedar, 'PATIENT')]);
    expect(await screen.findByRole('link', { name: 'Diary' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('is closed on a phone until asked for, and closes after a choice', async () => {
    window.innerWidth = 375;
    const { user } = open([membershipAt(cedar, 'PATIENT')]);
    const button = await screen.findByRole('button', {
      name: 'Toggle Sidebar',
    });
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();

    await user.click(button);
    await user.click(await screen.findByRole('link', { name: 'Diary' }));
    await waitFor(() =>
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument(),
    );
  });
});

describe('Header', () => {
  it('names the clinic and opens another at the home page of the role there', async () => {
    const { user, router } = open([
      membershipAt(cedar, 'PATIENT'),
      membershipAt(harbour, 'DOCTOR'),
    ]);

    const clinic = await screen.findByRole('combobox', { name: 'Clinic' });
    expect(clinic).toHaveTextContent('Cedar Clinic');
    await user.click(clinic);
    await user.click(
      await screen.findByRole('option', { name: 'Harbour Clinic' }),
    );
    expect(router.push).toHaveBeenCalledWith(`/clinics/${harbour.id}/patients`);
  });

  it('shows no clinic to someone without one', async () => {
    open([]);
    expect(await screen.findByText('The page')).toBeVisible();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('signs out', async () => {
    const { user, router, requests } = open([membershipAt(cedar, 'PATIENT')]);

    await user.click(await screen.findByRole('button', { name: 'Account' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Logout' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(requests.filter((r) => r.path === '/auth/logout')).toHaveLength(1);
  });
});
