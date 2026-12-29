import { Link } from 'react-router'
import { STREAM_UNIT, type Entry } from '../domain'
import { entryLoad, entrySummary } from '../lib/entries'
import { useData } from '../state/data'
import { Icon } from './Icon'

export function EntryList({ entries }: { entries: Entry[] }) {
  const { settings } = useData()
  if (!entries.length) return null
  return (
    <ul className="divide-y divide-line" data-testid="entry-list">
      {entries.map((e) => (
        <li key={e.id}>
          <Link to={`/entry/${e.id}`} className="flex min-h-14 items-center gap-3 py-3" data-testid="entry-row">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{e.activityName}</p>
              <p className="line-clamp-2 text-sm text-muted">
                {entrySummary(e, settings)}
                {e.painDuring != null && ` · pain ${e.painDuring}`}
                {e.painNextMorning != null && ` · next AM ${e.painNextMorning}`}
                {e.swelling !== 'none' && ` · ${e.swelling} swelling`}
              </p>
            </div>
            <span className="text-right">
              <span className="block font-semibold tabular-nums">
                {Math.round(entryLoad(e, settings).value).toLocaleString('en-US')}
              </span>
              <span className="block text-xs text-muted">{STREAM_UNIT[entryLoad(e).stream]}</span>
            </span>
            <Icon name="chevron" className="text-faint" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
