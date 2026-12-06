import { describe, expect, it } from 'vitest';
import { csvEscape, dailyCsv, entriesCsv, formatExercise } from './csv';
import { entry, loadEntry, series } from './testUtils';

describe('CSV export', () => {
  it('has one row per calendar day with zero-filled days across a month boundary', () => {
    const s = series(
      [{ date: '2026-02-27', pain: 3 }],
      [loadEntry('2026-03-02', 120, { notes: 'easy, "flat" ride' })],
      '2026-03-03',
    );
    const lines = dailyCsv(s).trim().split('\r\n');
    expect(lines).toHaveLength(1 + 5);
    expect(lines[0].startsWith('date,logged,daily_pain,pain_source,strength_load_kg,strength_volume_kg,cardio_min,cardio_load_knee_min,distance_km,entries')).toBe(true);
    expect(lines[1]).toBe('2026-02-27,yes,3,daily,0,0,0,0,0,0,,,,,');
    expect(lines[2]).toBe('2026-02-28,no,0,not_logged,0,0,0,0,0,0,,,,,');
    expect(lines[3]).toBe('2026-03-01,no,0,not_logged,0,0,0,0,0,0,,,,,');
    expect(lines[4]).toBe('2026-03-02,yes,0,not_logged,0,0,120,120,0,1,Cycling,,,none,"easy, ""flat"" ride"');
    expect(lines[5]).toBe('2026-03-03,no,0,not_logged,0,0,0,0,0,0,,,,,');
  });

  it('exports entry detail', () => {
    const csv = entriesCsv([
      entry('2026-03-02', {
        activityName: 'Rehab', kind: 'strength', durationMin: null,
        exercises: [
          { name: 'Squat', sets: 3, reps: 10, loadKg: 40 },
          { name: 'Iso leg extension', sets: 4, reps: 0, loadKg: 20, holdSec: 45 },
        ],
        painDuring: 2,
      }),
    ]);
    expect(csv.split('\r\n')[1]).toBe(
      '2026-03-02,Rehab,strength,,,2400,1,2400,,Squat 3x10@40kg; Iso leg extension 4x45s@20kg,2,,none,',
    );
  });

  it('weights cardio by knee factor: raw minutes and knee-minutes in separate columns', () => {
    const s = series([], [loadEntry('2026-03-02', 210, { activityTypeId: 'kitesurfing', activityName: 'Kitesurfing' })], '2026-03-02');
    expect(dailyCsv(s).split('\r\n')[1]).toBe('2026-03-02,yes,0,not_logged,0,0,210,420,0,1,Kitesurfing,,,none,');
    const types = [{ id: 'kitesurfing', name: 'Kitesurfing', kind: 'cardio' as const, kneeFactor: 2.5 }];
    expect(entriesCsv(s[0].entries, { activityTypes: types }).split('\r\n')[1]).toBe('2026-03-02,Kitesurfing,cardio,210,,,2.5,,525,,,,none,');
  });

  it('formats per-set exercises and marks bodyweight exercises', () => {
    expect(formatExercise({ name: 'RDL', sets: 2, reps: 10, loadKg: 60, setDetails: [{ reps: 10, loadKg: 60 }, { reps: 8, loadKg: 65 }] })).toBe(
      'RDL 10@60kg|8@65kg',
    );
    const ctx = { bodyweightKg: 80, bodyweightExercises: ['Bulgarian split squat'] };
    expect(formatExercise({ name: 'Bulgarian split squat', sets: 3, reps: 10, loadKg: 0 }, ctx)).toBe('Bulgarian split squat 3x10@0kg+BW');
  });

  it('exports push-day volume with knee factor 0 and no knee load', () => {
    const push = entry('2026-03-04', {
      activityTypeId: 'push', activityName: 'Push day', kind: 'strength', durationMin: null,
      exercises: [{ name: 'Bench press', sets: 3, reps: 10, loadKg: 60 }],
    });
    expect(entriesCsv([push]).split('\r\n')[1]).toBe('2026-03-04,Push day,strength,,,1800,0,0,,Bench press 3x10@60kg,,,none,');
    expect(dailyCsv(series([], [push], '2026-03-04')).split('\r\n')[1]).toBe('2026-03-04,yes,0,not_logged,0,1800,0,0,0,1,Push day,,,none,');
  });

  it('escapes special characters', () => {
    expect(csvEscape('a\nb')).toBe('"a\nb"');
    expect(csvEscape(null)).toBe('');
  });
});
