import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { parseWorkout, type Workout } from '../lib/workout'
import { useData } from './data'

interface WorkoutState {
  /** The workout in progress, or null. */
  workout: Workout | null
  start: (w: Workout) => void
  update: (fn: (w: Workout) => Workout) => void
  clear: () => void
}

const WorkoutContext = createContext<WorkoutState | null>(null)

function store(key: string, w: Workout | null) {
  try {
    if (w) localStorage.setItem(key, JSON.stringify(w))
    else localStorage.removeItem(key)
  } catch {
    // Storage unavailable: the workout still runs, but won't survive closing the app.
  }
}

function load(key: string): Workout | null {
  try {
    return parseWorkout(localStorage.getItem(key))
  } catch {
    return null
  }
}

/** Keeps the live workout on this device after every change, so locking the phone or closing the app loses nothing. */
export function WorkoutProvider({ children }: { children: ReactNode }) {
  const { uid } = useData()
  const key = `workout:${uid}`
  const [workout, setWorkout] = useState<Workout | null>(() => load(key))

  const update = useCallback(
    (fn: (w: Workout) => Workout) =>
      setWorkout((w) => {
        if (!w) return w
        const next = fn(w)
        store(key, next)
        return next
      }),
    [key],
  )
  const start = useCallback(
    (w: Workout) => {
      store(key, w)
      setWorkout(w)
    },
    [key],
  )
  const clear = useCallback(() => {
    store(key, null)
    setWorkout(null)
  }, [key])

  const value = useMemo(() => ({ workout, start, update, clear }), [workout, start, update, clear])
  return <WorkoutContext.Provider value={value}>{children}</WorkoutContext.Provider>
}

export function useWorkout(): WorkoutState {
  const ctx = useContext(WorkoutContext)
  if (!ctx) throw new Error('useWorkout must be used inside WorkoutProvider')
  return ctx
}
