import { expect, test, type Locator, type Page } from '@playwright/test'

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
  await expect(page.locator('.page')).toHaveCount(1)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Register')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('New password').fill('first password')
  await page.getByLabel('Setup code').fill('test-code-only-here')
  await page.getByRole('button', { name: 'Register' }).click()
  await expect(page.locator('nav')).toBeVisible({ timeout: 20_000 })
  return email
}

const problems: string[] = []
let email = ''
test.beforeEach(async ({ page }) => {
  // Each test counts as its own visitor, so the limit on sign-in tries is not shared.
  await page.setExtraHTTPHeaders({ 'x-real-ip': crypto.randomUUID() })
  problems.length = 0
  // Safari reports a copy to the server that a page reload cut off. The app sends it again by itself.
  page.on('pageerror', (error) => !error.message.includes('api/sync due to access control checks') && problems.push(error.message))
  page.on('console', (m) => m.type() === 'error' && /Content Security|Trusted/i.test(m.text()) && problems.push(m.text()))
  email = await enter(page)
})
test.afterEach(() => expect(problems).toEqual([]))

/** Where something stands. The page may be drawn again right after saving, so this waits until it is there. */
async function boxOf(what: Locator) {
  let box = await what.boundingBox()
  await expect.poll(async () => (box = await what.boundingBox())).not.toBeNull()
  return box!
}

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

async function addKey(page: Page) {
  await page.goto('/#/settings/groqKey')
  // The tests run side by side on one server, so only the test about sharing shares.
  await page.getByLabel('Let all accounts use it').uncheck()
  await page.getByLabel('Groq key').fill('gsk_good_key_1234')
  await page.getByRole('button', { name: 'Check and save' }).click()
  await expect(page.getByText('Key saved, ends in 1234')).toBeVisible()
}

