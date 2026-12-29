import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Entry } from '../domain'
import { newWorkout, nextProgramDay, programDays, splitName } from './program'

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
})
