import { useState, type ReactNode } from 'react'
import {
  bbbSets,
  MY_WENDLER,
  trainingMax,
  validateWendler,
  WEEK_LABEL,
  wendlerSets,
  type ExerciseSet,
  type WendlerProgram,
  DEFAULT_SETTINGS as DEFAULTS,
  dailyCsv,
  defaultKneeFactor,
  exerciseCatalog,
  exerciseKneeFactor,
  entriesCsv,
  normalizeExerciseName,
  validateSettings,
  type ActivityKind,
  type ActivityType,
  type Settings as SettingsT,
} from '../domain'
import { saveSettings } from '../data/repo'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/Layout'
import { Segmented } from '../components/PainScale'
import { downloadText } from '../lib/download'
import { getThemePref, setThemePref, type ThemePref } from '../lib/theme'
import { signOutUser, useAuth } from '../state/auth'
import { useData } from '../state/data'
import { useToast } from '../state/toast'

type NumKey = Exclude<keyof SettingsT, 'activityTypes' | 'typesVersion' | 'bodyweightKg' | 'bodyweightExercises' | 'wendler' | 'exerciseKneeFactors'>

const FIELDS: { key: NumKey; label: string; hint?: string; step?: string }[] = [
  { key: 'greenMax', label: 'Green zone: pain up to', hint: 'Pain 0 to this value is green' },
  { key: 'amberMax', label: 'Amber zone: pain up to', hint: 'Above this is red' },
  { key: 'painThreshold', label: 'Pain threshold', hint: 'Daily or session pain above this → reduce load' },
  { key: 'maxWeeklyIncreasePct', label: 'Max week-over-week load increase (%)', hint: 'Checked separately for strength (kg) and cardio (knee-min)' },
  { key: 'acwrLower', label: 'ACWR lower limit', step: '0.05' },
  { key: 'acwrUpper', label: 'ACWR upper limit', step: '0.05' },
  { key: 'reductionMinPct', label: 'Suggested reduction, min (%)' },
  { key: 'reductionMaxPct', label: 'Suggested reduction, max (%)' },
  { key: 'progressionPct', label: 'Suggested progression (%)' },
  { key: 'greenDaysRequired', label: 'Logged green days before progressing' },
]

type WendlerField = 'lift' | 'oneRepMax' | 'tmPercent' | 'roundToKg' | 'cycleIncrementKg' | 'week' | 'bbbPercent'

function wendlerDraft(p: WendlerProgram): Record<WendlerField, string> {
  return {
    lift: p.lift,
    oneRepMax: String(p.oneRepMax),
    tmPercent: String(p.tmPercent),
    roundToKg: String(p.roundToKg),
    cycleIncrementKg: String(p.cycleIncrementKg),
    week: String(p.week),
    bbbPercent: String(p.bbbPercent),
  }
}

function slug(name: string) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'activity'
  return `${base}-${Math.random().toString(36).slice(2, 7)}`
}

export function Settings() {
  const { settings, uid, series, entries, today, loading } = useData()
  if (loading) return <p className="py-10 text-center text-muted">Loading…</p>
  // Every exercise logged or on a programme template, once (normalised name).
  const exerciseNames: string[] = []
  const seen = new Set<string>()
  for (const name of [
    ...exerciseCatalog(entries).map((c) => c.name),
    ...settings.activityTypes.flatMap((t) => (t.template ?? []).map((x) => x.name)),
  ]) {
    const key = normalizeExerciseName(name)
    if (key && !seen.has(key)) {
      seen.add(key)
      exerciseNames.push(name)
    }
  }
  exerciseNames.sort((a, b) => a.localeCompare(b))
  return (
    <SettingsForm
      key={JSON.stringify(settings)}
      initial={settings}
      uid={uid}
      exerciseNames={exerciseNames}
      onExport={(kind) => {
        if (kind === 'daily') downloadText(`kilo-daily-${today}.csv`, dailyCsv(series))
        else downloadText(`kilo-entries-${today}.csv`, entriesCsv(entries, settings))
      }}
    />
  )
}

