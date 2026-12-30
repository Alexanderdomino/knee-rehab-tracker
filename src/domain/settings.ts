import {
  BODYWEIGHT_EXERCISES_BY_VERSION,
  MY_BODYWEIGHT_EXERCISES,
  MY_WENDLER,
  OLD_PROGRAM_NAMES,
  PROGRAM_DAYS,
  PULL_B,
  PULL_BACK,
  PUSH_531,
  ISO_LEG_EXTENSION,
  PULL_A_CURLS,
  PUSH_A_CALVES,
  PUSH_BBB,
} from './myProgram';
import { normalizeExerciseName } from './load';
import type { ActivityType, Settings, Zone } from './types';
import { validateWendler } from './wendler';

/**
 * Default knee-load factors per cardio activity, relative to cycling (1.0).
 * Starting points only — adjust them in Settings (and check with your physio).
 */
/**
 * Default knee-load factors per activity, relative to cycling (1.0). Strength
 * activities use it too: upper-body days default to 0, so they are logged as
 * training volume but don't count as knee load.
 */
export const DEFAULT_KNEE_FACTORS: Record<string, number> = {
  rehab: 1,
  legs: 1,
  push: 0,
  pull: 0,
  walking: 0.5,
  cycling: 1,
  other: 1,
  rowing: 1.2,
  running: 1.5,
  sport: 1.5,
  kitesurfing: 2,
};

export const KITESURFING: ActivityType = { id: 'kitesurfing', name: 'Kitesurfing', kind: 'cardio', kneeFactor: 2 };
/** Rowing machine: low impact, but deep knee bend at the catch on every stroke. */
export const ROWING: ActivityType = { id: 'rowing', name: 'Rowing machine', kind: 'cardio', kneeFactor: 1.2 };

/** Push / Pull / Legs split. Upper-body days don't load the knee by default. */
export const PUSH: ActivityType = { id: 'push', name: 'Push day', kind: 'strength', kneeFactor: 0 };
export const PULL: ActivityType = { id: 'pull', name: 'Pull day', kind: 'strength', kneeFactor: 0 };
export const LEGS: ActivityType = { id: 'legs', name: 'Legs day', kind: 'strength', kneeFactor: 1 };

export const DEFAULT_ACTIVITY_TYPES: ActivityType[] = [
  { id: 'rehab', name: 'Knee rehab / strength', kind: 'strength', kneeFactor: 1 },
  ...PROGRAM_DAYS,
  LEGS,
  { id: 'cycling', name: 'Cycling', kind: 'cardio', kneeFactor: 1 },
  ROWING,
  { id: 'running', name: 'Running', kind: 'cardio', kneeFactor: 1.5 },
  { id: 'walking', name: 'Walking', kind: 'cardio', kneeFactor: 0.5 },
  KITESURFING,
  { id: 'sport', name: 'Sport', kind: 'cardio', kneeFactor: 1.5 },
  { id: 'other', name: 'Other', kind: 'cardio', kneeFactor: 1 },
];

/**
 * Current version of the default activity-type list.
 * 2 = knee factors + Kitesurfing, 3 = Rowing machine, 4 = Push / Pull / Legs days
 * and knee factors on strength activities, 5 = the two push days of the 5/3/1
 * program (see myProgram.ts), 6 = the back (pull) day, 7 = the four-day
 * push / pull programme (Push A, Pull A, Push B, Pull B), 8 = legs added to
 * the programme (quads on push days, hamstrings/glutes on pull days),
 * 9 = isometric leg extensions on Push B too, 10 = calf raises on
 * Push A and a curl finisher on Pull A.
 */
export const TYPES_VERSION = 10;

const matches = (re: RegExp) => (t: Pick<ActivityType, 'id' | 'name'>) => re.test(t.id) || re.test(t.name);
const isKite = matches(/kite/i);
// "Rowing", "Rowing machine", "Rower", "Ergometer", "Erg", "Concept2"
const isRowing = matches(/\b(row|erg)|concept\s*2/i);
const isPush = matches(/\bpush/i);
const isPull = matches(/\bpull/i);
const isLegs = matches(/\blegs?\b/i);

