/** Why a change to someone's membership was refused, with text for the user. */
const MESSAGES = {
  'bad-link': 'This invitation link is not valid any more',
  'wrong-email': 'This invitation was sent to another email address',
  'account-exists': 'This email already has an account. Sign in to accept',
  'role-conflict': 'A patient cannot also be staff at the same clinic',
} as const;

export type MembershipErrorCode = keyof typeof MESSAGES;

/** Thrown inside the transaction, so a refusal also undoes what came before. */
export class MembershipError extends Error {
  override name = 'MembershipError';
  constructor(readonly code: MembershipErrorCode) {
    super(MESSAGES[code]);
  }
}