/** A row in the settings list that folds out to its fields. */
function Group({ title, detail, children, ...rest }: { title: string; detail: string; children: ReactNode; 'data-testid'?: string }) {
  return (
    <details className="group/row" {...rest}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3">
        <h2 className="flex-1 font-medium">{title}</h2>
        <span className="text-right text-sm text-muted">{detail}</span>
        <Icon name="chevron" width={18} height={18} className="shrink-0 text-faint transition group-open/row:rotate-90" />
      </summary>
      <div className="space-y-4 pt-1 pb-5">{children}</div>
    </details>
  )
}

function SettingsForm({
  initial,
  uid,
  exerciseNames,
  onExport,
}: {
  initial: SettingsT
  uid: string
  exerciseNames: string[]
  onExport: (k: 'daily' | 'entries') => void
}) {
  const { user } = useAuth()
  const toast = useToast()
  const [kneeOverrides, setKneeOverrides] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(initial.exerciseKneeFactors).map(([k, v]) => [k, String(v)])),
  )
  const [values, setValues] = useState<Record<NumKey, string>>(
    () => Object.fromEntries(FIELDS.map((f) => [f.key, String(initial[f.key])])) as Record<NumKey, string>,
  )
  const [types, setTypes] = useState<ActivityType[]>(initial.activityTypes)
  const [bodyweight, setBodyweight] = useState(initial.bodyweightKg === null ? '' : String(initial.bodyweightKg))
  const [bwExercises, setBwExercises] = useState<string[]>(initial.bodyweightExercises)
  const [newBwExercise, setNewBwExercise] = useState('')
  const [wendlerOn, setWendlerOn] = useState(initial.wendler !== null)
  const [w, setW] = useState<Record<WendlerField, string>>(() => wendlerDraft(initial.wendler ?? MY_WENDLER))
  const [wFlags, setWFlags] = useState(() => {
    const p = initial.wendler ?? MY_WENDLER
    return { deload: p.deload, backoffSet: p.backoffSet, mainActivityId: p.mainActivityId, bbbActivityId: p.bbbActivityId }
  })
  const wendlerFromDraft = (): WendlerProgram => ({
    lift: w.lift.trim(),
    oneRepMax: Number(w.oneRepMax.replace(',', '.')),
    tmPercent: Number(w.tmPercent.replace(',', '.')),
    roundToKg: Number(w.roundToKg.replace(',', '.')),
    cycleIncrementKg: Number(w.cycleIncrementKg.replace(',', '.')),
    week: Number(w.week) as WendlerProgram['week'],
    bbbPercent: Number(w.bbbPercent.replace(',', '.')),
    ...wFlags,
  })
  const preview = (() => {
    if (!wendlerOn) return null
    const p = wendlerFromDraft()
    if (validateWendler(p).length) return null
    const fmt = (sets: ExerciseSet[]) => sets.map((x) => `${x.loadKg} × ${x.reps}${x.amrap ? '+' : ''}`).join(', ')
    return { main: fmt(wendlerSets(p)), bbb: fmt(bbbSets(p)), tm: Math.round(trainingMax(p) * 100) / 100, week: p.week }
  })()
  const addBwExercise = () => {
    const name = newBwExercise.trim()
    if (name && !bwExercises.some((b) => normalizeExerciseName(b) === normalizeExerciseName(name))) setBwExercises([...bwExercises, name])
    setNewBwExercise('')
  }
  const [errors, setErrors] = useState<string[]>([])
  const [theme, setTheme] = useState<ThemePref>(getThemePref())

  const build = (): SettingsT => ({
    ...initial,
    ...(Object.fromEntries(FIELDS.map((f) => [f.key, Number(values[f.key].replace(',', '.'))])) as Record<NumKey, number>),
    activityTypes: types.map((t) => ({ ...t, name: t.name.trim() })).filter((t) => t.name),
    bodyweightKg: bodyweight.trim() === '' ? null : Number(bodyweight.replace(',', '.')),
    bodyweightExercises: bwExercises,
    exerciseKneeFactors: Object.fromEntries(
      Object.entries(kneeOverrides)
        .filter(([, v]) => v.trim() !== '')
        .map(([k, v]) => [k, Number(v.replace(',', '.'))]),
    ),
    wendler: wendlerOn ? wendlerFromDraft() : null,
  })

  const save = async () => {
    const next = build()
    const errs = validateSettings(next)
    setErrors(errs)
    if (errs.length) return
    try {
      await Promise.race([saveSettings(uid, next), new Promise((r) => setTimeout(r, 1500))])
      toast('Settings saved')
    } catch (e) {
      toast(`Couldn't save: ${e instanceof Error ? e.message : e}`, 'error')
    }
  }

  return (
    <div className="space-y-4 pb-6">
      <PageHeader title="Settings" />

      <div className="card divide-y divide-line py-0!">
      <Group title="Pain and load limits" detail={`Pain limit ${values.painThreshold}`}>
        {FIELDS.map((f) => (
          <label key={f.key} className="block">
            <span className="label">{f.label}</span>
            <input
              className="input"
              type="number"
              inputMode="decimal"
              step={f.step ?? '1'}
              name={f.key}
              data-testid={`setting-${f.key}`}
              value={values[f.key]}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            />
            {f.hint && <span className="mt-1 block text-xs text-muted">{f.hint}</span>}
          </label>
        ))}
      </Group>

      <Group title="5/3/1 program" detail={wendlerOn ? `Week ${w.week}, 1RM ${w.oneRepMax} kg` : 'Off'} data-testid="wendler-settings">
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand" checked={wendlerOn} onChange={(e) => setWendlerOn(e.target.checked)} />
          Use Wendler 5/3/1 (calculates the main lift’s sets for each session)
        </label>
        {wendlerOn && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['lift', 'Lift', 'text'],
                  ['oneRepMax', '1RM (kg)', 'number'],
                  ['tmPercent', 'Training max (%)', 'number'],
                  ['roundToKg', 'Round to (kg)', 'number'],
                  ['cycleIncrementKg', 'Add per cycle (kg)', 'number'],
                  ['bbbPercent', 'BBB 5 × 10 (% of TM)', 'number'],
                ] as const
              ).map(([k, label, type]) => (
                <label key={k} className={`block ${k === 'lift' ? 'col-span-2' : ''}`}>
                  <span className="label">{label}</span>
                  <input
                    className="input"
                    type={type}
                    inputMode={type === 'number' ? 'decimal' : undefined}
                    step="any"
                    data-testid={`wendler-${k}`}
                    value={w[k]}
                    onChange={(e) => setW((v) => ({ ...v, [k]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
            <label className="block">
              <span className="label">Next week</span>
              <select className="input" data-testid="wendler-week" value={w.week} onChange={(e) => setW((v) => ({ ...v, week: e.target.value }))}>
                {([1, 2, 3, 4] as const)
                  .filter((n) => n < 4 || wFlags.deload)
                  .map((n) => (
                    <option key={n} value={String(n)}>
                      Week {n} – {WEEK_LABEL[n]}
                    </option>
                  ))}
              </select>
              <span className="mt-1 block text-xs text-muted">
                Moves on automatically when you save a 5/3/1 session; after the last week a new cycle starts with the higher 1RM. Set it back
                here to repeat a week (e.g. after being ill).
              </span>
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-brand"
                checked={wFlags.deload}
                onChange={(e) => {
                  setWFlags((f) => ({ ...f, deload: e.target.checked }))
                  if (!e.target.checked && w.week === '4') setW((v) => ({ ...v, week: '3' }))
                }}
              />
              Deload week (week 4) before each new cycle
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-brand"
                checked={wFlags.backoffSet}
                onChange={(e) => setWFlags((f) => ({ ...f, backoffSet: e.target.checked }))}
              />
              Back-off set after the AMRAP set (repeats the second set)
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['mainActivityId', '5/3/1 day'],
                  ['bbbActivityId', 'BBB day'],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="block">
                  <span className="label">{label}</span>
                  <select className="input" value={wFlags[k]} onChange={(e) => setWFlags((f) => ({ ...f, [k]: e.target.value }))}>
                    <option value="">None</option>
                    {types
                      .filter((t) => t.kind === 'strength')
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
            </div>
            {preview ? (
              <div className="rounded-2xl border border-line p-3 text-sm " data-testid="wendler-preview">
                <p>
                  <span className="font-semibold">Next 5/3/1 session</span> (week {preview.week}, TM {preview.tm} kg): {preview.main}
                </p>
                <p>
                  <span className="font-semibold">BBB:</span> {preview.bbb}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted">Fill in valid values to see the next session.</p>
            )}
          </>
        )}
      </Group>

      <Group title="Body weight" detail={bodyweight ? `${bodyweight} kg` : 'Not set'}>
        <label className="block">
          <span className="label">Your body weight (kg)</span>
          <input
            className="input"
            type="number"
            inputMode="decimal"
            step="0.1"
            data-testid="setting-bodyweight"
            value={bodyweight}
            placeholder="e.g. 80"
            onChange={(e) => setBodyweight(e.target.value)}
          />
          <span className="mt-1 block text-xs text-muted">
            Added to every set of the exercises below, so for those you only log extra weight (dumbbells etc.). It applies to past sessions too, so
            switching doesn’t make your load jump.
          </span>
        </label>
        <div>
          <span className="label">Bodyweight exercises</span>
          {bwExercises.length === 0 ? (
            <p className="text-sm text-muted">None yet. Add one here or tick “Uses body weight” on an exercise when logging.</p>
          ) : (
            <ul className="flex flex-wrap gap-2" data-testid="bodyweight-exercises">
              {bwExercises.map((name) => (
                <li key={name} className="flex items-center gap-1 rounded-full bg-fill py-1 pr-1 pl-3 text-sm">
                  {name}
                  <button
                    type="button"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-muted"
                    aria-label={`Remove ${name} from bodyweight exercises`}
                    onClick={() => setBwExercises(bwExercises.filter((b) => b !== name))}
                  >
                    <Icon name="close" width={16} height={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex gap-2">
            <input
              className="input flex-1"
              placeholder="e.g. Bulgarian split squat"
              aria-label="New bodyweight exercise"
              value={newBwExercise}
              onChange={(e) => setNewBwExercise(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addBwExercise()
                }
              }}
            />
            <button type="button" className="btn-secondary" onClick={addBwExercise}>
              Add
            </button>
          </div>
          <p className="mt-1 text-xs text-muted">Matched ignoring capitals, spacing, notes in brackets and a plural “s”.</p>
        </div>
      </Group>

      <Group title="Knee load per exercise" detail={`${exerciseNames.length} exercises`} data-testid="knee-exercise-settings">
        <p className="text-xs text-muted">
          Leg exercises count towards the knee guidance even on push and pull days: squats, split squats, leg press and leg extensions × 1,
          leg curls × 0.5, hip hinges and thrusts (RDL, hip thrust) × 0.3, calf raises × 0. Other exercises use their day’s factor. Enter a
          number to override one exercise; leave it empty for the automatic value. Applies to past sessions too.
        </p>
          <ul className="divide-y divide-line">
            {exerciseNames.map((name) => {
              const key = normalizeExerciseName(name)
              const auto = exerciseKneeFactor(name)
              return (
                <li key={key} className="flex items-center gap-3 py-2">
                  <span className="flex-1 text-sm">
                    {name}
                    <span className="block text-xs text-muted">
                      {auto ? `auto × ${auto.factor} (${auto.label})` : 'auto: the day’s factor'}
                    </span>
                  </span>
                  <input
                    className="input w-24 text-center"
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0"
                    max="5"
                    aria-label={`${name} knee-load factor`}
                    placeholder={auto ? String(auto.factor) : 'day'}
                    value={kneeOverrides[key] ?? ''}
                    onChange={(e) => setKneeOverrides((o) => ({ ...o, [key]: e.target.value }))}
                  />
                </li>
              )
            })}
          </ul>
      </Group>

      <Group title="Activities" detail={String(types.length)}>
        {types.map((t, i) => {
          const update = (patch: Partial<ActivityType>) => setTypes(types.map((x, j) => (j === i ? { ...x, ...patch } : x)))
          return (
            <div key={t.id} className="space-y-2 rounded-2xl border border-line p-3" data-testid="activity-type-row">
              <input
                className="input"
                aria-label={`Activity ${i + 1} name`}
                value={t.name}
                onChange={(e) => update({ name: e.target.value })}
              />
              <div className="flex items-end gap-2">
                <label className="block flex-1">
                  <span className="text-xs text-muted">Type</span>
                  <select
                    className="input"
                    aria-label={`Activity ${i + 1} kind`}
                    value={t.kind}
                    onChange={(e) => {
                      const kind = e.target.value as ActivityKind
                      update({ kind, kneeFactor: t.kneeFactor ?? defaultKneeFactor(t) })
                    }}
                  >
                    <option value="cardio">Cardio</option>
                    <option value="strength">Strength</option>
                  </select>
                </label>
                <label className="block w-28">
                    <span className="text-xs text-muted">Knee load ×</span>
                    <input
                      className="input text-center"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min="0"
                      max="5"
                      aria-label={`${t.name || `Activity ${i + 1}`} knee-load factor`}
                      value={Number.isFinite(t.kneeFactor) ? String(t.kneeFactor) : ''}
                      onChange={(e) => update({ kneeFactor: e.target.value === '' ? NaN : Number(e.target.value.replace(',', '.')) })}
                    />
                  </label>
                <button
                  type="button"
                  className="h-12 w-12 shrink-0 rounded-xl text-muted"
                  aria-label={`Remove ${t.name}`}
                  onClick={() => setTypes(types.filter((_, j) => j !== i))}
                >
                  <Icon name="trash" className="mx-auto" />
                </button>
              </div>
            </div>
          )
        })}
        <button
          type="button"
          className="btn-secondary w-full"
          onClick={() => setTypes([...types, { id: slug('activity'), name: '', kind: 'cardio', kneeFactor: 1 }])}
        >
          <Icon name="plus" /> Add activity type
        </button>
        <p className="text-xs text-muted">
          The knee-load factor sets how much an activity counts towards the knee guidance. Cardio: minutes × factor (cycling = 1; walking 0.5,
          rowing machine 1.2, running 1.5, sport 1.5, kitesurfing 2). Strength: kg lifted × factor — Legs day and knee rehab 1, Push day and
          Pull day 0, so upper-body work is logged as training volume without setting off knee warnings (raise Pull day if it includes
          deadlifts or RDLs). Starting points to adjust with your physio. Changing a factor re-weights past sessions too. Past entries keep
          the name they were logged with.
        </p>
      </Group>
      </div>

      {errors.length > 0 && (
        <ul role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <button type="button" className="btn-primary flex-1" onClick={save} data-testid="save-settings">
          Save settings
        </button>
        <button
          type="button"
          className="btn bg-surface text-accent"
          onClick={() => {
            if (window.confirm('Reset all thresholds to defaults? Activity types are kept.')) {
              setValues(Object.fromEntries(FIELDS.map((f) => [f.key, String(DEFAULTS[f.key])])) as Record<NumKey, string>)
            }
          }}
        >
          Defaults
        </button>
      </div>

      <section className="card space-y-2">
        <h2 className="section-title">Appearance</h2>
        <Segmented
          label="Theme"
          value={theme}
          onChange={(v) => {
            setTheme(v)
            setThemePref(v)
          }}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </section>

      <section className="card space-y-2">
        <h2 className="section-title">Export</h2>
        <p className="text-sm text-muted">
          Daily CSV has one row per calendar day from your first log to today; days you didn’t log are included as pain 0 / load 0 with
          <code className="mx-1">logged = no</code>.
        </p>
        <button type="button" className="btn-secondary w-full" onClick={() => onExport('daily')} data-testid="export-daily">
          Export daily CSV
        </button>
        <button type="button" className="btn-secondary w-full" onClick={() => onExport('entries')} data-testid="export-entries">
          Export all sessions CSV
        </button>
      </section>

      <section className="card space-y-2">
        <h2 className="section-title">Account</h2>
        <p className="text-sm text-muted">Signed in as {user?.email ?? user?.displayName}</p>
        <button type="button" className="btn-secondary w-full text-red-700! dark:text-red-400!" onClick={() => signOutUser()}>
          Sign out
        </button>
      </section>
    </div>
  )
}

