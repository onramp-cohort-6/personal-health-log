import { Controller, Get, INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@repo/db';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaErrorFilter } from './prisma-error.filter';

const prismaError = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError('Headache after lunch', {
    code,
    clientVersion: 'test',
    meta,
  });

@Controller()
class ThrowingController {
  @Get('missing')
  missing() {
    throw prismaError('P2025');
  }
  @Get('duplicate')
  duplicate() {
    throw prismaError('P2002');
  }
  @Get('overlap')
  overlap() {
    throw prismaError('P2039', { code: '23P01' });
  }
  @Get('check')
  check() {
    throw prismaError('P2039', { code: '23514' });
  }
}

describe('PrismaErrorFilter', () => {
  let app: INestApplication<App>;
  let logged: unknown[];

  beforeAll(async () => {
    logged = [];
    jest.spyOn(Logger.prototype, 'error').mockImplementation((value) => {
      logged.push(value);
    });
    const module = await Test.createTestingModule({
      controllers: [ThrowingController],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new PrismaErrorFilter(app.getHttpAdapter()));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('answers 404 when no row matched, without database details', async () => {
    const res = await request(app.getHttpServer()).get('/missing').expect(404);
    expect((res.body as { message: string }).message).toBe(
      'This no longer exists. Reload the page.',
    );
    expect(res.text).not.toContain('Headache');
  });

  it('answers 409 for a unique clash or an overlap', async () => {
    await request(app.getHttpServer()).get('/duplicate').expect(409);
    await request(app.getHttpServer()).get('/overlap').expect(409);
  });

  it('leaves a failed CHECK as 500, and logs no note', async () => {
    const res = await request(app.getHttpServer()).get('/check').expect(500);
    expect(res.text).not.toContain('Headache');
    expect(JSON.stringify(logged)).not.toContain('Headache');
  });
});
