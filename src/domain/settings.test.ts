import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ACTIVITY_TYPES,
  DEFAULT_SETTINGS,
  defaultKneeFactor,
  kneeFactorOf,
  TYPES_VERSION,
  validateSettings,
  withDefaults,
} from './settings';
import type { ActivityType } from './types';

const OLD_TYPES: ActivityType[] = [
  { id: 'rehab', name: 'Knee rehab / strength', kind: 'strength' },
  { id: 'cycling', name: 'Cycling', kind: 'cardio' },
  { id: 'running', name: 'Running', kind: 'cardio' },
  { id: 'walking', name: 'Walking', kind: 'cardio' },
  { id: 'sport', name: 'Sport', kind: 'cardio' },
  { id: 'other', name: 'Other', kind: 'cardio' },
];

describe('default activity types', () => {
  it('include Kitesurfing, Rowing machine and a knee factor on every cardio type', () => {
    const kite = DEFAULT_ACTIVITY_TYPES.find((t) => t.id === 'kitesurfing');
    expect(kite).toMatchObject({ name: 'Kitesurfing', kind: 'cardio', kneeFactor: 2 });
    expect(DEFAULT_ACTIVITY_TYPES.find((t) => t.id === 'rowing')).toMatchObject({ name: 'Rowing machine', kind: 'cardio', kneeFactor: 1.2 });
    const factors = Object.fromEntries(DEFAULT_ACTIVITY_TYPES.filter((t) => t.kind === 'cardio').map((t) => [t.id, t.kneeFactor]));
    expect(factors).toEqual({ cycling: 1, rowing: 1.2, running: 1.5, walking: 0.5, kitesurfing: 2, sport: 1.5, other: 1 });
    const strength = Object.fromEntries(DEFAULT_ACTIVITY_TYPES.filter((t) => t.kind === 'strength').map((t) => [t.name, t.kneeFactor]));
    expect(strength).toEqual({
      'Knee rehab / strength': 1, 'Push A – 5/3/1 bench & quads': 0, 'Pull A – pull-ups & RDL': 0, 'Push B – BBB bench & quads': 0, 'Pull B – rows & glutes': 0, 'Legs day': 1,
    });
  });

  it('default factor by id, then by name, else 1', () => {
    expect(defaultKneeFactor({ id: 'walking', name: 'x' })).toBe(0.5);
    expect(defaultKneeFactor({ id: 'kite-surf-ab12c', name: 'Kite surfing' })).toBe(2);
    expect(defaultKneeFactor({ id: 'abc', name: 'Running' })).toBe(1.5);
    expect(defaultKneeFactor({ id: 'erg-x1', name: 'Ergometer' })).toBe(1.2);
    expect(defaultKneeFactor({ id: 'c2-ab', name: 'Concept2' })).toBe(1.2);
    expect(defaultKneeFactor({ id: 'yoga-1', name: 'Yoga' })).toBe(1);
    expect(defaultKneeFactor({ id: 'ppl-1', name: 'Push' })).toBe(0);
    expect(defaultKneeFactor({ id: 'ppl-2', name: 'Pull (back + biceps)' })).toBe(0);
    expect(defaultKneeFactor({ id: 'ppl-3', name: 'Legs' })).toBe(1);
    expect(defaultKneeFactor({ id: 'arrows-1', name: 'Archery arrows' })).toBe(1);
  });

  it('kneeFactorOf uses the stored factor, falling back to the default', () => {
    expect(kneeFactorOf({ id: 'walking', name: 'Walking', kind: 'cardio', kneeFactor: 0.8 })).toBe(0.8);
    expect(kneeFactorOf({ id: 'walking', name: 'Walking', kind: 'cardio' })).toBe(0.5);
    expect(kneeFactorOf({ id: 'walking', name: 'Walking', kind: 'cardio', kneeFactor: NaN })).toBe(0.5);
  });
});

