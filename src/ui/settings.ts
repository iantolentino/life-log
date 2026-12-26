import { account, accounts, forgetAccount } from '../accounts.js'
import { processWaiting } from '../ai/process.js'
import { AiError, checkKey } from '../ai/providers.js'
import { BackupError, giveFile, makeBackup, makeText, openBackup } from '../backup.js'
import { dayKey, longDay, shortDay } from '../dates.js'
import { countEntries, deleteEverything, findEntries, getSettings, saveSettings } from '../db.js'
import { h } from '../dom.js'
import { ACT_NAMES, sceneFor } from '../doodle/acts.js'
import { calendar, type Cell } from '../doodle/calendars.js'
import { doodle } from '../doodle/draw.js'
import { CALENDARS, CHARACTERS, DESIGNS, FONTS, FONT_NAMES, PALETTES, designOf, type Calendar, type Character, type Colors, type Font, type Look } from '../doodle/look.js'
import { MOODS, type Scene } from '../scene/parts.js'
import { inWords, shareKey, sharedKeys, signOut, stopSharing, syncStatus } from '../sync.js'
import type { KeyName, Settings, SharedKey } from '../types.js'
import { accountsView, askSignOut, onlineView, passwordView, signInView } from './account.js'
import { actionButton, confirmSheet, group, icon, openSheet, rowLink, segments, toast } from './kit.js'
import { refreshApp } from './refresh.js'
import { changeLook, loadLook, look, paint, theme } from './theme.js'
import { lostView, type View } from './views.js'

const SERVICES: { name: KeyName; label: string; short: string; does: string; link: string; where: string }[] = [
  { name: 'groqKey', label: 'Groq', short: 'Best one to start with', does: 'It writes down your voice, names the entry and picks the doodle.', link: 'https://console.groq.com/keys', where: 'console.groq.com' },
  { name: 'googleKey', label: 'Google Gemini', short: 'Can do the same jobs', does: 'It writes down your voice, names the entry and picks the doodle. On the free plan, Google may use what you send to improve its products.', link: 'https://aistudio.google.com/apikey', where: 'aistudio.google.com' },
  { name: 'nvidiaKey', label: 'NVIDIA', short: 'Titles and doodles only', does: 'It names entries and picks doodles. It cannot write down your voice, so use it together with Groq or Google.', link: 'https://build.nvidia.com', where: 'build.nvidia.com' },
]
const LANGUAGES: Record<Settings['language'], string> = { auto: 'Detect it', tl: 'Tagalog', en: 'English' }

const HOME = { href: '#/settings', label: 'Settings' }
const DESIGN = { href: '#/settings/design', label: 'Design' }
const megabytes = (bytes: number) => (bytes < 1e6 ? 'less than 1 MB' : `about ${Math.round(bytes / 1e6)} MB`)
const entries = (count: number) => `${count} ${count === 1 ? 'entry' : 'entries'}`
const note = (text: string) => h('p', { class: 'under' }, text)

const EMPTY: Scene = { sky: 'day', weather: 'clear', place: 'home', things: [], mood: 'happy' }
const SAMPLE: Cell[] = Array.from({ length: 20 }, (_, i) => ({
  key: `2026-12-${String(i + 1).padStart(2, '0')}`, day: i + 1, today: false, future: false, favorite: false,
  scene: i % 7 === 6 ? null : sceneFor(ACT_NAMES[(i * 5 + 2) % ACT_NAMES.length], MOODS[(i * 3) % MOODS.length], EMPTY),
}))
const CUP = sceneFor('coffee', 'happy', EMPTY)

function refreshRow() {
  const button = actionButton('Refresh the app', 'Getting the latest version…', refreshApp, 'item')
  button.append(icon('refresh'))
  return button
}

