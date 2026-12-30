import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const PROJECT = 'demo-knee-tracker'
const FIRESTORE = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080'
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'

const pad = (n: number) => String(n).padStart(2, '0')
function localDate(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

async function resetEmulators() {
  await fetch(`http://${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  await fetch(`http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' })
}

/** Wait until the emulator has `n` documents in a collection group (i.e. local writes reached the server). */
async function waitForDocs(collectionId: string, n: number) {
  await expect
    .poll(async () => {
      const r = await fetch(`http://${FIRESTORE}/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`, {
        method: 'POST',
        headers: { Authorization: 'Bearer owner' },
        body: JSON.stringify({ structuredQuery: { from: [{ collectionId, allDescendants: true }] } }),
      })
      const rows = (await r.json()) as { document?: unknown }[]
      return rows.filter((x) => x.document).length
    })
    .toBe(n)
}

async function signIn(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in as emulator test user' }).click()
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible()
}

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click()

/** Fold out a settings group. */
const openGroup = (page: Page, title: string) => page.getByRole('heading', { name: title, exact: true }).click()
/** Fold out an exercise's options (order, reps/hold, body weight, remove). */
const openOptions = (page: Page, n: number) => page.getByRole('button', { name: `Exercise ${n} options` }).click()

test.beforeEach(async () => {
  await resetEmulators()
})

test('log pain and sessions, edit, review history & stats, change a threshold, export CSV', async ({ page }) => {
  const today = localDate(0)
  const yesterday = localDate(-1)
  const twoDaysAgo = localDate(-2)
  const threeDaysAgo = localDate(-3)

  await signIn(page)
  const status = page.getByTestId('status-card')
  await expect(status).toHaveAttribute('data-status', 'AMBER')

  // --- Daily pain on Today ---
  const dailyPain = page.getByTestId('daily-pain')
  await dailyPain.getByRole('radio', { name: 'Daily pain 3', exact: true }).click()
  await expect(dailyPain.getByRole('radio', { name: 'Daily pain 3', exact: true })).toHaveAttribute('aria-checked', 'true')
  await expect(status).toHaveAttribute('data-status', 'AMBER')
  await expect(status).toContainText('is in the amber zone')

  // --- Log a session ---
  await page.getByRole('button', { name: 'Cycling', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Log session', exact: true })).toBeVisible()
  await expect(page.getByRole('radiogroup', { name: /RPE/ })).toHaveCount(0)
  await page.getByRole('button', { name: '45', exact: true }).click()
  await page.getByLabel('Distance (km, optional)').fill('15')
  await expect(page.getByTestId('form-load')).toHaveText('45 knee-min')
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible()
  const todayList = page.getByTestId('entry-list')
  await expect(todayList.getByTestId('entry-row')).toHaveCount(1)
  await expect(todayList).toContainText('Cycling')
  await expect(todayList).toContainText('45 min · 15 km')

  // --- Edit it ---
  await todayList.getByTestId('entry-row').first().click()
  await expect(page.getByRole('heading', { name: 'Edit session', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '60', exact: true }).click()
  await page.getByRole('radio', { name: 'Pain during 2', exact: true }).click()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(todayList).toContainText('60 min · 15 km')
  await expect(todayList).toContainText('pain 2')

  // --- Repeat last session ---
  await page.getByTestId('repeat-last').click()
  await expect(page.getByTestId('form-load')).toHaveText('60 knee-min')
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(todayList.getByTestId('entry-row')).toHaveCount(2)

  // --- A past day's pain + a session yesterday (leaves a gap 2 days ago) ---
  await page.goto(`/day/${threeDaysAgo}`)
  await page.getByTestId('day-pain').getByRole('radio', { name: 'Daily pain 1', exact: true }).click()
  await expect(page.getByTestId('day-pain').getByRole('radio', { name: 'Daily pain 1', exact: true })).toHaveAttribute('aria-checked', 'true')
  await waitForDocs('days', 2)
  await page.goto(`/day/${yesterday}`)
  await page.getByRole('link', { name: 'Add session' }).click()
  await page.getByLabel('Activity', { exact: true }).selectOption({ label: 'Walking' })
  await page.getByRole('button', { name: '30', exact: true }).click()
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(page.getByTestId('entry-list')).toContainText('Walking')

  // Today now asks for yesterday's next-morning pain
  await nav(page, 'Today')
  const prompt = page.getByTestId('next-morning-prompt')
  await expect(prompt).toContainText('Walking')
  await prompt.getByRole('radio', { name: 'Next-morning pain 2', exact: true }).click()
  await expect(prompt).toBeHidden()

  // --- History ---
  await nav(page, 'History')
  const rows = page.getByTestId('history-row')
  await expect(rows).toHaveCount(4)
  const todayRow = page.locator(`[data-testid=history-row][data-date="${today}"]`)
  await expect(todayRow).toHaveAttribute('data-logged', 'true')
  await expect(todayRow.getByTestId('history-pain')).toHaveText('3')
  await expect(todayRow.getByTestId('history-load')).toHaveText('120 knee-min')
  const gapRow = page.locator(`[data-testid=history-row][data-date="${twoDaysAgo}"]`)
  await expect(gapRow).toHaveAttribute('data-logged', 'false')
  await expect(gapRow).toContainText('Not logged')

  // Tap a day to edit, then delete a session from history
  await todayRow.click()
  await expect(page.getByTestId('entry-row')).toHaveCount(2)
  await page.getByTestId('entry-row').nth(1).click()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Delete session' }).click()
  await expect(page.getByTestId('entry-row')).toHaveCount(1)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(todayRow.getByTestId('history-load')).toHaveText('60 knee-min')

  // --- Statistics ---
  await nav(page, 'Stats')
  await expect(page.getByTestId('load-pain-chart')).toBeVisible()
  await expect(page.getByTestId('load-pain-chart').locator('.recharts-bar-rectangle').first()).toBeVisible()
  const weekly = page.getByTestId('weekly-table')
  await expect(weekly).toBeVisible()
  // Newest week first; yesterday's 30 min walk (× 0.5 knee factor = 15) is in the same ISO week unless today is Monday.
  const isMonday = new Date().getDay() === 1
  await expect(weekly.getByTestId('week-cardio').first()).toHaveText(isMonday ? '60' : '75')
  await expect(weekly.getByTestId('week-strength').first()).toHaveText('0')
  await expect(page.getByTestId('acwr-pending')).toContainText('Shows up in 24 days')
  await expect(page.getByTestId('tolerance-summary')).toBeVisible()
  await expect(page.getByTestId('breakdown-cardio')).toBeVisible()
  await expect(page.getByTestId('streak-longest')).toHaveText('1')
  await expect(page.getByTestId('timeline')).toContainText('AMBER')

  // --- Change a threshold and see the status change ---
  await nav(page, 'Settings')
  await openGroup(page, 'Pain and load limits')
  await page.getByTestId('setting-painThreshold').fill('2')
  await page.getByTestId('save-settings').click()
  await expect(page.getByText('Settings saved')).toBeVisible()
  await nav(page, 'Today')
  await expect(status).toHaveAttribute('data-status', 'RED')
  await expect(page.getByTestId('status-headline')).toHaveText('Reduce load')
  await expect(status).toContainText('above your pain threshold of 2')
  await expect(page.getByTestId('status-target')).toContainText('knee-min')

  // --- CSV export ---
  await nav(page, 'Settings')
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('export-daily').click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe(`kilo-daily-${today}.csv`)
  const csv = readFileSync((await download.path())!, 'utf8').trim().split(/\r?\n/)
  expect(csv[0]).toMatch(/^date,logged,daily_pain/)
  expect(csv).toHaveLength(1 + 4)
  expect(csv[1]).toMatch(new RegExp(`^${threeDaysAgo},yes,1,daily,0,`))
  expect(csv[2]).toMatch(new RegExp(`^${twoDaysAgo},no,0,not_logged,0,0,0,0,0,0,`))
  expect(csv[3]).toMatch(new RegExp(`^${yesterday},yes,0,not_logged,0,0,30,15,0,1,Walking,`))
  expect(csv[4]).toMatch(new RegExp(`^${today},yes,3,daily,0,0,60,60,15,1,Cycling,2,`))
})

test('strength session with an isometric hold, validation and dark mode', async ({ page }) => {
  await signIn(page)
  await page.getByRole('button', { name: 'Knee rehab / strength', exact: true }).click()
  // No duration and no RPE for strength: load comes from the exercises
  await expect(page.locator('#duration')).toHaveCount(0)
  await expect(page.getByTestId('exercise-row')).toHaveCount(1)

  // Validation: a strength session needs an exercise
  await page.getByRole('button', { name: 'Remove exercise 1', exact: true }).click()
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(page.getByRole('alert')).toContainText('Add at least one exercise')

  // Isometric leg extension: 4 × 45 s @ 20 kg → 4 × (45 / 3) × 20 = 1,200 kg
  await page.getByRole('button', { name: 'Add exercise' }).click()
  await page.getByLabel('Exercise 1 name').fill('Iso leg extension')
  await page.getByRole('radiogroup', { name: 'Exercise 1 type' }).getByRole('radio', { name: 'Hold (seconds)' }).click()
  await expect(page.getByTestId('exercise-row').first().getByTestId('set-row')).toHaveCount(3)
  for (const n of [1, 2, 3]) {
    await page.getByLabel(`Exercise 1 set ${n} seconds`).fill('45')
    await page.getByLabel(`Exercise 1 set ${n} kg`).fill('20')
  }
  // "Add set" copies the last set
  await page.getByRole('button', { name: 'Add set to exercise 1' }).click()
  await expect(page.getByLabel('Exercise 1 set 4 seconds')).toHaveValue('45')
  await expect(page.getByLabel('Exercise 1 set 4 kg')).toHaveValue('20')
  await expect(page.getByTestId('form-load')).toHaveText('1,200 kg')

  // Romanian deadlift with a different weight and reps per set: 10@60 + 8@65 + 6@70 = 1,540 kg
  await page.getByRole('button', { name: 'Add exercise' }).click()
  await page.getByLabel('Exercise 2 name').fill('Romanian deadlift')
  for (const [n, reps, kg] of [[1, '10', '60'], [2, '8', '65'], [3, '6', '70']] as const) {
    await page.getByLabel(`Exercise 2 set ${n} reps`).fill(reps)
    await page.getByLabel(`Exercise 2 set ${n} kg`).fill(kg)
  }
  await expect(page.getByTestId('form-load')).toHaveText('2,740 kg')

  // Move the last-added exercise to the top
  await page.getByRole('button', { name: 'Move exercise 2 to top' }).click()
  await expect(page.getByLabel('Exercise 1 name')).toHaveValue('Romanian deadlift')
  await expect(page.getByLabel('Exercise 1 set 2 kg')).toHaveValue('65')
  await expect(page.getByLabel('Exercise 2 name')).toHaveValue('Iso leg extension')
  await expect(page.getByRole('button', { name: 'Move exercise 1 to top' })).toBeDisabled()
  await page.getByRole('button', { name: 'Save session' }).click()

  const list = page.getByTestId('entry-list')
  await expect(list).toContainText('Romanian deadlift 10 @ 60 kg, 8 @ 65 kg, 6 @ 70 kg, Iso leg extension 4×45 s @ 20 kg')
  await expect(list).toContainText('2,740')

  // Editing keeps every set, the order and the hold
  await list.getByTestId('entry-row').first().click()
  await expect(page.getByLabel('Exercise 1 name')).toHaveValue('Romanian deadlift')
  await expect(page.getByLabel('Exercise 1 set 3 reps')).toHaveValue('6')
  await expect(page.getByLabel('Exercise 1 set 3 kg')).toHaveValue('70')
  await expect(page.getByLabel('Exercise 2 set 4 seconds')).toHaveValue('45')
  // Move it back down and remove a set
  await openOptions(page, 1)
  await page.getByRole('button', { name: 'Move exercise 1 down' }).click()
  await expect(page.getByLabel('Exercise 1 name')).toHaveValue('Iso leg extension')
  await page.getByRole('button', { name: 'Remove exercise 1 set 4' }).click()
  await expect(page.getByTestId('form-load')).toHaveText('2,440 kg')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(list).toContainText('Iso leg extension 3×45 s @ 20 kg, Romanian deadlift')

  await nav(page, 'Settings')
  await page.getByRole('radio', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await waitForDocs('entries', 1)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('kitesurfing is built in and weighted by its knee-load factor', async ({ page }) => {
  await signIn(page)
  // Built-in activity, no setup needed
  await page.getByRole('button', { name: 'Kitesurfing', exact: true }).click()
  // The form opens at the top although the button is far down Today
  await expect(page.getByRole('heading', { name: 'Log session', exact: true })).toBeInViewport()
  await page.locator('#duration').fill('210')
  await expect(page.getByTestId('form-load')).toHaveText('420 knee-min')
  await expect(page.getByTestId('form-load-detail')).toHaveText('210 min × 2 knee-load factor')
  await page.getByRole('button', { name: 'Save session' }).click()
  const list = page.getByTestId('entry-list')
  await expect(list).toContainText('Kitesurfing')
  await expect(list).toContainText('210 min')
  await expect(list).toContainText('420')

  // Changing the factor in Settings re-weights the existing session
  await nav(page, 'Settings')
  await openGroup(page, 'Activities')
  const factor = page.getByLabel('Kitesurfing knee-load factor')
  await expect(factor).toHaveValue('2')
  await expect(page.getByLabel('Walking knee-load factor')).toHaveValue('0.5')
  await factor.fill('9')
  await page.getByTestId('save-settings').click()
  await expect(page.getByRole('alert')).toContainText('Knee-load factor for Kitesurfing must be 0–5')
  await factor.fill('2.5')
  await page.getByTestId('save-settings').click()
  await expect(page.getByText('Settings saved')).toBeVisible()
  await nav(page, 'Today')
  await expect(list).toContainText('525')

  // Rowing machine is built in too: 5 min × 1.2 = 6 knee-min, distance recorded
  await page.getByRole('button', { name: 'Rowing machine', exact: true }).click()
  await page.locator('#duration').fill('5')
  await page.getByLabel('Distance (km, optional)').fill('1.243')
  await expect(page.getByTestId('form-load')).toHaveText('6 knee-min')
  await expect(page.getByTestId('form-load-detail')).toHaveText('5 min × 1.2 knee-load factor')
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(list).toContainText('Rowing machine')
  await expect(list).toContainText('5 min · 1.243 km')
})

test('bodyweight exercises count body weight, for past sessions too', async ({ page }) => {
  await signIn(page)
  // Log Bulgarian split squats with no extra weight: 0 kg load for now
  await page.getByRole('button', { name: 'Knee rehab / strength', exact: true }).click()
  await page.getByLabel('Exercise 1 name').fill('Bulgarian split squat')
  await expect(page.getByTestId('form-load')).toHaveText('0 kg')
  await page.getByRole('button', { name: 'Save session' }).click()
  const list = page.getByTestId('entry-list')
  await expect(list).toContainText('Bulgarian split squat 3×10')

  // Set body weight
  await nav(page, 'Settings')
  await openGroup(page, 'Body weight')
  await page.getByTestId('setting-bodyweight').fill('80')
  await page.getByTestId('save-settings').click()
  await expect(page.getByText('Settings saved')).toBeVisible()

  // Mark the exercise as bodyweight from the form: the saved session is re-weighted
  await nav(page, 'Today')
  await list.getByTestId('entry-row').first().click()
  await openOptions(page, 1)
  await page.getByLabel('Exercise 1 uses body weight').check()
  await expect(page.getByText('80 kg is added to each set')).toBeVisible()
  await expect(page.getByTestId('form-load')).toHaveText('2,400 kg')
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(list).toContainText('Bulgarian split squat 3×10 @ BW')
  await expect(list).toContainText('2,400')

  // It shows up in Settings and also matches a plural spelling in a new session
  await nav(page, 'Settings')
  await expect(page.getByTestId('bodyweight-exercises')).toContainText('Bulgarian split squat')
  await nav(page, 'Today')
  await page.getByRole('button', { name: 'Knee rehab / strength', exact: true }).click()
  await page.getByLabel('Exercise 1 name').fill('bulgarian split squats')
  await page.getByLabel('Exercise 1 set 1 kg').fill('10')
  await openOptions(page, 1)
  await expect(page.getByLabel('Exercise 1 uses body weight')).toBeChecked()
  await expect(page.getByTestId('form-load')).toHaveText('2,500 kg') // 10×90 + 10×80 + 10×80
})

test('5/3/1 push days: prefilled program, AMRAP, auto-advance, BBB and exercise progress', async ({ page }) => {
  await signIn(page)
  const list = page.getByTestId('entry-list')
  const kgs = async (exercise: number, n: number) => {
    const out: string[] = []
    for (let j = 1; j <= n; j++) out.push(await page.getByLabel(`Exercise ${exercise} set ${j} kg`).inputValue())
    return out
  }

  // Push 1: bench 5/3/1 week 2 (3s) at 1RM 135 → TM 121.5, plus the accessories from the notes
  await page.getByRole('button', { name: 'Push A – 5/3/1 bench & quads', exact: true }).click()
  const banner = page.getByTestId('wendler-banner')
  await expect(banner).toContainText('3s week')
  await expect(banner).toContainText('Training max 121.5 kg')
  await expect(page.getByTestId('exercise-row')).toHaveCount(8)
  await expect(page.getByLabel('Exercise 1 name')).toHaveValue('Bench press (5/3/1)')
  await expect(page.getByLabel('Exercise 2 name')).toHaveValue('Bulgarian split squat')
  await expect(page.getByLabel('Exercise 4 name')).toHaveValue('Iso leg extension')
  await expect(page.getByLabel('Exercise 4 set 1 seconds')).toHaveValue('45')
  expect(await kgs(1, 4)).toEqual(['85', '97.5', '110', '97.5'])
  await expect(page.getByLabel('Exercise 1 set 3 reps')).toHaveValue('3')
  await expect(page.getByLabel('Exercise 3 name')).toHaveValue('Seated DB shoulder press')
  expect(await kgs(3, 3)).toEqual(['26', '26', '26'])
  await expect(page.getByLabel('Exercise 5 name')).toHaveValue('Partial rep dips')
  await openOptions(page, 5)
  await expect(page.getByLabel('Exercise 5 uses body weight')).toBeChecked()
  await expect(page.getByLabel('Exercise 7 name')).toHaveValue('Overhead triceps extension')
  await expect(page.getByTestId('exercise-target').nth(2)).toHaveText('Target: 3 × 6–10 · 1–2 reps in reserve')
  // Leg exercises count as knee load on a push day
  await expect(page.getByTestId('exercise-row').nth(1).getByTestId('exercise-knee')).toHaveText('Counts as knee load × 1')
  await expect(page.getByTestId('exercise-row').first().getByTestId('exercise-knee')).toHaveCount(0)

  // AMRAP: 7 reps at 110 kg → estimated 1RM
  await page.getByLabel('Exercise 1 set 3 reps').fill('7')
  await expect(page.getByTestId('wendler-e1rm')).toHaveText('Estimated 1RM from 110 kg × 7: 135.7 kg')
  // bench 1,610, shoulder press 468, iso leg extension 4 × 15 × 20 = 1,200, lat raise 3 × 7 × 12 = 252,
  // overhead extension 1,296 (split squats and dips: body weight not set)
  await expect(page.getByTestId('form-load')).toHaveText('4,826 kg')
  await expect(page.getByTestId('form-load-detail')).toHaveText('Knee load 1,200 kg') // only the leg extension
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(page.getByText('next 5/3/1: 5/3/1 week')).toBeVisible()
  await expect(list).toContainText('Bench press (5/3/1) 3 @ 85 kg, 3 @ 97.5 kg, 7 @ 110 kg, 3 @ 97.5 kg')
  // The programme moves on to the next day
  await expect(page.getByTestId('next-workout')).toContainText('Pull A')

  // The next Push 1 is the 5/3/1 week, accessories from the last session
  await page.getByRole('button', { name: 'Push A – 5/3/1 bench & quads', exact: true }).click()
  await expect(banner).toContainText('5/3/1 week')
  expect(await kgs(1, 4)).toEqual(['90', '102.5', '115', '102.5'])
  await expect(page.getByLabel('Exercise 1 set 3 reps')).toHaveValue('1')
  await page.getByRole('button', { name: 'Back' }).click()

  // Push 2: Boring But Big 5 × 10 at 55% of TM = 67.5 kg
  await page.getByRole('button', { name: 'Push B – BBB bench & quads', exact: true }).click()
  await expect(banner).toContainText('Boring But Big')
  await expect(page.getByLabel('Exercise 1 name')).toHaveValue('Bench press (BBB)')
  expect(await kgs(1, 5)).toEqual(['67.5', '67.5', '67.5', '67.5', '67.5'])
  await expect(page.getByLabel('Exercise 2 name')).toHaveValue('Iso leg extension')
  await expect(page.getByLabel('Exercise 3 name')).toHaveValue('Leg press')
  await expect(page.getByLabel('Exercise 4 name')).toHaveValue('Low incline DB press')
  await expect(page.getByLabel('Exercise 8 name')).toHaveValue('Standing calf raise')
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(list.getByTestId('entry-row')).toHaveCount(2)

  // Settings shows the program at week 3, with a preview
  await nav(page, 'Settings')
  await expect(page.getByTestId('wendler-week')).toHaveValue('3')
  await expect(page.getByTestId('wendler-preview')).toContainText('90 × 5, 102.5 × 3, 115 × 1+, 102.5 × 3')

  // Exercises: both bench variants are one exercise; best set is the AMRAP set
  await nav(page, 'Exercises')
  await page.getByTestId('exercise-picker').selectOption({ label: 'Bench press (BBB) (2 sessions)' })
  await expect(page.getByTestId('exercise-best')).toHaveText('110 kg × 7')

  // Stats: everything is training volume; only the leg work is knee load
  await nav(page, 'Stats')
  await expect(page.getByTestId('breakdown-volume')).toBeVisible()
  // Push B: BBB 3,375 + iso leg extension 1,200 + low incline 576 + pec fly 1,800 + lat raise 288 + pushdown 1,620 = 8,859 (leg press, calves: no weight yet)
  await expect(page.getByTestId('week-volume').first()).toHaveText('13,685')
  await expect(page.getByTestId('week-strength').first()).toHaveText('2,400') // knee load: the leg extension on both push days
})

test('pull days A and B: programme templates, targets and quick-dial order', async ({ page }) => {
  await signIn(page)
  // Quick dial on Today: the programme days in training order
  const dial = page.getByRole('button', { name: /^(Push|Pull) [AB] – / })
  await expect(dial).toHaveText([/Push A/, /Pull A/, /Push B/, /Pull B/])

  // Pull A: weighted pull-ups (vertical), wide row, rear delts, incline curls, knee raises
  await page.getByRole('button', { name: 'Pull A – pull-ups & RDL', exact: true }).click()
  await expect(page.getByTestId('exercise-row')).toHaveCount(8)
  await expect(page.getByLabel('Exercise 1 name')).toHaveValue('Pull-ups')
  await openOptions(page, 1)
  await expect(page.getByLabel('Exercise 1 uses body weight')).toBeChecked()
  await expect(page.getByTestId('exercise-row').first().getByTestId('set-row')).toHaveCount(4)
  await expect(page.getByLabel('Exercise 1 set 4 kg')).toHaveValue('20')
  await expect(page.getByTestId('exercise-target').first()).toContainText('3 × 5–8 weighted')
  await expect(page.getByLabel('Exercise 2 name')).toHaveValue('Romanian deadlift')
  await expect(page.getByTestId('exercise-row').nth(1).getByTestId('exercise-knee')).toHaveText('Counts as knee load × 0.3')
  await expect(page.getByLabel('Exercise 3 name')).toHaveValue('Wide grip row')
  await expect(page.getByLabel('Exercise 4 name')).toHaveValue('Seated leg curl')
  await expect(page.getByTestId('exercise-row').nth(3).getByTestId('exercise-knee')).toHaveText('Counts as knee load × 0.5')
  await expect(page.getByLabel('Exercise 5 name')).toHaveValue('Reverse fly')
  await expect(page.getByLabel('Exercise 6 name')).toHaveValue('Incline bicep curl')
  await expect(page.getByLabel('Exercise 8 name')).toHaveValue('Bicep machine (seat 5)')
  // pull-ups 3 × 6 × 20 = 360 (body weight not set) + row 2,160 + curls 17.5 × 24 = 420 + machine curl 2 × 12 × 36 = 864
  await expect(page.getByTestId('form-load')).toHaveText('3,804 kg')
  await page.getByLabel('Exercise 1 set 2 kg').fill('22.5')
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(page.getByTestId('entry-list')).toContainText('Pull-ups 12, 6 @ 22.5 kg, 6 @ 20 kg, 6 @ 20 kg')

  // Pull B: rows; its pull-ups stay body weight (not Pull A's weighted sets)
  await page.getByRole('button', { name: 'Pull B – rows & glutes', exact: true }).click()
  await expect(page.getByLabel('Exercise 1 name')).toHaveValue('Single-arm lat row')
  await expect(page.getByTestId('exercise-row').first().getByTestId('set-row')).toHaveCount(4)
  await expect(page.getByLabel('Exercise 2 name')).toHaveValue('Hip thrust')
  await expect(page.getByLabel('Exercise 3 name')).toHaveValue('Pull-ups')
  await expect(page.getByLabel('Exercise 3 set 1 kg')).toHaveValue('0')
  await expect(page.getByLabel('Exercise 3 set 1 reps')).toHaveValue('10')
  await expect(page.getByLabel('Exercise 6 name')).toHaveValue('Bicep machine (seat 5)')
  // single-arm row 4 × 10 × 68 = 2,720 + machine curl 3 × 8 × 36 = 864
  await expect(page.getByTestId('form-load')).toHaveText('3,584 kg')
  await page.getByRole('button', { name: 'Save session' }).click()
  await expect(page.getByTestId('entry-list').getByTestId('entry-row')).toHaveCount(2)

  // The next Pull A starts from what was done last time
  await page.getByRole('button', { name: 'Pull A – pull-ups & RDL', exact: true }).click()
  await expect(page.getByLabel('Exercise 1 set 2 kg')).toHaveValue('22.5')
  await page.getByRole('button', { name: 'Back' }).click()

  // Knee factors can be overridden per exercise in Settings
  await nav(page, 'Settings')
  const knee = page.getByTestId('knee-exercise-settings')
  await openGroup(page, 'Knee load per exercise')
  await expect(knee).toContainText('auto × 0.3 (hip hinge / thrust)')
  await page.getByLabel('Romanian deadlift knee-load factor').fill('0.5')
  await page.getByTestId('save-settings').click()
  await expect(page.getByText('Settings saved')).toBeVisible()
  await nav(page, 'Today')
  await page.getByRole('button', { name: 'Pull A – pull-ups & RDL', exact: true }).click()
  await expect(page.getByTestId('exercise-row').nth(1).getByTestId('exercise-knee')).toHaveText('Counts as knee load × 0.5')
})

test('live workout: tick sets off, leave and come back, save once at the end', async ({ page }) => {
  await signIn(page)
  const list = page.getByTestId('entry-list')
  // One tap from Today
  await page.getByRole('button', { name: 'Start Push A', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Push A', exact: true })).toBeVisible()
  await expect(page.getByTestId('live-exercise')).toHaveCount(8)

  // Only the exercise you're on is open. Finishing it opens the next one.
  await expect(page.getByTestId('live-set')).toHaveCount(4)
  await page.getByLabel('Bench press (5/3/1) set 3 reps').fill('6')
  for (const n of [1, 2, 3, 4]) await page.getByRole('button', { name: `Bench press (5/3/1) set ${n} done` }).click()
  await expect(page.getByRole('button', { name: 'Finish (4/25)' })).toBeVisible()
  await expect(page.getByTestId('rest-timer')).toHaveText(/^0:\d\d$/)

  // A new weight is typed once and carries over to the remaining sets
  await page.getByLabel('Bulgarian split squat set 1 kg').fill('10')
  await page.getByRole('button', { name: 'Bulgarian split squat set 1 done' }).click()
  await expect(page.getByLabel('Bulgarian split squat set 3 kg')).toHaveValue('10')

  // Nothing is saved yet, and the workout survives leaving the page and reloading the app
  await nav(page, 'Today')
  await expect(list).toHaveCount(0)
  await page.reload()
  const bar = page.getByTestId('workout-bar')
  await expect(bar).toContainText('5/25 sets')
  await nav(page, 'History')
  await bar.click()
  await expect(page.getByLabel('Bulgarian split squat set 2 kg')).toHaveValue('10')

  // Finish: only the ticked sets, and the 5/3/1 program moves on
  await page.getByRole('button', { name: 'Finish (5/25)' }).click()
  await page.getByRole('radio', { name: 'Pain during 1', exact: true }).click()
  await page.getByRole('button', { name: 'Save the 5 ticked sets' }).click()
  await expect(page.getByText('next 5/3/1: 5/3/1 week')).toBeVisible()
  await expect(list.getByTestId('entry-row')).toHaveCount(1)
  await expect(list).toContainText('3 @ 85 kg, 3 @ 97.5 kg, 6 @ 110 kg, 3 @ 97.5 kg, Bulgarian split squat 1×10 @ 10 kg')
  await expect(list).not.toContainText('Lat raise')
  await expect(list).toContainText('pain 1')
  await expect(bar).toHaveCount(0)
})

test('live workout: save part of it, continue with the rest of the plan, and discard', async ({ page }) => {
  await signIn(page)
  const list = page.getByTestId('entry-list')
  await page.getByRole('button', { name: 'Start Push A', exact: true }).click()
  for (const n of [1, 2, 3, 4]) await page.getByRole('button', { name: `Bench press (5/3/1) set ${n} done` }).click()
  await page.getByRole('button', { name: 'Bulgarian split squat set 1 done' }).click()
  await page.getByRole('button', { name: 'Finish (5/25)' }).click()
  await page.getByRole('button', { name: 'Save the 5 ticked sets' }).click()
  await expect(page.getByText('next 5/3/1: 5/3/1 week')).toBeVisible()

  // Continue: the saved sets are ticked and the rest of the plan is back
  const resume = async () => {
    await list.getByTestId('entry-row').click()
    await page.getByRole('button', { name: 'Continue workout' }).click()
  }
  await resume()
  await expect(page.getByTestId('live-exercise')).toHaveCount(8)
  await expect(page.getByRole('button', { name: 'Finish (5/25)' })).toBeVisible()
  await page.getByRole('button', { name: 'Bulgarian split squat set 2 done' }).click()
  await page.getByRole('button', { name: 'Finish (6/25)' }).click()
  await page.getByRole('button', { name: 'Save the 6 ticked sets' }).click()

  // Updated in place, not logged twice, and 5/3/1 moved on only once
  await expect(list.getByTestId('entry-row')).toHaveCount(1)
  await expect(list).toContainText('3 @ 97.5 kg, Bulgarian split squat 2×10')
  await nav(page, 'Settings')
  await expect(page.getByTestId('wendler-week')).toHaveValue('3')
  await nav(page, 'Today')

  // Discarding keeps the saved session
  await resume()
  await page.getByRole('button', { name: 'Bulgarian split squat set 3 done' }).click()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(list).toContainText('Bulgarian split squat 2×10')
  await expect(page.getByTestId('workout-bar')).toHaveCount(0)
})
