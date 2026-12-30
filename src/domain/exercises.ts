/**
 * Exercise history across all sessions, for progress tracking (e.g. a PPL split).
 * Exercises are grouped by normalised name, so "Bench press" and "bench presses" are one exercise.
 */
import { bodyweightFor, exerciseSets, exerciseTonnage, normalizeExerciseName, repsEquivalent } from './load';
import type { Entry, Exercise, ExerciseSet, ISODate, LoadContext } from './types';

export interface ExerciseSummary {
  /** Normalised name used for matching. */
  key: string;
  /** Most recently used spelling, for display. */
  name: string;
  sessions: number;
  lastDate: ISODate;
}

/** Every exercise ever logged, most recently done first. */
export function exerciseCatalog(entries: Entry[]): ExerciseSummary[] {
  const byKey = new Map<string, ExerciseSummary>();
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
  for (const e of sorted) {
    if (e.kind !== 'strength') continue;
    const seen = new Set<string>();
    for (const x of e.exercises ?? []) {
      const key = normalizeExerciseName(x.name ?? '');
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const prev = byKey.get(key);
      byKey.set(key, { key, name: x.name.trim(), sessions: (prev?.sessions ?? 0) + 1, lastDate: e.date });
    }
  }
  return [...byKey.values()].sort((a, b) => b.lastDate.localeCompare(a.lastDate) || a.name.localeCompare(b.name));
}

export interface ExerciseSession {
  date: ISODate;
  entryId: string;
  activityName: string;
  sets: ExerciseSet[];
  /** Body weight added to each set (0 unless a bodyweight exercise). */
  bodyweightKg: number;
  /** Heaviest set: most kg (incl. body weight), then most reps / longest hold. */
  topSet: { kg: number; reps: number; holdSec: number | null };
  /** Tonnage of this exercise in the session (kg). */
  volume: number;
}

/** Sessions containing the exercise (matched by normalised name), oldest first. */
export function exerciseHistory(entries: Entry[], key: string, ctx?: LoadContext): ExerciseSession[] {
  const out: ExerciseSession[] = [];
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
  for (const e of sorted) {
    if (e.kind !== 'strength') continue;
    const matches = (e.exercises ?? []).filter((x) => normalizeExerciseName(x.name ?? '') === key);
    if (!matches.length) continue;
    // The same exercise twice in one session is merged.
    const sets = matches.flatMap(exerciseSets);
    if (!sets.length) continue;
    const bw = bodyweightFor(matches[0], ctx);
    const top = sets.reduce((best, set) => {
      const kg = (Number(set.loadKg) || 0) + bw;
      const amount = repsEquivalent(set);
      const bestKg = (Number(best.loadKg) || 0) + bw;
      return kg > bestKg || (kg === bestKg && amount > repsEquivalent(best)) ? set : best;
    });
    out.push({
      date: e.date,
      entryId: e.id,
      activityName: e.activityName,
      sets,
      bodyweightKg: bw,
      topSet: {
        kg: (Number(top.loadKg) || 0) + bw,
        reps: Number(top.reps) || 0,
        holdSec: top.holdSec != null && top.holdSec > 0 ? top.holdSec : null,
      },
      volume: matches.reduce((sum, x) => sum + exerciseTonnage(x, ctx), 0),
    });
  }
  return out;
}

/**
 * A new session from a programme template: the template decides the exercises,
 * their order, targets and number of sets; the weights and reps come from the
 * latest time each exercise was done — in a session of the same activity if
 * there is one, else in any session. An exercise that is also on another
 * programme day (`sharedNames`, e.g. pull-ups on Pull A and Pull B) only uses
 * the same day, so Pull A's weighted pull-ups don't end up in Pull B.
 * Exercises without a usable history keep the template's starting sets.
 * Template exercises with no sets (e.g. the 5/3/1 lift) are left for the
 * program calculator to fill.
 */
export function programExercises(
  template: Exercise[],
  entries: Entry[],
  activityTypeId: string,
  sharedNames: Set<string> = new Set(),
): Exercise[] {
  const sameDay = new Map<string, ExerciseSet[]>();
  const anyDay = new Map<string, ExerciseSet[]>();
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
  for (const e of sorted) {
    if (e.kind !== 'strength') continue;
    for (const x of e.exercises ?? []) {
      const key = normalizeExerciseName(x.name ?? '');
      const sets = exerciseSets(x);
      if (!key || !sets.length) continue;
      anyDay.set(key, sets);
      if (e.activityTypeId === activityTypeId) sameDay.set(key, sets);
    }
  }
  return template.map((t) => {
    const planned = exerciseSets(t);
    const key = normalizeExerciseName(t.name);
    // A hold is the same prescription on every day it appears, so it follows the latest session of any day.
    const isHold = planned.some((s) => !!s.holdSec);
    const last = isHold ? anyDay.get(key) : (sameDay.get(key) ?? (sharedNames.has(key) ? undefined : anyDay.get(key)));
    if (!last?.length || !planned.length) return t;
    const sets = planned.map((_, i) => {
      const l = last[Math.min(i, last.length - 1)];
      return { reps: l.reps, loadKg: l.loadKg, holdSec: l.holdSec ?? null };
    });
    return { ...t, setDetails: sets, sets: sets.length, reps: sets[0].reps, loadKg: sets[0].loadKg, holdSec: sets[0].holdSec };
  });
}

/** Normalised names of exercises on the templates of activities other than `activityTypeId`. */
export function exercisesOnOtherDays(types: { id: string; template?: Exercise[] }[], activityTypeId: string): Set<string> {
  const names = new Set<string>();
  for (const t of types) {
    if (t.id === activityTypeId) continue;
    for (const x of t.template ?? []) names.add(normalizeExerciseName(x.name));
  }
  return names;
}
