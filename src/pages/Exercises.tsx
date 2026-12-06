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

  if (loading) return <p className="py-10 text-center text-stone-500">Loading…</p>
  if (catalog.length === 0) {
    return (
      <div>
        <PageHeader title="Exercises" />
        <p className="card text-stone-600 dark:text-stone-400">
          No exercises yet. Log a strength session (e.g. Push day, Pull day or Legs day) and every exercise shows up here with its history.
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
        <span className="label">Exercise</span>
        <select className="input" value={key ?? ''} onChange={(e) => setPicked(e.target.value)} data-testid="exercise-picker">
          {catalog.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name} ({c.sessions} session{c.sessions === 1 ? '' : 's'})
            </option>
          ))}
        </select>
      </label>

      <section className="grid grid-cols-3 gap-2" data-testid="exercise-stats">
        <div className="card p-3!">
          <p className="text-xs font-semibold text-stone-500 uppercase">Best set</p>
          <p className="text-lg leading-tight font-bold tabular-nums" data-testid="exercise-best">
            {best ? topSetText(best) : '–'}
          </p>
        </div>
        <div className="card p-3!">
          <p className="text-xs font-semibold text-stone-500 uppercase">Sessions</p>
          <p className="text-lg font-bold tabular-nums">{history.length}</p>
        </div>
        <div className="card p-3!">
          <p className="text-xs font-semibold text-stone-500 uppercase">Last done</p>
          <p className="text-lg font-bold">{last ? formatShort(last.date) : '–'}</p>
        </div>
      </section>

      {history.length >= 2 && (
        <section className="card">
          <h2 className="section-title">Heaviest set per session (kg)</h2>
          <ExerciseProgressChart data={history.map((s) => ({ date: s.date, kg: s.topSet.kg, volume: s.volume }))} />
        </section>
      )}

      <section className="card">
        <h2 className="section-title">Sessions</h2>
        <ul className="divide-y divide-stone-200 dark:divide-stone-800" data-testid="exercise-sessions">
          {newestFirst.map((s) => (
            <li key={`${s.entryId}`}>
              <Link to={`/entry/${s.entryId}`} className="block py-3" data-testid="exercise-session">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">{formatLong(s.date)}</span>
                  <span className="text-xs text-stone-500">{s.activityName}</span>
                </div>
                <p className="text-sm text-stone-700 dark:text-stone-300">{s.sets.map((set) => setText(set, s.bodyweightKg)).join(' · ')}</p>
                <p className="text-xs text-stone-500 tabular-nums">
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
