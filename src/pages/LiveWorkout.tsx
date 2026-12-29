import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { estimatedOneRepMax, formatLong, isBodyweightExercise } from '../domain'
import { updateEntry, type EntryInput } from '../data/repo'
import { logNewSession } from '../data/session'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/Layout'
import { PainScale, Segmented } from '../components/PainScale'
import { blankExercise, blankSet, draftsToExercises, num, type ExerciseDraft } from '../lib/exerciseDraft'
import { useNow } from '../lib/useNow'
import {
  canTick,
  carryWeight,
  doneSets,
  exercisesToSave,
  formatClock,
  isDone,
  nextExercise,
  patchExercise,
  patchSet,
  progress,
  toggleSet,
  type Workout,
} from '../lib/workout'
import { useData } from '../state/data'
import { useToast, useWrite } from '../state/toast'
import { useWorkout } from '../state/workout'

export function LiveWorkout() {
  const { loading } = useData()
  const { workout } = useWorkout()
  if (loading) return <p className="py-10 text-center text-stone-500">Loading…</p>
  if (!workout) return <Navigate to="/" replace />
  return <Live key={workout.startedAt} workout={workout} />
}

function Live({ workout: w }: { workout: Workout }) {
  const { update, clear } = useWorkout()
  const navigate = useNavigate()
  const [openKey, setOpenKey] = useState<string | null>(() => nextExercise(w))
  const [finishing, setFinishing] = useState(false)
  const p = progress(w)
  // Both steps start at the top, wherever the previous screen was scrolled to.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [finishing])

  if (finishing) return <Finish workout={w} onBack={() => setFinishing(false)} />

  const tick = (x: ExerciseDraft, j: number, now: number) => {
    const next = toggleSet(w, x.key, j, now)
    update((cur) => toggleSet(cur, x.key, j, now))
    const after = next.exercises.find((y) => y.key === x.key)
    if (after && !x.sets[j].done && isDone(after)) setOpenKey(nextExercise(next, x.key))
  }

  return (
    <div className="space-y-3 pb-20">
      <PageHeader
        title={w.activityName}
        back={() => navigate('/')}
        action={
          <button
            type="button"
            className="min-h-11 px-2 text-sm font-semibold text-red-700 dark:text-red-400"
            onClick={() => {
              const question = w.entryId
                ? 'Discard this workout? The session you already saved stays as it was.'
                : 'Discard this workout? Nothing will be saved.'
              if (!window.confirm(question)) return
              clear()
              navigate('/')
            }}
          >
            Discard
          </button>
        }
      />

      {w.exercises.map((x) => (
        <ExerciseCard
          key={x.key}
          x={x}
          open={x.key === openKey}
          onToggle={() => setOpenKey(x.key === openKey ? null : x.key)}
          onTick={(j, now) => tick(x, j, now)}
        />
      ))}

      <button
        type="button"
        className="btn-secondary w-full"
        onClick={() => {
          const x = blankExercise()
          update((cur) => ({ ...cur, exercises: [...cur.exercises, x] }))
          setOpenKey(x.key)
        }}
      >
        <Icon name="plus" /> Add exercise
      </button>

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-stone-800 dark:bg-stone-900/95">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <Clocks workout={w} />
          <button type="button" className="btn-primary flex-1 text-lg" onClick={() => setFinishing(true)}>
            Finish ({p.done}/{p.total})
          </button>
        </div>
      </div>
    </div>
  )
}

/** Rest since the last ticked set, and total time. */
function Clocks({ workout: w }: { workout: Workout }) {
  const now = useNow()
  return (
    <div className="min-w-24 leading-tight tabular-nums">
      <span className="block text-xs text-stone-500">{w.lastSetAt ? 'Rest' : 'Time'}</span>
      <span className="text-xl font-bold" data-testid="rest-timer">
        {formatClock(now - (w.lastSetAt ?? w.startedAt))}
      </span>
      {w.lastSetAt && <span className="block text-xs text-stone-500">{formatClock(now - w.startedAt)} total</span>}
    </div>
  )
}

