import type { MembershipResponse, Role, UserResponse } from '@repo/contracts';

/** The signed-in user. Their roles come from their memberships. */
export const sampleUser: UserResponse = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'sample@example.test',
  name: 'Sample User',
  isConfirmed: true,
};

export const cedar: MembershipResponse['clinic'] = {
  id: '00000000-0000-4000-8000-0000000000c1',
  name: 'Cedar Clinic',
};

export const harbour: MembershipResponse['clinic'] = {
  id: '00000000-0000-4000-8000-0000000000c2',
  name: 'Harbour Clinic',
};

/** The sample user's membership at a clinic, with the given roles there */
export function membershipAt(
  clinic: MembershipResponse['clinic'],
  ...roles: Role[]
): MembershipResponse {
  // One membership per clinic, so its ID can follow from the clinic's
  return { id: clinic.id.replace('0000000000c', '0000000000a'), roles, clinic };
}
