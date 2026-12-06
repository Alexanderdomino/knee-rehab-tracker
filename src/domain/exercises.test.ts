import { describe, expect, it } from 'vitest';
import { exerciseCatalog, exerciseHistory } from './exercises';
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
