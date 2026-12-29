import { Link } from 'react-router'
import { addDays, formatLong, pointAt, weekStart } from '../domain'
import { useData } from '../state/data'
import { Icon } from './Icon'

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** This week, Monday to Sunday: filled when something was trained that day. */
export function WeekStrip() {
  const { series, today } = useData()
  const monday = weekStart(today)
  return (
    <ul className="grid grid-cols-7" data-testid="week-strip">
      {DAYS.map((letter, i) => {
        const date = addDays(monday, i)
        const trained = !!pointAt(series, date)?.entries.length
        const isToday = date === today
        const content = (
          <>
            <span className={`text-xs ${isToday ? 'font-bold text-accent' : 'text-muted'}`}>{letter}</span>
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                trained ? 'bg-brand text-white' : isToday ? 'text-accent ring-2 ring-brand ring-inset' : date > today ? 'text-faint' : 'text-ink'
              }`}
            >
              {trained ? <Icon name="check" width={18} height={18} strokeWidth={3} /> : Number(date.slice(8))}
            </span>
          </>
        )
        const cls = 'flex flex-col items-center gap-1 py-1'
        return (
          <li key={date}>
            {date > today ? (
              <span className={cls}>{content}</span>
            ) : (
              <Link to={`/day/${date}`} className={cls} aria-label={`${formatLong(date)}: ${trained ? 'trained' : 'no training'}`}>
                {content}
              </Link>
            )}
          </li>
        )
      })}
    </ul>
  )
}
