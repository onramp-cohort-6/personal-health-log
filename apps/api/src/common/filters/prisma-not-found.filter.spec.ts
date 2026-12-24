import { Controller, Get, INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@repo/db';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaNotFoundFilter } from './prisma-not-found.filter';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('secret table details', {
    code,
    clientVersion: 'test',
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
}

describe('PrismaNotFoundFilter', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    // The 500 below is expected, so keep it out of the test output
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const module = await Test.createTestingModule({
      controllers: [ThrowingController],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new PrismaNotFoundFilter(app.getHttpAdapter()));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('answers 404 when no row matched, without database details', async () => {
    const res = await request(app.getHttpServer()).get('/missing').expect(404);
    expect(res.text).not.toContain('secret');
  });

  it('leaves other database errors as a 500, without details', async () => {
    const res = await request(app.getHttpServer())
      .get('/duplicate')
      .expect(500);
    expect(res.text).not.toContain('secret');
  });
});
