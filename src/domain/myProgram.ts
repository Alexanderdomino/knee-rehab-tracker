/**
 * The owner's own training programme, used as the app's defaults (single-user app)
 * and installed once into an existing saved settings doc (activity types v5–v7).
 *
 * The templates define each day's exercises, order, set counts and targets; the
 * weights come from the latest time each exercise was done (programExercises),
 * starting from the last weights in the training notes. The bench press sets
 * come from the 5/3/1 calculator.
 */
import type { ActivityType, Exercise, WendlerProgram } from './types';

const ex = (name: string, sets: [reps: number, kg: number][], target?: string): Exercise => ({
  name,
  ...(target ? { target } : {}),
  setDetails: sets.map(([reps, loadKg]) => ({ reps, loadKg, holdSec: null })),
  sets: sets.length,
  reps: sets[0]?.[0] ?? 0,
  loadKg: sets[0]?.[1] ?? 0,
  holdSec: null,
});

/*
 * Push / pull programme (activity types v8): Push A → Pull A → Push B → Pull B,
 * four full-body sessions a week split by movement: push days = upper-body push
 * + quads (lower-body push), pull days = upper-body pull + hamstrings/glutes
 * (lower-body pull). Every muscle is trained twice a week. The days count as
 * knee load × 0, but leg exercises carry their own knee factor (squat-type 1,
 * leg curl 0.5, hinge/thrust 0.3, calf 0), so the knee guidance sees them.
 *
 * Evidence used:
 * - Volume: growth rises with weekly sets with diminishing returns; ≥10 hard
 *   sets per muscle per week beats fewer (Schoenfeld et al. 2017). Indirect
 *   sets count about half (Pelland et al. 2024 meta-regression). Target here:
 *   ~10–20 fractional sets per muscle per week.
 * - Frequency: 2×/week beats 1×/week (Schoenfeld et al. 2016); with volume
 *   equal it matters little (Schoenfeld et al. 2019), so it is used to spread
 *   volume and keep per-session volume per muscle moderate.
 * - Effort: sets close to failure (0–3 reps in reserve) grow about as well as
 *   sets to failure, with less fatigue (Refalo et al. 2023): compounds 1–2 RIR,
 *   isolation 0–1 RIR.
 * - Reps: ~6–30 reps work when close to failure (Schoenfeld et al. 2017):
 *   compounds 6–12, isolation 10–20.
 * - Long muscle lengths: overhead extensions grew the triceps ~1.5× more than
 *   pushdowns (Maeo et al. 2023); lengthened partials match or beat full range
 *   (Pedrosa et al. 2022, Wolf et al. 2023): overhead extension, incline curls,
 *   bottom-half dips.
 * - Rest 2–3 min on compounds (Schoenfeld et al. 2016).
 * Progression: double progression — when every set reaches the top of the rep
 * range, add the smallest weight step next time.
 *
 * - Hamstrings: seated leg curls grew the hamstrings more than lying curls
 *   (Maeo et al. 2021).
 * Weekly fractional sets (direct = 1, synergist = ½):
 *   chest ≈ 19 · side delts ≈ 7.5 · triceps ≈ 15 · lats/upper back ≈ 14 ·
 *   rear delts ≈ 9.5 · biceps ≈ 15 · quads ≈ 14 (8 of them isometric) · hamstrings ≈ 10.5 ·
 *   glutes ≈ 7.5 · calves 5 · abs 3. Lateral raises are 3 sets per push day to
 *   keep sessions around 75 minutes; add a 4th set if time allows.
 */

const RIR = 'reps in reserve';
const KNEE = 'knee pain in the green zone';

/** An isometric hold exercise: sets of `sec` seconds at `kg`. */
const hold = (name: string, sets: number, sec: number, kg: number, target: string): Exercise => ({
  name,
  target,
  setDetails: Array.from({ length: sets }, () => ({ reps: 0, loadKg: kg, holdSec: sec })),
  sets,
  reps: 0,
  loadKg: kg,
  holdSec: sec,
});

/** Heavy isometrics for the quad tendon, on both push days. */
export const ISO_LEG_EXTENSION = hold('Iso leg extension', 4, 45, 20, `4 × 30–45 s holds · ${KNEE}`);

/** Closes Push A, so calves are trained on both push days (every other session). */
export const PUSH_A_CALVES = ex('Standing calf raise', [[15, 0], [15, 0]], '2 × 12–15 · pause in the stretch · enter your weight');

/** Closes Pull A: machine curls to failure. */
export const PULL_A_CURLS = ex('Bicep machine (seat 5)', [[12, 36], [12, 36]], '2 × 10–15 to failure · finisher');

/** Push A: 5/3/1 bench + quads, shoulders, lengthened triceps. */
export const PUSH_531: ActivityType = {
  id: 'push',
  name: 'Push A – 5/3/1 bench & quads',
  kind: 'strength',
  kneeFactor: 0,
  template: [
    ex('Bench press (5/3/1)', [], '5/3/1 sets + back-off · stop the + set 1 rep before failure'),
    ex('Bulgarian split squat', [[10, 0], [10, 0], [10, 0]], `3 × 8–12 per leg · 1–2 ${RIR} · ${KNEE}`),
    ex('Seated DB shoulder press', [[6, 26], [6, 26], [6, 26]], `3 × 6–10 · 1–2 ${RIR}`),
    ISO_LEG_EXTENSION,
    ex('Partial rep dips', [[12, 0], [13, 0], [12, 0]], `3 × 10–15 · bottom half · 0–1 ${RIR}`),
    ex('Lat raise', [[7, 12], [7, 12], [7, 12]], `3 × 10–20 · 0–1 ${RIR}`),
    ex('Overhead triceps extension', [[12, 36], [12, 36], [12, 36]], `3 × 10–15 · deep stretch · 1 ${RIR}`),
    PUSH_A_CALVES,
  ],
};

