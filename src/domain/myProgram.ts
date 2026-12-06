/**
 * The owner's own training program, used as the app's defaults (single-user app)
 * and added once to an existing saved settings doc (activity types version 5).
 *
 * Two push days from the training notes. The bench press sets come from the
 * 5/3/1 calculator; accessories start from the last logged weights and reps.
 * After the first session of a day, the app starts from your last session instead.
 */
import type { ActivityType, Exercise, WendlerProgram } from './types';

const ex = (name: string, sets: [reps: number, kg: number][]): Exercise => ({
  name,
  setDetails: sets.map(([reps, loadKg]) => ({ reps, loadKg, holdSec: null })),
  sets: sets.length,
  reps: sets[0]?.[0] ?? 0,
  loadKg: sets[0]?.[1] ?? 0,
  holdSec: null,
});

/** Push day 1: Wendler 5/3/1 bench + accessories. Upper body: no knee load. */
export const PUSH_531: ActivityType = {
  id: 'push',
  name: 'Push 1 – 5/3/1 bench',
  kind: 'strength',
  kneeFactor: 0,
  template: [
    ex('Bench press (5/3/1)', []),
    ex('Seated DB shoulder press', [[6, 26], [6, 26], [6, 26]]),
    ex('Partial rep dips', [[12, 0], [13, 0], [12, 0]]),
    ex('Lat raise', [[7, 12], [7, 12], [7, 12]]),
    ex('Straight bar pushdown', [[20, 36]]),
  ],
};

/** Push day 2: Boring But Big bench (5 × 10) + accessories. */
export const PUSH_BBB: ActivityType = {
  id: 'push-bbb',
  name: 'Push 2 – BBB bench',
  kind: 'strength',
  kneeFactor: 0,
  template: [
    ex('Bench press (BBB)', []),
    ex('Low incline DB press', [[8, 24], [6, 24]]),
    ex('Partial rep dips', [[12, 0], [10, 0], [10, 0]]),
    ex('Lat raise', [[8, 12], [8, 12], [8, 12]]),
    ex('Overhead triceps extension', [[15, 36]]),
  ],
};

/**
 * Bench 5/3/1 from the notes: cycles at 1RM 127.5 → 130 → 132.5 → 135 (+2.5 kg
 * per cycle), TM 90%, rounded to 2.5 kg, a back-off set at the second set's
 * weight. The 135 kg cycle's 5s week is done (102.5 × 6), so next is the 3s week.
 * BBB was 60 kg (TM 117) then 65 kg (TM 119.25): 55% of TM continues that trend.
 */
export const MY_WENDLER: WendlerProgram = {
  lift: 'Bench press',
  oneRepMax: 135,
  tmPercent: 90,
  roundToKg: 2.5,
  cycleIncrementKg: 2.5,
  week: 2,
  deload: false,
  backoffSet: true,
  bbbPercent: 55,
  mainActivityId: PUSH_531.id,
  bbbActivityId: PUSH_BBB.id,
};

/**
 * Pull day: back + biceps. Starts from the last complete line of each exercise
 * in the notes. Pull-ups: a bodyweight warm-up set of 12, then two sets with
 * 20 kg added (the last line, "24:", was not finished).
 */
export const PULL_BACK: ActivityType = {
  id: 'pull',
  name: 'Pull – back',
  kind: 'strength',
  kneeFactor: 0,
  template: [
    ex('Pull-ups', [[12, 0], [6, 20], [6, 20]]),
    ex('Wide grip row', [[10, 72], [10, 72], [10, 72]]),
    ex('Single-arm lat row', [[10, 68], [10, 68], [10, 68]]),
    ex('Incline bicep curl', [[9, 17.5], [7, 17.5]]),
    ex('Bicep machine (seat 5)', [[8, 36], [6, 36], [5, 36]]),
    ex('Hanging knee raise', [[10, 0], [6, 0], [6, 0]]),
  ],
};

/** Bodyweight exercises added to the settings in each activity-types version. */
export const BODYWEIGHT_EXERCISES_BY_VERSION: Record<number, string[]> = {
  5: ['Partial rep dips'],
  6: ['Pull-ups'],
};

export const MY_BODYWEIGHT_EXERCISES = Object.values(BODYWEIGHT_EXERCISES_BY_VERSION).flat();
