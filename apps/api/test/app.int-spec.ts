import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';

// Needs Postgres and Redis: run `npm run services:init` first
describe('App (integration)', () => {
  let app: INestApplication<App>;
  let origin: string; // as a browser sends it, e.g. http://localhost:3000
  // The cooldown is kept in Redis between runs, so each run uses new emails
  const runId = Date.now();

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    origin = new URL(process.env.APP_URL).origin;
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health is public', () => {
    return request(app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok' });
  });

  it('sends security headers, and lets nobody keep a copy', async () => {
    // Also with a refusal
    const { headers } = await request(app.getHttpServer())
      .get('/auth/me')
      .expect(401);
    expect(headers).toMatchObject({
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'SAMEORIGIN',
    });
    expect(headers['x-powered-by']).toBeUndefined();
  });

  it('GET /auth/me requires a session', () => {
    return request(app.getHttpServer()).get('/auth/me').expect(401);
  });

  it('GET /auth/me clears a stale session cookie', async () => {
    const response = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', 'phl_session=stale')
      .expect(401);

    expect(response.headers['set-cookie']?.[0]).toMatch(
      /^phl_session=;.*Expires=Thu, 01 Jan 1970/,
    );
  });

  it('POST /auth/magic-link validates the body', () => {
    return request(app.getHttpServer())
      .post('/auth/magic-link')
      .set('Origin', origin)
      .send({ email: 'not-an-email' })
      .expect(400);
  });

  it('POST /auth/magic-link accepts an unknown email', () => {
    return request(app.getHttpServer())
      .post('/auth/magic-link')
      .set('Origin', origin)
      .send({ email: `  Nobody-${runId}@Example.com ` })
      .expect(200, { success: true });
  });

  it('POST /auth/magic-link answers 429 for the same email within a minute', async () => {
    const send = (email: string) =>
      request(app.getHttpServer())
        .post('/auth/magic-link')
        .set('Origin', origin)
        .send({ email });

    await send(`again-${runId}@example.test`).expect(200, { success: true });
    const res = await send(`again-${runId}@example.test`).expect(429);
    const body = res.body as { retryAfter: number };
    expect(body.retryAfter).toBeGreaterThan(0);

    // A different email is not blocked
    await send(`other-${runId}@example.test`).expect(200);
  });

  it('POST /auth/magic-link refuses another origin', () => {
    return request(app.getHttpServer())
      .post('/auth/magic-link')
      .set('Origin', 'https://evil.example')
      .send({ email: 'rana@example.test' })
      .expect(403, {
        message: 'You do not have access to this',
        error: 'Forbidden',
        statusCode: 403,
      });
  });

  it('POST /auth/magic-link/verify refuses a malformed token', () => {
    return request(app.getHttpServer())
      .post('/auth/magic-link/verify')
      .set('Origin', origin)
      .send({ token: 'not-a-token' })
      .expect(400);
  });

  it('POST /auth/magic-link is rate limited', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request(app.getHttpServer())
        .post('/auth/magic-link')
        .set('Origin', origin)
        .send({ email: `flood-${i}-${runId}@example.test` });
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
  });
});
