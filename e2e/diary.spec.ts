import { expect, test, type Page } from '@playwright/test'

const SHOTS = process.env.SHOTS
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

const said = 'Nag beach kami ng barkada ngayon. Ang saya ng sunset at ang sarap ng kape.'
const picture = { title: 'Sunset kasama ang barkada', sky: 'sunset', weather: 'clear', place: 'sea', things: ['friends', 'cup', 'boat'], mood: 'happy' }

/** Stands in for Groq, so the tests need no real key and no internet. */
async function fakeGroq(page: Page) {
  const words = said.split(' ').map((word, i) => ({ word, start: i * 0.15, end: i * 0.15 + 0.1 }))
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
  await page.route('https://api.groq.com/**', async (route) => {
    const url = route.request().url()
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (route.request().headers().authorization !== 'Bearer gsk_good_key_1234') return route.fulfill({ status: 401, headers, json: {} })
    if (url.endsWith('/models')) return route.fulfill({ headers, json: { data: [] } })
    if (url.endsWith('/transcriptions')) return route.fulfill({ headers, json: { text: said, duration: 3, words } })
    return route.fulfill({ headers, json: { choices: [{ message: { content: JSON.stringify(picture) } }] } })
  })
}

/** Nothing opens before signing in, so every test starts by making an account. */
async function enter(page: Page, email = `${crypto.randomUUID()}@example.com`) {
  await page.goto('/#/settings/create')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create an account')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('New password').fill('first password')
  await page.getByLabel('Setup code').fill('test-code-only-here')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.locator('nav')).toBeVisible({ timeout: 20_000 })
  return email
}

const problems: string[] = []
let email = ''
test.beforeEach(async ({ page }) => {
  // Each test counts as its own visitor, so the limit on sign-in tries is not shared.
  await page.setExtraHTTPHeaders({ 'x-real-ip': crypto.randomUUID() })
  problems.length = 0
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (m) => m.type() === 'error' && /Content Security|Trusted/i.test(m.text()) && problems.push(m.text()))
  email = await enter(page)
})
test.afterEach(() => expect(problems).toEqual([]))

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

async function addKey(page: Page) {
  await page.goto('/#/settings/groqKey')
  await page.getByLabel('Groq key').fill('gsk_good_key_1234')
  await page.getByRole('button', { name: 'Check and save' }).click()
  await expect(page.getByText('Key saved, ends in 1234')).toBeVisible()
}

async function record(page: Page, ms = 3000) {
  await page.getByRole('button', { name: 'Talk about today' }).click()
  await expect(page.getByRole('heading', { name: 'Listening' })).toBeVisible()
  await expect(page.getByRole('timer')).toHaveText(`0:0${ms / 1000}`, { timeout: ms + 3000 })
}

async function write(page: Page, text: string) {
  await page.getByRole('button', { name: /^Write/ }).click()
  await page.getByLabel('What happened?').fill(text)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
}

