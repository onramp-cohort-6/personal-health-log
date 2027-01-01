import { decideChange, decideStop, sameSchedule } from './medication-versions';

const base = {
  current: true,
  today: '2026-12-20',
  startedOn: '2026-12-10',
  lastDoseOn: null as string | null,
  doseOnEffectDay: false,
  previous: null,
  dose: '50 mg',
  times: ['08:00', '20:00'],
  nextDose: '100 mg',
  nextTimes: ['08:00', '20:00'],
};

describe('sameSchedule', () => {
  it('ignores the order of the times', () => {
    expect(
      sameSchedule('50 mg', ['20:00', '08:00'], '50 mg', ['08:00', '20:00']),
    ).toBe(true);
  });
});

describe('decideChange', () => {
  it('corrects in place when only the name can change', () => {
    expect(
      decideChange({
        ...base,
        nextDose: '50 mg',
        nextTimes: ['20:00', '08:00'],
      }),
    ).toEqual({ kind: 'correct' });
  });

  it('corrects in place when this version started today and has no dose yet', () => {
    expect(decideChange({ ...base, startedOn: '2026-12-20' })).toEqual({
      kind: 'in-place',
    });
  });

  it('reopens the version before when an unused change is undone', () => {
    const previous = { dose: '100 mg', times: ['20:00', '08:00'] };
    const unused = { ...base, startedOn: '2026-12-20', previous };
    expect(decideChange(unused).kind).toBe('reopen');
    expect(decideChange({ ...unused, nextDose: '75 mg' }).kind).toBe(
      'in-place',
    );
  });

  it('ends yesterday and starts today when no dose is recorded today', () => {
    expect(decideChange(base)).toEqual({
      kind: 'clean',
      oldEndsOn: '2026-12-19',
      newStartsOn: '2026-12-20',
    });
  });

  it('makes a crossover day when a dose is already recorded today', () => {
    expect(decideChange({ ...base, doseOnEffectDay: true })).toEqual({
      kind: 'crossover',
      newStartsOn: '2026-12-20',
    });
  });

  it('asks the same questions of a second change on the same day', () => {
    expect(
      decideChange({
        ...base,
        startedOn: '2026-12-20',
        lastDoseOn: '2026-12-20',
        doseOnEffectDay: true,
      }),
    ).toEqual({ kind: 'crossover', newStartsOn: '2026-12-20' });
  });

  it('takes effect on the last recorded dose after a flight west', () => {
    expect(
      decideChange({
        ...base,
        today: '2026-12-25',
        startedOn: '2026-12-26',
        lastDoseOn: '2026-12-26',
        doseOnEffectDay: true,
      }),
    ).toEqual({ kind: 'crossover', newStartsOn: '2026-12-26' });
  });

  it('refuses a version that is not current', () => {
    expect(decideChange({ ...base, current: false }).kind).toBe('refuse');
  });
});

describe('decideStop', () => {
  it('deletes a version that started today and has no recorded dose', () => {
    expect(
      decideStop({
        current: true,
        today: '2026-12-20',
        startedOn: '2026-12-20',
        lastDoseOn: null,
        versionHasDose: false,
      }),
    ).toEqual({ kind: 'delete' });
  });

  it('ends today when a dose is already recorded today', () => {
    expect(
      decideStop({
        current: true,
        today: '2026-12-20',
        startedOn: '2026-12-10',
        lastDoseOn: '2026-12-20',
        versionHasDose: true,
      }),
    ).toEqual({ kind: 'end', endedOn: '2026-12-20' });
  });

  it('ends on the start date after a flight west', () => {
    expect(
      decideStop({
        current: true,
        today: '2026-12-25',
        startedOn: '2026-12-26',
        lastDoseOn: '2026-12-26',
        versionHasDose: true,
      }),
    ).toEqual({ kind: 'end', endedOn: '2026-12-26' });
  });

  it('refuses a version that is not current', () => {
    expect(
      decideStop({
        current: false,
        today: '2026-12-20',
        startedOn: '2026-12-10',
        lastDoseOn: null,
        versionHasDose: false,
      }).kind,
    ).toBe('refuse');
  });
});