/** Only when it matters: recordings are on this phone and nowhere else. */
function backupHint(last: string | null, count: number) {
  const days = last ? (Date.now() - Date.parse(last)) / 86_400_000 : Infinity
  if (days < 14 || count < 5) return null
  return h('aside', { class: 'note' }, h('strong', {}, last ? 'Time for a new backup' : 'Your diary has no backup yet'),
    h('p', {}, 'Your recordings live only on this phone. Save a copy to Files so a lost phone doesn’t mean a lost diary.'))
}

async function main(): Promise<View> {
  const [settings, count, copy, shared] = await Promise.all([getSettings(), countEntries(), syncStatus(), sharedKeys()])
  const ready = SERVICES.filter((x) => settings[x.name] || shared.some((k) => k.service === x.name))
  return {
    title: 'Settings', tab: 'settings',
    nodes: [
      h('a', { class: 'group who-row', href: '#/settings/online' },
        h('span', { class: 'row-text' }, h('strong', {}, account().email ?? ''), h('span', { class: 'hint' }, 'Logged in')), icon('next')),
      h('a', { class: 'group design-row', href: '#/settings/design' }, h('span', { class: 'thumb' }, doodle(CUP, 'settings', { who: look().character })),
        h('span', { class: 'row-text' }, h('strong', {}, 'Design'), h('span', { class: 'hint' }, designOf(look())?.name ?? 'Your own mix')), icon('next')),
      group('Writing down your voice',
        rowLink('AI key', ready.length ? ready.map((x) => x.label).join(', ') : 'Not added yet', '#/settings/keys'),
        rowLink('Language you speak', LANGUAGES[settings.language], '#/settings/language')),
      group('Your diary',
        rowLink('Accounts', accounts().length > 1 ? account().name : 'Just one', '#/settings/accounts'),
        rowLink('Online copy', copy.short, '#/settings/online'),
        rowLink('Backup', settings.lastBackupAt ? shortDay(dayKey(new Date(settings.lastBackupAt))) : 'None yet', '#/settings/backup'),
        rowLink('Saved on this phone', entries(count), '#/settings/saved'),
        rowLink('Privacy', '', '#/settings/privacy')),
      h('div', { class: 'group' }, refreshRow()),
      h('div', { class: 'group' }, h('button', { class: 'item', type: 'button', onClick: askSignOut }, h('span', {}, 'Log out'), icon('out'))),
    ],
  }
}

// ---- Design

const sampleCalendar = () => h('div', { class: 'sample', 'aria-hidden': 'true' }, calendar(look().calendar, look().character, SAMPLE, 2, false))

function designView(): View {
  const sample = h('div', {})
  const mixRows = h('div', {})
  const cards = h('div', { class: 'designs', role: 'radiogroup', 'aria-label': 'Ready-made designs' })
  const show = () => {
    const now = look()
    sample.replaceChildren(sampleCalendar())
    mixRows.replaceChildren(group('Change one part',
      rowLink('Drawing', CHARACTERS[now.character], '#/settings/drawing'), rowLink('Calendar', CALENDARS[now.calendar], '#/settings/calendar'), rowLink('Colors', PALETTES[now.colors].name, '#/settings/colors'), rowLink('Font', FONT_NAMES[now.font], '#/settings/font')))
  }
  for (const d of DESIGNS) {
    const input = h('input', { type: 'radio', name: 'design', checked: designOf(look()) === d, 'aria-label': d.name })
    input.addEventListener('change', async () => {
      await changeLook({ calendar: d.calendar, character: d.character, colors: d.colors })
      show()
    })
    cards.append(paint(h('label', { class: 'pick' }, input, h('span', { class: 'face' }, doodle(CUP, d.name, { who: d.character }), h('b', {}, d.name))), d.colors))
  }
  show()
  return {
    title: 'Design', tab: 'settings', back: HOME,
    tools: [segments('Theme', [['light', 'Light', icon('sun')], ['dark', 'Dark', icon('moon')]], theme(), async (to) => {
      await changeLook({ theme: to })
      for (const [i, card] of [...cards.children].entries()) paint(card as HTMLElement, DESIGNS[i].colors)
    })],
    nodes: [sample, mixRows, h('section', { class: 'section' }, h('h2', {}, 'Ready-made designs'), cards), note('This design is only for your account. Changing it never changes your entries.')],
  }
}

