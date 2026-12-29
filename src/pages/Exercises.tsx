import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { exerciseCatalog, exerciseHistory, formatLong, formatShort, type ExerciseSession, type ExerciseSet } from '../domain'
import { ExerciseProgressChart } from '../components/charts'
import { PageHeader } from '../components/Layout'
import { useData } from '../state/data'

const kgText = (n: number) => `${Math.round(n * 10) / 10}`

/** One set, compact: "8 × 60 kg", "45 s × 20 kg", "10 × BW + 10 kg". */
function setText(set: ExerciseSet, bodyweightKg: number): string {
  const amount = set.holdSec ? `${set.holdSec} s` : `${set.reps}`
  const kg = Number(set.loadKg) || 0
  const weight = bodyweightKg > 0 ? (kg ? `BW + ${kgText(kg)} kg` : 'BW') : kg ? `${kgText(kg)} kg` : 'no weight'
  return `${amount} × ${weight}`
}

function topSetText(s: ExerciseSession): string {
  const amount = s.topSet.holdSec ? `${s.topSet.holdSec} s` : `${s.topSet.reps}`
  return `${kgText(s.topSet.kg)} kg × ${amount}`
}

export function Exercises() {
  const { entries, settings, loading } = useData()
  const catalog = useMemo(() => exerciseCatalog(entries), [entries])
  const [picked, setPicked] = useState<string | null>(null)
  const key = picked && catalog.some((c) => c.key === picked) ? picked : (catalog[0]?.key ?? null)
  const history = useMemo(() => (key ? exerciseHistory(entries, key, settings) : []), [entries, key, settings])

  if (loading) return <p className="py-10 text-center text-muted">Loading…</p>
  if (catalog.length === 0) {
    return (
      <div>
        <PageHeader title="Exercises" />
        <p className="card text-muted">
          No exercises yet. Log a strength session (e.g. a push, pull or legs day) and every exercise shows up here with its history.
        </p>
      </div>
    )
  }

  const best = history.reduce<ExerciseSession | null>(
    (b, s) =>
      !b || s.topSet.kg > b.topSet.kg || (s.topSet.kg === b.topSet.kg && (s.topSet.holdSec ?? s.topSet.reps) > (b.topSet.holdSec ?? b.topSet.reps))
        ? s
        : b,
    null,
  )
  const last = history.at(-1)
  const newestFirst = [...history].reverse()

  return (
    <div className="space-y-4">
      <PageHeader title="Exercises" />
      <label className="block">
        <span className="sr-only">Exercise</span>
        <select className="input bg-surface! font-semibold" value={key ?? ''} onChange={(e) => setPicked(e.target.value)} data-testid="exercise-picker">
          {catalog.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name} ({c.sessions} session{c.sessions === 1 ? '' : 's'})
            </option>
          ))}
        </select>
      </label>

      <section className="card grid grid-cols-3 divide-x divide-line px-0!" data-testid="exercise-stats">
        <div className="px-4">
          <p className="text-xs text-muted">Best set</p>
          <p className="text-lg leading-tight font-semibold tabular-nums" data-testid="exercise-best">
            {best ? topSetText(best) : '–'}
          </p>
        </div>
        <div className="px-4">
          <p className="text-xs text-muted">Sessions</p>
          <p className="text-lg leading-tight font-semibold tabular-nums">{history.length}</p>
        </div>
        <div className="px-4">
          <p className="text-xs text-muted">Last done</p>
          <p className="text-lg leading-tight font-semibold">{last ? formatShort(last.date) : '–'}</p>
        </div>
      </section>

      {history.length >= 2 && (
        <section className="card">
          <h2 className="section-title">Heaviest set (kg)</h2>
          <ExerciseProgressChart data={history.map((s) => ({ date: s.date, kg: s.topSet.kg, volume: s.volume }))} />
        </section>
      )}

      <section className="card">
        <h2 className="section-title">Sessions</h2>
        <ul className="divide-y divide-line" data-testid="exercise-sessions">
          {newestFirst.map((s) => (
            <li key={`${s.entryId}`}>
              <Link to={`/entry/${s.entryId}`} className="block py-3" data-testid="exercise-session">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">{formatLong(s.date)}</span>
                  <span className="text-xs text-muted">{s.activityName}</span>
                </div>
                <p className="text-sm text-ink">{s.sets.map((set) => setText(set, s.bodyweightKg)).join(' · ')}</p>
                <p className="text-xs text-muted tabular-nums">
                  Top set {topSetText(s)} · volume {Math.round(s.volume).toLocaleString('en-US')} kg
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
