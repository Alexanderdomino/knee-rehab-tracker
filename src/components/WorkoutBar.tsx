import { Link, useLocation } from 'react-router'
import { splitName } from '../lib/program'
import { useNow } from '../lib/useNow'
import { formatClock, progress, type Workout } from '../lib/workout'
import { useWorkout } from '../state/workout'
import { Icon } from './Icon'

/** Shown above the tabs on every page while a workout is running: one tap back to it. */
export function WorkoutBar() {
  const { workout } = useWorkout()
  const { pathname } = useLocation()
  // The workout page is the workout; the entry form has its own bar in this spot.
  if (!workout || pathname === '/workout' || pathname.startsWith('/entry/')) return null
  return <Bar workout={workout} />
}

function Bar({ workout }: { workout: Workout }) {
  const now = useNow()
  const p = progress(workout)
  return (
    <Link
      to="/workout"
      data-testid="workout-bar"
      className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 px-3"
    >
      <span className="mx-auto flex min-h-14 max-w-xl items-center gap-3 rounded-2xl bg-brand px-4 text-white shadow-lg">
        <Icon name="dumbbell" className="shrink-0" />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate font-semibold">{splitName(workout.activityName).title}</span>
          <span className="block text-xs tabular-nums opacity-90">
            {formatClock(now - workout.startedAt)} · {p.done}/{p.total} sets
          </span>
        </span>
        <span className="font-semibold">Resume</span>
        <Icon name="chevron" />
      </span>
    </Link>
  )
}
