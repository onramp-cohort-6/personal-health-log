import { Test, TestingModule } from '@nestjs/testing';
import type { Request, Response } from 'express';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SESSION_COOKIE_NAME } from './session.constants';
import { ThrottlerGuard } from '@nestjs/throttler';

describe('AuthController', () => {
  let controller: AuthController;
  const authService = { verifyMagicLink: jest.fn(), logout: jest.fn() };
  const response = { cookie: jest.fn(), clearCookie: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('sets an http-only session cookie after verifying a magic link', async () => {
    const user = { id: 'user-1' };
    authService.verifyMagicLink.mockResolvedValue({ sessionId: 's1', user });

    const result = await controller.verifyMagicLink(
      { token: 'token' },
      { cookies: {} } as unknown as Request,
      response as unknown as Response,
    );

    expect(result).toEqual({ user });
    expect(response.cookie).toHaveBeenCalledWith(
      SESSION_COOKIE_NAME,
      's1',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax' }),
    );
    expect(authService.logout).not.toHaveBeenCalled();
  });

  it('deletes the session a verified magic link replaces', async () => {
    authService.verifyMagicLink.mockResolvedValue({
      sessionId: 's2',
      user: { id: 'user-2' },
    });

    await controller.verifyMagicLink(
      { token: 'token' },
      { cookies: { [SESSION_COOKIE_NAME]: 's1' } } as unknown as Request,
      response as unknown as Response,
    );

    expect(authService.logout).toHaveBeenCalledWith('s1');
    expect(response.cookie).toHaveBeenCalledWith(
      SESSION_COOKIE_NAME,
      's2',
      expect.any(Object),
    );
  });

  it('keeps the current session when a magic link is rejected', async () => {
    authService.verifyMagicLink.mockRejectedValue(new Error('used'));

    await expect(
      controller.verifyMagicLink(
        { token: 'old' },
        { cookies: { [SESSION_COOKIE_NAME]: 's1' } } as unknown as Request,
        response as unknown as Response,
      ),
    ).rejects.toThrow('used');

    expect(authService.logout).not.toHaveBeenCalled();
    expect(response.cookie).not.toHaveBeenCalled();
  });
});
