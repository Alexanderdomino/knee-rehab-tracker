import { describe, expect, it } from 'vitest';
import { exerciseCatalog, exerciseHistory, exercisesOnOtherDays, programExercises } from './exercises';
import { ISO_LEG_EXTENSION, PROGRAM_DAYS, PUSH_BBB } from './myProgram';
import { normalizeExerciseName } from './load';
import { PULL_B, PULL_BACK } from './myProgram';
import { loadEntry, strengthEntry } from './testUtils';

const bench = (date: string, sets: { reps: number; loadKg: number }[], name = 'Bench press') =>
  strengthEntry(date, 0, {
    activityTypeId: 'push',
    activityName: 'Push day',
    exercises: [{ name, sets: sets.length, reps: sets[0].reps, loadKg: sets[0].loadKg, setDetails: sets }],
  });

describe('exerciseCatalog', () => {
  it('lists each exercise once (normalised), most recent first, with session counts', () => {
    const entries = [
      bench('2026-11-01', [{ reps: 8, loadKg: 60 }]),
      bench('2026-11-05', [{ reps: 8, loadKg: 62.5 }], 'bench presses'),
      strengthEntry('2026-11-03', 0, { exercises: [{ name: 'Squat', sets: 3, reps: 5, loadKg: 80 }] }),
      loadEntry('2026-11-06', 30),
    ];
    expect(exerciseCatalog(entries)).toEqual([
      { key: 'bench press', name: 'bench presses', sessions: 2, lastDate: '2026-11-05' },
      { key: 'squat', name: 'Squat', sessions: 1, lastDate: '2026-11-03' },
    ]);
  });
});

describe('exerciseHistory', () => {
  it('returns every session with its sets, top set and volume, oldest first', () => {
    const entries = [
      bench('2026-11-05', [{ reps: 8, loadKg: 62.5 }, { reps: 6, loadKg: 65 }, { reps: 8, loadKg: 65 }]),
      bench('2026-11-01', [{ reps: 8, loadKg: 60 }, { reps: 8, loadKg: 60 }]),
      strengthEntry('2026-11-03', 0, { exercises: [{ name: 'Squat', sets: 3, reps: 5, loadKg: 80 }] }),
    ];
    const h = exerciseHistory(entries, 'bench press');
    expect(h.map((s) => s.date)).toEqual(['2026-11-01', '2026-11-05']);
    expect(h[1].topSet).toEqual({ kg: 65, reps: 8, holdSec: null }); // heaviest, then most reps
    expect(h[1].volume).toBe(500 + 390 + 520);
    expect(h[0].activityName).toBe('Push day');
  });

  it('adds body weight for bodyweight exercises', () => {
    const dips = strengthEntry('2026-11-02', 0, {
      exercises: [{ name: 'Dips', sets: 2, reps: 10, loadKg: 0, setDetails: [{ reps: 10, loadKg: 0 }, { reps: 8, loadKg: 10 }] }],
    });
    const h = exerciseHistory([dips], 'dip', { bodyweightKg: 80, bodyweightExercises: ['Dips'] });
    expect(h[0]).toMatchObject({ bodyweightKg: 80, topSet: { kg: 90, reps: 8, holdSec: null }, volume: 800 + 720 });
  });

  it('handles legacy entries and holds', () => {
    const iso = strengthEntry('2026-11-02', 0, { exercises: [{ name: 'Iso leg extension', sets: 4, reps: 0, loadKg: 20, holdSec: 45 }] });
    const h = exerciseHistory([iso], 'iso leg extension');
    expect(h[0].sets).toHaveLength(4);
    expect(h[0].topSet).toEqual({ kg: 20, reps: 0, holdSec: 45 });
    expect(h[0].volume).toBe(1200);
  });
});

