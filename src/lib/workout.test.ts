import { describe, expect, it } from 'vitest'
import { draftsToExercises, toExerciseDraft } from './exerciseDraft'
import {
  canTick,
  carryWeight,
  exercisesToSave,
  formatClock,
  nextExercise,
  parseWorkout,
  patchSet,
  progress,
  toggleSet,
  type Workout,
} from './workout'

const ex = (name: string, kgs: number[]) =>
  toExerciseDraft({
    name,
    sets: kgs.length,
    reps: 5,
    loadKg: kgs[0],
    setDetails: kgs.map((loadKg) => ({ reps: 5, loadKg })),
  })

const workout = (): Workout => ({
  activityTypeId: 'push',
  activityName: 'Push A',
  date: '2027-01-04',
  startedAt: 1000,
  lastSetAt: null,
  exercises: [ex('Bench press', [85, 97.5, 110, 97.5]), ex('Leg press', [0, 0, 0])],
  painDuring: null,
  painNextMorning: null,
  swelling: 'none',
  notes: '',
})

describe('live workout', () => {
  it('ticking a set counts it and restarts the rest timer; unticking leaves the timer', () => {
    const w = workout()
    const [bench] = w.exercises
    const ticked = toggleSet(w, bench.key, 0, 5000)
    expect(progress(ticked)).toEqual({ done: 1, total: 7 })
    expect(ticked.lastSetAt).toBe(5000)
    const undone = toggleSet(ticked, bench.key, 0, 9000)
    expect(progress(undone).done).toBe(0)
    expect(undone.lastSetAt).toBe(5000)
  })

  it('a new weight carries to later open sets planned at the same weight only', () => {
    let w = workout()
    const [bench, legs] = w.exercises
    w = carryWeight(patchSet(w, legs.key, 0, { loadKg: '120' }), legs.key, 0, '0')
    expect(w.exercises[1].sets.map((s) => s.loadKg)).toEqual(['120', '120', '120'])
    // Done sets and different planned weights stay
    w = toggleSet(w, legs.key, 2, 1)
    w = carryWeight(patchSet(w, legs.key, 0, { loadKg: '130' }), legs.key, 0, '120')
    expect(w.exercises[1].sets.map((s) => s.loadKg)).toEqual(['130', '130', '120'])
    w = carryWeight(patchSet(w, bench.key, 0, { loadKg: '80' }), bench.key, 0, '85')
    expect(w.exercises[0].sets.map((s) => s.loadKg)).toEqual(['80', '97.5', '110', '97.5'])
  })

  it('moves on to the next unfinished exercise and comes back to skipped ones', () => {
    let w = workout()
    const [bench, legs] = w.exercises
    expect(nextExercise(w)).toBe(bench.key)
    for (const j of [0, 1, 2]) w = toggleSet(w, legs.key, j, 1)
    expect(nextExercise(w, legs.key)).toBe(bench.key)
    for (const j of [0, 1, 2, 3]) w = toggleSet(w, bench.key, j, 1)
    expect(nextExercise(w, bench.key)).toBeNull()
  })

  it('saves ticked sets only (dropping untouched exercises), or everything', () => {
    let w = workout()
    w = toggleSet(toggleSet(w, w.exercises[0].key, 0, 1), w.exercises[0].key, 2, 1)
    const ticked = draftsToExercises(exercisesToSave(w, 'ticked'))
    expect(ticked).toHaveLength(1)
    expect(ticked[0]).toMatchObject({ name: 'Bench press', sets: 2, loadKg: 85 })
    expect(ticked[0].setDetails?.map((s) => s.loadKg)).toEqual([85, 110])
    expect(ticked[0].setDetails?.[0]).not.toHaveProperty('done')
    expect(draftsToExercises(exercisesToSave(w, 'all')).map((x) => x.sets)).toEqual([4, 3])
  })

  it('needs reps (or seconds for holds) before a set can be ticked', () => {
    const x = ex('Row', [50])
    expect(canTick(x, x.sets[0])).toBe(true)
    expect(canTick(x, { ...x.sets[0], reps: '' })).toBe(false)
    expect(canTick({ ...x, hold: true }, { ...x.sets[0], holdSec: '45' })).toBe(true)
  })

  it('survives a reload and ignores broken storage', () => {
    const w = workout()
    expect(parseWorkout(JSON.stringify(w))).toEqual(w)
    expect(parseWorkout(null)).toBeNull()
    expect(parseWorkout('{oops')).toBeNull()
    expect(parseWorkout('{"exercises":[]}')).toBeNull()
  })

  it('formats clocks', () => {
    expect(formatClock(65_000)).toBe('1:05')
    expect(formatClock(3_845_000)).toBe('1:04:05')
    expect(formatClock(-5)).toBe('0:00')
  })
})
