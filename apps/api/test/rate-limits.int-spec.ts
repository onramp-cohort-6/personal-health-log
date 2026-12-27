import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';

describe('Rate limits (integration)', () => {
  const apps: INestApplication<App>[] = [];

  /** Another API process, as far as Redis can tell */
  async function start() {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = module.createNestApplication<INestApplication<App>>();
    setupApp(app);
    await app.init();
    apps.push(app);
    return app;
  }

  afterAll(async () => {
    await Promise.all(apps.map((app) => app.close()));
  });

  it('are shared by every API process', async () => {
    const [one, two] = [await start(), await start()];
    const send = (app: INestApplication<App>) =>
      request(app.getHttpServer())
        .post('/auth/magic-link')
        .set('Origin', new URL(process.env.APP_URL).origin)
        .send({ email: 'not-an-email' });

    // Five are allowed. They reach the check of the email, which refuses them
    for (const app of [one, two, one, two, one]) await send(app).expect(400);
    const refused = await send(two).expect(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    // The web app shows this message as it is
    expect(refused.body).toMatchObject({
      message: 'Too many requests. Wait a few minutes and try again.',
    });
  });
});