function ExerciseCard({
  x,
  open,
  onToggle,
  onTick,
}: {
  x: ExerciseDraft
  open: boolean
  onToggle: () => void
  onTick: (j: number, now: number) => void
}) {
  const { settings } = useData()
  const { update } = useWorkout()
  // The weight a kg field had when editing started, to carry the change to later sets.
  const editing = useRef<{ j: number; from: string } | null>(null)
  const commitWeight = () => {
    const e = editing.current
    editing.current = null
    if (e) update((w) => carryWeight(w, x.key, e.j, e.from))
  }
  // Added exercises start with the name field open; the others show it on "Rename".
  const [naming, setNaming] = useState(!x.name.trim())
  const done = isDone(x)
  const name = x.name.trim() || 'New exercise'
  const isBw = isBodyweightExercise(x.name, settings.bodyweightExercises)
  const amrap = x.hold ? undefined : x.sets.find((s) => s.amrap && num(s.reps) > 0 && num(s.loadKg) > 0)
  const unit = x.hold ? 'seconds' : 'reps'

  return (
    <section className={`card p-3! ${done && !open ? 'opacity-60' : ''}`} data-testid="live-exercise">
      <button type="button" className="flex min-h-11 w-full items-center gap-3 text-left" aria-expanded={open} onClick={onToggle}>
        <span
          className={`flex h-9 min-w-9 items-center justify-center rounded-full px-1 text-sm font-bold tabular-nums ${
            done ? 'bg-teal-700 text-white dark:bg-teal-600' : 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200'
          }`}
        >
          {done ? <Icon name="check" width={18} height={18} /> : `${doneSets(x)}/${x.sets.length}`}
        </span>
        <span className="flex-1 font-semibold">{name}</span>
        <Icon name="chevron" className={`text-stone-400 transition ${open ? 'rotate-90' : ''}`} />
      </button>

      {open && (
        <div className="mt-2 space-y-2">
          {naming && (
            <input
              className="input"
              placeholder="Exercise"
              aria-label="Exercise name"
              value={x.name}
              onChange={(e) => update((w) => patchExercise(w, x.key, { name: e.target.value }))}
            />
          )}
          {x.target && <p className="px-1 text-xs font-medium text-teal-800 dark:text-teal-300">Target: {x.target}</p>}

          <div className="grid grid-cols-[2rem_1fr_1fr_3.5rem] gap-2 px-1 text-xs text-stone-500">
            <span>Set</span>
            <span>{unit}</span>
            <span>{isBw ? '+ kg' : 'kg'}</span>
            <span className="text-center">Done</span>
          </div>
          {x.sets.map((s, j) => (
            <div key={j} className="grid grid-cols-[2rem_1fr_1fr_3.5rem] items-center gap-2" data-testid="live-set">
              <span className="text-center text-sm font-semibold text-stone-500">
                {j + 1}
                {s.amrap && '+'}
              </span>
              <input
                className="input text-center"
                inputMode="decimal"
                aria-label={`${name} set ${j + 1} ${unit}`}
                value={x.hold ? s.holdSec : s.reps}
                onFocus={(e) => e.target.select()}
                onChange={(e) => update((w) => patchSet(w, x.key, j, x.hold ? { holdSec: e.target.value } : { reps: e.target.value }))}
              />
              <input
                className="input text-center"
                inputMode="decimal"
                aria-label={`${name} set ${j + 1} kg`}
                value={s.loadKg}
                onFocus={(e) => {
                  editing.current = { j, from: s.loadKg }
                  e.target.select()
                }}
                onBlur={commitWeight}
                onChange={(e) => update((w) => patchSet(w, x.key, j, { loadKg: e.target.value }))}
              />
              <button
                type="button"
                aria-pressed={!!s.done}
                aria-label={`${name} set ${j + 1} done`}
                disabled={!s.done && !canTick(x, s)}
                className={`flex h-12 items-center justify-center rounded-xl ring-1 transition active:scale-95 disabled:opacity-40 ${
                  s.done
                    ? 'bg-teal-700 text-white ring-teal-700 dark:bg-teal-600'
                    : 'bg-stone-100 text-stone-400 ring-stone-300 dark:bg-stone-800 dark:ring-stone-700'
                }`}
                onClick={() => {
                  // iOS keeps the field focused when a button is tapped, so take over its weight here too.
                  commitWeight()
                  onTick(j, Date.now())
                }}
              >
                <Icon name="check" strokeWidth={3} />
              </button>
            </div>
          ))}

          {amrap && (
            <p className="px-1 text-xs text-stone-500">
              Estimated 1RM from {amrap.loadKg} kg × {amrap.reps}: {Math.round(estimatedOneRepMax(num(amrap.loadKg), num(amrap.reps)) * 10) / 10} kg
            </p>
          )}

          <div className="flex flex-wrap gap-x-5 text-sm font-semibold text-teal-700 dark:text-teal-400">
            <button
              type="button"
              className="min-h-11"
              onClick={() =>
                update((w) =>
                  patchExercise(w, x.key, { sets: [...x.sets, { ...(x.sets.at(-1) ?? blankSet()), amrap: false, done: false }] }),
                )
              }
            >
              + Add set
            </button>
            {x.sets.length > 1 && (
              <button type="button" className="min-h-11" onClick={() => update((w) => patchExercise(w, x.key, { sets: x.sets.slice(0, -1) }))}>
                Remove last set
              </button>
            )}
            {!naming && (
              <button type="button" className="min-h-11" onClick={() => setNaming(true)}>
                Rename
              </button>
            )}
            <button
              type="button"
              className="ml-auto min-h-11 text-stone-500"
              onClick={() => {
                if (doneSets(x) && !window.confirm(`Remove ${name} and its ticked sets?`)) return
                update((w) => ({ ...w, exercises: w.exercises.filter((y) => y.key !== x.key) }))
              }}
            >
              Remove exercise
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/** Last step: how the knee felt, notes, and which sets to save. */
function Finish({ workout: w, onBack }: { workout: Workout; onBack: () => void }) {
  const { uid, settings, entries } = useData()
  const { update, clear } = useWorkout()
  const navigate = useNavigate()
  const toast = useToast()
  const write = useWrite()
  const p = progress(w)
  const open = p.total - p.done
  // Continuing a session that has since been deleted saves a new one.
  const saved = w.entryId ? entries.find((e) => e.id === w.entryId) : undefined

  const finish = (which: 'ticked' | 'all') => {
    const input: EntryInput = {
      date: w.date,
      activityTypeId: w.activityTypeId,
      activityName: w.activityName,
      kind: 'strength',
      exercises: draftsToExercises(exercisesToSave(w, which)),
      painDuring: w.painDuring,
      painNextMorning: w.painNextMorning,
      swelling: w.swelling,
      notes: w.notes.trim(),
    }
    if (saved) {
      write(updateEntry(uid, saved.id, input))
      toast('Session updated')
    } else {
      toast(logNewSession(uid, input, settings, write))
    }
    clear()
    navigate('/')
  }

  const ticked = (
    <button key="ticked" type="button" className={`${saved ? 'btn-secondary' : 'btn-primary'} w-full`} onClick={() => finish('ticked')}>
      Save the {p.done} ticked set{p.done === 1 ? '' : 's'}
    </button>
  )
  const all = (
    <button key="all" type="button" className={`${saved || !p.done ? 'btn-primary' : 'btn-secondary'} w-full`} onClick={() => finish('all')}>
      Save all {p.total} sets
    </button>
  )

  return (
    <div className="space-y-4">
      <PageHeader title="Finish workout" back={onBack} />
      <p className="text-sm text-stone-600 dark:text-stone-400">
        {w.activityName} · {formatLong(w.date)}
      </p>
      <section className="card space-y-4">
        <div>
          <span className="label">Knee pain during (optional, tap again to clear)</span>
          <PainScale
            value={w.painDuring}
            onChange={(v) => update((cur) => ({ ...cur, painDuring: v }))}
            label="Pain during"
            allowClear
            size="md"
            settings={settings}
          />
        </div>
        <div>
          <span className="label">Swelling</span>
          <Segmented
            label="Swelling"
            value={w.swelling}
            onChange={(v) => update((cur) => ({ ...cur, swelling: v }))}
            options={[
              { value: 'none', label: 'None' },
              { value: 'mild', label: 'Mild' },
              { value: 'moderate', label: 'Moderate' },
            ]}
          />
        </div>
        <label className="block">
          <span className="label">Notes</span>
          <textarea
            className="input min-h-20 py-2"
            rows={2}
            value={w.notes}
            onChange={(e) => update((cur) => ({ ...cur, notes: e.target.value }))}
          />
        </label>
      </section>

      {p.total === 0 ? (
        <p className="text-sm text-stone-500">There are no sets to save. Go back and add an exercise, or discard the workout.</p>
      ) : open === 0 ? (
        <button type="button" className="btn-primary w-full text-lg" onClick={() => finish('all')}>
          Save workout
        </button>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {open} set{open === 1 ? ' isn’t' : 's aren’t'} ticked.
            {saved && ' Saving only the ticked ones removes the others from the session you already logged.'}
          </p>
          {saved ? [all, p.done > 0 && ticked] : [p.done > 0 && ticked, all]}
        </div>
      )}
    </div>
  )
}
