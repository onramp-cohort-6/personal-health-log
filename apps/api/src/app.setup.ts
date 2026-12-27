import type { INestApplication } from '@nestjs/common';
import type { Express, NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { MembershipErrorFilter, PrismaNotFoundFilter } from './common/filters';

/**
 * HTTP setup shared by main.ts and the integration tests
 */
export function setupApp(app: INestApplication) {
  // Number of proxies in front of the API (0 locally, usually 1 when
  // deployed). Lets req.ip, and so the rate limit, see the real client.
  const server = app.getHttpAdapter().getInstance() as Express;
  server.set('trust proxy', Number(process.env.TRUST_PROXY ?? 0));

  // Headers that tell browsers to be strict with what the API sends
  app.use(helmet());

  // Answers hold health data, so browsers and proxies must not keep a copy
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Enable cookie parsing for session management
  app.use(cookieParser());

  // Enable CORS for frontend
  app.enableCors({
    origin: process.env.APP_URL,
    credentials: true,
  });

  app.useGlobalFilters(
    new PrismaNotFoundFilter(app.getHttpAdapter()),
    new MembershipErrorFilter(app.getHttpAdapter()),
  );

  // Run onModuleDestroy hooks (close Prisma + Redis) on SIGTERM/SIGINT
  app.enableShutdownHooks();
}
