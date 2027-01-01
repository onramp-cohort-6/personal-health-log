import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  DiaryDayResponse,
  EntryResponse,
  SymptomListResponse,
} from '@repo/contracts';
import { diaryToday, nextDay } from '@repo/time';
import { PrismaService } from './../src/database/prisma.service';
import { clinicIds, cookieFor, startApp } from './helpers';

const ZONE = 'Asia/Beirut';
const DAY = '2026-12-20';

describe('Diary entries (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let clinics: Record<string, string> = {};
  let headacheId = '';
  let rana: { Cookie: string; 'X-Clinic-Id': string };

  const http = () => request(app.getHttpServer());
  const post = (body: object) =>
    http()
      .post('/entries')
      .set(rana)
      .send({ localDate: DAY, time: '13:00', timeZone: ZONE, ...body });
  const remove = (id: string) =>
    http().delete(`/entries/${id}`).set(rana).expect(204);

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
    clinics = await clinicIds(prisma);
    rana = {
      Cookie: await cookieFor(app, 'rana@example.test'),
      'X-Clinic-Id': clinics.cedar!,
    };
    const list = await http().get('/symptoms').set(rana).expect(200);
    headacheId = (list.body as SymptomListResponse).symptoms.find(
      (s) => s.name === 'Headache',
    )!.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('reads one day and the symptom names', async () => {
    const row = await prisma.entry.findFirstOrThrow({
      where: { patient: { user: { email: 'rana@example.test' } } },
    });
    const day = row.localDate.toISOString().slice(0, 10);
    const oneDay = await http()
      .get(`/diary/days/${day}`)
      .query({ timeZone: ZONE })
      .set(rana)
      .expect(200);
    const body = oneDay.body as DiaryDayResponse;
    expect(body.date).toBe(day);
    expect(body.entries.length).toBeGreaterThan(0);
    expect(typeof body.entries[0]!.localDate).toBe('string');
    expect(body.entries[0]!.timeZone).toBe(ZONE);
    expect(Array.isArray(body.entries[0]!.symptoms)).toBe(true);
  });

  it('refuses a day without a time zone', async () => {
    await http().get('/diary/days/2026-12-20').set(rana).expect(400);
  });

  it('adds, reads, edits and deletes an entry', async () => {
    const created = await post({
      mood: 2,
      note: 'Bad headache',
      symptoms: [{ symptomId: headacheId, severity: 4 }],
    }).expect(201);
    const entry = created.body as EntryResponse;
    expect(entry).toMatchObject({ localDate: DAY, mood: 2 });
    expect(entry.symptoms[0]).toMatchObject({ name: 'Headache', severity: 4 });

    const day = await http()
      .get(`/diary/days/${DAY}`)
      .query({ timeZone: ZONE })
      .set(rana)
      .expect(200);
    expect((day.body as DiaryDayResponse).entries.map((e) => e.id)).toContain(
      entry.id,
    );

    await http()
      .put(`/entries/${entry.id}`)
      .set(rana)
      .send({ time: '14:00', mood: 3, note: 'Better', symptoms: [] })
      .expect(200);
    await remove(entry.id);
  });

  it('saves 00:20 on Sunday under Sunday, as Monday 00:20', async () => {
    const created = await post({ time: '00:20', note: 'Still Sunday' }).expect(
      201,
    );
    const entry = created.body as EntryResponse;
    expect(entry.localDate).toBe(DAY);
    expect(new Date(entry.occurredAt).toISOString()).toBe(
      '2026-12-20T22:20:00.000Z',
    );
    const sunday = await http()
      .get(`/diary/days/${DAY}`)
      .query({ timeZone: ZONE })
      .set(rana)
      .expect(200);
    expect(
      (sunday.body as DiaryDayResponse).entries.map((e) => e.id),
    ).toContain(entry.id);
    await remove(entry.id);
  });

  it.each([
    ['no content', 'Add a mood', () => ({ symptoms: [] })],
    [
      'a future time',
      'hasn',
      () => ({
        localDate: nextDay(diaryToday(ZONE)),
        time: '23:00',
        note: 'Later',
      }),
    ],
    [
      'the same symptom as a chip and a typed name',
      'twice',
      // A function, because headacheId is known only once the tests run
      () => ({
        symptoms: [
          { symptomId: headacheId, severity: 2 },
          { name: 'headache', severity: 3 },
        ],
      }),
    ],
    [
      'a null character in the note',
      'invisible character',
      () => ({ note: 'Slept\u0000badly' }),
    ],
    [
      'a null character in a symptom',
      'invisible character',
      () => ({ symptoms: [{ name: 'Ting\u0000ling', severity: 2 }] }),
    ],
  ])('refuses %s', async (_label, message, body) => {
    const res = await post(body()).expect(400);
    expect(res.text).toContain(message);
  });

  it('keeps one whole edit when two arrive together', async () => {
    const created = await post({ note: 'Start' }).expect(201);
    const { id } = created.body as EntryResponse;
    const edit = (label: string) =>
      http()
        .put(`/entries/${id}`)
        .set(rana)
        .send({
          time: '13:00',
          note: label,
          symptoms: [1, 2, 3].map((n) => ({
            name: `${label} ${n}`,
            severity: n,
          })),
        });
    for (let round = 0; round < 10; round++) {
      await Promise.all([edit('One'), edit('Two')]);
      const day = await http()
        .get(`/diary/days/${DAY}`)
        .query({ timeZone: ZONE })
        .set(rana)
        .expect(200);
      const saved = (day.body as DiaryDayResponse).entries.find(
        (entry) => entry.id === id,
      )!;
      expect(saved.symptoms.map((symptom) => symptom.name).sort()).toEqual(
        [1, 2, 3].map((n) => `${saved.note} ${n}`),
      );
    }
    await remove(id);
  }, 30_000);

  it('answers 204 for a delete while its symptom is used again', async () => {
    for (let round = 0; round < 20; round++) {
      const symptoms = [{ name: `Shared ${round}`, severity: 2 }];
      const first = await post({ symptoms }).expect(201);
      const [, second] = await Promise.all([
        remove((first.body as EntryResponse).id),
        post({ symptoms }),
      ]);
      expect([201, 409]).toContain(second.status);
      if (second.status === 201) {
        await remove((second.body as EntryResponse).id);
      }
    }
  }, 30_000);

  it('finds a symptom typed with more spaces than before', async () => {
    const symptoms = (name: string) => [{ name, severity: 2 }];
    const first = await post({ symptoms: symptoms('Back pain') }).expect(201);
    const second = await post({ symptoms: symptoms('back   pain') }).expect(
      201,
    );
    const [a, b] = [first, second].map((res) => res.body as EntryResponse);
    expect(b!.symptoms[0]!.symptomId).toBe(a!.symptoms[0]!.symptomId);
    await remove(a!.id);
    await remove(b!.id);
  });

  it('finds an own symptom that was saved with more spaces', async () => {
    const { id, clinicId } = await prisma.membership.findFirstOrThrow({
      where: { clinicId: clinics.cedar, user: { email: 'rana@example.test' } },
    });
    const old = await prisma.symptom.create({
      data: { name: 'Jaw   tightness', clinicId, patientId: id },
    });
    const created = await post({
      symptoms: [{ name: 'jaw tightness', severity: 2 }],
    }).expect(201);
    const entry = created.body as EntryResponse;
    expect(entry.symptoms[0]!.symptomId).toBe(old.id);
    await remove(entry.id);
  });

  it('creates a symptom named h% without matching Headache', async () => {
    const created = await post({
      symptoms: [{ name: 'h%', severity: 1 }],
    }).expect(201);
    expect((created.body as EntryResponse).symptoms[0]?.name).toBe('h%');
    await remove((created.body as EntryResponse).id);
  });

  it('drops a private name with its last entry, and keeps a library name', async () => {
    const first = await post({
      symptoms: [{ name: 'Tingling hands', severity: 2 }],
    }).expect(201);
    const second = await post({
      symptoms: [{ name: 'Tingling hands', severity: 3 }],
    }).expect(201);
    const ownId = (first.body as EntryResponse).symptoms[0]!.symptomId;

    await remove((first.body as EntryResponse).id);
    expect(
      await prisma.symptom.findUnique({ where: { id: ownId } }),
    ).not.toBeNull();
    await remove((second.body as EntryResponse).id);
    expect(
      await prisma.symptom.findUnique({ where: { id: ownId } }),
    ).toBeNull();
    expect(
      await prisma.symptom.findFirst({
        where: { name: 'Headache', clinicId: null },
      }),
    ).not.toBeNull();
  });

  it.each([
    ['a doctor', 'saab@clinics.test'],
    ['an admin', 'haddad@cedar.test'],
  ])('refuses %s', async (_label, email) => {
    const headers = {
      Cookie: await cookieFor(app, email),
      'X-Clinic-Id': clinics.cedar!,
    };
    await http().get('/symptoms').set(headers).expect(403);
    await http()
      .get(`/diary/days/${DAY}`)
      .query({ timeZone: ZONE })
      .set(headers)
      .expect(403);
    await http()
      .post('/entries')
      .set(headers)
      .send({ localDate: DAY, time: '13:00', timeZone: ZONE, note: 'No' })
      .expect(403);
  });

  it("answers 404 for another patient's entry or symptom", async () => {
    const maya = await prisma.entry.findFirstOrThrow({
      where: { patient: { user: { email: 'maya@example.test' } } },
    });
    await http()
      .put(`/entries/${maya.id}`)
      .set(rana)
      .send({ time: '13:00', note: 'Mine now', symptoms: [] })
      .expect(404);

    const mayaSymptom = await prisma.symptom.create({
      data: {
        clinicId: clinics.cedar,
        patientId: maya.patientId,
        name: 'Maya only',
      },
    });
    await post({
      symptoms: [{ symptomId: mayaSymptom.id, severity: 2 }],
    }).expect(404);

    const own = await post({ note: 'Mine' }).expect(201);
    await http()
      .put(`/entries/${(own.body as EntryResponse).id}`)
      .set(rana)
      .send({
        time: '13:00',
        symptoms: [{ symptomId: mayaSymptom.id, severity: 2 }],
      })
      .expect(404);
    await remove((own.body as EntryResponse).id);
  });
});
