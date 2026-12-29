/**
 * A workout in progress (pure functions, no React). It lives on the device until
 * it is finished; only then is a session saved.
 */
import type { ISODate, Swelling } from '../domain'
import { num, type ExerciseDraft, type SetDraft } from './exerciseDraft'

export interface Workout {
  activityTypeId: string
  activityName: string
  date: ISODate
  /** Epoch ms. */
  startedAt: number
  /** When the last set was ticked: the rest timer counts from here. */
  lastSetAt: number | null
  /** The saved session this continues, if any. Finishing updates it. */
  entryId?: string
  exercises: ExerciseDraft[]
  painDuring: number | null
  painNextMorning: number | null
  swelling: Swelling
  notes: string
}

const mapExercise = (w: Workout, key: string, fn: (x: ExerciseDraft) => ExerciseDraft): Workout => ({
  ...w,
  exercises: w.exercises.map((x) => (x.key === key ? fn(x) : x)),
})

export const patchExercise = (w: Workout, key: string, patch: Partial<ExerciseDraft>) =>
  mapExercise(w, key, (x) => ({ ...x, ...patch }))

export const patchSet = (w: Workout, key: string, j: number, patch: Partial<SetDraft>) =>
  mapExercise(w, key, (x) => ({ ...x, sets: x.sets.map((s, k) => (k === j ? { ...s, ...patch } : s)) }))

/** Tick or untick a set. Ticking restarts the rest timer. */
export function toggleSet(w: Workout, key: string, j: number, now: number): Workout {
  const done = !w.exercises.find((x) => x.key === key)?.sets[j]?.done
  return { ...patchSet(w, key, j, { done }), lastSetAt: done ? now : w.lastSetAt }
}

/**
 * After the weight of set `j` changed from `from`: later sets that are not done
 * and were planned at the same weight follow, so a new weight is typed once.
 */
export function carryWeight(w: Workout, key: string, j: number, from: string): Workout {
  return mapExercise(w, key, (x) => {
    const to = x.sets[j]?.loadKg
    if (to === undefined || to === from) return x
    return { ...x, sets: x.sets.map((s, k) => (k > j && !s.done && s.loadKg === from ? { ...s, loadKg: to } : s)) }
  })
}

/** A set can be ticked once it has reps (or seconds). */
export const canTick = (x: ExerciseDraft, s: SetDraft) => num(x.hold ? s.holdSec : s.reps) > 0

export const doneSets = (x: ExerciseDraft) => x.sets.filter((s) => s.done).length
export const isDone = (x: ExerciseDraft) => x.sets.length > 0 && doneSets(x) === x.sets.length

export function progress(w: Workout): { done: number; total: number } {
  return w.exercises.reduce((p, x) => ({ done: p.done + doneSets(x), total: p.total + x.sets.length }), { done: 0, total: 0 })
}

/** The next unfinished exercise after `key`, wrapping round to ones skipped earlier; null when all are done. */
export function nextExercise(w: Workout, key?: string): string | null {
  const i = w.exercises.findIndex((x) => x.key === key)
  const order = [...w.exercises.slice(i + 1), ...w.exercises.slice(0, i + 1)]
  return order.find((x) => !isDone(x))?.key ?? null
}

/** Exercises to save: every set, or only the ticked ones. */
export function exercisesToSave(w: Workout, which: 'ticked' | 'all'): ExerciseDraft[] {
  if (which === 'all') return w.exercises
  return w.exercises.map((x) => ({ ...x, sets: x.sets.filter((s) => s.done) })).filter((x) => x.sets.length > 0)
}

/** "4:05", or "1:04:05" from an hour. */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

/** Parse a stored workout; anything unusable counts as no workout. */
export function parseWorkout(json: string | null): Workout | null {
  if (!json) return null
  try {
    const w = JSON.parse(json) as Workout
    const ok =
      typeof w?.startedAt === 'number' &&
      typeof w.activityTypeId === 'string' &&
      Array.isArray(w.exercises) &&
      w.exercises.every((x) => typeof x?.key === 'string' && Array.isArray(x.sets))
    return ok ? w : null
  } catch {
    return null
  }
}
