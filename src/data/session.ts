import { advanceWendler, formatLoad, isWendlerLift, strengthVolume, WEEK_LABEL, type Entry, type Settings } from '../domain'
import { addEntry, saveSettings, updateEntry, type EntryInput } from './repo'

type Write = (p: Promise<unknown>) => void

/** Whether a session did this week's 5/3/1 lift. */
function didLift(e: Pick<EntryInput, 'activityTypeId' | 'exercises'>, { wendler }: Settings): boolean {
  return !!wendler && e.activityTypeId === wendler.mainActivityId && !!e.exercises?.some((x) => isWendlerLift(x, wendler))
}

/** Move the 5/3/1 program on (next week, or a new cycle). Returns what comes next, for the confirmation. */
function advance(uid: string, settings: Settings, write: Write): string {
  if (!settings.wendler) return ''
  const next = advanceWendler(settings.wendler)
  write(saveSettings(uid, { ...settings, wendler: next }))
  return ` · next 5/3/1: ${WEEK_LABEL[next.week]}` + (next.week === 1 ? ` of a new cycle (1RM ${next.oneRepMax} kg)` : '')
}

/** Save a new session; the 5/3/1 program moves on if its lift was done. Returns the confirmation text. */
export function logNewSession(uid: string, input: EntryInput, settings: Settings, write: Write): string {
  write(addEntry(uid, input).done)
  if (didLift(input, settings)) return `${input.activityName} logged${advance(uid, settings, write)}`
  return `${input.activityName} logged · ${formatLoad(strengthVolume(input, settings), 'strength')}`
}

/** Save a continued session. The program moves on only if the 5/3/1 lift was added now, so never twice. */
export function updateSession(uid: string, saved: Entry, input: EntryInput, settings: Settings, write: Write): string {
  write(updateEntry(uid, saved.id, input))
  return `Session updated${!didLift(saved, settings) && didLift(input, settings) ? advance(uid, settings, write) : ''}`
}