describe('programExercises', () => {
  const pullA = (date: string, kg: number) =>
    strengthEntry(date, 0, {
      activityTypeId: 'pull',
      activityName: 'Pull A – pull-ups',
      exercises: [
        { name: 'Pull-ups', sets: 3, reps: 6, loadKg: kg, setDetails: [{ reps: 12, loadKg: 0 }, { reps: 6, loadKg: kg }, { reps: 6, loadKg: kg }] },
        { name: 'Wide grip rows', sets: 3, reps: 10, loadKg: 75 },
      ],
    });

  it('keeps the template’s exercises, order, set count and targets, with the latest weights', () => {
    const xs = programExercises(PULL_BACK.template!, [pullA('2026-12-01', 20), pullA('2026-12-08', 22.5)], 'pull');
    expect(xs.map((x) => x.name)).toEqual(PULL_BACK.template!.map((x) => x.name));
    expect(xs[0].setDetails).toEqual([
      { reps: 12, loadKg: 0, holdSec: null },
      { reps: 6, loadKg: 22.5, holdSec: null },
      { reps: 6, loadKg: 22.5, holdSec: null },
      { reps: 6, loadKg: 22.5, holdSec: null }, // 4th planned set repeats the last one done
    ]);
    expect(xs[2].setDetails?.map((x) => x.loadKg)).toEqual([75, 75, 75]); // "Wide grip rows" = "Wide grip row"
    expect(xs[0].target).toContain('weighted');
    expect(xs[4]).toBe(PULL_BACK.template![4]); // reverse fly, never done: template sets
  });

  it('prefers the same day: Pull B gets its own body-weight pull-ups, not Pull A’s weighted ones', () => {
    const pullB = strengthEntry('2026-12-03', 0, {
      activityTypeId: 'pull-b',
      exercises: [{ name: 'Pull-ups', sets: 3, reps: 11, loadKg: 0 }],
    });
    const shared = exercisesOnOtherDays([PULL_BACK, PULL_B], 'pull-b');
    const xs = programExercises(PULL_B.template!, [pullB, pullA('2026-12-08', 22.5)], 'pull-b', shared);
    expect(xs[2].setDetails?.map((x) => [x.reps, x.loadKg])).toEqual([[11, 0], [11, 0], [11, 0]]);
  });

  it('an exercise on two programme days never borrows the other day’s sets; a unique one uses any session', () => {
    const oldBack = strengthEntry('2026-12-01', 0, {
      activityTypeId: 'pull',
      exercises: [{ name: 'Single-arm lat row', sets: 3, reps: 10, loadKg: 70 }],
    });
    const shared = exercisesOnOtherDays([PULL_BACK, PULL_B], 'pull-b');
    expect(shared.has(normalizeExerciseName('Pull-ups'))).toBe(true);
    const xs = programExercises(PULL_B.template!, [oldBack, pullA('2026-12-08', 22.5)], 'pull-b', shared);
    expect(xs[0].setDetails?.map((x) => x.loadKg)).toEqual([70, 70, 70, 70]); // single-arm lat row from the old back day
    expect(xs[2]).toBe(PULL_B.template![2]); // pull-ups: no Pull B history yet → template body-weight sets
  });

  it('leaves exercises with no planned sets (the 5/3/1 lift) for the calculator', () => {
    const t = [{ name: 'Bench press (5/3/1)', sets: 0, reps: 0, loadKg: 0, setDetails: [] }];
    expect(programExercises(t, [bench('2026-12-01', [{ reps: 5, loadKg: 100 }])], 'push')).toEqual(t);
  });
});

describe('holds shared by two days', () => {
  it('follow the latest session of either day', () => {
    const pushA = {
      id: 'a', date: '2027-01-04', activityTypeId: 'push', activityName: 'Push A', kind: 'strength' as const, swelling: 'none' as const,
      exercises: [{ ...ISO_LEG_EXTENSION, setDetails: [30, 30, 30, 30].map((loadKg) => ({ reps: 0, loadKg, holdSec: 40 })) }],
    };
    const xs = programExercises(PUSH_BBB.template!, [pushA], 'push-bbb', exercisesOnOtherDays(PROGRAM_DAYS, 'push-bbb'));
    expect(xs[1]).toMatchObject({ name: 'Iso leg extension', sets: 4, loadKg: 30, holdSec: 40 });
  });
});
