import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type { DiaryDayResponse, SleepResponse } from '@repo/contracts';
import { diaryToday, nextDay } from '@repo/time';
import { PrismaService } from './../src/database/prisma.service';
import { clinicIds, cookieFor, startApp } from './helpers';

const ZONE = 'Asia/Beirut';
const DAY = '2026-12-18';

describe('Sleep (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let clinics: Record<string, string> = {};
  let rana: { Cookie: string; 'X-Clinic-Id': string };

  const http = () => request(app.getHttpServer());
  const post = (body: object) =>
    http()
      .post('/sleep')
      .set(rana)
      .send({ localDate: DAY, timeZone: ZONE, ...body });
  const remove = (id: string) =>
    http().delete(`/sleep/${id}`).set(rana).expect(204);

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
    clinics = await clinicIds(prisma);
    rana = {
      Cookie: await cookieFor(app, 'rana@example.test'),
      'X-Clinic-Id': clinics.cedar!,
    };
  });

  afterAll(async () => {
    await app.close();
  });

  it('adds a night, a nap, and sleep that ends at 03:00', async () => {
    const night = await post({ bedTime: '23:30', wokeTime: '07:00' }).expect(
      201,
    );
    const saved = night.body as SleepResponse;
    expect(saved.localDate).toBe(DAY);
    expect(new Date(saved.bedAt).toISOString()).toBe(
      '2026-12-17T21:30:00.000Z',
    );
    expect(new Date(saved.wokeAt).toISOString()).toBe(
      '2026-12-18T05:00:00.000Z',
    );

    const nap = await post({ bedTime: '14:00', wokeTime: '14:40' }).expect(201);
    const early = await post({
      localDate: '2026-12-17',
      bedTime: '22:00',
      wokeTime: '03:00',
    }).expect(201);
    expect((early.body as SleepResponse).localDate).toBe('2026-12-17');
    expect(new Date((early.body as SleepResponse).wokeAt).toISOString()).toBe(
      '2026-12-17T01:00:00.000Z',
    );

    const day = await http()
      .get(`/diary/days/${DAY}`)
      .query({ timeZone: ZONE })
      .set(rana)
      .expect(200);
    expect((day.body as DiaryDayResponse).sleep.map((row) => row.id)).toEqual([
      saved.id,
      (nap.body as SleepResponse).id,
    ]);

    await http()
      .put(`/sleep/${saved.id}`)
      .set(rana)
      .send({ bedTime: '23:00', wokeTime: '06:30' })
      .expect(200);
    await remove(saved.id);
    await remove((nap.body as SleepResponse).id);
    await remove((early.body as SleepResponse).id);
  });

  it('refuses an overlap, and two overlapping saves at once', async () => {
    const first = await post({ bedTime: '23:00', wokeTime: '07:00' }).expect(
      201,
    );
    const clash = await post({ bedTime: '06:00', wokeTime: '08:00' }).expect(
      409,
    );
    expect((clash.body as { message: string }).message).toMatch(
      /overlaps sleep/,
    );

    const [a, b] = await Promise.all([
      post({
        localDate: '2026-12-16',
        bedTime: '23:00',
        wokeTime: '07:00',
      }),
      post({
        localDate: '2026-12-16',
        bedTime: '23:30',
        wokeTime: '06:30',
      }),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([201, 409]);
    const winner = (a.status === 201 ? a : b).body as SleepResponse;
    await remove((first.body as SleepResponse).id);
    await remove(winner.id);
  });

  it('refuses a skipped time, and keeps the length when the clocks go back', async () => {
    const skipped = await post({
      localDate: '2026-03-29',
      bedTime: '00:40',
      wokeTime: '01:20',
    }).expect(400);
    expect((skipped.body as { message: string }).message).toBe(
      '00:40 did not exist that night.',
    );

    const back = await post({
      localDate: '2026-10-25',
      bedTime: '23:00',
      wokeTime: '07:00',
    }).expect(201);
    const row = back.body as SleepResponse;
    const minutes =
      (new Date(row.wokeAt).getTime() - new Date(row.bedAt).getTime()) / 60_000;
    expect(minutes).toBe(9 * 60);
    await remove(row.id);
  });

  it.each([
    ['two equal times', { bedTime: '07:00', wokeTime: '07:00' }],
    [
      'a future wake time',
      {
        localDate: nextDay(diaryToday(ZONE)),
        bedTime: '23:00',
        wokeTime: '07:00',
      },
    ],
  ])('refuses %s', async (_label, body) => {
    await post(body).expect(400);
  });

  it.each([
    ['a doctor', 'saab@clinics.test'],
    ['an admin', 'haddad@cedar.test'],
  ])('refuses %s', async (_label, email) => {
    const headers = {
      Cookie: await cookieFor(app, email),
      'X-Clinic-Id': clinics.cedar!,
    };
    await http()
      .post('/sleep')
      .set(headers)
      .send({
        localDate: DAY,
        timeZone: ZONE,
        bedTime: '23:00',
        wokeTime: '07:00',
      })
      .expect(403);
  });

  it("answers 404 for another patient's sleep", async () => {
    const maya = await prisma.membership.findFirstOrThrow({
      where: {
        clinicId: clinics.cedar,
        user: { email: 'maya@example.test' },
      },
    });
    const row = await prisma.sleepRecord.create({
      data: {
        clinicId: clinics.cedar!,
        patientId: maya.id,
        bedAt: new Date('2026-12-18T21:00:00.000Z'),
        wokeAt: new Date('2026-12-19T05:00:00.000Z'),
        localDate: new Date('2026-12-19T00:00:00.000Z'),
        timeZone: ZONE,
      },
    });
    await http()
      .put(`/sleep/${row.id}`)
      .set(rana)
      .send({ bedTime: '22:00', wokeTime: '06:00' })
      .expect(404);
    await http().delete(`/sleep/${row.id}`).set(rana).expect(404);
  });
});