/** Default knee factor for an activity: by id, then by name (e.g. a user-made "Kite surfing"), else 1. */
export function defaultKneeFactor(t: Pick<ActivityType, 'id' | 'name'>): number {
  if (t.id in DEFAULT_KNEE_FACTORS) return DEFAULT_KNEE_FACTORS[t.id];
  if (isKite(t)) return DEFAULT_KNEE_FACTORS.kitesurfing;
  if (isRowing(t)) return DEFAULT_KNEE_FACTORS.rowing;
  if (isPush(t)) return DEFAULT_KNEE_FACTORS.push;
  if (isPull(t)) return DEFAULT_KNEE_FACTORS.pull;
  if (isLegs(t)) return DEFAULT_KNEE_FACTORS.legs;
  const byName = t.name.trim().toLowerCase();
  if (byName in DEFAULT_KNEE_FACTORS) return DEFAULT_KNEE_FACTORS[byName];
  return 1;
}

const hasFactor = (t: ActivityType) => t.kneeFactor != null && Number.isFinite(Number(t.kneeFactor)) && Number(t.kneeFactor) >= 0;

/** Knee factor to use for an activity type (its own setting, else the default). 0 = doesn't load the knee. */
export function kneeFactorOf(t: ActivityType): number {
  return hasFactor(t) ? Number(t.kneeFactor) : defaultKneeFactor(t);
}

/**
 * Activities added to the defaults in later versions. Each is added to an older
 * saved list once (unless a matching activity already exists), next to `after`
 * if present, otherwise before Sport/Other, otherwise at the end.
 */
const ADDED_DEFAULTS: { version: number; type: ActivityType; exists: (t: ActivityType) => boolean; after: string }[] = [
  { version: 2, type: KITESURFING, exists: isKite, after: 'walking' },
  { version: 3, type: ROWING, exists: isRowing, after: 'cycling' },
  { version: 4, type: PUSH, exists: isPush, after: 'rehab' },
  { version: 4, type: PULL, exists: isPull, after: 'push' },
  { version: 4, type: LEGS, exists: isLegs, after: 'pull' },
];

/**
 * Bring an older stored activity list up to TYPES_VERSION: fill in missing knee
 * factors and add the activities introduced since `fromVersion`.
 */
export function migrateActivityTypes(types: ActivityType[], fromVersion: number): ActivityType[] {
  if (fromVersion >= TYPES_VERSION) return types;
  const out = types.map((t) =>
    hasFactor(t) ? t : { ...t, kneeFactor: defaultKneeFactor(t) },
  );
  for (const added of ADDED_DEFAULTS) {
    if (fromVersion >= added.version || out.some(added.exists)) continue;
    const after = out.findIndex((t) => t.id === added.after);
    const before = out.findIndex((t) => t.id === 'sport' || t.id === 'other');
    const at = after >= 0 ? after + 1 : before >= 0 ? before : out.length;
    out.splice(at, 0, { ...added.type });
  }
  if (fromVersion < 5) {
    // The generic "Push day" becomes Push 1 (5/3/1); Push 2 (BBB) is added after it.
    const i = out.findIndex((t) => t.id === PUSH_531.id);
    if (i < 0) {
      const rehab = out.findIndex((t) => t.id === 'rehab');
      out.splice(rehab + 1, 0, { ...PUSH_531 });
    } else if (out[i].name === PUSH.name) {
      out[i] = { ...PUSH_531, kneeFactor: out[i].kneeFactor ?? PUSH_531.kneeFactor };
    } else if (!out[i].template) {
      out[i] = { ...out[i], template: PUSH_531.template };
    }
    if (!out.some((t) => t.id === PUSH_BBB.id)) {
      const after = out.findIndex((t) => t.id === PUSH_531.id);
      out.splice(after + 1, 0, { ...PUSH_BBB });
    }
  }
  if (fromVersion < 6) {
    // The generic "Pull day" becomes the back day with its template.
    const i = out.findIndex((t) => t.id === PULL_BACK.id);
    if (i < 0) {
      const after = Math.max(out.findIndex((t) => t.id === PUSH_BBB.id), out.findIndex((t) => t.id === PUSH_531.id));
      out.splice(after + 1, 0, { ...PULL_BACK });
    } else if (out[i].name === PULL.name) {
      out[i] = { ...PULL_BACK, kneeFactor: out[i].kneeFactor ?? PULL_BACK.kneeFactor };
    } else if (!out[i].template) {
      out[i] = { ...out[i], template: PULL_BACK.template };
    }
  }
  if (fromVersion < 8) installProgram(out);
  else {
    if (fromVersion < 9) addIsometrics(out);
    if (fromVersion < 10) addFinishers(out);
  }
  return out;
}