describe('withDefaults migration of stored settings', () => {
  it('adds knee factors, Rowing (after Cycling) and Kitesurfing (after Walking) to an older saved list', () => {
    const s = withDefaults({ activityTypes: OLD_TYPES });
    expect(s.typesVersion).toBe(TYPES_VERSION);
    expect(s.activityTypes.map((t) => t.id)).toEqual([
      'rehab', 'push', 'pull', 'push-bbb', 'pull-b', 'legs', 'cycling', 'rowing', 'running', 'walking', 'kitesurfing', 'sport', 'other',
    ]);
    expect(s.activityTypes.find((t) => t.id === 'walking')!.kneeFactor).toBe(0.5);
    expect(s.activityTypes.find((t) => t.id === 'rehab')!.kneeFactor).toBe(1);
  });

  it('keeps factors the user already set and does not duplicate a self-made kite activity', () => {
    const s = withDefaults({
      activityTypes: [
        { id: 'cycling', name: 'Cycling', kind: 'cardio', kneeFactor: 0.8 },
        { id: 'kitesurfing-x1y2z', name: 'Kite surfing', kind: 'cardio' },
      ],
    });
    expect(s.activityTypes.map((t) => [t.id, t.name, t.kneeFactor])).toEqual([
      ['cycling', 'Cycling', 0.8],
      ['rowing', 'Rowing machine', 1.2],
      ['kitesurfing-x1y2z', 'Kite surfing', 2],
      ['push', 'Push A – 5/3/1 bench & quads', 0],
      ['pull', 'Pull A – pull-ups & RDL', 0],
      ['push-bbb', 'Push B – BBB bench & quads', 0],
      ['pull-b', 'Pull B – rows & glutes', 0],
      ['legs', 'Legs day', 1],
    ]);
  });

  it('a list saved at version 2 gets Rowing and PPL days: a deleted Kitesurfing stays deleted', () => {
    const v2 = [
      { id: 'rehab', name: 'Knee rehab / strength', kind: 'strength' as const },
      { id: 'cycling', name: 'Cycling', kind: 'cardio' as const, kneeFactor: 1 },
      { id: 'walking', name: 'Walking', kind: 'cardio' as const, kneeFactor: 0.5 },
    ];
    const s = withDefaults({ activityTypes: v2, typesVersion: 2 });
    expect(s.activityTypes.map((t) => t.id)).toEqual(['rehab', 'push', 'pull', 'push-bbb', 'pull-b', 'legs', 'cycling', 'rowing', 'walking']);
    expect(s.activityTypes[0].kneeFactor).toBe(1);
  });

  it('does not duplicate a self-made rowing activity', () => {
    const own = [{ id: 'concept2-q9', name: 'Concept2 row', kind: 'cardio' as const, kneeFactor: 1.4 }];
    const s = withDefaults({ activityTypes: own, typesVersion: 2 });
    expect(s.activityTypes.filter((t) => t.kind === 'cardio')).toEqual(own);
  });

  it('a list saved at version 3 only gets the PPL days, and an existing "Legs" activity is kept', () => {
    const v3 = [
      { id: 'rehab', name: 'Knee rehab / strength', kind: 'strength' as const },
      { id: 'leg-day-x', name: 'Leg day', kind: 'strength' as const, kneeFactor: 0.8 },
      { id: 'cycling', name: 'Cycling', kind: 'cardio' as const, kneeFactor: 1 },
    ];
    const s = withDefaults({ activityTypes: v3, typesVersion: 3 });
    expect(s.activityTypes.map((t) => [t.id, t.kneeFactor])).toEqual([
      ['rehab', 1],
      ['push', 0],
      ['pull', 0],
      ['push-bbb', 0],
      ['pull-b', 0],
      ['leg-day-x', 0.8],
      ['cycling', 1],
    ]);
  });

  it('a list saved at version 4 gets the programme days once; version 8 is left alone', () => {
    const v4 = [
      { id: 'rehab', name: 'Knee rehab / strength', kind: 'strength' as const, kneeFactor: 1 },
      { id: 'push', name: 'Push day', kind: 'strength' as const, kneeFactor: 0 },
    ];
    const s = withDefaults({ activityTypes: v4, typesVersion: 4 });
    expect(s.activityTypes.map((t) => t.name)).toEqual([
      'Knee rehab / strength', 'Push A – 5/3/1 bench & quads', 'Pull A – pull-ups & RDL', 'Push B – BBB bench & quads', 'Pull B – rows & glutes',
    ]);
    const byId = (id: string) => s.activityTypes.find((t) => t.id === id)!;
    expect(byId('push').template?.map((x) => x.name)).toEqual([
      'Bench press (5/3/1)', 'Bulgarian split squat', 'Seated DB shoulder press', 'Iso leg extension', 'Partial rep dips', 'Lat raise',
      'Overhead triceps extension', 'Standing calf raise',
    ]);
    expect(byId('push-bbb').template?.[3]).toMatchObject({ name: 'Low incline DB press', target: '3 × 8–12 · 1–2 reps in reserve' });
    expect(byId('push').template?.[3].setDetails?.[0]).toEqual({ reps: 0, loadKg: 20, holdSec: 45 });
    expect(s.wendler).toMatchObject({ lift: 'Bench press', oneRepMax: 135, week: 2, mainActivityId: 'push', bbbActivityId: 'push-bbb' });
    expect(s.bodyweightExercises).toContain('Partial rep dips');
    const v8 = [v4[0]];
    expect(withDefaults({ activityTypes: v8, typesVersion: 8 }).activityTypes).toEqual(v8);
  });

  it('a list saved at version 8 gets the isometrics on Push B once, and keeps the rest', () => {
    const v8 = DEFAULT_ACTIVITY_TYPES.map((t) =>
      t.id === 'push-bbb' ? { ...t, name: 'My push', template: t.template!.filter((x) => x.name !== 'Iso leg extension') } : t,
    );
    const s = withDefaults({ activityTypes: v8, typesVersion: 8 });
    const day = s.activityTypes.find((t) => t.id === 'push-bbb')!;
    expect(day.name).toBe('My push');
    expect(day.template?.slice(0, 3).map((x) => x.name)).toEqual(['Bench press (BBB)', 'Iso leg extension', 'Leg press']);
    expect(day.template).toHaveLength(8);
    expect(s.activityTypes.filter((t) => t.id !== 'push-bbb')).toEqual(v8.filter((t) => t.id !== 'push-bbb'));
    expect(withDefaults({ activityTypes: s.activityTypes, typesVersion: 8 }).activityTypes).toEqual(s.activityTypes);
  });

  it('a list saved at version 9 gets calves at the end of Push A and the curl finisher at the end of Pull A, once', () => {
    const v9 = DEFAULT_ACTIVITY_TYPES.map((t) => (t.id === 'push' || t.id === 'pull' ? { ...t, template: t.template!.slice(0, 7) } : t));
    const s = withDefaults({ activityTypes: v9, typesVersion: 9 });
    const tail = (id: string) => s.activityTypes.find((t) => t.id === id)!.template!.slice(6).map((x) => x.name);
    expect(tail('push')).toEqual(['Overhead triceps extension', 'Standing calf raise']);
    expect(tail('pull')).toEqual(['Hanging knee raise', 'Bicep machine (seat 5)']);
    const others = (types: typeof v9) => types.filter((t) => t.id !== 'push' && t.id !== 'pull');
    expect(others(s.activityTypes)).toEqual(others(v9));
    expect(withDefaults({ activityTypes: s.activityTypes, typesVersion: 9 }).activityTypes).toEqual(s.activityTypes);
  });

  it('a list saved at version 5 gets the back day (template) and Pull-ups as a bodyweight exercise', () => {
    const v5 = [
      { id: 'push', name: 'Push 1 – 5/3/1 bench', kind: 'strength' as const, kneeFactor: 0 },
      { id: 'push-bbb', name: 'Push 2 – BBB bench', kind: 'strength' as const, kneeFactor: 0 },
      { id: 'pull', name: 'Pull day', kind: 'strength' as const, kneeFactor: 0 },
    ];
    const s = withDefaults({ activityTypes: v5, typesVersion: 5, bodyweightExercises: ['Partial rep dips'] });
    expect(s.activityTypes.map((t) => t.name)).toEqual(['Push A – 5/3/1 bench & quads', 'Pull A – pull-ups & RDL', 'Push B – BBB bench & quads', 'Pull B – rows & glutes']);
    expect(s.activityTypes[1].template?.map((x) => x.name)).toEqual([
      'Pull-ups', 'Romanian deadlift', 'Wide grip row', 'Seated leg curl', 'Reverse fly', 'Incline bicep curl', 'Hanging knee raise', 'Bicep machine (seat 5)',
    ]);
    expect(s.activityTypes[1].template?.[0].setDetails).toEqual([
      { reps: 12, loadKg: 0, holdSec: null },
      { reps: 6, loadKg: 20, holdSec: null },
      { reps: 6, loadKg: 20, holdSec: null },
      { reps: 6, loadKg: 20, holdSec: null },
    ]);
    expect(s.bodyweightExercises).toEqual(['Partial rep dips', 'Pull-ups', 'Bulgarian split squat']);
    expect(s.wendler).toMatchObject({ oneRepMax: 135 }); // the 5/3/1 setup is not re-applied
  });

  it('a renamed pull day keeps its name and gets the template; a missing one is added after the push days', () => {
    const renamed = withDefaults({ activityTypes: [{ id: 'pull', name: 'Back', kind: 'strength' as const, kneeFactor: 0.3 }], typesVersion: 5 });
    expect(renamed.activityTypes[0]).toMatchObject({ name: 'Back', kneeFactor: 0.3 });
    expect(renamed.activityTypes[0].template).toHaveLength(8);
    const missing = withDefaults({
      activityTypes: [
        { id: 'push', name: 'Push 1 – 5/3/1 bench', kind: 'strength' as const, kneeFactor: 0 },
        { id: 'push-bbb', name: 'Push 2 – BBB bench', kind: 'strength' as const, kneeFactor: 0 },
        { id: 'legs', name: 'Legs day', kind: 'strength' as const, kneeFactor: 1 },
      ],
      typesVersion: 5,
    });
    expect(missing.activityTypes.map((t) => t.id)).toEqual(['push', 'pull', 'push-bbb', 'pull-b', 'legs']);
  });

  it('keeps a renamed push day (adds the template) and an existing 5/3/1 program', () => {
    const v4 = [{ id: 'push', name: 'Push A', kind: 'strength' as const, kneeFactor: 0 }];
    const mine = { ...DEFAULT_SETTINGS.wendler!, oneRepMax: 140, week: 3 as const };
    const s = withDefaults({ activityTypes: v4, typesVersion: 4, wendler: mine, bodyweightExercises: ['partial rep dips'] });
    expect(s.activityTypes[0]).toMatchObject({ name: 'Push A' });
    expect(s.activityTypes[0].template).toHaveLength(8);
    expect(s.wendler).toMatchObject({ oneRepMax: 140, week: 3 });
    expect(s.bodyweightExercises).toEqual(['partial rep dips', 'Pull-ups', 'Bulgarian split squat']);
  });

  it('installs the push / pull programme into the current saved list (v6): order, names, Pull B', () => {
    const v6 = [
      { id: 'rehab', name: 'Knee rehab / strength', kind: 'strength' as const, kneeFactor: 1 },
      { id: 'push', name: 'Push 1 – 5/3/1 bench', kind: 'strength' as const, kneeFactor: 0 },
      { id: 'push-bbb', name: 'Push 2 – BBB bench', kind: 'strength' as const, kneeFactor: 0 },
      { id: 'pull', name: 'Back & biceps', kind: 'strength' as const, kneeFactor: 0 },
      { id: 'legs', name: 'Legs day', kind: 'strength' as const, kneeFactor: 1 },
      { id: 'cycling', name: 'Cycling', kind: 'cardio' as const, kneeFactor: 1 },
    ];
    const s = withDefaults({ activityTypes: v6, typesVersion: 6, wendler: { ...DEFAULT_SETTINGS.wendler!, week: 3 } });
    expect(s.activityTypes.map((t) => [t.id, t.name])).toEqual([
      ['rehab', 'Knee rehab / strength'],
      ['push', 'Push A – 5/3/1 bench & quads'],
      ['pull', 'Back & biceps'], // renamed by the user: name kept, template replaced
      ['push-bbb', 'Push B – BBB bench & quads'],
      ['pull-b', 'Pull B – rows & glutes'],
      ['legs', 'Legs day'],
      ['cycling', 'Cycling'],
    ]);
    expect(s.activityTypes[2].template?.[0].name).toBe('Pull-ups');
    expect(s.wendler).toMatchObject({ week: 3, mainActivityId: 'push', bbbActivityId: 'push-bbb' });
    expect(s.activityTypes.filter((t) => t.template).every((t) => t.kneeFactor === 0)).toBe(true);
  });

  it('a 5/3/1 program switched off (null) at version 5 stays off', () => {
    expect(withDefaults({ activityTypes: DEFAULT_ACTIVITY_TYPES, typesVersion: 5, wendler: null }).wendler).toBeNull();
  });

  it('respects the user’s list once saved at the current version (e.g. Kitesurfing removed)', () => {
    const types = OLD_TYPES.map((t) => (t.kind === 'cardio' ? { ...t, kneeFactor: 1 } : t));
    const s = withDefaults({ activityTypes: types, typesVersion: TYPES_VERSION });
    expect(s.activityTypes).toEqual(types);
  });

  it('new users get the defaults', () => {
    expect(withDefaults(null).activityTypes).toEqual(DEFAULT_ACTIVITY_TYPES);
  });
});

