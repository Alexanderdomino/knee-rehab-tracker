/** The training programme: which day comes next, and what a new session starts with. */
import {
  applyWendler,
  isWendlerLift,
  normalizeExerciseName,
  exercisesOnOtherDays,
  programExercises,
  type ActivityType,
  type Entry,
  type Exercise,
  type Settings,
  type WendlerProgram,
} from '../domain'
import { latestEntry } from './entries'
import { toExerciseDraft, type ExerciseDraft } from './exerciseDraft'
import type { Workout } from './workout'

/** Which 5/3/1 day an activity is, if any. */
export function programDay(typeId: string, program: WendlerProgram | null): 'main' | 'bbb' | null {
  if (!program) return null
  if (typeId === program.mainActivityId) return 'main'
  if (typeId === program.bbbActivityId) return 'bbb'
  return null
}

/**
 * Exercises to start a new strength session with. A programme day (an activity
 * with a template) follows its template, with each exercise's latest weights;
 * other activities copy their last session ("Repeat last session" always copies
 * that session). Then the 5/3/1 / BBB sets for the bench press.
 */
export function startingExercises(typeId: string, entries: Entry[], settings: Settings, from?: Entry | null): Exercise[] | null {
  const type = settings.activityTypes.find((t) => t.id === typeId)
  if (type && type.kind !== 'strength') return null
  let xs: Exercise[] | null
  if (from) xs = from.kind === 'strength' && from.exercises?.length ? from.exercises : null
  else if (type?.template?.length)
    xs = programExercises(type.template, entries, typeId, exercisesOnOtherDays(settings.activityTypes, typeId))
  else {
    const last = latestEntry(entries, typeId)
    xs = last?.kind === 'strength' && last.exercises?.length ? last.exercises : null
  }
  const day = programDay(typeId, settings.wendler)
  if (day && settings.wendler) xs = applyWendler(xs ?? [], settings.wendler, day)
  return xs
}

/** Programme days (strength activities with a template), in training order. */
export const programDays = (types: ActivityType[]) => types.filter((t) => t.kind === 'strength' && !!t.template?.length)

/** The programme day after the last one trained; the first one when none has been done yet. */
export function nextProgramDay(types: ActivityType[], entries: Entry[]): ActivityType | null {
  const days = programDays(types)
  const last = latestEntry(entries.filter((e) => days.some((t) => t.id === e.activityTypeId)))
  const i = last ? days.findIndex((t) => t.id === last.activityTypeId) : -1
  return days[(i + 1) % days.length] ?? null
}

/** "Push A – 5/3/1 bench & quads" → title "Push A", detail "5/3/1 bench & quads". */
export function splitName(name: string): { title: string; detail: string | null } {
  const i = name.indexOf(' – ')
  return i < 0 ? { title: name, detail: null } : { title: name.slice(0, i), detail: name.slice(i + 3) }
}

/**
 * Exercises for continuing a saved session: what was saved is ticked, and whatever
 * the programme day still has left (missing sets and exercises) follows unticked.
 */
export function continuedExercises(saved: ExerciseDraft[], type: ActivityType, entry: Entry | null, entries: Entry[], settings: Settings): ExerciseDraft[] {
  const done = saved
    .filter((x) => x.name.trim() || x.sets.some((s) => s.loadKg.trim()))
    .map((x) => ({ ...x, sets: x.sets.map((s) => ({ ...s, done: true })) }))
  if (!type.template?.length) return done
  // Plan from earlier sessions, not from the one being continued.
  const others = entries.filter((e) => e.id !== entry?.id)
  const plan = (startingExercises(type.id, others, settings) ?? []).map((x) => ({ x, draft: toExerciseDraft(x) }))
  const same = (a: string, b: string) => normalizeExerciseName(a) === normalizeExerciseName(b)

  const toppedUp = done.map((x) => {
    const planned = plan.find((p) => same(p.draft.name, x.name))
    // Saving the 5/3/1 lift already moved the program on, so its planned sets are next week's.
    if (!planned || (settings.wendler && isWendlerLift(planned.x, settings.wendler))) return x
    const n = x.sets.length
    const last = x.sets[n - 1]
    const rest = planned.draft.sets.slice(n).map((s) => ({
      ...s,
      // Planned at the same weight as the last set done: use the weight actually lifted today.
      loadKg: last && s.loadKg === planned.draft.sets[n - 1]?.loadKg ? last.loadKg : s.loadKg,
    }))
    return { ...x, target: x.target ?? planned.draft.target, sets: [...x.sets, ...rest] }
  })
  return [...toppedUp, ...plan.filter((p) => !done.some((x) => same(p.draft.name, x.name))).map((p) => p.draft)]
}

/** A live workout for today, prefilled like a new session of this activity. */
export function newWorkout(type: ActivityType, entries: Entry[], settings: Settings, date: string, now: number): Workout {
  return {
    activityTypeId: type.id,
    activityName: type.name,
    date,
    startedAt: now,
    lastSetAt: null,
    exercises: (startingExercises(type.id, entries, settings) ?? []).map(toExerciseDraft),
    painDuring: null,
    painNextMorning: null,
    swelling: 'none',
    notes: '',
  }
}