function drawingView(): View {
  const list = h('div', { class: 'designs three', role: 'radiogroup', 'aria-label': 'Drawing' })
  for (const [key, name] of Object.entries(CHARACTERS) as [Character, string][]) {
    list.append(h('label', { class: 'pick' }, h('input', { type: 'radio', name: 'drawing', checked: look().character === key, 'aria-label': name, onChange: () => changeLook({ character: key }) }),
      h('span', { class: 'face' }, doodle(CUP, `drawing${key.length}`, { who: key, alone: true }), h('b', {}, name))))
  }
  return { title: 'Drawing', tab: 'settings', back: DESIGN, nodes: [h('p', { class: 'hint' }, 'Who acts out your day?'), list] }
}

/** An iPhone-style list where one line is ticked. */
function ticks<T extends string>(name: string, options: [T, string, Node?][], chosen: T, pick: (value: T) => unknown) {
  return h('div', { class: 'group', role: 'radiogroup', 'aria-label': name }, ...options.map(([value, label, extra]) =>
    h('label', { class: 'item tick' }, h('input', { type: 'radio', name, value, checked: value === chosen, onChange: () => pick(value) }), h('span', {}, label), extra ?? null, icon('check'))))
}

function calendarView(): View {
  const sample = h('div', { class: 'stay' }, sampleCalendar())
  return {
    title: 'Calendar', tab: 'settings', back: DESIGN,
    nodes: [sample, ticks('Calendar', Object.entries(CALENDARS) as [Calendar, string][], look().calendar, async (value) => {
      await changeLook({ calendar: value })
      sample.replaceChildren(sampleCalendar())
    })],
  }
}

function colorsView(): View {
  const sample = h('div', { class: 'stay' }, sampleCalendar())
  const options = (Object.keys(PALETTES) as Colors[]).map((key): [Colors, string, Node] =>
    [key, PALETTES[key].name, paint(h('span', { class: 'dots' }, h('i', { class: 'd1' }), h('i', { class: 'd2' }), h('i', { class: 'd3' })), key)])
  return {
    title: 'Colors', tab: 'settings', back: DESIGN,
    nodes: [sample, ticks('Colors', options, look().colors, (value) => changeLook({ colors: value })), note('Light and dark are at the top of Design, and work with every color.')],
  }
}

function fontView(): View {
  const sample = h('div', { class: 'note stay' }, h('strong', {}, 'A sunny day at the beach'), h('p', {}, 'We swam, ate mangoes and talked until 9:30.'))
  const options = (Object.keys(FONT_NAMES) as Look['font'][]).map((key): [Look['font'], string, Node] => {
    return [key, FONT_NAMES[key], h('span', { class: 'letters', 'aria-hidden': 'true' }, 'Aa')]
  })
  const list = ticks('Font', options, look().font, (value) => changeLook({ font: value }))
  // Every name is shown in its own font.
  for (const [i, row] of [...list.children].entries()) (row as HTMLElement).style.fontFamily = FONTS[options[i][0] === 'auto' ? PALETTES[look().colors].font : (options[i][0] as Font)][0]
  return {
    title: 'Font', tab: 'settings', back: DESIGN,
    nodes: [sample, list],
  }
}

// ---- Keys

function keysView(settings: Settings, shared: SharedKey[]): View {
  const state = (x: (typeof SERVICES)[number]) => (settings[x.name] ? 'Added' : shared.some((k) => k.service === x.name) ? 'Shared with you' : x.short)
  return {
    title: 'AI key', tab: 'settings', back: HOME,
    nodes: [
      h('p', {}, 'A free key lets the app turn your voice into words. One is enough.'),
      group('', ...SERVICES.map((x) => rowLink(x.label, state(x), `#/settings/${x.name}`))),
      note('If you add more than one, the next one takes over when the first is busy or used up.'),
    ],
  }
}

