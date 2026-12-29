import { Link } from 'react-router'
import { formatLoad, formatLong, painZone, type DailyPoint, type Settings } from '../domain'
import { PageHeader } from '../components/Layout'
import { ZONE_FILL } from '../components/zone'
import { splitName } from '../lib/program'
import { useData } from '../state/data'

const monthName = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })

export function History() {
  const { series, settings, loading } = useData()
  if (loading) return <p className="py-10 text-center text-muted">Loading…</p>
  const months: { month: string; days: DailyPoint[] }[] = []
  for (const p of [...series].reverse()) {
    const month = monthName(p.date)
    const current = months.at(-1)
    if (current?.month === month) current.days.push(p)
    else months.push({ month, days: [p] })
  }
  return (
    <div>
      <PageHeader title="History" />
      {months.length === 0 ? (
        <p className="card text-muted">Nothing here yet. Your first session or pain score starts the history.</p>
      ) : (
        <div className="space-y-7" data-testid="history-list">
          {months.map(({ month, days }) => (
            <section key={month}>
              <h2 className="group-title">{month}</h2>
              <ul className="card divide-y divide-line py-0!">
                {days.map((p) => (
                  <HistoryRow key={p.date} p={p} settings={settings} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

function HistoryRow({ p, settings }: { p: DailyPoint; settings: Settings }) {
  const zone = painZone(p.pain, settings)
  const details = [
    p.dailyPain === null && p.painLogged && 'Pain from session',
    p.swelling && p.swelling !== 'none' && `${p.swelling} swelling`,
  ].filter(Boolean)
  return (
    <li>
      <Link
        to={`/day/${p.date}`}
        className={`flex items-center gap-4 ${p.logged ? 'min-h-16 py-2.5' : 'min-h-12'}`}
        data-testid="history-row"
        data-date={p.date}
        data-logged={p.logged ? 'true' : 'false'}
        aria-label={p.logged ? undefined : `${formatLong(p.date)}, not logged`}
      >
        <span className={`w-9 shrink-0 text-center leading-tight ${p.logged ? '' : 'text-muted'}`}>
          <span className="block text-xs text-muted">{weekday(p.date)}</span>
          <span className={`block tabular-nums ${p.logged ? 'text-xl font-semibold' : ''}`}>{Number(p.date.slice(8))}</span>
        </span>
        {p.logged ? (
          <>
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block truncate font-medium">
                {p.entries.length ? p.entries.map((e) => splitName(e.activityName).title).join(', ') : 'Rest day'}
              </span>
              <span className="block text-sm text-muted tabular-nums" data-testid="history-load">
                {[p.strengthVolume > 0 && formatLoad(p.strengthVolume, 'strength'), p.cardioLoad > 0 && formatLoad(p.cardioLoad, 'cardio')]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {details.length > 0 && <span className="block text-sm text-muted first-letter:uppercase">{details.join(' · ')}</span>}
            </span>
            {p.painLogged && (
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${ZONE_FILL[zone]}`}
                aria-label={`Pain ${p.pain}, ${zone} zone`}
                data-testid="history-pain"
              >
                {p.pain}
              </span>
            )}
          </>
        ) : (
          <span className="flex-1 text-sm text-muted">Not logged</span>
        )}
      </Link>
    </li>
  )
}
