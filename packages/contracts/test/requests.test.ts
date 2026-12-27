import { describe, expect, it } from 'vitest';
import {
  clinicCreateRequestSchema,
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

describe('clinicCreateRequestSchema', () => {
  const valid = {
    name: 'Olive Clinic',
    adminName: 'Lina',
    adminEmail: 'lina@olive.test',
  };
  const accepts = (change: object) =>
    clinicCreateRequestSchema.safeParse({ ...valid, ...change }).success;

  it('cleans the names and the email', () => {
    expect(
      clinicCreateRequestSchema.parse({
        name: '  Olive Clinic ',
        adminName: ' Lina ',
        adminEmail: ' Lina@Olive.test ',
      }),
    ).toEqual(valid);
  });

  it.each(["St. John's Clinic", 'عيادة الأرز', 'Clinic 24/7', 'ab'])(
    'accepts the name %s',
    (name) => {
      expect(accepts({ name })).toBe(true);
    },
  );

  it.each([
    '',
    ' a ',
    'x'.repeat(101),
    'Two\nlines',
    'https://evil.example',
    'Visit WWW.evil.example',
  ])('refuses %j as a clinic or admin name', (text) => {
    expect(accepts({ name: text })).toBe(false);
    expect(accepts({ adminName: text })).toBe(false);
  });

  it.each(['', 'lina', 'lina@'])('refuses the email %j', (adminEmail) => {
    expect(accepts({ adminEmail })).toBe(false);
  });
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