function keyView(service: (typeof SERVICES)[number], settings: Settings, shared: SharedKey[]): View {
  const box = h('div', { class: 'stack' })
  const online = Boolean(account().online)
  let sharedKey = shared.find((k) => k.service === service.name)
  const share = async (key: string) => {
    await shareKey(service.name, key)
    sharedKey = { service: service.name, mine: true, ending: key.slice(-4) }
  }
  const unshare = async () => {
    await stopSharing(service.name)
    sharedKey = undefined
  }
  /** A switch that goes back by itself if the server could not be reached. */
  const shareSwitch = (key: string) => {
    const input = h('input', { type: 'checkbox', class: 'switch', checked: sharedKey?.mine === true })
    input.addEventListener('change', async () => {
      const on = input.checked
      input.disabled = true
      try {
        await (on ? share(key) : unshare())
        toast(on ? 'All accounts can use this key now.' : 'Only this account uses this key now.')
      } catch (problem) {
        input.checked = !on
        toast(inWords(problem))
      }
      input.disabled = false
    })
    return h('label', { class: 'item' }, h('span', {}, 'Let all accounts use it'), input)
  }
  const about = () => note(sharedKey && !sharedKey.mine ? `Another account already shares a ${service.label} key. This account uses its own key first.`
    : 'A shared key is kept locked on the server. Other accounts can use it, but nobody can see it. You all share its free limit.')
  const saved = (key: string) => box.replaceChildren(h('div', { class: 'group' },
    h('p', { class: 'item' }, `Key saved, ends in ${key.slice(-4)}`),
    online && (!sharedKey || sharedKey.mine) ? shareSwitch(key) : null,
    h('button', {
      class: 'item danger', type: 'button',
      onClick: async () => {
        if (!(await confirmSheet(`Remove the ${service.label} key?`, sharedKey?.mine ? 'Other accounts can no longer use it either. Entries stay.' : 'Your entries stay. You can add the key again later.', 'Remove key'))) return
        try {
          if (sharedKey?.mine) await unshare()
        } catch (problem) {
          return toast(inWords(problem))
        }
        await saveSettings({ [service.name]: '' })
        empty()
        toast('Key removed.')
      },
    }, 'Remove key')), about())
  const empty = () => {
    const input = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' })
    const error = h('p', { class: 'error', role: 'alert' })
    const everyone = online && !sharedKey ? h('input', { type: 'checkbox', class: 'switch', checked: true }) : null
    const store = async (key: string, message: string) => {
      await saveSettings({ [service.name]: key })
      let result = message
      try {
        if (everyone?.checked) await share(key)
      } catch (problem) {
        result = `The key is saved here, but not shared. ${inWords(problem)}`
      }
      saved(key)
      toast(result)
      void processWaiting(true)
    }
    const stop = h('button', {
      class: 'item danger', type: 'button',
      onClick: async () => {
        if (!(await confirmSheet(`Stop sharing the ${service.label} key?`, 'Other accounts can no longer use it. Entries stay.', 'Stop sharing'))) return
        try {
          await unshare()
          empty()
          toast('The key is no longer shared.')
        } catch (problem) {
          toast(inWords(problem))
        }
      },
    }, 'Stop sharing')
    box.replaceChildren(...[
      sharedKey?.mine ? h('div', { class: 'group' }, h('p', { class: 'item' }, `You share a key that ends in ${sharedKey.ending}`), stop) : null,
      sharedKey && !sharedKey.mine ? h('p', { class: 'note' }, `Another account shares its ${service.label} key with you, so it already works. You only need your own if the shared one runs out.`) : null,
      h('ol', { class: 'steps' }, h('li', {}, h('a', { href: service.link, target: '_blank', rel: 'noopener noreferrer' }, `Open ${service.where}`), ' and sign in. It is free.'), h('li', {}, 'Create a key and copy it.'), h('li', {}, 'Come back and paste it here.')),
      h('label', { class: 'field' }, h('span', {}, `${service.label} key`), input),
      everyone && h('div', { class: 'group' }, h('label', { class: 'item' }, h('span', {}, 'Let all accounts use it'), everyone)),
      error,
      actionButton('Check and save', 'Checking…', async () => {
        const key = input.value.trim()
        error.textContent = key.length < 10 ? 'Paste the whole key first.' : ''
        if (error.textContent) return
        try {
          await checkKey(service.name, key)
        } catch (problem) {
          const why = problem instanceof AiError ? problem.problem : 'failed'
          if (why === 'limit') return store(key, 'Key saved. Its free limit is used up for now.')
          console.warn('Key check failed', problem)
          error.textContent = why === 'bad-key' ? `${service.label} did not accept this key. Copy it again and paste it here.`
            : why === 'offline' ? 'You are offline. Connect to the internet to check the key.' : `${service.label} did not answer. Try again in a minute.`
          return
        }
        await store(key, `Your ${service.label} key works.`)
      }, 'main save'),
      sharedKey ? null : about(),
    ].filter((x) => x !== null))
  }
  if (settings[service.name]) saved(settings[service.name])
  else empty()
  return { title: service.label, tab: 'settings', back: { href: '#/settings/keys', label: 'AI key' }, nodes: [h('p', {}, service.does), box] }
}

