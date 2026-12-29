/** Editable exercises (inputs are strings), shared by the entry form and the live workout. */
import { exerciseSets, type Exercise } from '../domain'

export interface SetDraft {
  reps: string
  loadKg: string
  holdSec: string
  /** As many reps as possible (5/3/1 top set). */
  amrap?: boolean
  /** Ticked off in a live workout. */
  done?: boolean
}

export interface ExerciseDraft {
  /** Stable React key so inputs keep focus/state when exercises are reordered. */
  key: string
  name: string
  /** Isometric hold: each set records seconds instead of reps. */
  hold: boolean
  sets: SetDraft[]
  /** Programme target from the activity's template, e.g. "3 × 8–12 · 1–2 reps in reserve". */
  target?: string
}

export const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')))
export const str = (n: number | null | undefined) => (n === null || n === undefined || Number.isNaN(n) ? '' : String(n))

// Random rather than a counter: live workouts outlive a page load, so keys must not repeat.
const nextKey = () => `x${Math.random().toString(36).slice(2, 10)}`

export const blankSet = (): SetDraft => ({ reps: '10', loadKg: '', holdSec: '30' })
export const blankExercise = (): ExerciseDraft => ({
  key: nextKey(),
  name: '',
  hold: false,
  sets: [blankSet(), blankSet(), blankSet()],
})

export function toExerciseDraft(x: Exercise): ExerciseDraft {
  const sets = exerciseSets(x)
  return {
    key: nextKey(),
    name: x.name,
    ...(x.target ? { target: x.target } : {}),
    hold: sets.some((set) => !!set.holdSec),
    sets: sets.length
      ? sets.map((set) => ({
          reps: set.holdSec ? '10' : str(set.reps),
          loadKg: str(set.loadKg),
          holdSec: set.holdSec ? str(set.holdSec) : '30',
          ...(set.amrap ? { amrap: true } : {}),
        }))
      : [blankSet()],
  }
}

/** Parse drafts for saving. Rows with neither a name nor a weight are left out. */
export function draftsToExercises(drafts: ExerciseDraft[]): Exercise[] {
  return drafts
    .filter((x) => x.name.trim() || x.sets.some((set) => set.loadKg.trim()))
    .map((x) => {
      const setDetails = x.sets.map((set) => ({
        reps: x.hold ? 0 : num(set.reps) || 0,
        loadKg: num(set.loadKg) || 0,
        holdSec: x.hold ? num(set.holdSec) || 0 : null,
        ...(set.amrap && !x.hold ? { amrap: true } : {}),
      }))
      const first = setDetails[0] ?? { reps: 0, loadKg: 0, holdSec: null }
      return {
        name: x.name.trim() || 'Exercise',
        setDetails,
        sets: setDetails.length,
        reps: first.reps,
        loadKg: first.loadKg,
        holdSec: first.holdSec,
      }
    })
}