async function record(page: Page, ms = 3000) {
  await page.getByRole('button', { name: 'Talk about today' }).click()
  await expect(page.getByRole('heading', { name: 'Listening' })).toBeVisible()
  // At least this long. A busy computer can skip a second on the clock.
  await expect.poll(async () => Number((await page.getByRole('timer').innerText()).split(':')[1]), { timeout: ms + 5000 }).toBeGreaterThanOrEqual(ms / 1000)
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
  await page.goto('/#/settings')
  await expect(page.getByRole('button', { name: /^Delete everything/ })).toHaveCount(0)
  await page.getByRole('link', { name: 'Privacy' }).click()
  await page.getByRole('button', { name: 'Delete everything on this phone' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click()
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible()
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
      await expect(page.locator('.passing')).toHaveCount(0)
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
  // Deep blue, or its darker shade in dark mode.
  expect(['rgb(31, 58, 138)', 'rgb(21, 36, 77)']).toContain(await page.evaluate(() => getComputedStyle(document.body).backgroundColor))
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
  await page.getByRole('link', { name: 'Register' }).click()
  await expect(page.locator('.page')).toHaveCount(1)
  await expect(page.getByLabel('Setup code')).toBeHidden()
  await page.getByLabel('Email').fill(`${crypto.randomUUID()}@example.com`)
  await page.getByLabel('New password').fill('partner password')
  await page.getByRole('button', { name: 'Register' }).click()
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
  await page.goto('/#/settings/privacy')
  await page.getByRole('button', { name: 'Delete everything on this phone' }).click()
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
  await expect(page.getByRole('link', { name: `${email} Logged in` })).toBeVisible()
  await noSidewaysScroll(page)
  await shot(page, 'settings-in')

  const phone2 = await (await browser.newContext({ viewport: { width: 375, height: 760 }, extraHTTPHeaders: { 'x-real-ip': crypto.randomUUID() } })).newPage()
  await phone2.goto('/')
  await phone2.getByLabel('Email').fill(email)
  await phone2.getByLabel('Password', { exact: true }).fill('first password')
  await phone2.getByRole('button', { name: 'Log in' }).click()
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
  await expect(phone2.getByRole('heading', { level: 1 })).toHaveText('Log in')
  await expect(phone2.locator('nav')).toBeHidden()
  await phone2.getByLabel('Password', { exact: true }).fill('second password')
  await phone2.getByRole('button', { name: 'Log in' }).click()
  await expect(phone2.locator('.entry')).toHaveCount(1, { timeout: 15_000 })
  await phone2.context().close()

  // The online copy can be erased while the phone keeps its diary.
  await page.goto('/#/settings/online')
  await page.getByRole('button', { name: 'Delete the online copy' }).click()
  await page.getByRole('button', { name: 'Delete copy' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Log in')
  await enter(page, email)
  await expect(page.locator('.entry')).toHaveCount(1)
})

test('@shared a key given by one account writes down the voice of another, which never sees it', async ({ page, browser }) => {
  test.setTimeout(60_000)
  const partner = await (await browser.newContext({ viewport: { width: 375, height: 760 }, permissions: ['microphone'], extraHTTPHeaders: { 'x-real-ip': crypto.randomUUID() } })).newPage()
  const seen: string[] = []
  partner.on('response', async (r) => r.url().includes('/api/') && seen.push(await r.text().catch(() => '')))
  await fakeGroq(page)
  await enter(partner)

  // The partner talks before there is any key. The recording waits.
  await partner.goto('/#/')
  await record(partner, 1000)
  await partner.getByRole('button', { name: 'Stop and save' }).click()
  await expect(partner.getByText('Add a free key in Settings')).toBeVisible()

  await page.goto('/#/settings/groqKey')
  await expect(page.getByLabel('Let all accounts use it')).toBeChecked()
  await shot(page, 'share-add')
  await page.getByLabel('Groq key').fill('gsk_good_key_1234')
  await page.getByRole('button', { name: 'Check and save' }).click()
  await expect(page.getByText('Key saved, ends in 1234')).toBeVisible()
  await expect(page.getByLabel('Let all accounts use it')).toBeChecked()
  await shot(page, 'share-saved')

  await partner.reload()
  await expect(partner.locator('.entry .words')).toHaveText('Written down with the shared key', { timeout: 15_000 })
  await partner.goto('/#/settings/keys')
  await expect(partner.getByText('Shared with you')).toBeVisible()
  await partner.getByText('Shared with you').click()
  await expect(partner.getByText('so it already works')).toBeVisible()
  await expect(partner.getByRole('button', { name: 'Stop sharing' })).toHaveCount(0)
  await shot(partner, 'share-partner')
  expect(seen.join()).not.toContain('gsk_good')
  expect(seen.join()).not.toContain('1234')

  await page.getByLabel('Let all accounts use it').click()
  await expect(page.getByText('Only this account uses this key now.')).toBeVisible()
  await partner.goto('/#/')
  await partner.reload()
  await partner.waitForTimeout(500)
  await partner.goto('/#/settings/keys')
  await partner.reload()
  await expect(partner.getByText('Best one to start with')).toBeVisible()
  await partner.context().close()
})

for (const [name, width, height] of [['upright', 820, 1180], ['sideways', 1180, 820]] as const) {
  test(`fits a tablet held ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await fillMonth(page, Array.from({ length: 31 }, (_, i) => i + 1))
    await write(page, 'Sunny day with friends at the beach')
    await expect(page.locator('.entry')).toHaveCount(1)
    // The page draws itself again while the entry is being finished.
    await expect(async () => {
      const [side, rest] = await Promise.all([page.locator('.side').boundingBox(), page.locator('.rest').boundingBox()])
      expect(rest!.x).toBeGreaterThan(side!.x + side!.width)
    }).toPass({ timeout: 5000 })
    for (const [where, file] of [['', 'today'], ['month/2026-10', 'month'], ['day/2026-10-05', 'day'], ['settings', 'settings'], ['settings/design', 'design'], ['find', 'find']]) {
      await page.goto(`/#/${where}`)
      await page.waitForTimeout(250)
      await noSidewaysScroll(page)
      await shot(page, `tab-${name}-${file}`)
    }
    await page.goto('/#/')
    await page.getByRole('button', { name: /^Write/ }).click()
    await shot(page, `tab-${name}-write`)
  })
}

for (const [width, height] of [[820, 1180], [1180, 820], [1920, 1080], [1024, 640]]) {
  test(`the doodle side stands in the middle and stays put while the rest scrolls, ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await fillMonth(page, Array.from({ length: 31 }, (_, i) => i + 1))
    for (const text of ['Sunny day at the beach', 'Lunch with friends', 'Naglinis ng bahay', 'Movie night', 'Read a book', 'Cooked dinner', 'Went to sleep']) await write(page, text)
    await expect(page.locator('.entry')).toHaveCount(7)
    const where = () => page.locator('.side').evaluate((side) => {
      const boxes = [...side.children].map((x) => x.getBoundingClientRect())
      return { top: Math.min(...boxes.map((b) => b.top)), bottom: Math.max(...boxes.map((b) => b.bottom)) }
    })
    for (const hash of ['#/', `#/day/${await page.evaluate(() => new Date().toLocaleDateString('en-CA'))}`]) {
      await page.goto(`/${hash}`)
      await expect(page.locator('.entry')).toHaveCount(7)
      await page.waitForTimeout(500)
      const start = await where()
      expect(Math.abs((start.top + start.bottom) / 2 - height / 2)).toBeLessThan(3)
      expect(start.top).toBeGreaterThan(20)
      if (hash === '#/') await shot(page, `still-${width}-top`)
      for (const to of [100, 99999]) {
        expect(await page.evaluate((y) => (scrollTo(0, y), scrollY), to)).toBeGreaterThan(50)
        expect(Math.abs((await where()).top - start.top)).toBeLessThan(1)
      }
      await shot(page, `still-${width}-${hash === '#/' ? 'end' : 'day'}`)
    }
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
    await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Log in')
    await expect(visitor.locator('nav')).toBeHidden()
    await expect(visitor.getByRole('button', { name: 'Talk about today' })).toBeHidden()
  }
  await noSidewaysScroll(visitor)
  await shot(visitor, 'door')
  await expect(visitor.locator('.page')).not.toContainText('safe on this phone')
  // The email is checked while typing, and the password can be shown.
  await visitor.getByLabel('Email').fill('someone@gmail')
  await visitor.getByLabel('Password', { exact: true }).fill('let me see it')
  await expect(visitor.getByText('This email is not complete.')).toBeVisible()
  await visitor.getByLabel('Email').fill('someone@gmial.com')
  await visitor.getByRole('button', { name: 'someone@gmail.com' }).click()
  await expect(visitor.getByLabel('Email')).toHaveValue('someone@gmail.com')
  await expect(visitor.locator('.ok')).toBeVisible()
  await expect(visitor.locator('form .round')).toHaveCount(1)
  const eye = () => visitor.locator('form .round path').first().getAttribute('d')
  const closed = await eye()
  await shot(visitor, 'door-closed')
  await visitor.getByRole('button', { name: 'Show password' }).click()
  await expect(visitor.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
  expect(await eye()).not.toBe(closed)
  await shot(visitor, 'door-typed')
  await visitor.getByRole('button', { name: 'Show password' }).click()
  await expect(visitor.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password')
  expect(await eye()).toBe(closed)
  await visitor.getByLabel('Email').fill(email)
  await visitor.getByLabel('Password', { exact: true }).fill('not the password')
  await visitor.getByRole('button', { name: 'Log in' }).click()
  await expect(visitor.getByText('That email and password do not match.')).toBeVisible({ timeout: 15_000 })
  await visitor.getByRole('link', { name: 'Register' }).click()
  await expect(visitor.locator('.page')).toHaveCount(1)
  await visitor.getByLabel('Email').fill('stranger@example.com')
  await visitor.getByLabel('New password').fill('a stranger here')
  await visitor.getByLabel('Setup code').fill('a guess')
  await shot(visitor, 'door-create')
  await visitor.getByRole('button', { name: 'Register' }).click()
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
    await page.goto('/#/settings')
    await page.getByRole('button', { name: 'Log out' }).click()
    await expect(page.getByRole('dialog')).toContainText('safe on this phone')
    await shot(page, 'signout')
    await page.getByRole('dialog').getByRole('button', { name: 'Log out' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Log in')
  }
  await signOut()
  await enter(page, second)
  await expect(page.getByText('How was your day?')).toBeVisible()
  await expect(page.getByText('Only for the first person')).toHaveCount(0)
  await write(page, 'Only for the second person')
  await expect(page.locator('.entry')).toHaveCount(1)
  await signOut()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('first password')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.locator('.entry .words')).toHaveText('Only for the first person', { timeout: 15_000 })
})

test('several logs in one day become one summary and one doodle', async ({ page }) => {
  await fakeGroq(page)
  const sent: string[] = []
  const summary = 'I cooked in the morning, then swam in the sea with friends.'
  await page.route('https://api.groq.com/**/chat/completions', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback()
    sent.push(route.request().postData() ?? '')
    const answer = { ...picture, title: `Log ${sent.length}`, summary: sent.length > 1 ? summary : '' }
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { choices: [{ message: { content: JSON.stringify(answer) } }] } })
  })
  await addKey(page)
  await page.goto('/')
  await write(page, 'Cooked rice this morning')
  await expect(page.getByRole('heading', { name: 'Log 1' })).toBeVisible()
  const day = page.getByRole('region', { name: 'Your day in short' })
  await write(page, 'Swam with my friends')
  await expect(page.locator('.entry')).toHaveCount(2)
  // Today only shows the doodle and the logs. The summary is inside the day.
  await expect(day).toHaveCount(0)
  await page.locator('main a.stage').click()
  await expect(day).toContainText(summary)
  await expect(day).toContainText('From 2 logs')
  expect(sent[1]).toContain('Cooked rice this morning')
  expect(sent[1]).toContain('Swam with my friends')
  await expect(page.getByRole('img', { name: /sea|friends/i }).first()).toBeVisible()
  await shot(page, 'summary')
  await page.reload()
  await expect(day).toContainText(summary)
  // With one log left there is nothing to sum up.
  await page.locator('.entry').first().getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete entry' }).click()
  await expect(page.locator('.entry')).toHaveCount(1)
  await expect(day).toHaveCount(0)
})

