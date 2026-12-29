import { advanceWendler, formatLoad, isWendlerLift, strengthVolume, WEEK_LABEL, type Settings } from '../domain'
import { addEntry, saveSettings, type EntryInput } from './repo'

/**
 * Save a new session. If it did this week's 5/3/1 lift, the program also moves on
 * (next week, or a new cycle). Returns the confirmation text.
 */
export function logNewSession(uid: string, input: EntryInput, settings: Settings, write: (p: Promise<unknown>) => void): string {
  write(addEntry(uid, input).done)
  const program = settings.wendler
  if (program && input.activityTypeId === program.mainActivityId && input.exercises?.some((x) => isWendlerLift(x, program))) {
    const next = advanceWendler(program)
    write(saveSettings(uid, { ...settings, wendler: next }))
    return (
      `${input.activityName} logged · next 5/3/1: ${WEEK_LABEL[next.week]}` +
      (next.week === 1 ? ` of a new cycle (1RM ${next.oneRepMax} kg)` : '')
    )
  }
  return `${input.activityName} logged · ${formatLoad(strengthVolume(input, settings), 'strength')}`
}
