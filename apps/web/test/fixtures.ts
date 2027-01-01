import type {
  DiaryCalendarResponse,
  DiaryDayResponse,
  DueDose,
  EntryResponse,
  SleepResponse,
  InvitationResponse,
  MedicationResponse,
  MemberResponse,
  MembershipResponse,
  Role,
  SymptomResponse,
  UserResponse,
  WhenNeededDose,
} from '@repo/contracts';

/** The signed-in user. Their roles come from their memberships. */
export const sampleUser: UserResponse = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'sample@example.test',
  name: 'Sample User',
  isConfirmed: true,
};

export const cedar: MembershipResponse['clinic'] = {
  id: '00000000-0000-4000-8000-0000000000c1',
  name: 'Cedar Clinic',
};

export const harbour: MembershipResponse['clinic'] = {
  id: '00000000-0000-4000-8000-0000000000c2',
  name: 'Harbour Clinic',
};

/** The sample user's membership at a clinic, with the given roles there */
export function membershipAt(
  clinic: MembershipResponse['clinic'],
  ...roles: Role[]
): MembershipResponse {
  // One membership per clinic, so its ID can follow from the clinic's
  return { id: clinic.id.replace('0000000000c', '0000000000a'), roles, clinic };
}

export const entry = (note: string): EntryResponse => ({
  id: '33333333-3333-4333-8333-333333333333',
  patientId: membershipAt(cedar, 'PATIENT').id,
  occurredAt: '2026-09-06T10:30:00.000Z',
  localDate: '2026-09-06',
  timeZone: 'Asia/Beirut',
  mood: null,
  note,
  symptoms: [],
  createdAt: '2026-09-06T10:30:00.000Z',
  updatedAt: '2026-09-06T10:30:00.000Z',
});

export const headache: SymptomResponse = {
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Headache',
  library: true,
};

export const sleep = (over: Partial<SleepResponse> = {}): SleepResponse => ({
  id: '55555555-5555-4555-8555-555555555555',
  patientId: membershipAt(cedar, 'PATIENT').id,
  bedAt: '2026-09-05T20:30:00.000Z',
  wokeAt: '2026-09-06T04:00:00.000Z',
  localDate: '2026-09-06',
  timeZone: 'Asia/Beirut',
  createdAt: '2026-09-06T04:00:00.000Z',
  updatedAt: '2026-09-06T04:00:00.000Z',
  ...over,
});

export const medicationCurrent = (
  over: Partial<NonNullable<DueDose['current']>> = {},
): NonNullable<DueDose['current']> => ({
  id: '77777777-7777-4777-8777-777777777777',
  name: 'Propranolol',
  dose: '50 mg',
  instructions: null,
  times: ['08:00', '20:00'],
  reason: null,
  startedOn: '2026-12-10',
  replacesId: null,
  updatedAt: '2026-12-10T06:00:00.000Z',
  ...over,
});

/** One version, as the Medications page lists it */
export const medication = (
  over: Partial<MedicationResponse> = {},
): MedicationResponse => ({
  ...medicationCurrent(),
  patientId: membershipAt(cedar, 'PATIENT').id,
  endedOn: null,
  createdAt: '2026-12-10T06:00:00.000Z',
  ...over,
});

export const dueDose = (over: Partial<DueDose> = {}): DueDose => ({
  medicationId: '77777777-7777-4777-8777-777777777777',
  name: 'Propranolol',
  dose: '50 mg',
  instructions: null,
  reason: null,
  scheduledTime: '08:00',
  record: null,
  replacedBy: null,
  current: medicationCurrent(),
  canDelete: true,
  ...over,
});

export const whenNeededDose = (
  over: Partial<WhenNeededDose> = {},
): WhenNeededDose => ({
  medicationId: '88888888-8888-4888-8888-888888888888',
  name: 'Ibuprofen',
  dose: '200 mg',
  instructions: null,
  reason: 'headache',
  canRecord: true,
  records: [],
  replacedBy: null,
  current: medicationCurrent({
    id: '88888888-8888-4888-8888-888888888888',
    name: 'Ibuprofen',
    dose: '200 mg',
    times: [],
    reason: 'headache',
  }),
  canDelete: true,
  ...over,
});

export const diarySearch = (
  entries: EntryResponse[] = [],
  nextCursor: string | null = null,
) => ({
  entries,
  nextCursor,
});

export const diaryCalendar = (
  month: string,
  days: DiaryCalendarResponse['days'] = [],
): DiaryCalendarResponse => ({
  month,
  days,
});

export const diaryDay = (
  date: string,
  entries: EntryResponse[] = [],
  periods: SleepResponse[] = [],
  due: DueDose[] = [],
  whenNeeded: WhenNeededDose[] = [],
): DiaryDayResponse => ({
  date,
  entries,
  sleep: periods,
  due,
  whenNeeded,
});

export const member = (
  id: string,
  name: string,
  roles: Role[],
  over: Partial<MemberResponse> = {},
): MemberResponse => ({
  id,
  name,
  email: `${name.toLowerCase()}@example.test`,
  roles,
  joinedAt: '2026-09-03T12:00:00.000Z',
  doctors: [],
  patientCount: 0,
  ...over,
});

export const invitation = (
  email: string,
  over: Partial<InvitationResponse> = {},
): InvitationResponse => ({
  id: '66666666-6666-4666-8666-666666666666',
  email,
  roles: ['DOCTOR'],
  invitedBy: 'Rana',
  sentAt: '2026-09-03T12:00:00.000Z',
  expiresAt: '2026-09-10T12:00:00.000Z',
  expired: false,
  ...over,
});
