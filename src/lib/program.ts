/** The training programme: which day comes next, and what a new session starts with. */
import {
  applyWendler,
  exercisesOnOtherDays,
  programExercises,
  type ActivityType,
  type Entry,
  type Exercise,
  type Settings,
  type WendlerProgram,
} from '../domain'
import { latestEntry } from './entries'
import { toExerciseDraft } from './exerciseDraft'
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
