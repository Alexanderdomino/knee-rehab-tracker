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

export const MY_BODYWEIGHT_EXERCISES = ['Partial rep dips'];