test('the AI draws what is not on the list, and the doodle can still be changed by hand', async ({ page }) => {
  await fakeGroq(page)
  await page.route('https://api.groq.com/**/chat/completions', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback()
    const answer = route.request().postData()!.includes('You draw one simple object')
      ? { flies: false, shapes: [{ fill: 'blue', d: 'M10 80 Q12 40 45 40 Q76 40 78 80 Z' }, { fill: 'white', d: 'O 84 66 11 10' }, { fill: 'black', d: 'O 87 63 1.6' }, { fill: 'red', d: 'M0 0 url(#x)' }] }
      : { ...picture, title: 'Turtles', things: [], draw: 'a turtle' }
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { choices: [{ message: { content: JSON.stringify(answer) } }] } })
  })
  await addKey(page)
  await page.goto('/')
  await write(page, 'We saw baby turtles')
  const turtle = page.getByRole('img', { name: /Doodle: turtle/ }).first()
  await expect(turtle).toBeVisible()
  await page.reload()
  await expect(turtle).toBeVisible()
  await page.locator('main a.stage').click()
  await shot(page, 'own')
  await page.getByRole('button', { name: 'Change doodle' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('radio', { name: 'Turtle' })).toBeChecked()
  await expect(sheet.getByRole('radiogroup', { name: 'What you did' }).getByRole('radio')).toHaveCount(75)
  await shot(page, 'own-sheet')
  await sheet.getByRole('heading', { name: 'Hard days' }).scrollIntoViewIfNeeded()
  await shot(page, 'own-sheet-end')
  await noSidewaysScroll(page)
  await sheet.getByRole('radio', { name: 'Sad' }).check({ force: true })
  await sheet.getByRole('button', { name: 'Use' }).click()
  await expect(page.getByRole('img', { name: /Doodle: turtle.*Mood: sad/ }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Change doodle' }).click()
  await sheet.getByRole('radio', { name: 'Fishing', exact: true }).check({ force: true })
  await sheet.getByRole('button', { name: 'Use' }).click()
  await expect(page.getByRole('img', { name: /Doodle: fishing/ }).first()).toBeVisible()
})

test('a drawing the AI made earlier shows on its day, in the calendar and in the sheet', async ({ page }) => {
  await fillMonth(page, [5])
  await page.evaluate(async () => {
    const d = await new Promise<IDBDatabase>((ok) => { const o = indexedDB.open('kwento'); o.onsuccess = () => ok(o.result) })
    const tx = d.transaction('days', 'readwrite')
    const own = { name: 'turtle', shapes: ['b:M50 89 Q51 65 70 65 Q88 65 89 89 Z', 'w:O91 80 5 5', 'k:O92.5 78.5 0.8 0.8'] }
    tx.objectStore('days').put({ day: '2026-10-05', chosen: false, scene: { sky: 'day', weather: 'sunny', place: 'sea', things: [], mood: 'happy', own } })
    await new Promise((ok) => (tx.oncomplete = ok))
    d.close()
  })
  await page.goto('/#/day/2026-10-05')
  const turtle = page.getByRole('img', { name: 'Doodle: turtle. Sunny. Mood: happy.' })
  await expect(turtle).toBeVisible()
  expect(await turtle.locator('path').count()).toBeGreaterThan(20)
  await shot(page, 'own-saved')
  await page.getByRole('button', { name: 'Change doodle' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('radio', { name: 'Turtle' })).toBeChecked()
  await sheet.getByRole('radio', { name: 'Fishing', exact: true }).check({ force: true })
  await sheet.getByRole('button', { name: 'Use' }).click()
  await expect(page.getByRole('img', { name: /Doodle: fishing/ })).toBeVisible()
})

test('each month shows only its own days, with its arrows beside the name', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 2, 5, 15))
  for (const day of ['2027-01-31', '2027-02-01', '2027-02-28', '2027-03-01']) {
    await page.goto(`/#/day/${day}`)
    await page.getByRole('button', { name: 'Write about this day' }).click()
    await page.getByRole('textbox').first().fill('I had lunch')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.locator('.entry')).toHaveCount(1)
  }
  const days = () => page.locator('main a.day').evaluateAll((all) => all.map((a) => a.getAttribute('href')!.slice(6)).sort())
  await page.goto('/#/month/2027-02')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('February 2027')
  await expect.poll(days).toEqual(['2027-02-01', '2027-02-28'])
  const x = async (role: 'link' | 'heading' | 'button', name: string) => boxOf(page.getByRole(role, { name }))
  const [back, name, next, share, open] = [await x('link', 'Month before'), await x('heading', 'February 2027'), await x('link', 'Month after'), await x('button', 'Share month'), await x('button', 'Select date')]
  expect(back.x + back.width).toBeLessThanOrEqual(name.x + 1)
  expect(next.x).toBeGreaterThanOrEqual(name.x + name.width - 1)
  expect(next.x - name.x - name.width).toBeLessThan(20)
  expect(share.x).toBeLessThan(open.x)
  expect(open.x + open.width).toBeGreaterThan(page.viewportSize()!.width - 40)
  expect(open.y).toBeLessThan(80)
  const middle = (box: { y: number; height: number }) => box.y + box.height / 2
  expect(Math.abs(middle(open) - middle(name))).toBeLessThan(6)
  expect((await page.getByText('2 days with a story').boundingBox())!.y).toBeLessThan((await page.locator('main a.day').first().boundingBox())!.y)
  await noSidewaysScroll(page)
  await shot(page, 'month-top')
  // Quick taps never leave two months on the screen.
  await page.getByRole('link', { name: 'Month after' }).click()
  await expect.poll(days).toEqual(['2027-03-01'])
  await expect(page.getByRole('link', { name: 'Month after' })).toHaveCount(0)
  await expect(page.locator('.page')).toHaveCount(1)
})

