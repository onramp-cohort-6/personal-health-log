import {
  dosesForDay,
  type DoseDayRow,
  type MedicationDayRow,
} from './due-doses';

const ZONE = 'Asia/Beirut';

function med(
  over: Partial<MedicationDayRow> & Pick<MedicationDayRow, 'id'>,
): MedicationDayRow {
  return {
    name: 'Propranolol',
    dose: '50 mg',
    times: ['08:00', '20:00'],
    reason: null,
    startedOn: new Date('2026-12-10T00:00:00.000Z'),
    endedOn: null,
    replacesId: null,
    createdAt: new Date('2026-12-10T06:00:00.000Z'),
    updatedAt: new Date('2026-12-10T06:00:00.000Z'),
    ...over,
  };
}

function dose(
  over: Partial<DoseDayRow> & Pick<DoseDayRow, 'id' | 'medicationId'>,
): DoseDayRow {
  return {
    localDate: new Date('2026-12-20T00:00:00.000Z'),
    scheduledTime: '08:00',
    status: 'TAKEN',
    takenAt: new Date('2026-12-20T06:05:00.000Z'),
    timeZone: ZONE,
    ...over,
  };
}

describe('dosesForDay', () => {
  it('lists unrecorded times as due', () => {
    const { due } = dosesForDay({
      date: '2026-12-20',
      today: '2026-12-20',
      timeZone: ZONE,
      medications: [med({ id: 'm1' })],
      doses: [],
      dosesOnAnyDay: new Set(),
    });
    expect(due.map((row) => row.scheduledTime)).toEqual(['08:00', '20:00']);
    expect(due[0]!.record).toBeNull();
    expect(due[0]!.canDelete).toBe(true);
    expect(due[0]!.current).toMatchObject({
      startedOn: '2026-12-10',
      replacesId: null,
    });
  });

  it('counts a crossover morning dose towards the new schedule', () => {
    const first = med({
      id: 'm1',
      endedOn: new Date('2026-12-20T00:00:00.000Z'),
    });
    const second = med({
      id: 'm2',
      dose: '100 mg',
      startedOn: new Date('2026-12-20T00:00:00.000Z'),
      replacesId: 'm1',
    });
    const { due } = dosesForDay({
      date: '2026-12-20',
      today: '2026-12-20',
      timeZone: ZONE,
      medications: [first, second],
      doses: [dose({ id: 'd1', medicationId: 'm1' })],
      dosesOnAnyDay: new Set(['m1']),
    });
    expect(due).toHaveLength(2);
    expect(due[0]).toMatchObject({
      medicationId: 'm1',
      scheduledTime: '08:00',
      dose: '50 mg',
      replacedBy: { dose: '100 mg', times: ['08:00', '20:00'] },
    });
    expect(due[1]).toMatchObject({
      medicationId: 'm2',
      scheduledTime: '20:00',
      dose: '100 mg',
      record: null,
    });
  });

  it('lets only the last of three versions list due times', () => {
    const first = med({
      id: 'm1',
      endedOn: new Date('2026-12-20T00:00:00.000Z'),
    });
    const second = med({
      id: 'm2',
      dose: '80 mg',
      startedOn: new Date('2026-12-20T00:00:00.000Z'),
      endedOn: new Date('2026-12-20T00:00:00.000Z'),
      replacesId: 'm1',
    });
    const third = med({
      id: 'm3',
      dose: '100 mg',
      startedOn: new Date('2026-12-20T00:00:00.000Z'),
      replacesId: 'm2',
    });
    const { due } = dosesForDay({
      date: '2026-12-20',
      today: '2026-12-20',
      timeZone: ZONE,
      medications: [first, second, third],
      doses: [
        dose({ id: 'd1', medicationId: 'm1' }),
        dose({
          id: 'd2',
          medicationId: 'm2',
          scheduledTime: '20:00',
          takenAt: new Date('2026-12-20T18:00:00.000Z'),
        }),
      ],
      dosesOnAnyDay: new Set(['m1', 'm2']),
    });
    expect(due.filter((row) => row.record === null)).toHaveLength(0);
    expect(due.map((row) => row.medicationId).sort()).toEqual(['m1', 'm2']);
  });

  it('matches nothing when switching to when needed', () => {
    const first = med({
      id: 'm1',
      endedOn: new Date('2026-12-20T00:00:00.000Z'),
    });
    const second = med({
      id: 'm2',
      times: [],
      startedOn: new Date('2026-12-20T00:00:00.000Z'),
      replacesId: 'm1',
    });
    const result = dosesForDay({
      date: '2026-12-20',
      today: '2026-12-20',
      timeZone: ZONE,
      medications: [first, second],
      doses: [dose({ id: 'd1', medicationId: 'm1' })],
      dosesOnAnyDay: new Set(['m1']),
    });
    expect(result.due.map((row) => row.scheduledTime)).toEqual(['08:00']);
    expect(result.whenNeeded).toHaveLength(1);
    expect(result.whenNeeded[0]!.canRecord).toBe(true);
  });

  it('lists only recorded doses on the stop day while it is still today', () => {
    const stopped = med({
      id: 'm1',
      endedOn: new Date('2026-12-20T00:00:00.000Z'),
    });
    const today = dosesForDay({
      date: '2026-12-20',
      today: '2026-12-20',
      timeZone: ZONE,
      medications: [stopped],
      doses: [dose({ id: 'd1', medicationId: 'm1' })],
      dosesOnAnyDay: new Set(['m1']),
    });
    expect(today.due.map((row) => row.scheduledTime)).toEqual(['08:00']);
    expect(today.due[0]!.current).toBeNull();

    const later = dosesForDay({
      date: '2026-12-20',
      today: '2026-12-21',
      timeZone: ZONE,
      medications: [stopped],
      doses: [dose({ id: 'd1', medicationId: 'm1' })],
      dosesOnAnyDay: new Set(['m1']),
    });
    expect(later.due.map((row) => row.scheduledTime)).toEqual([
      '08:00',
      '20:00',
    ]);
  });

  it('keeps a when-needed dose recorded before a change that day', () => {
    const day = new Date('2026-12-20T00:00:00.000Z');
    const first = med({ id: 'm1', dose: '200 mg', times: [], endedOn: day });
    const second = med({
      id: 'm2',
      dose: '400 mg',
      times: [],
      startedOn: day,
      replacesId: 'm1',
    });
    const list = (doses: DoseDayRow[]) =>
      dosesForDay({
        date: '2026-12-20',
        today: '2026-12-20',
        timeZone: ZONE,
        medications: [first, second],
        doses,
        dosesOnAnyDay: new Set(doses.map((row) => row.medicationId)),
      }).whenNeeded;

    const taken = dose({ id: 'd1', medicationId: 'm1', scheduledTime: null });
    expect(list([taken])).toMatchObject([
      {
        medicationId: 'm1',
        dose: '200 mg',
        canRecord: false,
        records: [{ id: 'd1' }],
        replacedBy: { dose: '400 mg' },
      },
      { medicationId: 'm2', dose: '400 mg', canRecord: true, records: [] },
    ]);
    // Without a dose there is nothing to show for the old version
    expect(list([])).toMatchObject([{ medicationId: 'm2' }]);
  });

  it('ignores a first-day time that had already passed', () => {
    const started = med({
      id: 'm1',
      startedOn: new Date('2026-12-20T00:00:00.000Z'),
      createdAt: new Date('2026-12-20T08:00:00.000Z'),
    });
    const { due } = dosesForDay({
      date: '2026-12-20',
      today: '2026-12-20',
      timeZone: ZONE,
      medications: [started],
      doses: [],
      dosesOnAnyDay: new Set(),
    });
    expect(due.map((row) => row.scheduledTime)).toEqual(['20:00']);
  });
});
