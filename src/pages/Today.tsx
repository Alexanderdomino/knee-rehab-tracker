import { Link, useNavigate } from 'react-router'
import { addDays, diffDays, formatLong, pointAt, type ActivityType } from '../domain'
import { latestEntry } from '../lib/entries'
import { newWorkout, nextProgramDay, programDays, splitName } from '../lib/program'
import { clearDayPain, setDayPain, setNextMorningPain } from '../data/repo'
import { EntryList } from '../components/EntryList'
import { Icon } from '../components/Icon'
import { PainScale } from '../components/PainScale'
import { StatusCard } from '../components/StatusCard'
import { WeekStrip } from '../components/WeekStrip'
import { useData } from '../state/data'
import { useWrite } from '../state/toast'
import { useWorkout } from '../state/workout'

export function Today() {
  const { uid, today, days, entries, settings, series, guidance, loading } = useData()
  const { workout } = useWorkout()
  const navigate = useNavigate()
  const write = useWrite()
  const todayPain = days.find((d) => d.date === today)?.pain ?? null
  const todays = pointAt(series, today)?.entries ?? []
  const yesterday = addDays(today, -1)
  const missingNextMorning = entries.filter((e) => e.date === yesterday && e.painNextMorning == null)
  const last = latestEntry(entries)
  const program = programDays(settings.activityTypes)
  const next = nextProgramDay(settings.activityTypes, entries)
  const others = settings.activityTypes.filter((t) => !program.includes(t))

  if (loading) return <p className="py-10 text-center text-muted">Loading…</p>

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-muted">{formatLong(today)}</p>
        <h1 className="text-4xl font-bold">Today</h1>
        <div className="mt-4">
          <WeekStrip />
        </div>
      </header>

      {missingNextMorning.length > 0 && (
        <section className="card" data-testid="next-morning-prompt">
          <h2 className="text-lg font-semibold">How does your knee feel this morning?</h2>
          <p className="mb-3 text-sm text-muted">After yesterday’s {missingNextMorning.map((e) => splitName(e.activityName).title).join(' and ')}</p>
          <PainScale
            value={null}
            settings={settings}
            label="Next-morning pain"
            size="md"
            onChange={(v) => {
              if (v === null) return
              for (const e of missingNextMorning) write(setNextMorningPain(uid, e.id, v))
            }}
          />
        </section>
      )}

      {next && !workout && <NextWorkout type={next} trainedToday={todays.some((e) => program.some((t) => t.id === e.activityTypeId))} />}

      {todays.length > 0 && (
        <section>
          <h2 className="group-title">Done today</h2>
          <div className="card py-1!">
            <EntryList entries={todays} />
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="group-title">Knee</h2>
        <div className="card">
          <div className="mb-3 flex items-baseline justify-between">
            <h3 className="font-semibold">Pain today</h3>
            <span className="text-sm text-muted">{todayPain === null ? 'Not logged' : 'Tap again to clear'}</span>
          </div>
          <PainScale
            value={todayPain}
            settings={settings}
            label="Daily pain"
            size="md"
            allowClear
            testId="daily-pain"
            onChange={(v) => write(v === null ? clearDayPain(uid, today) : setDayPain(uid, today, v))}
          />
        </div>
        <StatusCard guidance={guidance} />
      </section>

      <section>
        <h2 className="group-title">Log a session</h2>
        <div className="card divide-y divide-line py-0!">
          {program.map((t) => (
            <ActivityRow key={t.id} type={t} />
          ))}
          {last && (
            <button
              type="button"
              className="flex min-h-14 w-full items-center gap-3 text-left"
              onClick={() => navigate('/entry/new?repeat=1')}
              data-testid="repeat-last"
            >
              <Icon name="repeat" className="shrink-0 text-accent" />
              <span className="flex-1 leading-tight">
                <span className="block font-medium">Repeat last session</span>
                <span className="block text-sm text-muted">{splitName(last.activityName).title}</span>
              </span>
              <Icon name="chevron" width={18} height={18} className="text-faint" />
            </button>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {others.map((t) => (
            <button
              key={t.id}
              type="button"
              className="flex min-h-14 items-center gap-2.5 rounded-2xl bg-surface px-4 text-left leading-tight font-medium transition active:scale-[0.98]"
              onClick={() => navigate(`/entry/new?type=${encodeURIComponent(t.id)}`)}
            >
              <Icon name={t.kind === 'strength' ? 'dumbbell' : 'pulse'} width={20} height={20} className="shrink-0 text-accent" />
              {t.name}
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

/** The programme's next day, one tap from training. */
function NextWorkout({ type, trainedToday }: { type: ActivityType; trainedToday: boolean }) {
  const { entries, settings, today } = useData()
  const { start } = useWorkout()
  const navigate = useNavigate()
  const { title, detail } = splitName(type.name)
  const last = latestEntry(entries, type.id)
  const ago = last ? diffDays(last.date, today) : null
  const when = ago === null ? null : ago <= 0 ? 'last done today' : ago === 1 ? 'last done yesterday' : `last done ${ago} days ago`
  return (
    <section className="card p-5!" data-testid="next-workout">
      <Link to={`/entry/new?type=${encodeURIComponent(type.id)}`} className="flex items-center gap-3" aria-label={`See the plan for ${title}`}>
        <span className="flex-1">
          <span className="block text-sm font-medium text-accent">{trainedToday ? 'Next time' : 'Up next'}</span>
          <span className="block text-3xl font-bold tracking-tight">{title}</span>
          {detail && <span className="block text-muted first-letter:uppercase">{detail}</span>}
          <span className="mt-1 block text-sm text-muted">
            {type.template?.length} exercises{when && ` · ${when}`}
          </span>
        </span>
        <Icon name="chevron" className="shrink-0 text-faint" />
      </Link>
      <button
        type="button"
        className={`${trainedToday ? 'btn-secondary' : 'btn-primary'} mt-4 w-full text-lg`}
        onClick={() => {
          start(newWorkout(type, entries, settings, today, Date.now()))
          navigate('/workout')
        }}
      >
        Start {title}
      </button>
    </section>
  )
}

function ActivityRow({ type }: { type: ActivityType }) {
  const navigate = useNavigate()
  const { title, detail } = splitName(type.name)
  return (
    <button
      type="button"
      aria-label={type.name}
      className="flex min-h-14 w-full items-center gap-3 text-left"
      onClick={() => navigate(`/entry/new?type=${encodeURIComponent(type.id)}`)}
    >
      <Icon name="dumbbell" className="shrink-0 text-accent" />
      <span className="flex-1 leading-tight">
        <span className="block font-medium">{title}</span>
        {detail && <span className="block text-sm text-muted first-letter:uppercase">{detail}</span>}
      </span>
      <Icon name="chevron" width={18} height={18} className="text-faint" />
    </button>
  )
}