describe('body weight settings', () => {
  it('default to unset with no exercises and sanitise stored values', () => {
    expect(withDefaults(null)).toMatchObject({ bodyweightKg: null, bodyweightExercises: ['Partial rep dips', 'Pull-ups', 'Bulgarian split squat'] });
    expect(withDefaults({ bodyweightKg: 80, bodyweightExercises: ['BSS'] })).toMatchObject({ bodyweightKg: 80, bodyweightExercises: ['BSS'] });
    expect(withDefaults({ bodyweightKg: 0 } as never).bodyweightKg).toBeNull();
  });

  it('validates body weight 20–300 kg or empty', () => {
    expect(validateSettings({ ...DEFAULT_SETTINGS, bodyweightKg: null })).toEqual([]);
    expect(validateSettings({ ...DEFAULT_SETTINGS, bodyweightKg: 80 })).toEqual([]);
    expect(validateSettings({ ...DEFAULT_SETTINGS, bodyweightKg: 8 })).toEqual(['Body weight must be 20–300 kg (or empty).']);
    expect(validateSettings({ ...DEFAULT_SETTINGS, bodyweightKg: NaN })).toHaveLength(1);
  });
});

describe('validateSettings', () => {
  it('requires a knee factor of 0–5 on every activity (0 = not knee load)', () => {
    const withFactor = (kneeFactor: number) => ({
      ...DEFAULT_SETTINGS,
      activityTypes: [{ id: 'kitesurfing', name: 'Kitesurfing', kind: 'cardio' as const, kneeFactor }],
    });
    expect(validateSettings(withFactor(2))).toEqual([]);
    expect(validateSettings(withFactor(0))).toEqual([]);
    expect(validateSettings(withFactor(5))).toEqual([]);
    expect(validateSettings(withFactor(-1))).toEqual(['Knee-load factor for Kitesurfing must be 0–5.']);
    expect(validateSettings(withFactor(6))).toHaveLength(1);
    expect(validateSettings(withFactor(NaN))).toHaveLength(1);
  });
});
