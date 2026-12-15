import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { SameOriginGuard } from './same-origin.guard';

function contextWith(origin?: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers: origin ? { origin } : {} }),
    }),
  } as unknown as ExecutionContext;
}

describe('SameOriginGuard', () => {
  const guard = new SameOriginGuard();

  beforeAll(() => {
    process.env.APP_URL = 'http://localhost:3000';
  });

  it('accepts the web app origin', () => {
    expect(guard.canActivate(contextWith('http://localhost:3000'))).toBe(true);
  });

  it.each([['https://evil.example'], [undefined]])(
    'refuses origin %s',
    (origin) => {
      expect(() => guard.canActivate(contextWith(origin))).toThrow(
        ForbiddenException,
      );
    },
  );
});
