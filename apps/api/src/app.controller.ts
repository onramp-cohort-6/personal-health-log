import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@repo/contracts';
import { Public } from './auth/decorators';

@Controller()
export class AppController {
  /** Liveness check for CI and uptime monitors. Public, touches no services. */
  @Get('health')
  @Public()
  health(): HealthResponse {
    return { status: 'ok' };
  }
}
