import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Entry } from '../domain'
import { draftsToExercises } from './exerciseDraft'
import { exercisesToSave, progress } from './workout'
import { continuedExercises, newWorkout, nextProgramDay, programDays, splitName } from './program'

const types = DEFAULT_SETTINGS.activityTypes
const entry = (activityTypeId: string, date: string): Entry => ({
  id: `${activityTypeId}-${date}`,
  date,
  activityTypeId,
  activityName: activityTypeId,
  kind: activityTypeId === 'cycling' ? 'cardio' : 'strength',
  swelling: 'none',
})

describe('programme', () => {
  it('suggests the day after the last one trained, wrapping round and ignoring other activities', () => {
    const ids = programDays(types).map((t) => t.id)
    expect(ids).toEqual(['push', 'pull', 'push-bbb', 'pull-b'])
    expect(nextProgramDay(types, [])?.id).toBe('push')
    expect(nextProgramDay(types, [entry('push', '2027-01-04'), entry('cycling', '2027-01-05')])?.id).toBe('pull')
    expect(nextProgramDay(types, [entry('pull-b', '2027-01-08'), entry('push', '2027-01-04')])?.id).toBe('push')
  })

  it('has no suggestion without programme days', () => {
    expect(nextProgramDay(types.filter((t) => !t.template), [entry('push', '2027-01-04')])).toBeNull()
  })

  it('splits a day name into title and detail', () => {
    expect(splitName('Push A – 5/3/1 bench & quads')).toEqual({ title: 'Push A', detail: '5/3/1 bench & quads' })
    expect(splitName('Knee rehab / strength')).toEqual({ title: 'Knee rehab / strength', detail: null })
  })

  it('starts a workout with the 5/3/1 sets filled in and nothing ticked', () => {
    const w = newWorkout(types.find((t) => t.id === 'push')!, [], DEFAULT_SETTINGS, '2027-01-04', 5)
    expect(w).toMatchObject({ activityTypeId: 'push', date: '2027-01-04', startedAt: 5, lastSetAt: null })
    expect(w.exercises).toHaveLength(7)
    expect(w.exercises[0].sets.map((s) => s.loadKg)).toEqual(['85', '97.5', '110', '97.5'])
    expect(w.exercises.flatMap((x) => x.sets).some((s) => s.done)).toBe(false)
  })

  it('continues a partly saved day: saved sets ticked, the rest of the plan back unticked', () => {
    const push = types.find((t) => t.id === 'push')!
    const w = newWorkout(push, [], DEFAULT_SETTINGS, '2027-01-04', 5)
    // Saved: all of the bench, all split squats, and one shoulder press set at a new weight
    const saved = w.exercises.slice(0, 3).map((x, i) => (i < 2 ? x : { ...x, sets: [{ ...x.sets[0], loadKg: '28' }] }))
    const e = { ...entry('push', '2027-01-04'), exercises: draftsToExercises(saved) }
    // Saving moved the program to next week; the bench must not get next week's sets
    const settings = { ...DEFAULT_SETTINGS, wendler: { ...DEFAULT_SETTINGS.wendler!, week: 3 as const } }
    const xs = continuedExercises(saved, push, e, [e], settings)
    expect(xs.map((x) => x.name)).toEqual(w.exercises.map((x) => x.name))
    expect(xs[0].sets.map((s) => [s.loadKg, s.done])).toEqual([['85', true], ['97.5', true], ['110', true], ['97.5', true]])
    expect(xs[2].sets.map((s) => [s.loadKg, !!s.done])).toEqual([['28', true], ['28', false], ['28', false]])
    expect(xs.slice(3).flatMap((x) => x.sets).some((s) => s.done)).toBe(false)
    // Saving straight away again changes nothing
    const again = { ...w, exercises: xs }
    expect(progress(again)).toEqual({ done: 8, total: 23 })
    expect(draftsToExercises(exercisesToSave(again, 'ticked'))).toEqual(e.exercises)
  })

  it('adds nothing to activities without a programme', () => {
    const rehab = types.find((t) => t.id === 'rehab')!
    const saved = newWorkout(types.find((t) => t.id === 'push')!, [], DEFAULT_SETTINGS, '2027-01-04', 5).exercises.slice(0, 1)
    const xs = continuedExercises(saved, rehab, null, [], DEFAULT_SETTINGS)
    expect(xs).toHaveLength(1)
    expect(xs[0].sets.every((s) => s.done)).toBe(true)
  })
})
