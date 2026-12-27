import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MemberResponse, Role } from '@repo/contracts';
import MembersPage from '../app/(authenticated)/clinics/[clinicId]/members/page';
import { cedar, harbour, member, membershipAt } from './fixtures';
import { apiError, pending, renderPage, type ApiRequest } from './render';

const me = membershipAt(cedar, 'ADMIN').id;
const NEXT = '55555555-5555-4555-8555-555555555555';

/** One page of members, as the API sends it */
const list = (
  members: MemberResponse[],
  { total = members.length, nextCursor = null as string | null } = {},
) => ({ members, total, nextCursor });

/** Opens a clinic's members page for someone with these roles at Cedar */
const open = (roles: Role[], members?: object, clinic = cedar) =>
  renderPage(<MembersPage />, {
    params: { clinicId: clinic.id },
    api: {
      'GET /clinics': { memberships: [membershipAt(cedar, ...roles)] },
      ...(members && {
        'GET /members': members,
        'GET /invitations': { invitations: [] },
      }),
    },
  });

describe('MembersPage', () => {
  it('shows no members while loading', () => {
    renderPage(<MembersPage />, {
      params: { clinicId: cedar.id },
      api: { 'GET /clinics': pending },
    });
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('lists the members with their roles and marks the reader', async () => {
    const { requests } = open(
      ['ADMIN'],
      list([
        member(me, 'Rana', ['ADMIN']),
        member(NEXT, 'Haddad', ['DOCTOR', 'ADMIN']),
      ]),
    );

    const mine = within((await screen.findByText('(you)')).closest('li')!);
    expect(mine.getByText('Rana')).toBeVisible();
    const other = within(screen.getByText('Haddad').closest('li')!);
    expect(other.getByText('Doctor')).toBeVisible();
    expect(other.getByText('Clinic admin')).toBeVisible();
    expect(other.getByText('haddad@example.test')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Members (2)' })).toBeVisible();
    expect(requests).toContainEqual(
      expect.objectContaining({ path: '/members', clinicId: cedar.id }),
    );
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('says when the admin is the only member', async () => {
    open(['ADMIN'], list([member(me, 'Rana', ['ADMIN'])]));
    expect(
      await screen.findByText(/you are the only member so far/i),
    ).toBeVisible();
  });

  it('loads the next page after the ones shown', async () => {
    const { user } = open(['ADMIN'], ({ query }: ApiRequest) =>
      query.get('cursor') === NEXT
        ? list([member(harbour.id, 'Karim', ['PATIENT'])], { total: 2 })
        : list([member(NEXT, 'Haddad', ['DOCTOR'])], {
            total: 2,
            nextCursor: NEXT,
          }),
    );

    await user.click(await screen.findByRole('button', { name: 'Show more' }));

    expect(await screen.findByText('Karim')).toBeVisible();
    expect(screen.getByText('Haddad')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('shows an error from the API', async () => {
    open(['ADMIN'], apiError(403, 'Role removed'));
    expect(await screen.findByText('Role removed')).toBeVisible();
  });

  // Neither test fakes GET /members, so asking for it would fail them
  it.each<Role>(['PATIENT', 'DOCTOR'])(
    'refuses the role %s and never asks for members',
    async (role) => {
      open([role]);
      expect(
        await screen.findByRole('heading', { name: /don't have access/i }),
      ).toBeVisible();
    },
  );

  it("refuses an admin of another clinic and links to the admin's own", async () => {
    open(['ADMIN'], undefined, harbour);
    expect(
      await screen.findByRole('link', { name: 'Go to your clinic' }),
    ).toHaveAttribute('href', `/clinics/${cedar.id}/members`);
  });
});
