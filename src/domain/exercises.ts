/**
 * Exercise history across all sessions, for progress tracking (e.g. a PPL split).
 * Exercises are grouped by normalised name, so "Bench press" and "bench presses" are one exercise.
 */
import { bodyweightFor, exerciseSets, exerciseTonnage, normalizeExerciseName, repsEquivalent } from './load';
import type { Entry, ExerciseSet, ISODate, LoadContext } from './types';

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