const languageView = (settings: Settings): View => ({
  title: 'Language', tab: 'settings', back: HOME,
  nodes: [ticks('Language you speak', Object.entries(LANGUAGES) as [Settings['language'], string][], settings.language, (language) => saveSettings({ language })), note('“Detect it” works best when you mix Tagalog and English.')],
})

// ---- Diary

async function backupView(settings: Settings): Promise<View> {
  const count = await countEntries()
  const hint = backupHint(settings.lastBackupAt, count)
  const last = h('p', { class: 'under' }, settings.lastBackupAt ? `Last backup: ${longDay(dayKey(new Date(settings.lastBackupAt)))}` : 'No backup saved yet.')
  const file = h('input', { type: 'file', class: 'hidden', tabindex: -1, 'aria-hidden': 'true' })
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0]
    file.value = ''
    if (!chosen) return
    toast('Opening the backup…')
    try {
      const added = await openBackup(chosen)
      toast(added ? `${entries(added)} brought back.` : 'Everything in that backup is already here.')
      void processWaiting(true)
    } catch (error) {
      console.error('Backup could not be opened', error)
      toast(error instanceof BackupError ? error.message : 'The backup could not be opened. Your diary was not changed.')
    }
  })
  const saveCopy = actionButton('Save a backup', 'Getting it ready…', async () => {
    const blob = await makeBackup()
    // iPhones only open the share sheet right after a tap, and a big diary takes time to pack, so ask for one more tap.
    openSheet('Your backup is ready', (sheet) => [
      h('p', {}, `${entries(count)}, ${megabytes(blob.size)}. Choose “Save to Files” and keep it somewhere safe, such as iCloud Drive. Anyone with the file can read it.`),
      actionButton('Save the file', 'Saving…', async () => {
        if (!(await giveFile(blob, `lifelog-${dayKey()}.lifelog`))) return
        await saveSettings({ lastBackupAt: new Date().toISOString() })
        last.textContent = `Last backup: ${longDay(dayKey())}`
        hint?.remove()
        sheet.close()
      }, 'main save'),
    ])
  }, 'main save')
  return {
    title: 'Backup', tab: 'settings', back: HOME,
    nodes: [
      hint,
      h('p', {}, `${hint ? '' : 'Recordings live only on this phone. '}A backup holds every entry, recording and doodle, but not your keys or design.`), saveCopy, last,
      h('div', { class: 'group' }, h('button', { class: 'item', type: 'button', onClick: () => file.click() }, 'Open a backup'),
        actionButton('Save only the words as a text file', 'Getting it ready…', async () => void (await giveFile(await makeText(), `lifelog-${dayKey()}.txt`)), 'item')), file,
    ],
  }
}

