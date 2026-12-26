import { describe, expect, it } from 'vitest';
import {
  invitationCreateRequestSchema,
  magicLinkRequestSchema,
  magicLinkVerifyRequestSchema,
  memberListQuerySchema,
} from '../src';

describe('memberListQuerySchema', () => {
  it('reads the limit from a query string and has a default', () => {
    expect(memberListQuerySchema.parse({ limit: '10' }).limit).toBe(10);
    expect(memberListQuerySchema.parse({}).limit).toBe(50);
  });

  it.each([{ limit: '0' }, { limit: '101' }, { cursor: '1' }])(
    'refuses %j',
    (query) => {
      expect(memberListQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});

describe('invitationCreateRequestSchema', () => {
  const accepts = (roles: string[], email = 'lina@olive.test') =>
    invitationCreateRequestSchema.safeParse({ email, roles }).success;

  it('cleans the email', () => {
    expect(
      invitationCreateRequestSchema.parse({
        email: ' Lina@Olive.test ',
        roles: ['PATIENT'],
      }).email,
    ).toBe('lina@olive.test');
  });

  it.each([[['PATIENT']], [['DOCTOR']], [['ADMIN']], [['DOCTOR', 'ADMIN']]])(
    'accepts the roles %j',
    (roles) => expect(accepts(roles)).toBe(true),
  );

  it.each([[[]], [['PATIENT', 'DOCTOR']], [['ADMIN', 'ADMIN']], [['OWNER']]])(
    'refuses the roles %j',
    (roles) => expect(accepts(roles)).toBe(false),
  );

  it('refuses a bad email', () => {
    expect(accepts(['PATIENT'], 'lina')).toBe(false);
  });
});

describe('sign-in schemas', () => {
  it('cleans the email before checking it', () => {
    expect(
      magicLinkRequestSchema.parse({ email: ' Rana@Example.test ' }).email,
    ).toBe('rana@example.test');
  });

  it('accepts only a token of 64 hex characters', () => {
    const ok = (token: string) =>
      magicLinkVerifyRequestSchema.safeParse({ token }).success;
    expect(ok('a'.repeat(64))).toBe(true);
    expect(ok('a'.repeat(63))).toBe(false);
    expect(ok('g'.repeat(64))).toBe(false);
  });
});
