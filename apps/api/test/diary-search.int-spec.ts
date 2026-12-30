import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  DiarySearchResponse,
  EntryResponse,
  SymptomListResponse,
} from '@repo/contracts';
import { PrismaService } from './../src/database/prisma.service';
import { clinicIds, cookieFor, startApp } from './helpers';

const ZONE = 'Asia/Beirut';
const DAY = '2026-11-12';

describe('Diary search (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let clinics: Record<string, string> = {};
  let headacheId = '';
  let rana: { Cookie: string; 'X-Clinic-Id': string };
  let maya: { Cookie: string; 'X-Clinic-Id': string };
  const created: {
    id: string;
    headers: { Cookie: string; 'X-Clinic-Id': string };
  }[] = [];

  const http = () => request(app.getHttpServer());
  const search = (
    body: object,
    headers: { Cookie: string; 'X-Clinic-Id': string } = rana,
  ) => http().post('/diary/search').set(headers).send(body);
  const add = async (
    headers: { Cookie: string; 'X-Clinic-Id': string },
    body: object,
  ) => {
    const createdEntry = await http()
      .post('/entries')
      .set(headers)
      .send({ localDate: DAY, time: '13:00', timeZone: ZONE, ...body })
      .expect(201);
    const entry = createdEntry.body as EntryResponse;
    created.push({ id: entry.id, headers });
    return entry;
  };

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
    clinics = await clinicIds(prisma);
    rana = {
      Cookie: await cookieFor(app, 'rana@example.test'),
      'X-Clinic-Id': clinics.cedar!,
    };
    maya = {
      Cookie: await cookieFor(app, 'maya@example.test'),
      'X-Clinic-Id': clinics.cedar!,
    };
    const list = await http().get('/symptoms').set(rana).expect(200);
    headacheId = (list.body as SymptomListResponse).symptoms.find(
      (s) => s.name === 'Headache',
    )!.id;
  });

  afterAll(async () => {
    for (const entry of created) {
      await http().delete(`/entries/${entry.id}`).set(entry.headers);
    }
    await app.close();
  });

  it('finds a note, a symptom and a mood, and requires every word', async () => {
    const note = await add(rana, { note: 'Neck pain after the desk' });
    const symptom = await add(rana, {
      symptoms: [{ symptomId: headacheId, severity: 3 }],
    });
    const mood = await add(rana, { mood: 2 });
    await add(rana, { note: 'Neck only' });

    const byNote = (await search({ words: 'desk' }).expect(200))
      .body as DiarySearchResponse;
    expect(byNote.entries.map((entry) => entry.id)).toContain(note.id);

    const bySymptom = (await search({ words: 'headache' }).expect(200))
      .body as DiarySearchResponse;
    expect(bySymptom.entries.map((entry) => entry.id)).toContain(symptom.id);

    const byMood = (await search({ words: 'low' }).expect(200))
      .body as DiarySearchResponse;
    expect(byMood.entries.map((entry) => entry.id)).toContain(mood.id);

    const both = (await search({ words: 'neck desk' }).expect(200))
      .body as DiarySearchResponse;
    expect(both.entries.map((entry) => entry.id)).toEqual([note.id]);
  });

  it('treats % and _ as plain text', async () => {
    const percent = await add(rana, { note: 'About 50% better' });
    await add(rana, { note: 'About 50 better' });

    const body = (await search({ words: '50%' }).expect(200))
      .body as DiarySearchResponse;
    expect(body.entries.map((entry) => entry.id)).toEqual([percent.id]);
  });

  it('returns a page and a cursor for the next one', async () => {
    const first = await add(rana, { note: 'Paged search one' });
    const second = await add(rana, {
      localDate: DAY,
      time: '14:00',
      note: 'Paged search two',
    });
    const third = await add(rana, {
      localDate: DAY,
      time: '15:00',
      note: 'Paged search three',
    });

    const page = (await search({ words: 'Paged search', limit: 2 }).expect(200))
      .body as DiarySearchResponse;
    expect(page.entries.map((entry) => entry.id)).toEqual([
      third.id,
      second.id,
    ]);
    expect(page.nextCursor).toBe(second.id);

    const next = (
      await search({
        words: 'Paged search',
        limit: 2,
        cursor: page.nextCursor,
      }).expect(200)
    ).body as DiarySearchResponse;
    expect(next.entries.map((entry) => entry.id)).toEqual([first.id]);
    expect(next.nextCursor).toBeNull();
  });

  it('keeps its place when an entry is added or deleted between pages', async () => {
    const notes: EntryResponse[] = [];
    for (const time of ['10:00', '10:01', '10:02', '10:03']) {
      notes.push(await add(rana, { time, note: 'Moving page' }));
    }
    const page = (cursor?: string | null) =>
      search({ words: 'moving page', limit: 2, cursor: cursor ?? undefined });
    const first = (await page().expect(200)).body as DiarySearchResponse;
    await add(rana, { time: '10:04', note: 'Moving page' });
    const second = (await page(first.nextCursor).expect(200))
      .body as DiarySearchResponse;
    expect(second.entries.map((entry) => entry.id)).toEqual([
      notes[1]!.id,
      notes[0]!.id,
    ]);

    await http().delete(`/entries/${first.nextCursor}`).set(rana).expect(204);
    created.splice(
      created.findIndex((entry) => entry.id === first.nextCursor),
      1,
    );
    const gone = await page(first.nextCursor).expect(409);
    expect((gone.body as { message: string }).message).toBe(
      'The results have changed. Search again.',
    );
  });

  it("does not return another patient's entries", async () => {
    const mine = await add(rana, { note: 'Shared search word cedar' });
    await add(maya, { note: 'Shared search word cedar' });

    const body = (
      await search({ words: 'Shared search word cedar' }).expect(200)
    ).body as DiarySearchResponse;
    expect(body.entries.map((entry) => entry.id)).toEqual([mine.id]);
  });

  it('refuses empty words', async () => {
    await search({ words: '   ' }).expect(400);
    await http().post('/diary/search').set(rana).send({}).expect(400);
  });

  it('refuses a null character and more than 10 words', async () => {
    await search({ words: 'neck\u0000' }).expect(400);
    await search({ words: 'a b c d e f g h i j k' }).expect(400);
    await search({ words: 'a b c d e f g h i j' }).expect(200);
  });

  it.each([
    ['a doctor', 'saab@clinics.test'],
    ['an admin', 'haddad@cedar.test'],
  ])('refuses %s', async (_label, email) => {
    await http()
      .post('/diary/search')
      .send({ words: 'headache' })
      .set('Cookie', await cookieFor(app, email))
      .set('X-Clinic-Id', clinics.cedar!)
      .expect(403);
  });
});
