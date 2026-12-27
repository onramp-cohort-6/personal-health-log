import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type {
  AssignmentListResponse,
  MemberListResponse,
} from '@repo/contracts';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { PrismaService } from './../src/database/prisma.service';

describe('Assigning doctors to patients (integration)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  type Member = Awaited<ReturnType<typeof seeded>>;
  let nour: Member; // admin
  let saab: Member; // doctor
  let karim: Member; // patient
  let maya: Member; // patient

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    nour = await seeded('nour@harbour.test');
    saab = await seeded('saab@clinics.test');
    karim = await seeded('karim@example.test');
    maya = await seeded('maya@example.test');
  });

  // Every test starts with nobody assigned
  beforeEach(async () => {
    await prisma.careAssignment.deleteMany({
      where: { clinicId: nour.clinicId },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  async function seeded(email: string, clinicName = 'Harbour Clinic') {
    const { id, clinicId, userId } = await prisma.membership.findFirstOrThrow({
      where: { user: { email }, clinic: { name: clinicName } },
    });
    const session = await app.get(SessionService).createSession(userId);
    return { id, clinicId, cookie: `${SESSION_COOKIE_NAME}=${session}` };
  }

  const call = (who: Member, method: 'get' | 'patch', path: string) =>
    request(app.getHttpServer())
      [method](`/members${path}`)
      .set('Cookie', who.cookie)
      .set('X-Clinic-Id', who.clinicId);

  const change = (member: Member, add: Member[], remove: Member[] = []) =>
    call(nour, 'patch', `/${member.id}/assignments`).send({
      add: add.map((m) => m.id),
      remove: remove.map((m) => m.id),
    });

  const assignedIn = (body: unknown) =>
    (body as AssignmentListResponse).options
      .filter((option) => option.assigned)
      .map((option) => option.name);

  it('offers doctors to a patient and patients to a doctor', async () => {
    const names = async (member: Member) => {
      const res = await call(nour, 'get', `/${member.id}/assignments`);
      return (res.body as AssignmentListResponse).options.map((o) => o.name);
    };
    expect(await names(karim)).toEqual(['Dr Saab']);
    expect(await names(saab)).toEqual(['Karim', 'Maya']);
  });

  it('assigns from either side and changes only what is named', async () => {
    await change(karim, [saab]).expect(200);
    // Karim is not mentioned, so stays; naming someone twice is harmless
    const res = await change(saab, [maya, maya]).expect(200);
    expect(assignedIn(res.body)).toEqual(['Karim', 'Maya']);

    const after = await change(saab, [karim], [maya]).expect(200);
    expect(assignedIn(after.body)).toEqual(['Karim']);
  });

  it('records who changed what, and only real changes', async () => {
    await prisma.activityEvent.deleteMany();
    await change(karim, [saab]).expect(200);
    await change(karim, [saab]).expect(200); // is so already
    await change(saab, [maya], [karim]).expect(200);

    const events = await prisma.activityEvent.findMany({
      orderBy: [{ createdAt: 'asc' }, { action: 'desc' }],
      select: { actorId: true, action: true, doctorId: true, patientId: true },
    });
    const by = { actorId: nour.id, doctorId: saab.id };
    expect(events).toEqual([
      { ...by, action: 'DOCTOR_ASSIGNED', patientId: karim.id },
      { ...by, action: 'DOCTOR_UNASSIGNED', patientId: karim.id },
      { ...by, action: 'DOCTOR_ASSIGNED', patientId: maya.id },
    ]);
  });

  it('shows assignments in the member list', async () => {
    await change(saab, [karim, maya]).expect(200);
    const res = await call(nour, 'get', '').expect(200);
    const { members } = res.body as MemberListResponse;
    const of = (m: Member) => members.find((row) => row.id === m.id);
    expect(of(karim)).toMatchObject({ doctors: ['Dr Saab'], patientCount: 0 });
    expect(of(saab)).toMatchObject({ doctors: [], patientCount: 2 });
    expect(of(nour)).toMatchObject({ doctors: [], patientCount: 0 });
  });

  it('refuses pairs that are not a doctor and a patient', async () => {
    await change(karim, [maya]).expect(400);
    await change(saab, [nour]).expect(400);
    await call(nour, 'get', `/${nour.id}/assignments`).expect(400);
    expect(
      await prisma.careAssignment.count({ where: { clinicId: nour.clinicId } }),
    ).toBe(0);
  });

  it('leaves out people who were removed', async () => {
    const setRemoved = (removedAt: Date | null) =>
      prisma.membership.update({
        where: { id: karim.id },
        data: { removedAt },
      });
    await change(saab, [karim]).expect(200);
    await setRemoved(new Date());
    try {
      const res = await call(nour, 'get', `/${saab.id}/assignments`);
      expect(assignedIn(res.body)).toEqual([]);
      await change(saab, [karim]).expect(400);
      await call(nour, 'get', `/${karim.id}/assignments`).expect(404);
    } finally {
      await setRemoved(null);
    }
  });

  it('refuses other roles and other clinics', async () => {
    for (const who of [saab, karim]) {
      await call(who, 'get', `/${karim.id}/assignments`).expect(403);
      await call(who, 'patch', `/${karim.id}/assignments`)
        .send({ add: [saab.id], remove: [] })
        .expect(403);
    }
    const rana = await seeded('rana@example.test', 'Cedar Clinic');
    // Another clinic's member looks like one that does not exist
    await call(nour, 'get', `/${rana.id}/assignments`).expect(404);
    await change(saab, [rana]).expect(400);
  });
});
