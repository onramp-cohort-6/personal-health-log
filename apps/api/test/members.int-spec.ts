import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { MemberListResponse } from '@repo/contracts';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { PrismaService } from './../src/database/prisma.service';

describe('Members of a clinic (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  const cookieFor = async (userId: string) =>
    `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(userId)}`;

  async function seeded(email: string, clinicName: string) {
    const { id, clinicId, userId } = await prisma.membership.findFirstOrThrow({
      where: { user: { email }, clinic: { name: clinicName } },
    });
    return { id, clinicId, cookie: await cookieFor(userId) };
  }

  const listMembers = (cookie: string, clinicId: string, query = '') =>
    request(app.getHttpServer())
      .get(`/members${query}`)
      .set('Cookie', cookie)
      .set('X-Clinic-Id', clinicId);

  it('GET /members refuses doctors and patients', async () => {
    for (const email of ['saab@clinics.test', 'rana@example.test']) {
      const { cookie, clinicId } = await seeded(email, 'Cedar Clinic');
      await listMembers(cookie, clinicId).expect(403);
    }
  });

  it('GET /members pages through active members of this clinic only', async () => {
    const nour = await seeded('nour@harbour.test', 'Harbour Clinic');
    const karim = await seeded('karim@example.test', 'Harbour Clinic');
    await prisma.membership.update({
      where: { id: karim.id },
      data: { removedAt: new Date() },
    });

    const names: string[] = [];
    let query = '?limit=2';
    for (;;) {
      const res = await listMembers(nour.cookie, nour.clinicId, query).expect(
        200,
      );
      const { members, total, nextCursor } = res.body as MemberListResponse;
      expect(total).toBe(3);
      expect(members.length).toBeLessThanOrEqual(2);
      names.push(...members.map((m) => m.name));
      if (!nextCursor) break;
      query = `?limit=2&cursor=${nextCursor}`;
    }

    await prisma.membership.update({
      where: { id: karim.id },
      data: { removedAt: null },
    });
    // An admin, a doctor, then a patient
    expect(names).toEqual(['Nour', 'Dr Saab', 'Maya']);
  });

  it('GET /members refuses a malformed cursor or limit', async () => {
    const nour = await seeded('nour@harbour.test', 'Harbour Clinic');
    await listMembers(nour.cookie, nour.clinicId, '?cursor=1').expect(400);
    await listMembers(nour.cookie, nour.clinicId, '?limit=1000').expect(400);
  });
});