test('the longest month and its buttons stay on one row, in every font and size', async ({ page }) => {
  await page.goto('/')
  await fillMonth(page, [3])
  await page.evaluate(async () => {
    const d = await new Promise<IDBDatabase>((ok) => { const o = indexedDB.open('kwento'); o.onsuccess = () => ok(o.result) })
    const tx = d.transaction('days', 'readwrite')
    tx.objectStore('days').put({ day: '2026-09-03', chosen: true, scene: { sky: 'day', weather: 'clear', place: 'home', things: [], mood: 'happy' } })
    await new Promise((ok) => (tx.oncomplete = ok))
    d.close()
  })
  await page.goto('/#/settings/font')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Font')
  const fonts = await page.locator('main').getByRole('radio').count()
  expect(fonts).toBeGreaterThan(1)
  for (let i = 0; i < fonts; i++) {
    await page.goto('/#/settings/font')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Font')
    await page.locator('main').getByRole('radio').nth(i).check({ force: true })
    await page.goto('/#/month/2026-09')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('September 2026')
    for (const width of [320, 375, 428, 575, 577, 735, 737, 1180]) {
      await page.setViewportSize({ width, height: 900 })
      await noSidewaysScroll(page)
      const found = await page.evaluate(() => {
        const box = (el: Element) => el.getBoundingClientRect()
        const name = box(document.querySelector('h1')!)
        const next = box(document.querySelector('[aria-label="Month after"]')!)
        const [share, open] = [...document.querySelectorAll('.tools button')].map(box)
        const count = box(document.querySelector('.count')!)
        const words = document.createRange()
        words.selectNodeContents(document.querySelector('.count')!)
        const text = words.getBoundingClientRect()
        return { lines: name.height / parseFloat(getComputedStyle(document.querySelector('h1')!).lineHeight), apart: share.left - next.right, level: Math.abs(open.top + open.height / 2 - name.top - name.height / 2), right: innerWidth - open.right, off: Math.abs(text.left + text.width / 2 - count.left - count.width / 2) }
      })
      expect(found.lines, `${width}`).toBeLessThan(1.5)
      expect(found.apart, `${width}`).toBeGreaterThanOrEqual(0)
      expect(found.level, `${width}`).toBeLessThan(6)
      expect(found.right, `${width}`).toBeGreaterThanOrEqual(0)
      expect(found.off, `${width}`).toBeLessThan(2)
      if (i === 0 && [375, 577, 1180].includes(width)) await shot(page, `month-row-${width}`)
    }
  }
})