test('talk, see the words and picture, play it, find it, delete it', async ({ page }) => {
  await fakeGroq(page)
  await addKey(page)
  await shot(page, 'settings')
  await page.getByRole('link', { name: 'Today', exact: true }).click()
  await expect(page.getByText('How was your day?')).toBeVisible()
  await shot(page, 'empty')
  await record(page)
  await shot(page, 'recording')
  await page.getByRole('button', { name: 'Stop and save' }).click()
  await expect(page.getByRole('heading', { name: picture.title })).toBeVisible()
  await expect(page.locator('.words')).toHaveText(said)
  await expect(page.getByRole('img', { name: 'Doodle: with friends. Mood: happy.' })).toBeVisible()
  await noSidewaysScroll(page)
  await shot(page, 'today')

  await page.getByRole('button', { name: 'Play' }).click()
  await expect(page.locator('.words .now')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible({ timeout: 8000 })

  await page.getByRole('button', { name: 'Favorite' }).click()
  await page.getByRole('link', { name: 'Calendar' }).click()
  await expect(page.getByText('1 day with a story')).toBeVisible()
  await noSidewaysScroll(page)
  await shot(page, 'month')

  await page.getByRole('link', { name: 'Find' }).click()
  await page.getByLabel('A word, a name or a feeling').fill('KAPE')
  await expect(page.getByText(picture.title)).toBeVisible()
  await page.getByLabel('A word, a name or a feeling').fill('elephant')
  await expect(page.getByText('Nothing found for “elephant”')).toBeVisible()
  await page.getByLabel('A word, a name or a feeling').fill('')
  await page.getByRole('checkbox', { name: 'Favorites only' }).check()
  await page.getByText(picture.title).click()

  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete entry' }).click()
  await expect(page.getByText('Nothing saved for this day yet.')).toBeVisible()
})

test('without a key the recording is safe, and a key added later finishes it', async ({ page }) => {
  await fakeGroq(page)
  await page.goto('/')
  await record(page, 2000)
  await page.getByRole('button', { name: 'Stop and save' }).click()
  await expect(page.getByText('Add a free key in Settings')).toBeVisible()
  await addKey(page)
  await page.getByRole('link', { name: 'Today', exact: true }).click()
  await expect(page.getByRole('heading', { name: picture.title })).toBeVisible()
})

test('a recording survives the app being closed in the middle', async ({ page }) => {
  await page.goto('/')
  await record(page, 5000)
  await page.reload()
  await expect(page.getByRole('heading', { name: /Recording at/ })).toBeVisible()
  await page.getByRole('button', { name: 'Play' }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
})

test('a recording can be thrown away, but only after asking', async ({ page }) => {
  await page.goto('/')
  await record(page, 2000)
  await page.getByRole('button', { name: 'Throw away' }).click()
  await page.getByRole('button', { name: 'Keep talking' }).click()
  await expect(page.getByRole('heading', { name: 'Listening' })).toBeVisible()
  await page.getByRole('button', { name: 'Throw away' }).click()
  await page.getByLabel('Throw this recording away?').getByRole('button', { name: 'Throw away' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('How was your day?')).toBeVisible()
})

test('a wrong key is refused with a plain message', async ({ page }) => {
  await fakeGroq(page)
  await page.goto('/#/settings/groqKey')
  await page.getByLabel('Groq key').fill('gsk_wrong_key_999')
  await page.getByRole('button', { name: 'Check and save' }).click()
  await expect(page.getByText('Groq did not accept this key')).toBeVisible()
})

test('write, edit, and pick a different picture', async ({ page }) => {
  await page.goto('/')
  await write(page, '<img src=x onerror=alert(1)> Nagluto ako ng rice')
  await expect(page.locator('.words')).toHaveText('<img src=x onerror=alert(1)> Nagluto ako ng rice')
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Title').fill('Sunday cooking')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sunday cooking' })).toBeVisible()
  await page.getByRole('link', { name: 'Open today' }).click()
  await page.getByRole('button', { name: 'Change doodle' }).click()
  await shot(page, 'picture')
  await page.getByRole('radio', { name: 'Shopping' }).check()
  await page.getByRole('radio', { name: 'Proud' }).check()
  await page.getByRole('button', { name: 'Use', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Doodle: shopping. Mood: proud.' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('img', { name: /shopping/ })).toBeVisible()
  const saving = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save as photo' }).click()
  const file = await saving
  expect(file.suggestedFilename()).toMatch(/^lifelog-.*\.png$/)
  if (SHOTS) await file.saveAs(`${SHOTS}/saved-picture.png`)
})

test('save a backup, delete everything, bring it back', async ({ page }, info) => {
  await page.goto('/')
  await write(page, 'Something worth keeping')
  await expect(page.getByRole('heading', { name: 'Something worth keeping' })).toBeVisible()
  await page.goto('/#/settings/backup')
  await page.getByRole('button', { name: 'Save a backup' }).click()
  const saving = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save the file' }).click()
  const path = info.outputPath('copy.kwento')
  await (await saving).saveAs(path)
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await page.getByRole('button', { name: 'Delete everything' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await enter(page)
  await expect(page.locator('.entry')).toHaveCount(0)
  await page.goto('/#/settings/backup')
  await page.locator('input[type=file]').setInputFiles(path)
  await expect(page.getByText('1 entry brought back.')).toBeVisible()
  await page.getByRole('link', { name: 'Today', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Something worth keeping' })).toBeVisible()
})

test('opens and saves without internet', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.reload()
  await write(page, 'Written on the plane')
  await expect(page.getByRole('heading', { name: 'Written on the plane' })).toBeVisible()
})

test('unknown pages and future days say so', async ({ page }) => {
  for (const path of ['/#/nothing', '/#/settings/nothing', '/#/day/2999-01-01', '/#/day/2026-02-31']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  }
})

const DESIGNS = ['Clothesline', 'The Whole Gang', 'Apartment', 'Comic Page', 'Bird Post', 'Bunny Train', 'The Climb', 'Photo Booth', 'Kept in Jars', 'Bear Cards', 'Shadow Person', 'Quiet Line', 'Tear-off Pad', 'Pencil Sketches', 'Tofu on Blue', 'Small Planet']

/** Fills October 2026, a full month in the past, straight into the phone's storage. */
async function fillMonth(page: Page, days: number[]) {
  await page.goto('/')
  await expect(page.getByText('How was your day?')).toBeVisible()
  await page.evaluate(async (list) => {
    const things = ['laptop', 'cup', 'umbrella', 'meal', 'bike', 'friends', 'book', 'cat', 'dog', 'cake', 'plane', 'dumbbell', 'gift', 'car', 'phone', 'ball', 'flowers', 'boat', 'camera', 'medicine', 'money', 'letter', 'candle', 'bird', 'plant', 'guitar', 'bag']
    const moods = ['happy', 'calm', 'tired', 'sad', 'excited', 'loved', 'worried', 'proud']
    const d = await new Promise<IDBDatabase>((ok) => { const o = indexedDB.open('kwento'); o.onsuccess = () => ok(o.result) })
    const tx = d.transaction(['entries', 'days'], 'readwrite')
    for (const n of list) {
      const day = `2026-10-${String(n).padStart(2, '0')}`
      const at = `${day}T10:00:00.000Z`
      tx.objectStore('entries').put({ id: `sample-${n}`, day, createdAt: at, updatedAt: at, kind: 'typed', title: `Day ${n}`, titleByYou: true, text: `Words ${n}`, textByYou: true, words: [], seconds: 0, levels: [], favorite: n % 9 === 0, todo: null, problem: null, cutShort: false })
      tx.objectStore('days').put({ day, chosen: true, scene: { sky: 'day', weather: 'clear', place: 'home', things: n % 10 === 0 ? [] : [things[n % things.length]], mood: moods[n % 8] } })
    }
    await new Promise((ok) => (tx.oncomplete = ok))
    d.close()
  }, days)
}

for (const [name, days] of [['full', Array.from({ length: 31 }, (_, i) => i + 1)], ['nearly empty', [3, 17]]] as const) for (const part of [0, 1]) {
  test(`every design works with a ${name} month, part ${part + 1}`, async ({ page }) => {
    await fillMonth(page, [...days])
    for (const design of DESIGNS.slice(part * 8, part * 8 + 8)) {
      await page.goto('/#/settings/design')
      await page.getByRole('radio', { name: design }).check()
      await page.goto('/#/month/2026-10')
      await expect(page.getByRole('heading', { name: 'October 2026' })).toBeVisible()
      // Every day with an entry can be reached, and its link can really be tapped.
      const links = page.locator('main a.day.has')
      await expect.poll(() => links.evaluateAll((all) => new Set(all.map((a) => a.getAttribute('href'))).size), design).toBe(days.length)
      await noSidewaysScroll(page)
      const covered = await links.evaluateAll((all) => all.filter((a) => {
        a.scrollIntoView({ block: 'center' })
        const b = a.getBoundingClientRect()
        const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
        return b.width < 30 || b.height < 40 || top?.closest('a') !== a
      }).map((a) => a.getAttribute('href')))
      expect(covered, `${design}: days that cannot be tapped`).toEqual([])
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/cal-${name.slice(0, 4)}-${String(DESIGNS.indexOf(design)).padStart(2, '0')}.png`, fullPage: true })
    }
    await page.locator('main a.day.has').first().click()
    await expect(page.getByRole('button', { name: 'Change doodle' })).toBeVisible()
  })
}

test('a chosen design stays after closing the app, and parts can be mixed', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('link', { name: /^Design/ }).click()
  await page.getByRole('radio', { name: 'Tofu on Blue' }).check()
  await page.getByRole('link', { name: /^Drawing/ }).click()
  await page.getByRole('radio', { name: 'Frog', exact: true }).check()
  await page.getByRole('link', { name: 'Design', exact: true }).click()
  await expect(page.getByRole('link', { name: /^Drawing\s*Frog/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('link', { name: /^Drawing\s*Frog/ })).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(31, 58, 138)')
  await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
  await expect(page.getByText('Your own mix')).toBeVisible()
})

test('settings pages fit the phone and lead back', async ({ page }) => {
  await page.goto('/')
  for (const sub of ['accounts', 'online', 'password', 'reset', 'design', 'drawing', 'calendar', 'colors', 'keys', 'groqKey', 'googleKey', 'nvidiaKey', 'language', 'backup', 'saved', 'privacy']) {
    await page.goto(`/#/settings/${sub}`)
    await expect(page.locator('.back-link')).toBeVisible()
    await noSidewaysScroll(page)
    await shot(page, `set-${sub}`)
  }
})

test('weather, mood and emotions can be picked while writing, or skipped', async ({ page }) => {
  await page.goto('/')
  await write(page, 'Sunny Productive day')
  await expect(page.getByRole('img', { name: 'Doodle: working. Sunny. Mood: proud.' })).toBeVisible()
  await expect(page.locator('.tags')).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit' }).click()
  for (const name of ['Windy', 'Tired', 'Grateful', 'Nervous']) await page.getByRole('dialog').getByRole('button', { name }).click()
  await page.getByRole('button', { name: 'Nervous' }).click()
  await shot(page, 'feel')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.tags')).toHaveText('WindyTiredGrateful')
  await expect(page.getByRole('img', { name: 'Doodle: working. Windy. Mood: tired.' })).toBeVisible()
  await page.getByRole('link', { name: 'Find' }).click()
  await page.getByRole('searchbox').fill('grateful')
  await expect(page.getByText('Sunny Productive day').first()).toBeVisible()
  await expect(page).toHaveTitle('Find | Lifelog')
})

test('a new account has its own empty diary, and the first one stays as it was', async ({ page }) => {
  await page.goto('/')
  await write(page, 'Only in my own diary')
  await expect(page.locator('.entry')).toHaveCount(1)
  await page.goto('/#/settings/accounts')
  await page.getByRole('button', { name: 'Add account' }).click()
  await page.getByLabel('Name').fill('Partner')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Open My diary' })).toBeVisible()
  await expect(page.locator('nav')).toBeHidden()
  // Someone who is signed in on this phone vouches for the new account, so no setup code is asked.
  await page.getByRole('link', { name: 'Create an account' }).click()
  await expect(page.getByLabel('Setup code')).toBeHidden()
  await page.getByLabel('Email').fill(`${crypto.randomUUID()}@example.com`)
  await page.getByLabel('New password').fill('partner password')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('How was your day?')).toBeVisible({ timeout: 15_000 })
  await write(page, 'Only in the second diary')
  await expect(page.locator('.entry')).toHaveCount(1)
  await page.goto('/#/settings/accounts')
  await shot(page, 'accounts')
  await page.getByRole('radio', { name: 'My diary' }).click()
  await expect(page.locator('.entry .words')).toHaveText('Only in my own diary')
  await page.goto('/#/settings/accounts')
  await page.getByRole('radio', { name: 'Partner' }).click()
  await expect(page.locator('.entry .words')).toHaveText('Only in the second diary')
  // Deleting the second account takes it off the list and leaves the first alone.
  await page.goto('/#/settings')
  await page.getByRole('button', { name: 'Delete everything' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click()
  await expect(page.locator('.entry .words')).toHaveText('Only in my own diary')
  await page.goto('/#/settings/accounts')
  await expect(page.getByRole('radio')).toHaveCount(1)
})

test('words are copied online, reach a second phone, and keep up after losing the internet', async ({ page, browser }) => {
  test.setTimeout(60_000)
  const upToDate = async (p: Page) => {
    await p.goto('/#/settings/online')
    await expect(p.getByText('All your words are copied.')).toBeVisible({ timeout: 10_000 })
  }
  await page.goto('/')
  await write(page, 'Written before the second phone')
  await record(page, 1000)
  await page.getByRole('button', { name: 'Stop and save' }).click()
  await expect(page.locator('.entry')).toHaveCount(2)
  await upToDate(page)
  await shot(page, 'online')
  await page.goto('/#/settings')
  await expect(page.getByRole('link', { name: `${email} Signed in` })).toBeVisible()
  await noSidewaysScroll(page)
  await shot(page, 'settings-in')

  const phone2 = await (await browser.newContext({ viewport: { width: 375, height: 760 }, extraHTTPHeaders: { 'x-real-ip': crypto.randomUUID() } })).newPage()
  await phone2.goto('/')
  await phone2.getByLabel('Email').fill(email)
  await phone2.getByLabel('Password').fill('first password')
  await phone2.getByRole('button', { name: 'Sign in' }).click()
  await expect(phone2.locator('nav')).toBeVisible({ timeout: 15_000 })
  await upToDate(phone2)
  await phone2.goto('/#/')
  await expect(phone2.locator('.entry')).toHaveCount(2)
  await expect(phone2.locator('main svg.doodle').first()).toBeVisible()
  await phone2.getByRole('button', { name: 'Play' }).click()
  await expect(phone2.getByText('Only the words are copied.')).toBeVisible()

  // The second phone edits and deletes without internet. It catches up by itself.
  await phone2.context().setOffline(true)
  const written = phone2.locator('.entry').filter({ hasText: 'Written before' })
  await written.getByRole('button', { name: 'Edit' }).click()
  await phone2.getByLabel('Words').fill('Changed on the second phone')
  await phone2.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(phone2.getByText('Changed on the second phone').first()).toBeVisible()
  await phone2.goto('/#/settings/online')
  await expect(phone2.getByText('You are offline. Copying starts again by itself.')).toBeVisible()
  await phone2.context().setOffline(false)
  await expect(phone2.getByText('All your words are copied.')).toBeVisible({ timeout: 10_000 })

  await page.goto('/#/')
  await page.reload()
  await expect(page.getByText('Changed on the second phone').first()).toBeVisible()
  // The recording made here is still here and plays.
  await page.locator('.entry').filter({ hasText: 'Recording at' }).getByRole('button', { name: 'Play' }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await page.locator('.entry').filter({ hasText: 'Changed on' }).getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete entry' }).click()
  await upToDate(page)
  await phone2.goto('/#/')
  await phone2.reload()
  await expect(phone2.locator('.entry')).toHaveCount(1)

  // A new password signs the other phone out, and nothing on it is lost.
  await page.goto('/#/settings/password')
  await page.getByLabel('Current password').fill('first password')
  await page.getByLabel('New password').fill('second password')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Password changed.')).toBeVisible()
  await upToDate(page)
  await phone2.goto('/#/settings/online')
  await phone2.getByRole('button', { name: 'Copy now' }).click()
  await expect(phone2.getByText('Your entry is safe on this phone.')).toBeVisible()
  await expect(phone2.locator('nav')).toBeHidden()
  await phone2.getByLabel('Password').fill('second password')
  await phone2.getByRole('button', { name: 'Sign in' }).click()
  await expect(phone2.locator('.entry')).toHaveCount(1, { timeout: 15_000 })
  await phone2.context().close()

  // The online copy can be erased while the phone keeps its diary.
  await page.goto('/#/settings/online')
  await page.getByRole('button', { name: 'Delete the online copy' }).click()
  await page.getByRole('button', { name: 'Delete copy' }).click()
  await expect(page.getByText('Your entry is safe on this phone.')).toBeVisible()
  await enter(page, email)
  await expect(page.locator('.entry')).toHaveCount(1)
})

for (const [name, width, height] of [['upright', 820, 1180], ['sideways', 1180, 820]] as const) {
  test(`fits a tablet held ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await fillMonth(page, Array.from({ length: 31 }, (_, i) => i + 1))
    await write(page, 'Sunny day with friends at the beach')
    await expect(page.locator('.entry')).toHaveCount(1)
    const [side, rest] = await Promise.all([page.locator('.side').boundingBox(), page.locator('.rest').boundingBox()])
    expect(rest!.x).toBeGreaterThan(side!.x + side!.width)
    for (const [where, file] of [['', 'today'], ['month/2026-10', 'month'], ['day/2026-10-05', 'day'], ['settings', 'settings'], ['settings/design', 'design'], ['find', 'find']]) {
      await page.goto(`/#/${where}`)
      await page.waitForTimeout(250)
      await noSidewaysScroll(page)
      await shot(page, `tab-${name}-${file}`)
    }
    await page.goto('/#/')
    await page.getByRole('button', { name: 'Write instead' }).click()
    await shot(page, `tab-${name}-write`)
  })
}

test('the day, month and year change by themselves at midnight', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 23, 58) })
  await page.goto('/')
  await page.reload()
  await expect(page.locator('.date')).toHaveText('Thursday, 31 December 2026')
  await write(page, 'Last day of the year')
  await expect(page.locator('.entry')).toHaveCount(1)
  await page.clock.fastForward('03:00')
  await expect(page.locator('.date')).toHaveText('Friday, 1 January 2027')
  await expect(page.locator('.entry')).toHaveCount(0)
  await write(page, 'First day of the year')
  await expect(page.locator('.entry .words')).toHaveText('First day of the year')
  await page.goto('/#/day/2027-01-01')
  await expect(page.locator('.entry .words')).toHaveText('First day of the year')
  await page.goto('/#/day/2026-12-31')
  await expect(page.locator('.entry .words')).toHaveText('Last day of the year')
  await page.getByRole('link', { name: 'Calendar', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('January 2027')
  await expect(page.getByText('1 day with a story')).toBeVisible()
  await page.getByRole('link', { name: 'Month before' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('December 2026')
})

test('the calendar moves to the new month when it is left open', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 31, 23, 58) })
  await page.goto('/#/month')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('January 2027')
  await page.clock.fastForward('03:00')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('February 2027')
})

test('nothing opens before signing in, and two people never share a diary by accident', async ({ page, browser }) => {
  test.setTimeout(60_000)
  const visitor = await (await browser.newContext({ viewport: { width: 375, height: 760 }, extraHTTPHeaders: { 'x-real-ip': crypto.randomUUID() } })).newPage()
  for (const where of ['/', '/#/month', '/#/find', '/#/settings', '/#/settings/keys', '/#/day/2026-12-01', '/#/nothing']) {
    await visitor.goto(where)
    await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Sign in')
    await expect(visitor.locator('nav')).toBeHidden()
    await expect(visitor.getByRole('button', { name: 'Talk about today' })).toBeHidden()
  }
  await noSidewaysScroll(visitor)
  await shot(visitor, 'door')
  await visitor.getByLabel('Email').fill(email)
  await visitor.getByLabel('Password').fill('not the password')
  await visitor.getByRole('button', { name: 'Sign in' }).click()
  await expect(visitor.getByText('That email and password do not match.')).toBeVisible({ timeout: 15_000 })
  await visitor.getByRole('link', { name: 'Create an account' }).click()
  await visitor.getByLabel('Email').fill('stranger@example.com')
  await visitor.getByLabel('New password').fill('a stranger here')
  await visitor.getByLabel('Setup code').fill('a guess')
  await shot(visitor, 'door-create')
  await visitor.getByRole('button', { name: 'Create account' }).click()
  await expect(visitor.getByText('That setup code is not right.')).toBeVisible({ timeout: 15_000 })
  await visitor.setViewportSize({ width: 820, height: 1180 })
  await visitor.goto('/#/')
  await shot(visitor, 'door-tablet')
  await visitor.context().close()

  // A second person signs in where the first one signed out.
  await page.goto('/')
  await write(page, 'Only for the first person')
  await expect(page.locator('.entry')).toHaveCount(1)
  const second = `${crypto.randomUUID()}@example.com`
  const signOut = async () => {
    await page.goto('/#/settings/online')
    await expect(page.getByText('All your words are copied.')).toBeVisible({ timeout: 10_000 })
    await page.getByRole('button', { name: 'Sign out' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in')
  }
  await signOut()
  await enter(page, second)
  await expect(page.getByText('How was your day?')).toBeVisible()
  await expect(page.getByText('Only for the first person')).toHaveCount(0)
  await write(page, 'Only for the second person')
  await expect(page.locator('.entry')).toHaveCount(1)
  await signOut()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('first password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.locator('.entry .words')).toHaveText('Only for the first person', { timeout: 15_000 })
})