/** Add the isometric leg extension to Push B, right after the bench, unless it is already there. */
function addIsometrics(out: ActivityType[]) {
  const i = out.findIndex((t) => t.id === PUSH_BBB.id);
  const template = out[i]?.template;
  if (!template?.length || template.some((x) => /iso.*leg ext/i.test(x.name))) return;
  out[i] = { ...out[i], template: [template[0], ISO_LEG_EXTENSION, ...template.slice(1)] };
}

/** Close Push A with calf raises and Pull A with the curl finisher, unless already there. */
function addFinishers(out: ActivityType[]) {
  for (const [day, finisher] of [[PUSH_531, PUSH_A_CALVES], [PULL_BACK, PULL_A_CURLS]] as const) {
    const i = out.findIndex((t) => t.id === day.id);
    const template = out[i]?.template;
    if (!template?.length) continue;
    const key = normalizeExerciseName(finisher.name);
    if (!template.some((x) => normalizeExerciseName(x.name) === key)) out[i] = { ...out[i], template: [...template, finisher] };
  }
}

/**
 * Install the push / pull programme into a saved list (in place): the programme
 * days get the new templates (a day renamed by the user keeps its name), Pull B
 * is added, and the four days are put in training order where the first of them
 * sits, so they read Push A, Pull A, Push B, Pull B on the Today screen.
 */