test('the icon greets someone logged in after 12 hours away', async ({ page }) => {
  await page.goto('/')
  await write(page, 'Back soon')
  const cover = page.getByRole('img', { name: 'Lifelog', exact: true })
  const away = async (hours: number) => {
    await page.addInitScript((h) => localStorage.setItem('lifelog-seen', String(Date.now() - h * 3600_000)), hours)
    await page.reload()
  }
  await away(11)
  await expect(page.locator('.entry')).toHaveCount(1)
  await expect(cover).toHaveCount(0)
  await away(13)
  await expect(cover).toBeVisible()
  expect(await cover.evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth > 0))).toBe(true)
  const from = Date.now()
  await shot(page, 'greet')
  await expect(cover).toHaveCount(0)
  expect(Date.now() - from).toBeLessThan(2600)
  await expect(page.locator('.entry')).toHaveCount(1)
})

test('another day is opened by tapping it in a small calendar', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 9, 14, 15))
  await page.goto('/')
  await write(page, 'A story for today')
  await page.goto('/#/month')
  await page.getByRole('button', { name: 'Select date' }).click()
  const sheet = page.getByRole('dialog', { name: 'Select date' })
  await expect(sheet.getByRole('heading', { name: 'October 2026' })).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Wednesday, 14 October 2026, has a story' })).toBeVisible()
  await expect(sheet.getByRole('button', { name: /15 October/ })).toBeDisabled()
  await expect(sheet.getByRole('button', { name: 'Month after' })).toBeDisabled()
  await shot(page, 'pick-day')
  await noSidewaysScroll(page)
  await sheet.getByRole('button', { name: 'Month before' }).click()
  await expect(sheet.getByRole('heading', { name: 'September 2026' })).toBeVisible()
  await sheet.getByRole('button', { name: /^Tuesday, 8 September/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/8 September 2026/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('find lists seven entries, more on request, and favorites from the top', async ({ page }) => {
  await page.goto('/')
  for (let i = 1; i <= 9; i++) {
    await write(page, `Story number ${i}`)
    await expect(page.locator('.entry')).toHaveCount(i)
  }
  await page.locator('.entry').last().getByRole('button', { name: 'Favorite' }).click()
  await page.goto('/#/find')
  const rows = page.locator('main .group > a')
  await expect(rows).toHaveCount(7)
  await expect(rows.first()).toContainText('Story number 9')
  await noSidewaysScroll(page)
  await shot(page, 'find')
  const list = (await page.locator('main .group').boundingBox())!
  expect((await page.getByRole('button', { name: 'Show more' }).boundingBox())!.y - list.y - list.height).toBeGreaterThan(12)
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(rows).toHaveCount(9)
  await expect(rows.nth(7)).toBeFocused()
  await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0)
  const box = (await page.getByRole('checkbox', { name: 'Favorites only' }).boundingBox())!
  expect(box.y).toBeLessThan(90)
  expect(box.x).toBeGreaterThan(280)
  await page.getByRole('checkbox', { name: 'Favorites only' }).check()
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Story number 9')
})

test('a tap is not lost when the page redraws under the finger', async ({ page }) => {
  await page.goto('/')
  await write(page, 'First story')
  await expect(page.locator('.entry')).toHaveCount(1)
  await page.waitForTimeout(500)
  const more = (await page.getByRole('button', { name: 'Write more' }).boundingBox())!
  await page.mouse.move(more.x + more.width / 2, more.y + more.height / 2)
  await page.mouse.down()
  // The same call the app makes when something was saved or copied.
  await page.evaluate(() => { document.querySelector<HTMLElement>('.entry button[aria-label=Favorite]')!.click() })
  await page.waitForTimeout(300)
  await page.mouse.up()
  await expect(page.getByLabel('What happened?')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Favorite', includeHidden: true })).toHaveAttribute('aria-pressed', 'true')
})

test('the backup reminder is on the Backup page only', async ({ page }) => {
  await page.goto('/')
  for (let i = 1; i <= 5; i++) {
    await write(page, `Story number ${i}`)
    await expect(page.locator('.entry')).toHaveCount(i)
  }
  await expect(page.locator('.page')).not.toContainText('backup')
  await page.goto('/#/settings')
  await page.getByRole('link', { name: /^Backup/ }).waitFor()
  await expect(page.getByText('Your diary has no backup yet')).toHaveCount(0)
  await page.getByRole('link', { name: /^Backup/ }).click()
  await expect(page.getByText('Your diary has no backup yet')).toBeVisible()
  await shot(page, 'backup-note')
  await expect(page.getByRole('button', { name: 'Save a backup' })).toBeVisible()
})

test('refresh loads the live app again and keeps the diary', async ({ page, context }) => {
  await page.goto('/')
  await write(page, 'Still here after a refresh')
  await expect(page.locator('.entry')).toHaveCount(1)
  await page.goto('/#/settings')
  // A new offline copy clears older ones when it starts, so let it finish first.
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated')
  await page.evaluate(() => caches.open('an-old-version').then((c) => c.put('/old', new Response('old'))))
  const refresh = page.getByRole('button', { name: 'Refresh the app' })
  await context.setOffline(true)
  await refresh.click()
  await expect(page.getByText('You need the internet to get the latest version.')).toBeVisible()
  expect(await page.evaluate(() => caches.has('an-old-version'))).toBe(true)
  await context.setOffline(false)
  await refresh.click()
  await expect(page.getByText('You have the latest version.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
  expect(await page.evaluate(() => caches.has('an-old-version'))).toBe(false)
  // The new copy is saved again, so the app still opens without internet.
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).some((n) => n.startsWith('kwento-')))).toBe(true)
  await shot(page, 'refreshed')
  await page.goto('/#/')
  await expect(page.locator('.entry .words')).toHaveText('Still here after a refresh')
})

test('on a tablet the theme buttons end where the cards end', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/#/settings/design')
  const buttons = (await page.getByRole('radiogroup', { name: 'Theme' }).boundingBox())!
  const cards = (await page.locator('main').boundingBox())!
  expect(Math.abs(buttons.x + buttons.width - cards.x - cards.width)).toBeLessThan(1)
  expect(buttons.y + buttons.height).toBeLessThanOrEqual(cards.y)
  // The menu at the side stands in the middle of the screen's height.
  const first = (await page.getByRole('button', { name: 'Talk about today' }).boundingBox())!
  const last = (await page.locator('nav').getByRole('link', { name: 'Settings' }).boundingBox())!
  expect(Math.abs((first.y + last.y + last.height) / 2 - 410)).toBeLessThan(10)
  await shot(page, 'tablet-design')
})

