import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from '../proxy';

const visit = (path: string, signedIn: boolean) =>
  proxy(
    new NextRequest(`http://localhost:3000${path}`, {
      headers: signedIn ? { cookie: 'phl_session=abc' } : {},
    }),
  ).headers.get('location');

describe('Route protection', () => {
  it.each(['/', '/dashboard', '/settings', '/clinics/1/members'])(
    'sends a signed-out visitor from %s to login',
    (path) => {
      expect(visit(path, false)).toBe('http://localhost:3000/login');
    },
  );

  it.each(['/login', '/auth/verify?token=x', '/invite'])(
    'leaves %s public',
    (path) => {
      expect(visit(path, false)).toBeNull();
    },
  );

  it('sends a signed-in visitor from / and /login to the dashboard', () => {
    expect(visit('/', true)).toBe('http://localhost:3000/dashboard');
    expect(visit('/login', true)).toBe('http://localhost:3000/dashboard');
  });

  it('lets a signed-in visitor open a new sign-in link', () => {
    expect(visit('/auth/verify?token=x', true)).toBeNull();
  });
});