function installProgram(out: ActivityType[]) {
  for (const day of PROGRAM_DAYS) {
    const i = out.findIndex((t) => t.id === day.id);
    if (i < 0) continue;
    out[i] = { ...out[i], template: day.template, name: OLD_PROGRAM_NAMES.includes(out[i].name) ? day.name : out[i].name };
  }
  if (!out.some((t) => t.id === PULL_B.id)) {
    const after = out.findIndex((t) => t.id === PUSH_BBB.id);
    out.splice(after + 1, 0, { ...PULL_B });
  }
  const order = PROGRAM_DAYS.map((d) => d.id);
  const first = out.findIndex((t) => order.includes(t.id));
  const days = out.filter((t) => order.includes(t.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const rest = out.filter((t) => !order.includes(t.id));
  rest.splice(first, 0, ...days);
  out.splice(0, out.length, ...rest);
}

export const DEFAULT_SETTINGS: Settings = {
  greenMax: 2,
  amberMax: 5,
  painThreshold: 5,
  maxWeeklyIncreasePct: 10,
  acwrUpper: 1.3,
  acwrLower: 0.8,
  reductionMinPct: 20,
  reductionMaxPct: 30,
  progressionPct: 10,
  greenDaysRequired: 7,
  activityTypes: DEFAULT_ACTIVITY_TYPES,
  typesVersion: TYPES_VERSION,
  bodyweightKg: null,
  bodyweightExercises: MY_BODYWEIGHT_EXERCISES,
  wendler: MY_WENDLER,
  exerciseKneeFactors: {},
};

/** Merge a (possibly partial / older) stored settings doc over defaults. */
export function withDefaults(partial: Partial<Settings> | undefined | null): Settings {
  // Drop keys from older settings docs (e.g. defaultStrengthDurationMin) that are no longer used.
  const known = Object.fromEntries(
    Object.entries(partial ?? {}).filter(([k]) => k in DEFAULT_SETTINGS),
  ) as Partial<Settings>;
  const merged = { ...DEFAULT_SETTINGS, ...known };
  if (!Array.isArray(merged.activityTypes) || merged.activityTypes.length === 0) {
    merged.activityTypes = DEFAULT_ACTIVITY_TYPES;
  } else {
    merged.activityTypes = migrateActivityTypes(merged.activityTypes, Number(known.typesVersion) || 1);
  }
  const storedVersion = Number(known.typesVersion) || 1;
  if (Array.isArray(partial?.activityTypes)) {
    // Set up the 5/3/1 program once for existing users.
    if (storedVersion < 5 && !known.wendler) merged.wendler = MY_WENDLER;
    // Bodyweight exercises introduced by later versions (e.g. Pull-ups in v6), added once.
    const toAdd = Object.entries(BODYWEIGHT_EXERCISES_BY_VERSION)
      .filter(([v]) => storedVersion < Number(v))
      .flatMap(([, names]) => names);
    if (toAdd.length) {
      const bw = Array.isArray(known.bodyweightExercises) ? known.bodyweightExercises : [];
      merged.bodyweightExercises = [...bw, ...toAdd.filter((n) => !bw.some((b) => b.toLowerCase() === n.toLowerCase()))];
    }
  }
  if (merged.wendler) merged.wendler = { ...MY_WENDLER, ...merged.wendler };
  merged.typesVersion = TYPES_VERSION;
  if (!Array.isArray(merged.bodyweightExercises)) merged.bodyweightExercises = [];
  merged.exerciseKneeFactors = Object.fromEntries(
    Object.entries(merged.exerciseKneeFactors && typeof merged.exerciseKneeFactors === 'object' ? merged.exerciseKneeFactors : {}).filter(
      ([, v]) => Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 5,
    ),
  );
  const bw = Number(merged.bodyweightKg);
  merged.bodyweightKg = merged.bodyweightKg != null && Number.isFinite(bw) && bw > 0 ? bw : null;
  return merged;
}

export function painZone(pain: number, s: Pick<Settings, 'greenMax' | 'amberMax'>): Zone {
  if (pain <= s.greenMax) return 'green';
  if (pain <= s.amberMax) return 'amber';
  return 'red';
}

/** Returns a list of human-readable problems; empty means valid. */
export function validateSettings(s: Settings): string[] {
  const errors: string[] = [];
  const intIn = (v: number, lo: number, hi: number) => Number.isFinite(v) && v >= lo && v <= hi;
  if (!intIn(s.greenMax, 0, 9)) errors.push('Green zone upper value must be 0–9.');
  if (!intIn(s.amberMax, 1, 10) || s.amberMax <= s.greenMax)
    errors.push('Amber zone upper value must be above the green value and at most 10.');
  if (!intIn(s.painThreshold, 0, 10)) errors.push('Pain threshold must be 0–10.');
  if (!intIn(s.maxWeeklyIncreasePct, 0, 100)) errors.push('Max weekly increase must be 0–100%.');
  if (!(s.acwrLower > 0 && s.acwrUpper > s.acwrLower && s.acwrUpper <= 5))
    errors.push('ACWR limits must satisfy 0 < lower < upper ≤ 5.');
  if (!intIn(s.reductionMinPct, 0, 100) || !intIn(s.reductionMaxPct, 0, 100) || s.reductionMinPct > s.reductionMaxPct)
    errors.push('Reduction range must be 0–100% with min ≤ max.');
  if (!intIn(s.progressionPct, 0, 100)) errors.push('Progression must be 0–100%.');
  if (!Number.isInteger(s.greenDaysRequired) || s.greenDaysRequired < 1 || s.greenDaysRequired > 60)
    errors.push('Green days required must be a whole number 1–60.');
  if (s.activityTypes.length === 0) errors.push('Keep at least one activity type.');
  if (s.wendler) errors.push(...validateWendler(s.wendler));
  for (const [name, f] of Object.entries(s.exerciseKneeFactors ?? {})) {
    if (!(Number(f) >= 0 && Number(f) <= 5)) errors.push(`Knee-load factor for ${name} must be 0–5.`);
  }
  if (s.bodyweightKg !== null && !(Number(s.bodyweightKg) >= 20 && Number(s.bodyweightKg) <= 300))
    errors.push('Body weight must be 20–300 kg (or empty).');
  for (const t of s.activityTypes) {
    if (!(t.kneeFactor != null && Number(t.kneeFactor) >= 0 && Number(t.kneeFactor) <= 5))
      errors.push(`Knee-load factor for ${t.name || 'an activity'} must be 0–5.`);
  }
  return errors;
}