test('light, dark and the font are chosen in Design, for each person on their own', async ({ page }) => {
  const paper = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  const letters = () => page.evaluate(() => getComputedStyle(document.body).fontFamily)
  await page.goto('/#/settings')
  await expect(page.getByRole('radio', { name: 'Dark' })).toHaveCount(0)
  await page.getByRole('link', { name: /^Design/ }).click()
  await page.getByRole('radio', { name: 'Light' }).check()
  const light = await paper()
  await page.getByRole('radio', { name: 'Dark' }).check()
  await expect.poll(paper).not.toBe(light)
  const dark = await paper()
  await shot(page, 'design-dark')
  await noSidewaysScroll(page)
  await page.getByRole('link', { name: /^Font/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Font')
  const first = await letters()
  await page.getByRole('radio', { name: 'Quick note' }).check()
  await expect.poll(letters).toContain('Caveat')
  await shot(page, 'letters')
  // Another ready-made design keeps the chosen letters.
  await page.goto('/#/settings/design')
  await page.getByRole('radio', { name: 'Comic Page' }).check()
  await expect(page.getByRole('link', { name: 'Font Quick note' })).toBeVisible()
  await page.getByRole('radio', { name: 'Clothesline' }).check()
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload()
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
  expect(await paper()).toBe(dark)
  expect(await letters()).toContain('Caveat')

  // Someone else on the same phone starts with a design of their own.
  await page.goto('/#/settings/online')
  await expect(page.getByText('All your words are copied.')).toBeVisible({ timeout: 10_000 })
  await page.goto('/#/settings')
  await page.getByRole('button', { name: 'Log out' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Log in')
  await enter(page)
  await expect.poll(paper).toBe(light)
  await expect.poll(letters).toBe(first)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(paper).toBe(dark)
})

test('the past days are on today, and the week and the month can be shared as pictures', async ({ page }) => {
  // A Friday, so the week has days with a story, a quiet one, and days still to come.
  await page.clock.setFixedTime(new Date(2026, 9, 30, 15))
  await page.goto('/')
  await page.reload()
  await fillMonth(page, Array.from({ length: 29 }, (_, i) => i + 1).filter((n) => n % 7 !== 6))
  await page.goto('/#/')
  await page.reload()
  await expect(page.locator('.past a')).toHaveCount(6)
  await shot(page, 'past')
  for (const mode of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: mode })
    await page.goto('/#/')
    await page.reload()
    await page.getByRole('button', { name: 'Share your week' }).click()
    const picture = page.getByRole('img', { name: 'Share your week, as a picture' })
    await expect(picture).toBeVisible({ timeout: 15_000 })
    await noSidewaysScroll(page)
    await shot(page, `share-week-${mode}`)
    await page.getByRole('checkbox', { name: 'Show what happened' }).uncheck()
    await expect(page.getByRole('button', { name: 'Save picture' })).toBeEnabled({ timeout: 15_000 })
    const week = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Save picture' }).click()
    expect((await week).suggestedFilename()).toMatch(/^lifelog-week-.*\.png$/)
    if (process.env.SHOTS) await (await week).saveAs(`${process.env.SHOTS}/week-${mode}.png`)
    // Nothing that was built to be painted stays on the page.
    await expect(page.locator('.unseen')).toHaveCount(0)
    await page.goto('/#/month')
    await page.getByRole('button', { name: 'Share month' }).click()
    await expect(page.getByRole('button', { name: 'Save picture' })).toBeEnabled({ timeout: 15_000 })
    const month = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Save picture' }).click()
    expect((await month).suggestedFilename()).toMatch(/^lifelog-\d{4}-\d{2}\.png$/)
    if (process.env.SHOTS) await (await month).saveAs(`${process.env.SHOTS}/month-${mode}.png`)
  }
})

test('the shared week is dressed like the design, and says in a few words what happened', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 9, 30, 15))
  await page.goto('/')
  await page.reload()
  await fillMonth(page, [26, 27, 28])
  await page.evaluate(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    new MutationObserver((all) => all.forEach((m) => m.addedNodes.forEach((n) => n instanceof HTMLElement && n.className === 'unseen' && seen.push(`${n.firstElementChild!.className}|${n.textContent}`)))).observe(document.body, { childList: true })
  })
  const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen)
  await page.getByRole('link', { name: 'Today' }).click()
  await page.getByRole('button', { name: 'Share your week' }).click()
  await expect(page.getByRole('button', { name: 'Save picture' })).toBeEnabled({ timeout: 15_000 })
  expect((await seen()).at(-1)).toMatch(/^week k-washing\|[^]*Mon 26[^]*Day 26[^]*Fri 30[^]*Not written yet[^]*Still to come/)
  await page.getByRole('checkbox', { name: 'Show what happened' }).uncheck()
  await expect.poll(async () => (await seen()).at(-1)).not.toContain('Day 26')
})