async function savedView(): Promise<View> {
  const [count, waiting, space, safe] = await Promise.all([countEntries(), findEntries((e) => e.todo !== null, 1000), navigator.storage?.estimate?.(), navigator.storage?.persisted?.()])
  const fact = (label: string, value: string) => h('p', { class: 'item' }, h('span', {}, label), h('span', { class: 'value' }, value))
  return {
    title: 'Saved on this phone', tab: 'settings', back: HOME,
    nodes: [
      h('div', { class: 'group' }, fact('Entries', String(count)), fact('Waiting for the internet or a key', String(waiting.length)), fact('Space used', megabytes(space?.usage ?? 0)), fact('Internet', navigator.onLine ? 'Connected' : 'Offline')),
      note('Everything is saved on the phone first, so you can record and write without internet. Entries that are waiting finish by themselves later.'),
      note(safe ? 'Your phone has agreed to keep this diary when space runs low.' : 'Your phone has not promised to keep this diary when space runs low, so back it up often.'),
    ],
  }
}

async function wipe() {
  const [count, copy] = await Promise.all([countEntries(), syncStatus()])
  const after = copy.on ? 'The online copy of your words stays. To erase that too, go to Online copy first.' : 'Only a backup can bring them back.'
  if (!(await confirmSheet(`Delete everything in ${account().name}?`, `${entries(count)}, every recording and your keys will be gone from this phone. ${after}`, 'Delete everything'))) return
  if (copy.on) await signOut()
  await deleteEverything()
  const extra = account().id !== ''
  forgetAccount()
  if (extra) {
    location.hash = '#/'
    return location.reload()
  }
  await loadLook()
  toast('Everything is deleted from this phone.')
  location.hash = '#/'
}

const privacyView = (): View => ({
  title: 'Privacy', tab: 'settings', back: HOME,
  nodes: [
    h('p', {}, 'Recordings stay on this phone. AI keys do too, unless you share one. Your words are kept on this phone and copied online.'),
    h('p', {}, 'The online copy holds your email, words, moods and doodles in a private database at Neon. Only your password opens it in the app. The owner of the database could read it, and that is you.'),
    h('p', {}, 'Nothing opens before you log in. After that, this phone stays logged in, so your phone’s own lock protects the diary. You can delete the online copy at any time in Settings, Online copy.'),
    h('p', {}, 'To write down a recording, the app sends it to the service whose key you added. Titles and doodles need only the words.'),
    h('p', {}, 'NVIDIA requests, and everything done with a shared key, pass through this app’s own web address, which does not keep them. The person who shares the key owns the account at the AI service.'),
    h('div', { class: 'group' }, h('button', { class: 'item danger', type: 'button', onClick: wipe }, 'Delete everything on this phone')),
  ],
})

export async function settingsView(page = ''): Promise<View> {
  if (!page) return main()
  if (page === 'design') return designView()
  if (page === 'drawing') return drawingView()
  if (page === 'calendar') return calendarView()
  if (page === 'colors') return colorsView()
  if (page === 'font') return fontView()
  if (page === 'saved') return savedView()
  if (page === 'privacy') return privacyView()
  if (page === 'accounts') return accountsView()
  if (page === 'online' || page === 'create' || page === 'signin') return onlineView()
  if (page === 'reset') return signInView('reset', false)
  if (page === 'password') return passwordView()
  const settings = await getSettings()
  if (page === 'keys') return keysView(settings, await sharedKeys())
  if (page === 'language') return languageView(settings)
  if (page === 'backup') return backupView(settings)
  const service = SERVICES.find((x) => x.name === page)
  return service ? keyView(service, settings, await sharedKeys()) : lostView()
}
