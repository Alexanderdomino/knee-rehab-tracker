/**
 * Wendler 5/3/1 calculator (pure functions).
 *
 * Training max (TM) = 1RM × tmPercent. Each week has three working sets at a %
 * of the TM; the last is AMRAP ("as many reps as possible"). Optionally the
 * second set is repeated as a back-off set. Boring But Big (BBB) is 5 × 10 at
 * bbbPercent of the TM.
 */
import { normalizeExerciseName } from './load';
import type { Exercise, ExerciseSet, WendlerProgram } from './types';

type Week = WendlerProgram['week'];

/** [fraction of TM, reps] per set; the last set of weeks 1–3 is AMRAP. */
export const WENDLER_WEEKS: Record<Week, [number, number][]> = {
  1: [[0.65, 5], [0.75, 5], [0.85, 5]],
  2: [[0.7, 3], [0.8, 3], [0.9, 3]],
  3: [[0.75, 5], [0.85, 3], [0.95, 1]],
  4: [[0.4, 5], [0.5, 5], [0.6, 5]],
};

export const WEEK_LABEL: Record<Week, string> = { 1: '5s week', 2: '3s week', 3: '5/3/1 week', 4: 'Deload week' };

/** Round to the nearest step (e.g. 2.5 kg); halves round up. */
export function roundWeight(kg: number, step: number): number {
  if (!(step > 0)) return Math.round(kg * 100) / 100;
  return Math.round(Math.round((kg / step) * 1e6) / 1e6) * step;
}

export function trainingMax(p: WendlerProgram): number {
  return (p.oneRepMax * p.tmPercent) / 100;
}

/** The sets for the program's current week. */
export function wendlerSets(p: WendlerProgram, week: Week = p.week): ExerciseSet[] {
  const tm = trainingMax(p);
  const sets: ExerciseSet[] = WENDLER_WEEKS[week].map(([pct, reps], i) => ({
    reps,
    loadKg: roundWeight(tm * pct, p.roundToKg),
    holdSec: null,
    ...(week !== 4 && i === 2 ? { amrap: true } : {}),
  }));
  if (p.backoffSet && week !== 4) sets.push({ ...sets[1] });
  return sets;
}

/** Boring But Big: 5 × 10 at bbbPercent of the training max. */
export function bbbSets(p: WendlerProgram): ExerciseSet[] {
  const kg = roundWeight((trainingMax(p) * p.bbbPercent) / 100, p.roundToKg);
  return Array.from({ length: 5 }, () => ({ reps: 10, loadKg: kg, holdSec: null }));
}

/** The program after finishing its current week: next week, or a new cycle with a higher 1RM. */
export function advanceWendler(p: WendlerProgram): WendlerProgram {
  const lastWeek = p.deload ? 4 : 3;
  if (p.week < lastWeek) return { ...p, week: (p.week + 1) as Week };
  return { ...p, week: 1, oneRepMax: p.oneRepMax + p.cycleIncrementKg };
}

/** Estimated 1RM from a set (Epley): kg × (1 + reps / 30). */
export function estimatedOneRepMax(kg: number, reps: number): number {
  if (!(kg > 0) || !(reps > 0)) return 0;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

export function isWendlerLift(exercise: Pick<Exercise, 'name'>, p: WendlerProgram): boolean {
  return normalizeExerciseName(exercise.name ?? '') === normalizeExerciseName(p.lift);
}

/**
 * Put the program's sets into a session's exercises: the matching lift gets the
 * prescribed sets (5/3/1 on the main day, 5 × 10 on the BBB day). If the lift is
 * missing it is added at the top as `${lift} (5/3/1)` or `${lift} (BBB)`.
 */
export function applyWendler(exercises: Exercise[], p: WendlerProgram, day: 'main' | 'bbb'): Exercise[] {
  const sets = day === 'main' ? wendlerSets(p) : bbbSets(p);
  const withSets = (x: Exercise): Exercise => ({
    ...x,
    setDetails: sets,
    sets: sets.length,
    reps: sets[0].reps,
    loadKg: sets[0].loadKg,
    holdSec: null,
  });
  const i = exercises.findIndex((x) => isWendlerLift(x, p));
  if (i >= 0) return exercises.map((x, j) => (j === i ? withSets(x) : x));
  const name = `${p.lift} (${day === 'main' ? '5/3/1' : 'BBB'})`;
  return [withSets({ name, sets: 0, reps: 0, loadKg: 0 }), ...exercises];
}

export function validateWendler(p: WendlerProgram): string[] {
  const errors: string[] = [];
  if (!p.lift.trim()) errors.push('5/3/1: enter the lift (e.g. Bench press).');
  if (!(p.oneRepMax >= 20 && p.oneRepMax <= 500)) errors.push('5/3/1: 1RM must be 20–500 kg.');
  if (!(p.tmPercent >= 70 && p.tmPercent <= 100)) errors.push('5/3/1: training max must be 70–100% of 1RM.');
  if (!(p.roundToKg > 0 && p.roundToKg <= 10)) errors.push('5/3/1: rounding must be 0.25–10 kg.');
  if (!(p.cycleIncrementKg >= 0 && p.cycleIncrementKg <= 20)) errors.push('5/3/1: increase per cycle must be 0–20 kg.');
  if (![1, 2, 3, 4].includes(p.week) || (p.week === 4 && !p.deload)) errors.push('5/3/1: week must be 1–3 (or 4 with deload).');
  if (!(p.bbbPercent >= 30 && p.bbbPercent <= 80)) errors.push('5/3/1: BBB must be 30–80% of the training max.');
  return errors;
}
