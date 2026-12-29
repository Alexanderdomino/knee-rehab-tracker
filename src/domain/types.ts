/** Calendar date in local time, formatted YYYY-MM-DD. */
export type ISODate = string;

export type ActivityKind = 'strength' | 'cardio';
export type Swelling = 'none' | 'mild' | 'moderate';

export interface ActivityType {
  id: string;
  name: string;
  kind: ActivityKind;
  /**
   * How much this activity loads the knee. Cardio: per minute, relative to
   * cycling (1.0); cardio load = minutes × factor. Strength: knee load =
   * tonnage × factor (Legs 1, Push/Pull 0). 0 = logged but not counted as knee load.
   */
  kneeFactor?: number;
  /** Exercises to start from when this activity has no previous session yet. */
  template?: Exercise[];
}

/**
 * Wendler 5/3/1 for one lift. `week` is the next week to do; it advances when a
 * session of `mainActivityId` is saved, and after the last week a new cycle
 * starts with `oneRepMax + cycleIncrementKg`.
 */
export interface WendlerProgram {
  /** Exercise name, matched ignoring case/plural/brackets, e.g. "Bench press" matches "Bench press (5/3/1)". */
  lift: string;
  oneRepMax: number;
  /** Training max as % of 1RM (usually 90). */
  tmPercent: number;
  /** Round every weight to this step (kg), e.g. 2.5. */
  roundToKg: number;
  /** Added to the 1RM when a new cycle starts (kg). */
  cycleIncrementKg: number;
  /** Next week: 1 = 5s, 2 = 3s, 3 = 5/3/1, 4 = deload. */
  week: 1 | 2 | 3 | 4;
  /** Include the deload week (4) before starting a new cycle. */
  deload: boolean;
  /** Repeat the second working set after the AMRAP set. */
  backoffSet: boolean;
  /** Boring But Big: 5 × 10 at this % of the training max. */
  bbbPercent: number;
  /** Activity whose sessions get the 5/3/1 sets (and advance the week). */
  mainActivityId: string;
  /** Activity whose sessions get the 5 × 10 BBB sets. */
  bbbActivityId: string;
}

/** One set of an exercise. */
export interface ExerciseSet {
  /** Reps in this set. Ignored for holds. */
  reps: number;
  /** Added weight in kg (body weight is added at read time for bodyweight exercises). */
  loadKg: number;
  /** Hold length in seconds for isometric holds; null/absent for normal reps. */
  holdSec?: number | null;
  /** As many reps as possible (e.g. the 5/3/1 top set); `reps` holds what you got. */
  amrap?: boolean;
}

export interface Exercise {
  name: string;
  /**
   * Programme target shown while logging, e.g. "3 × 8–12 · 1–2 reps in reserve".
   * Lives on activity templates only; not saved with sessions.
   */
  target?: string;
  /**
   * Each set individually. When present it is the source of truth; the summary
   * fields below mirror the first set (kept so older data and exports still work).
   * Entries logged before per-set tracking only have the summary fields, which
   * mean `sets` identical sets.
   */
  setDetails?: ExerciseSet[];
  sets: number;
  /** Reps per set. Ignored for holds (when holdSec is set). */
  reps: number;
  loadKg: number;
  /** Isometric hold length per set in seconds; null/absent for normal reps. */
  holdSec?: number | null;
}

/** users/{uid}/days/{YYYY-MM-DD} */
export interface DayLog {
  date: ISODate;
  pain: number;
}

/** users/{uid}/entries/{id} */
export interface Entry {
  id: string;
  date: ISODate;
  activityTypeId: string;
  /** Snapshot of the activity name at logging time, so renamed/deleted types still display. */
  activityName: string;
  kind: ActivityKind;
  /** Cardio: session length (= cardio load). Strength: optional, not used for load. */
  durationMin?: number | null;
  distanceKm?: number | null;
  exercises?: Exercise[];
  /** Legacy: entries logged before RPE was removed may still carry it. Not used. */
  rpe?: number | null;
  painDuring?: number | null;
  painNextMorning?: number | null;
  swelling: Swelling;
  notes?: string;
  createdAt?: number;
}

export interface Settings {
  /** Highest pain value still in the green zone (default 2). */
  greenMax: number;
  /** Highest pain value still in the amber zone (default 5). Above is red. */
  amberMax: number;
  /** Pain strictly above this value triggers a RED alert (default 5). */
  painThreshold: number;
  /** Max rolling week-over-week load increase in % (default 10), per load stream. */
  maxWeeklyIncreasePct: number;
  acwrUpper: number;
  acwrLower: number;
  reductionMinPct: number;
  reductionMaxPct: number;
  progressionPct: number;
  /** Number of logged green days required before progressing (default 7). */
  greenDaysRequired: number;
  activityTypes: ActivityType[];
  /**
   * Version of the default activity-type list this settings doc has been
   * migrated to. Older docs get new defaults (knee factors, Kitesurfing) added
   * on read; once saved at the current version, the user's edits win.
   */
  typesVersion: number;
  /** Body weight in kg, added to every set of a bodyweight exercise. Null = not set. */
  bodyweightKg: number | null;
  /** Exercise names that use body weight (matched ignoring case, spacing and a plural "s"). */
  bodyweightExercises: string[];
  /** Wendler 5/3/1 program, or null when not used. */
  wendler: WendlerProgram | null;
  /**
   * Per-exercise knee-load factors set by the user, keyed by normalised exercise
   * name. They override the built-in rules (squat-type 1, leg curl 0.5, hinge 0.3,
   * calf 0) and the day's factor.
   */
  exerciseKneeFactors: Record<string, number>;
}

/** Settings needed to turn raw entries into load (applied at read time). */
export type LoadContext = Partial<Pick<Settings, 'activityTypes' | 'bodyweightKg' | 'bodyweightExercises' | 'exerciseKneeFactors'>>;

export type Zone = 'green' | 'amber' | 'red';
export type Status = 'GREEN' | 'AMBER' | 'RED';

/**
 * Load is tracked as two separate streams that can't be added together:
 * strength = tonnage in kg, cardio = knee-minutes (minutes × activity knee-load factor).
 */
export type LoadStream = 'strength' | 'cardio';
