import { useLayoutEffect } from 'react'
import { NavLink, Outlet, useLocation, useNavigationType } from 'react-router'
import { useWorkout } from '../state/workout'
import { Icon, type IconName } from './Icon'
import { WorkoutBar } from './WorkoutBar'

const tabs: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Today', icon: 'today' },
  { to: '/history', label: 'History', icon: 'history' },
  { to: '/exercises', label: 'Exercises', icon: 'dumbbell' },
  { to: '/stats', label: 'Stats', icon: 'stats' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
]

export function Layout() {
  const { workout } = useWorkout()
  const { pathname } = useLocation()
  const navigation = useNavigationType()
  // A new screen opens at the top; going back keeps the browser's restored position.
  useLayoutEffect(() => {
    if (navigation !== 'POP') window.scrollTo(0, 0)
  }, [pathname, navigation])
  return (
    <div className={`mx-auto min-h-dvh max-w-xl ${workout ? 'pb-[calc(9rem+env(safe-area-inset-bottom))]' : 'pb-[calc(5rem+env(safe-area-inset-bottom))]'}`}>
      <main className="px-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Outlet />
      </main>
      <WorkoutBar />
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
      >
        <ul className="mx-auto flex max-w-xl">
          {tabs.map((t) => (
            <li key={t.to} className="flex-1">
              <NavLink
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                    isActive ? 'text-accent' : 'text-muted'
                  }`
                }
              >
                <Icon name={t.icon} width={25} height={25} strokeWidth={1.8} />
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

export function PageHeader({ title, back, action }: { title: string; back?: () => void; action?: React.ReactNode }) {
  return (
    <header className="mb-4 flex min-h-12 items-center gap-2">
      {back && (
        <button type="button" onClick={back} className="-ml-2 flex h-12 w-12 items-center justify-center rounded-full text-accent" aria-label="Back">
          <Icon name="back" />
        </button>
      )}
      <h1 className="flex-1 text-3xl leading-tight font-bold">{title}</h1>
      {action}
    </header>
  )
}