test('while the keyboard is up, a new entry shows its field above it', async ({ page }) => {
  // The test browser has no keyboard on the screen, so this stands in for the part an iPhone still shows.
  await page.addInitScript(() => {
    const part = Object.assign(new EventTarget(), { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { value: part })
  })
  await page.setViewportSize({ width: 428, height: 926 })
  await page.goto('/')
  await page.reload()
  const keyboard = (height: number, offsetTop: number) => page.evaluate(([height, offsetTop]) => {
    Object.assign(visualViewport!, { height, offsetTop })
    visualViewport!.dispatchEvent(new Event('resize'))
  }, [height, offsetTop])
  const inSight = async (label: string, top: number, bottom: number) => {
    const box = await boxOf(page.getByLabel(label))
    expect(box.y).toBeGreaterThanOrEqual(top)
    expect(box.y + box.height).toBeLessThanOrEqual(bottom)
  }
  await page.getByRole('button', { name: /^Write/ }).click()
  await expect(page.getByLabel('What happened?')).toBeFocused()
  await keyboard(500, 180)
  await inSight('What happened?', 180, 680)
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeInViewport({ ratio: 1 })
  await shot(page, 'keyboard')
  await keyboard(926, 0)
  const sheet = (await page.getByRole('dialog').boundingBox())!
  expect(Math.round(sheet.y + sheet.height)).toBe(926)
  await page.getByLabel('What happened?').fill('Walked home')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('dialog')).toHaveCount(0)

  // The same when changing an entry, where the date must stay as wide as the other fields.
  await page.getByRole('button', { name: 'Edit' }).click()
  const [title, day] = await Promise.all(['Title', 'Day'].map((name) => boxOf(page.getByLabel(name, { exact: true }))))
  expect([day.x, day.width]).toEqual([title.x, title.width])
  await page.getByRole('dialog').getByLabel('Words', { exact: true }).focus()
  await keyboard(420, 0)
  await inSight('Words', 0, 420)
  await keyboard(926, 0)
  await page.getByRole('dialog').getByLabel('Day', { exact: true }).scrollIntoViewIfNeeded()
  await shot(page, 'day-field')
})