/** Push B: Boring But Big bench + isometric leg extension, leg press, incline, chest isolation, lateral raise, pushdown, calves. */
export const PUSH_BBB: ActivityType = {
  id: 'push-bbb',
  name: 'Push B – BBB bench & quads',
  kind: 'strength',
  kneeFactor: 0,
  template: [
    ex('Bench press (BBB)', [], '5 × 10 at the BBB weight · smooth reps'),
    ISO_LEG_EXTENSION,
    ex('Leg press', [[12, 0], [12, 0], [12, 0]], `3 × 10–15 · 1–2 ${RIR} · pain-free depth · ${KNEE} · enter your weight`),
    ex('Low incline DB press', [[8, 24], [8, 24], [8, 24]], `3 × 8–12 · 1–2 ${RIR}`),
    ex('Pec fly', [[12, 50], [12, 50], [12, 50]], `3 × 10–15 · 1 ${RIR} · end the set when the shoulder takes over`),
    ex('Lat raise', [[8, 12], [8, 12], [8, 12]], `3 × 10–20 · 0–1 ${RIR}`),
    ex('Straight bar pushdown', [[15, 36], [15, 36], [15, 36]], `3 × 10–15 · 1 ${RIR}`),
    ex('Standing calf raise', [[12, 0], [12, 0], [12, 0]], `3 × 10–15 · pause in the stretch · enter your weight`),
  ],
};

/** Pull A: weighted pull-ups + Romanian deadlift, wide row, seated leg curl, rear delts, incline curls, curl finisher. */
export const PULL_BACK: ActivityType = {
  id: 'pull',
  name: 'Pull A – pull-ups & RDL',
  kind: 'strength',
  kneeFactor: 0,
  template: [
    ex('Pull-ups', [[12, 0], [6, 20], [6, 20], [6, 20]], `1 × 10–12 body weight, then 3 × 5–8 weighted · 1–2 ${RIR}`),
    ex('Romanian deadlift', [[8, 0], [8, 0], [8, 0]], `3 × 6–10 · 1–2 ${RIR} · enter your weight`),
    ex('Wide grip row', [[10, 72], [10, 72], [10, 72]], `3 × 8–12 · 1–2 ${RIR}`),
    ex('Seated leg curl', [[12, 0], [12, 0], [12, 0]], `3 × 10–15 · seated, for the hamstring stretch · 1 ${RIR} · enter your weight`),
    ex('Reverse fly', [[15, 0], [15, 0], [15, 0]], `3 × 12–20 · rear delts · 0–1 ${RIR} · enter your weight`),
    ex('Incline bicep curl', [[9, 17.5], [8, 17.5], [7, 17.5]], `3 × 8–12 · long stretch · 0–1 ${RIR}`),
    ex('Hanging knee raise', [[10, 0], [8, 0], [8, 0]], '3 × 10–15'),
    PULL_A_CURLS,
  ],
};

/** Pull B: rows + hip thrust, lighter pull-ups, seated leg curl, rear delts, machine curls. */
export const PULL_B: ActivityType = {
  id: 'pull-b',
  name: 'Pull B – rows & glutes',
  kind: 'strength',
  kneeFactor: 0,
  template: [
    ex('Single-arm lat row', [[10, 68], [10, 68], [10, 68], [10, 68]], `4 × 8–12 · 1–2 ${RIR}`),
    ex('Hip thrust', [[10, 0], [10, 0], [10, 0]], `3 × 8–12 · 1–2 ${RIR} · enter your weight`),
    ex('Pull-ups', [[10, 0], [10, 0], [10, 0]], `3 × 8–12 body weight · 1–2 ${RIR}`),
    ex('Seated leg curl', [[12, 0], [12, 0], [12, 0]], `3 × 10–15 · seated, for the hamstring stretch · 1 ${RIR}`),
    ex('Reverse fly', [[15, 0], [15, 0], [15, 0]], `3 × 12–20 · rear delts · 0–1 ${RIR} · enter your weight`),
    ex('Bicep machine (seat 5)', [[8, 36], [8, 36], [8, 36]], `3 × 8–12 · 0–1 ${RIR}`),
  ],
};

/** The programme days in training order (quick dial order on Today). */
export const PROGRAM_DAYS: ActivityType[] = [PUSH_531, PULL_BACK, PUSH_BBB, PULL_B];

/** Earlier default names of the programme days; a day still carrying one is renamed. */
export const OLD_PROGRAM_NAMES = [
  'Push day', 'Pull day', 'Push 1 – 5/3/1 bench', 'Push 2 – BBB bench', 'Pull – back',
  'Push A – 5/3/1 bench', 'Pull A – pull-ups', 'Push B – BBB bench', 'Pull B – rows',
];

/**
 * Bench 5/3/1 from the notes: cycles at 1RM 127.5 → 130 → 132.5 → 135 (+2.5 kg
 * per cycle), TM 90%, rounded to 2.5 kg, a back-off set at the second set's
 * weight. Starting point for a fresh install: 1RM 135, 3s week next (the program
 * state is then kept in the user's settings and moves on as sessions are saved).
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

/** Bodyweight exercises added to the settings in each activity-types version. */
export const BODYWEIGHT_EXERCISES_BY_VERSION: Record<number, string[]> = {
  5: ['Partial rep dips'],
  6: ['Pull-ups'],
  8: ['Bulgarian split squat'],
};

export const MY_BODYWEIGHT_EXERCISES = Object.values(BODYWEIGHT_EXERCISES_BY_VERSION).flat();
