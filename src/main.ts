import '@fontsource/kalam/latin-400.css'
import '@fontsource/kalam/latin-700.css'
import '@fontsource/patrick-hand/latin-400.css'
import '@fontsource/gaegu/latin-400.css'
import '@fontsource/gaegu/latin-700.css'
import '@fontsource/caveat/latin-400.css'
import '@fontsource/caveat/latin-700.css'
import '@fontsource/figtree/latin-400.css'
import '@fontsource/figtree/latin-700.css'
import '@fontsource/shantell-sans/latin-400.css'
import '@fontsource/shantell-sans/latin-700.css'
import './style.css'
import { processWaiting } from './ai/process.js'
import { dayKey } from './dates.js'
import { clearDrafts, onChange } from './db.js'
import { h } from './dom.js'
import { saveRecording } from './entries.js'
import { unfinishedRecording } from './recorder.js'
import { isPlaying, onQuiet, stopPlaying } from './ui/entry.js'
import { icon, toast } from './ui/kit.js'
import { mustSignIn, onSync, startSync } from './sync.js'
import { signInView } from './ui/account.js'
import { recordSheet } from './ui/record.js'
import { settingsView } from './ui/settings.js'
import { loadLook } from './ui/theme.js'
import { brokenView, dayView, findView, lostView, monthView, todayView, type View } from './ui/views.js'

const title = h('h1', { tabindex: -1 })
const back = h('a', { class: 'back-link', href: '#/' })
const tools = h('div', { class: 'tools' })
const main = h('main', {})
const tab = (name: 'today' | 'month' | 'find' | 'settings', label: string, href: string) => ({ name, el: h('a', { href }, icon(name), h('span', {}, label)) })
const tabs = [tab('today', 'Today', '#/'), tab('month', 'Calendar', '#/month'), tab('find', 'Find', '#/find'), tab('settings', 'Settings', '#/settings')]
const talk = h('button', { class: 'talk', type: 'button', 'aria-label': 'Talk about today', onClick: () => recordSheet(() => location.hash.length > 2 && (location.hash = '#/')) }, icon('mic'))
const nav = h('nav', { class: 'tabs', 'aria-label': 'Main' }, tabs[0].el, tabs[1].el, talk, tabs[2].el, tabs[3].el)
const page = h('div', { class: 'page' }, back, h('div', { class: 'top' }, title, tools), main)
nav.hidden = true
document.body.prepend(page, nav)

async function pick(): Promise<View> {
  const [, page = '', detail = ''] = location.hash.split('/')
  if (await mustSignIn()) return signInView(page === 'settings' && (detail === 'create' || detail === 'reset') ? detail : 'signin')
  if (!page) return todayView()
  if (page === 'month' && (!detail || /^\d{4}-(0[1-9]|1[0-2])$/.test(detail))) return monthView(detail && detail <= dayKey().slice(0, 7) ? detail : dayKey().slice(0, 7))
  if (page === 'day') return dayView(detail)
  if (page === 'find') return findView()
  if (page === 'settings') return settingsView(detail)
  return lostView()
}

let round = 0
let shownDay = dayKey()
let atDoor = false

async function show(moved: boolean) {
  const mine = ++round
  if (moved) stopPlaying()
  let view: View
  try {
    view = await pick()
  } catch (error) {
    console.error('Page could not open', error)
    view = brokenView()
  }
  if (mine !== round) return
  shownDay = dayKey()
  const y = scrollY
  title.textContent = view.title
  atDoor = nav.hidden = view.door === true
  page.classList.toggle('door', atDoor)
  document.title = `${view.title} | Lifelog`
  const parts = (from: number, to?: number) => view.nodes.slice(from, to).filter((n): n is Node => Boolean(n))
  main.className = view.split ? 'split' : ''
  main.replaceChildren(...(view.split ? [h('div', { class: 'side' }, ...parts(0, view.split)), h('div', { class: 'rest' }, ...parts(view.split))] : parts(0)))
  back.hidden = !view.back
  if (view.back) {
    back.href = view.back.href
    back.replaceChildren(icon('back'), view.back.label)
  }
  tools.replaceChildren(...(view.tools ?? []))
  for (const t of tabs) {
    if (t.name === view.tab) t.el.setAttribute('aria-current', 'page')
    else t.el.removeAttribute('aria-current')
  }
  scrollTo(0, moved ? 0 : y)
  if (moved) title.focus({ preventScroll: true })
}

let late = false
let soon: ReturnType<typeof setTimeout>
function refresh() {
  // These pages hold what the user is typing, and update themselves.
  if (atDoor || /^#\/(find|settings)/.test(location.hash)) return
  if (isPlaying()) {
    late = true
    return
  }
  clearTimeout(soon)
  soon = setTimeout(() => void show(false), 30)
}

function newDay() {
  if (shownDay !== dayKey()) refresh()
}

onChange(refresh)
// Signed in, signed out, or the password was changed on another phone.
onSync(async () => {
  if (atDoor !== (await mustSignIn())) void show(true)
})
onQuiet(() => {
  if (late) {
    late = false
    refresh()
  }
})
addEventListener('hashchange', () => void show(true))
addEventListener('online', () => void processWaiting())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  newDay()
  void processWaiting()
})
// Left open past midnight, the page moves on to the new day and month by itself.
setInterval(newDay, 20_000)

async function start() {
  // If the diary cannot open, the first page says so in plain words.
  await loadLook().catch((error) => console.error('Design could not load', error))
  await show(false)
  try {
    const lost = await unfinishedRecording()
    if (lost && lost.seconds >= 1) {
      await saveRecording(lost)
      toast('A recording that was cut off last time is saved.')
    } else if (lost) await clearDrafts()
  } catch (error) {
    console.error('Recovery failed', error)
  }
  await processWaiting()
  void startSync()
  // Asks the phone not to clear the diary when space runs low. Settings shows the answer.
  await navigator.storage?.persist?.()
}
void start()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  type Policies = { createPolicy: (name: string, rules: { createScriptURL: () => string }) => { createScriptURL: (url: string) => string } }
  const policies = (window as { trustedTypes?: Policies }).trustedTypes
  const url = policies ? policies.createPolicy('kwento', { createScriptURL: () => '/sw.js' }).createScriptURL('') : '/sw.js'
  navigator.serviceWorker.register(url).catch((error) => console.error('Offline mode could not start', error))
}