test('edit and delete are icons only, and easy to tap', async ({ page }) => {
  await page.goto('/')
  await write(page, 'Walked home')
  for (const name of ['Edit', 'Delete']) {
    const button = page.locator('.entry').getByRole('button', { name, exact: true })
    await expect(button).toHaveText('')
    await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    const box = await boxOf(button)
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  }
  await expect(page.locator('dialog')).toHaveCount(0)
  await shot(page, 'icons')
})

test.describe('with animations on', () => {
test.use({ contextOptions: { reducedMotion: 'no-preference' } })
test('on a tablet the doodle side leaves from where it stood, also after scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  for (const [i, text] of ['Cooked rice', 'Read a book', 'Walked the dog', 'Went to sleep', 'Movie night'].entries()) {
    await write(page, text)
    await expect(page.locator('.entry')).toHaveCount(i + 1)
    await expect(page.locator('dialog')).toHaveCount(0)
  }
  await page.waitForTimeout(500)
  const [stood, left] = await page.evaluate(async () => {
    scrollTo(0, 400)
    await new Promise(requestAnimationFrame)
    const top = document.querySelector('.side')!.getBoundingClientRect().top
    return new Promise<number[]>((done) => {
      new MutationObserver((_, all) => {
        const old = document.querySelector('.passing .side')
        if (old) (all.disconnect(), done([top, old.getBoundingClientRect().top]))
      }).observe(document.body, { childList: true })
      location.hash = '#/month'
    })
  })
  expect(Math.abs(left - stood)).toBeLessThan(2)
})
test('tabs fade, and other pages slide the way the user is going', async ({ page }) => {
  await page.goto('/')
  const way = () => page.evaluate(() => document.documentElement.dataset.way)
  const go = async (press: () => Promise<unknown>, title: string | RegExp, expected: string) => {
    await press()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
    // Two months can both match the title, so wait for the move itself.
    await expect.poll(way, String(title)).toBe(expected)
    await expect(page.locator('.page')).toHaveCount(1)
    expect(await page.locator('.page').evaluate((el) => [el.getBoundingClientRect().left, el.getAnimations().length])).toEqual([0, 0])
    await noSidewaysScroll(page)
  }
  const tab = (name: string) => () => page.locator('nav').getByRole('link', { name }).click()
  await go(tab('Calendar'), /\d{4}$/, 'tab')
  await go(() => page.getByRole('link', { name: 'Month before' }).click(), /\d{4}$/, 'back')
  await go(tab('Settings'), 'Settings', 'tab')
  await go(() => page.getByRole('link', { name: 'Privacy' }).click(), 'Privacy', 'on')
  await go(() => page.locator('.back-link').click(), 'Settings', 'back')
  await go(tab('Today'), 'Today', 'tab')
  // The mark behind the open tab glides over from the last one.
  const glided = page.evaluate(() => new Promise((done) => {
    const until = performance.now() + 4000
    const look = () => {
      if (document.querySelector('nav [aria-current]')!.getAnimations({ subtree: true }).length) done(true)
      else if (performance.now() > until) done(false)
      else requestAnimationFrame(look)
    }
    look()
  }))
  await tab('Find')()
  expect(await glided).toBe(true)
  await go(tab('Today'), 'Today', 'tab')
  await go(() => page.locator('.past a').first().click(), /^\w+day,? \d/, 'on')
  await go(() => page.goBack(), 'Today', 'back')

  // A new note comes up from below, and goes back down.
  const rose = page.evaluate(() => new Promise((done) => document.addEventListener('animationstart', (event) => event.animationName === 'rise' && done(true))))
  await page.getByRole('button', { name: /^Write/ }).click()
  expect(await rose).toBe(true)
  await page.getByLabel('What happened?').fill('A note that slid up')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.sheet')).toHaveCount(0)
  await expect(page.locator('.entry')).toHaveCount(1)
})
})
